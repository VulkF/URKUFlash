-- AFTER authorized 003+004 only. Dashboard administrative SQL role.
-- SELECT/catalog inspection only; no SET ROLE, auth.uid fixtures, business RPCs,
-- test users, push activation or row data are executed or returned.
-- The separate v13-backup-preflight.sql gives comparable fixed-V1 fingerprints.
begin transaction isolation level repeatable read read only;
set local timezone='UTC';

select current_setting('transaction_read_only') as read_only,
  transaction_timestamp() as checked_at_utc,current_database() as database,
  current_setting('server_version') as server_version;
-- Aggregate only. Includes every auth.users column internally, never a row/hash.
select count(*) as auth_user_count,
  md5(coalesce(string_agg(md5(to_jsonb(u)::text),'' order by u.id),'')) as auth_record_fingerprint
from auth.users u;

-- 1. Expected relations, RLS and client privileges.
with expected(schema_name,table_name,client_select_expected) as (values
 ('public','profiles',true),('public','restaurant_profiles',true),('public','courier_profiles',true),
 ('public','delivery_requests',true),('public','delivery_private_details',true),
 ('public','delivery_applications',true),('public','delivery_status_history',true),
 ('public','courier_location_preferences',true),('public','courier_locations',true),
 ('public','notification_preferences',true),('public','notifications',true),('public','push_devices',true),
 ('public','courier_vehicle_details',true),('public','courier_equipment',true),
 ('private','push_outbox',false),('private','push_configuration',false)
)
select e.schema_name,e.table_name,c.oid is not null as exists,c.relrowsecurity as rls_enabled,
  pg_get_userbyid(c.relowner) as owner_role,
  case when c.oid is not null then has_table_privilege('anon',c.oid,'SELECT') end as anon_select,
  case when c.oid is not null then has_table_privilege('authenticated',c.oid,'SELECT') end as authenticated_select,
  e.client_select_expected,
  case when c.oid is not null then has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE') end as any_client_direct_write
from expected e left join pg_namespace n on n.nspname=e.schema_name
left join pg_class c on c.relnamespace=n.oid and c.relname=e.table_name and c.relkind in ('r','p')
order by e.schema_name,e.table_name;

-- 2. Existing V1 signatures plus every new mobile/worker RPC. No RPC is called.
with expected(signature,scope) as (values
 ('public.create_delivery_request(text,text,text,text,text,text,integer,timestamptz)','MOBILE_V1'),
 ('public.apply_to_delivery(uuid)','MOBILE_V1'),('public.withdraw_application(uuid)','MOBILE_V1'),
 ('public.select_courier(uuid)','MOBILE_V1'),('public.cancel_delivery(uuid)','MOBILE_V1'),
 ('public.advance_delivery(uuid,public.delivery_status)','MOBILE_V1'),('public.set_availability(boolean)','MOBILE_V1'),
 ('public.update_my_profile(text,text,text,text,text,text,public.transport_type,text)','MOBILE_V1'),('public.get_operational_profile(uuid)','MOBILE_V1'),
 ('public.set_restaurant_location(uuid,double precision,double precision,double precision)','MOBILE'),
 ('public.create_delivery_request_v13(uuid,text,text,text,text,text,text,integer,timestamptz,double precision,double precision,double precision,double precision,double precision,double precision,timestamptz,timestamptz)','MOBILE'),
 ('public.set_courier_location_preferences(uuid,boolean,boolean)','MOBILE'),
 ('public.publish_courier_location(uuid,double precision,double precision,double precision,timestamptz,uuid)','MOBILE'),
 ('public.clear_my_courier_location(uuid)','MOBILE'),('public.get_delivery_tracking(uuid)','MOBILE'),('public.get_applicant_distances(uuid)','MOBILE'),
 ('public.mark_notifications_read(uuid,uuid[])','MOBILE'),('public.update_notification_preferences(uuid,boolean,boolean)','MOBILE'),
 ('public.register_push_device(uuid,uuid,text)','MOBILE'),('public.unregister_push_device(uuid,uuid)','MOBILE'),
 ('public.get_app_capabilities()','MOBILE'),('public.get_my_vehicle_equipment(uuid)','MOBILE'),
 ('public.save_my_vehicle_equipment(uuid,public.transport_type,jsonb,jsonb)','MOBILE'),
 ('public.get_delivery_courier_equipment(uuid,uuid,uuid)','MOBILE'),
 ('public.claim_push_batch(uuid,integer,integer)','WORKER'),('public.revalidate_push_target(uuid,uuid)','WORKER'),
 ('public.complete_push_attempt(uuid,uuid,text,text,text,timestamptz)','WORKER')
)
select e.signature,e.scope,p.oid is not null as exists,p.prosecdef as security_definer,
  coalesce('search_path=""'=any(p.proconfig),false) as empty_search_path,
  p.proargnames as argument_names,p.pronargdefaults as default_argument_count,
  case when p.oid is not null then pg_get_function_result(p.oid) end as result_type,
  case when p.oid is not null then has_function_privilege('anon',p.oid,'EXECUTE') end as anon_execute,
  case when p.oid is not null then has_function_privilege('authenticated',p.oid,'EXECUTE') end as authenticated_execute,
  case when p.oid is not null then has_function_privilege('service_role',p.oid,'EXECUTE') end as service_execute
