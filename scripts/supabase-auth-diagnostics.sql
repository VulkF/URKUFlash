-- URKUFlash: READ-ONLY diagnostics for the Supabase Dashboard SQL Editor.
-- Run as the Dashboard's administrative SQL role, not from the Android app.
-- No emails, names, phone values, metadata values, credentials, SMTP settings,
-- password hashes, or session/confirmation tokens are selected.
-- An empty 20-minute window DOES NOT prove whether signup reached its trigger:
-- a rolled-back transaction leaves neither auth.users nor profiles behind.
begin transaction isolation level repeatable read read only;

-- 1. Establish the exact observation window. All displayed times are UTC.
select
  current_setting('transaction_read_only') as read_only_transaction,
  transaction_timestamp() at time zone 'UTC' as observed_at_utc,
  (transaction_timestamp() - interval '20 minutes') at time zone 'UTC' as window_start_utc;

-- 2. Expected application relations and RLS state; no data is read here.
with expected(table_name) as (values
  ('profiles'), ('restaurant_profiles'), ('courier_profiles'),
  ('delivery_requests'), ('delivery_private_details'),
  ('delivery_applications'), ('delivery_status_history')
)
select e.table_name, c.oid is not null as table_exists,
  c.relrowsecurity as rls_enabled, c.relforcerowsecurity as rls_forced
from expected e
left join pg_namespace n on n.nspname = 'public'
left join pg_class c on c.relnamespace = n.oid and c.relname = e.table_name and c.relkind in ('r','p')
order by e.table_name;

-- 3. Required signup columns: names, types and nullability only, never values.
with expected(schema_name, table_name, column_name) as (values
  ('auth','users','id'), ('auth','users','created_at'), ('auth','users','updated_at'),
  ('auth','users','email_confirmed_at'), ('auth','users','confirmation_sent_at'),
  ('auth','users','raw_user_meta_data'),
  ('public','profiles','id'), ('public','profiles','role'),
  ('public','profiles','full_name'), ('public','profiles','phone'),
  ('public','profiles','created_at'), ('public','profiles','updated_at'),
  ('public','restaurant_profiles','user_id'), ('public','restaurant_profiles','business_name'),
  ('public','restaurant_profiles','address'), ('public','restaurant_profiles','ruc'),
  ('public','restaurant_profiles','description'), ('public','restaurant_profiles','approval_status'),
  ('public','courier_profiles','user_id'), ('public','courier_profiles','transport'),
  ('public','courier_profiles','sector'), ('public','courier_profiles','availability')
)
select e.schema_name, e.table_name, e.column_name,
  a.attnum is not null as column_exists,
  format_type(a.atttypid, a.atttypmod) as data_type,
  a.attnotnull as not_null
from expected e
left join pg_namespace n on n.nspname = e.schema_name
left join pg_class c on c.relnamespace = n.oid and c.relname = e.table_name
left join pg_attribute a on a.attrelid = c.oid and a.attname = e.column_name and a.attnum > 0 and not a.attisdropped
order by e.schema_name, e.table_name, e.column_name;

-- 4. All non-internal auth.users triggers. Additional project triggers can also
-- fail signup; their names are shown without executing them or exposing bodies.
select t.tgname as trigger_name, t.tgenabled as enabled_mode,
  pn.nspname as function_schema, p.proname as function_name,
  (t.tgtype::integer & 4) <> 0 as fires_on_insert,
  (t.tgtype::integer & 2) = 0 as fires_after,
  (t.tgtype::integer & 1) <> 0 as per_row,
  t.tgfoid = to_regprocedure('private.handle_new_user()') as is_urkuflash_signup_function,
  p.prosecdef as security_definer, r.rolname as function_owner,
  coalesce('search_path=""' = any(p.proconfig), false) as empty_search_path
from pg_trigger t
join pg_proc p on p.oid = t.tgfoid
join pg_namespace pn on pn.oid = p.pronamespace
join pg_roles r on r.oid = p.proowner
where t.tgrelid = to_regclass('auth.users') and not t.tgisinternal
order by t.tgname;

select
  to_regprocedure('private.handle_new_user()') is not null as signup_function_exists,
  exists(select 1 from pg_trigger t where t.tgrelid = to_regclass('auth.users')
    and t.tgname = 'on_auth_user_created' and not t.tgisinternal
    and t.tgenabled in ('O','A') and t.tgfoid = to_regprocedure('private.handle_new_user()')
    and (t.tgtype::integer & 4) <> 0 and (t.tgtype::integer & 2) = 0
    and (t.tgtype::integer & 1) <> 0) as expected_signup_trigger_enabled;

