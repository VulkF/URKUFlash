-- READ ONLY: one JSON result for local backup metadata and later comparison.
-- No row contents, identities, passwords, tokens, coordinates or plates returned.
-- Fingerprints are aggregate change detectors, NOT backups or password hashes.
begin transaction isolation level repeatable read read only;
set local timezone='UTC';
with fingerprints as (
  select 'profiles' as table_name,count(*) as row_count,
    md5(coalesce(string_agg(md5(jsonb_build_array(id,role,full_name,phone,created_at,updated_at)::text),'' order by id),'')) as legacy_fingerprint from public.profiles
  union all select 'restaurant_profiles',count(*),
    md5(coalesce(string_agg(md5(jsonb_build_array(user_id,business_name,address,ruc,description,approval_status,created_at,updated_at)::text),'' order by user_id),'')) from public.restaurant_profiles
  union all select 'courier_profiles',count(*),
    md5(coalesce(string_agg(md5(jsonb_build_array(user_id,transport,sector,availability,created_at,updated_at)::text),'' order by user_id),'')) from public.courier_profiles
  union all select 'delivery_requests',count(*),
    md5(coalesce(string_agg(md5(jsonb_build_array(id,restaurant_id,title,pickup_address,destination_sector,description,fee_cents,pickup_at,status,assigned_courier_id,created_at,updated_at)::text),'' order by id),'')) from public.delivery_requests
  union all select 'delivery_private_details',count(*),
    md5(coalesce(string_agg(md5(jsonb_build_array(request_id,delivery_address,reference_notes,created_at)::text),'' order by request_id),'')) from public.delivery_private_details
  union all select 'delivery_applications',count(*),
    md5(coalesce(string_agg(md5(jsonb_build_array(id,request_id,courier_id,status,created_at,updated_at)::text),'' order by id),'')) from public.delivery_applications
  union all select 'delivery_status_history',count(*),
    md5(coalesce(string_agg(md5(jsonb_build_array(id,request_id,from_status,to_status,actor_id,created_at)::text),'' order by id),'')) from public.delivery_status_history
), role_checks as (
  select jsonb_object_agg(name,exists(select 1 from pg_roles r where r.rolname=name)) as role_map
  from unnest(array['anon','authenticated','service_role']) name
), session_columns as (
  select bool_and(exists(select 1 from pg_attribute a where a.attrelid=to_regclass('auth.sessions') and a.attname=name and a.attnum>0 and not a.attisdropped)) as present
  from unnest(array['id','user_id','not_after']) name
)
select jsonb_build_object(
  'checked_at_utc',transaction_timestamp(),
  'read_only',current_setting('transaction_read_only'),
  'database',current_database(),
  'server_version_num',current_setting('server_version_num')::integer,
  'server_version',current_setting('server_version'),
  'roles', (select role_map from role_checks),
  'auth_uid_present',to_regprocedure('auth.uid()') is not null,
  'auth_jwt_present',to_regprocedure('auth.jwt()') is not null,
  'auth_session_columns_present',(select present from session_columns),
  'custom_auth_trigger_present',exists(select 1 from pg_trigger t where t.tgrelid=to_regclass('auth.users')
    and t.tgname='on_auth_user_created' and not t.tgisinternal and t.tgenabled in ('O','A')
    and t.tgfoid=to_regprocedure('private.handle_new_user()')),
  'terminal_privacy_v2_present',coalesce((select position('(d.restaurant_id=auth.uid()andd.statusin(' in
    regexp_replace(p.prosrc,'[[:space:]]','','g'))>0 from pg_proc p where p.oid=to_regprocedure('private.can_read_private_details(uuid)')),false),
  'auth_user_count',(select count(*) from auth.users),
  'auth_identity_fingerprint',(select md5(coalesce(string_agg(md5(jsonb_build_array(id,email_confirmed_at,banned_until)::text),'' order by id),'')) from auth.users),
  'auth_record_fingerprint',(select md5(coalesce(string_agg(md5(to_jsonb(u)::text),'' order by u.id),'')) from auth.users u),
  'legacy_tables',(select jsonb_object_agg(table_name,jsonb_build_object('row_count',row_count,'fingerprint',legacy_fingerprint)) from fingerprints),
  'storage_buckets_present',to_regclass('storage.buckets') is not null,
  'storage_objects_present',to_regclass('storage.objects') is not null,
  'realtime_publication_present',exists(select 1 from pg_publication where pubname='supabase_realtime'),
  'realtime_publication_all_tables',coalesce((select puballtables from pg_publication where pubname='supabase_realtime'),false),
  'schema_003_present',to_regclass('public.courier_locations') is not null,
  'schema_004_present',to_regclass('public.courier_vehicle_details') is not null,
  'extensions',(select coalesce(jsonb_agg(jsonb_build_object('name',extname,'version',extversion) order by extname),'[]'::jsonb) from pg_extension)
) as backup_preflight;
commit;