from expected e left join pg_proc p on p.oid=to_regprocedure(e.signature)
order by e.scope,e.signature;

-- 3. No newly defined internal helper should be directly executable by clients.
select p.proname,p.prosecdef as security_definer,
  coalesce('search_path=""'=any(p.proconfig),false) as empty_search_path,
  has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
  has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute,
  pg_get_userbyid(p.proowner) as owner_role
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='private' and p.proname in (
 'initialize_notification_preferences','initialize_location_preferences','validate_location','haversine_m','clear_location_after_address_change',
 'revoke_terminal_location','revoke_unavailable_location','emit_notification','notify_application_event','notify_delivery_event',
 'notification_is_current','push_target_is_valid','require_push_worker','vehicle_equipment_text','guard_courier_vehicle_transport',
 'guard_courier_equipment_compatibility','invalidate_equipment_after_transport_change','project_courier_equipment'
) order by p.proname;

-- 4. Trigger bindings. Includes the ORIGINAL auth.users trigger, unchanged.
with expected(schema_name,table_name,trigger_name) as (values
 ('auth','users','on_auth_user_created'),('public','profiles','urkuflash_notification_preferences'),
 ('public','courier_profiles','urkuflash_location_preferences'),('public','restaurant_profiles','restaurant_location_address_changed'),
 ('public','courier_profiles','courier_location_unavailable'),('public','delivery_requests','delivery_location_terminal'),
 ('public','delivery_applications','application_notifications'),('public','delivery_status_history','delivery_notifications'),
 ('public','courier_vehicle_details','courier_vehicle_transport_guard'),
 ('public','courier_equipment','courier_equipment_compatibility_guard'),('public','courier_profiles','courier_equipment_transport_changed')
)
select e.*,t.oid is not null as exists,t.tgenabled as enabled_mode,
  pn.nspname as function_schema,p.proname as function_name,
  (t.tgtype::integer&1)<>0 as per_row,(t.tgtype::integer&2)=0 as fires_after,
  (t.tgtype::integer&4)<>0 as on_insert,(t.tgtype::integer&16)<>0 as on_update
from expected e left join pg_namespace n on n.nspname=e.schema_name
left join pg_class c on c.relnamespace=n.oid and c.relname=e.table_name
left join pg_trigger t on t.tgrelid=c.oid and t.tgname=e.trigger_name and not t.tgisinternal
left join pg_proc p on p.oid=t.tgfoid left join pg_namespace pn on pn.oid=p.pronamespace
order by e.schema_name,e.table_name,e.trigger_name;

-- 5. Constraint/index metadata only: no values from any user's rows.
select n.nspname as schema_name,c.relname as table_name,k.conname as constraint_name,
  k.contype as type,k.convalidated as validated,pg_get_constraintdef(k.oid,true) as definition
from pg_constraint k join pg_class c on c.oid=k.conrelid join pg_namespace n on n.oid=c.relnamespace
where (n.nspname='public' and c.relname in ('restaurant_profiles','delivery_requests','delivery_private_details',
 'courier_location_preferences','courier_locations','notification_preferences','notifications','push_devices','courier_vehicle_details','courier_equipment'))
 or (n.nspname='private' and c.relname in ('push_outbox','push_configuration'))