-- 5. Effective INSERT/schema permissions of the SECURITY DEFINER function owner.
-- Direct EXECUTE for anon/authenticated is intentionally false. Do not grant it
-- or disable RLS to fix signup: the trigger uses its own definer context.
select r.rolname as function_owner, c.relname as target_table,
  p.prosecdef as security_definer,
  has_schema_privilege(r.oid, n.oid, 'USAGE') as owner_has_schema_usage,
  has_table_privilege(r.oid, c.oid, 'INSERT') as owner_has_insert,
  (r.rolsuper or r.rolbypassrls or (c.relowner = r.oid and not c.relforcerowsecurity)) as owner_can_bypass_target_rls,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_direct_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_direct_execute
from pg_proc p
join pg_roles r on r.oid = p.proowner
join pg_namespace n on n.nspname = 'public'
join pg_class c on c.relnamespace = n.oid and c.relname in ('profiles','restaurant_profiles','courier_profiles')
where p.oid = to_regprocedure('private.handle_new_user()')
order by c.relname;

select r.rolname as auth_service_role,
  has_schema_privilege(r.oid, 'auth', 'USAGE') as auth_schema_usage,
  has_table_privilege(r.oid, 'auth.users', 'INSERT') as can_insert_auth_user
from pg_roles r where r.rolname = 'supabase_auth_admin';

-- 6. Constraint identities/types help match an Auth log SQLSTATE to the schema.
-- No constraint is changed, disabled, or bypassed.
select c.relname as table_name, k.conname as constraint_name, k.contype as constraint_type,
  k.convalidated as validated
from pg_constraint k
join pg_class c on c.oid = k.conrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('profiles','restaurant_profiles','courier_profiles')
order by c.relname, k.conname;

-- Sections 7-9 require the URKUFlash tables. If section 2 reports a missing
-- relation, stop there and report its name; do not repair production blindly.
-- 7. Persisted totals and most recent timestamps, with no personal identifiers.
select
  (select count(*) from auth.users) as auth_users_total,
  (select count(*) from public.profiles) as profiles_total,
  (select count(*) from public.restaurant_profiles) as restaurant_profiles_total,
  (select count(*) from public.courier_profiles) as courier_profiles_total,
  (select max(created_at) at time zone 'UTC' from auth.users) as latest_auth_user_created_utc,
  (select max(created_at) at time zone 'UTC' from public.profiles) as latest_profile_created_utc,
  (select count(*) from auth.users where created_at >= transaction_timestamp() - interval '20 minutes') as auth_users_created_last_20_minutes,
  (select count(*) from public.profiles where created_at >= transaction_timestamp() - interval '20 minutes') as profiles_created_last_20_minutes;

-- 8. Aggregate consistency, including accounts that may predate the migration.
-- Mismatches are observations, not proof of the cause of one failed request.
select
  count(*) as auth_users_total,
  count(*) filter (where p.id is not null) as auth_users_with_profile,
  count(*) filter (where p.id is null) as auth_users_without_profile,
  count(*) filter (where u.created_at >= transaction_timestamp() - interval '20 minutes' and p.id is null) as recent_users_without_profile,
  count(*) filter (where p.role = 'RESTAURANT' and r.user_id is null) as restaurant_profiles_missing_subtype,
  count(*) filter (where p.role = 'COURIER' and c.user_id is null) as courier_profiles_missing_subtype,
  count(*) filter (where r.user_id is not null and c.user_id is not null) as profiles_with_both_subtypes
from auth.users u
left join public.profiles p on p.id = u.id
left join public.restaurant_profiles r on r.user_id = p.id
left join public.courier_profiles c on c.user_id = p.id;

-- 9. Last 20 minutes, grouped by minute. confirmation_sent_at is a stored
-- timestamp; it is NOT evidence that the recipient received a message.
select date_trunc('minute', u.created_at) at time zone 'UTC' as created_minute_utc,
  count(*) as retained_auth_users,
  count(*) filter (where p.id is not null) as retained_profiles,
  count(*) filter (where u.email_confirmed_at is not null) as confirmed_users,
  count(*) filter (where u.email_confirmed_at is null) as unconfirmed_users,
  max(u.confirmation_sent_at) at time zone 'UTC' as latest_recorded_confirmation_attempt_utc
from auth.users u
left join public.profiles p on p.id = u.id
where u.created_at >= transaction_timestamp() - interval '20 minutes'
group by date_trunc('minute', u.created_at)
order by created_minute_utc desc;

commit;