order by n.nspname,c.relname,k.conname;
select indexname,tablename,indexdef from pg_indexes where schemaname='public'
 and indexname in ('one_active_delivery_per_courier','one_accepted_application_per_delivery') order by indexname;
select schemaname,tablename,policyname,roles,cmd from pg_policies
where (schemaname='public' and tablename in ('courier_location_preferences','courier_locations','notification_preferences',
 'notifications','push_devices','courier_vehicle_details','courier_equipment')) or schemaname='private'
order by schemaname,tablename,policyname;

-- 6. New column types/nullability, without values/default expressions.
select table_schema,table_name,column_name,data_type,is_nullable from information_schema.columns
where table_schema='public' and ((table_name='restaurant_profiles' and column_name in ('latitude','longitude','location_accuracy_m','location_updated_at'))
 or (table_name='delivery_requests' and column_name like 'pickup_%' and column_name<>'pickup_address' and column_name<>'pickup_at')
 or (table_name='delivery_private_details' and column_name in ('delivery_latitude','delivery_longitude','delivery_accuracy_m','delivery_location_updated_at','delivery_captured_at')))
order by table_name,column_name;
select t.typname,e.enumlabel,e.enumsortorder from pg_type t join pg_namespace n on n.oid=t.typnamespace
join pg_enum e on e.enumtypid=t.oid where n.nspname='public' and t.typname='courier_equipment_type' order by e.enumsortorder;

-- 7. Publication metadata: courier positions/private details are not published.
select pubname,puballtables from pg_publication where pubname='supabase_realtime';
select pubname,schemaname,tablename from pg_publication_tables where pubname='supabase_realtime'
 and tablename in ('notifications','courier_locations','delivery_private_details','courier_vehicle_details','courier_equipment','push_devices')
order by schemaname,tablename;

-- 8. These aggregate-only checks require successful 003 AND 004.
-- If a prior section shows missing objects, stop and report; never seed or repair.
select (select count(*) from auth.users) as auth_users,
 (select count(*) from public.profiles) as profiles,
 (select count(*) from public.restaurant_profiles) as restaurants,
 (select count(*) from public.courier_profiles) as couriers,
 (select count(*) from public.delivery_requests) as requests,
 (select count(*) from public.delivery_private_details) as recipient_records,
 (select count(*) from public.delivery_applications) as applications,
 (select count(*) from public.delivery_status_history) as history_events,
 (select count(*) from public.notifications) as notifications,
 (select count(*) from public.courier_locations) as last_location_rows,
 (select count(*) from public.courier_vehicle_details) as vehicle_declarations,
 (select count(*) from public.courier_equipment) as equipment_rows,
 (select count(*) from public.push_devices) as push_devices,
 (select count(*) from private.push_outbox) as outbox_rows;
select
 (select count(*) from public.profiles p left join public.notification_preferences n on n.user_id=p.id where n.user_id is null) as missing_notification_preferences,
 (select count(*) from public.courier_profiles c left join public.courier_location_preferences p on p.courier_id=c.user_id where p.courier_id is null) as missing_location_preferences,
 (select count(*) from public.courier_vehicle_details v join public.courier_profiles c on c.user_id=v.courier_id where v.is_active and (v.transport_snapshot<>c.transport or c.transport='WALK')) as incompatible_active_vehicles,
 (select count(*) from public.courier_equipment e join public.courier_profiles c on c.user_id=e.courier_id where e.is_active and e.type='CAR_TRUNK' and c.transport<>'CAR') as incompatible_active_trunks,
 (select count(*) from public.courier_equipment n where n.is_active and n.type='NONE' and exists(select 1 from public.courier_equipment e where e.courier_id=n.courier_id and e.is_active and e.type<>'NONE')) as none_conflicts,
 (select count(*) from public.courier_locations l join public.delivery_requests d on d.id=l.request_id where d.status in ('DELIVERED','CANCELLED')) as terminal_tracking_rows;
select count(*) as configuration_rows,coalesce(bool_or(enabled),false) as push_enabled from private.push_configuration;
select
 position('''schema_version'',4' in regexp_replace(p.prosrc,'[[:space:]]','','g'))>0 as capability_schema4_definition,
 position('''equipment'',true' in regexp_replace(p.prosrc,'[[:space:]]','','g'))>0 as capability_equipment_definition
from pg_proc p where p.oid=to_regprocedure('public.get_app_capabilities()');
commit;
