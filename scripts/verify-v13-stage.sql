-- Local runner invokes psql with --set=stage=002, 003 or 004.
-- READ ONLY; no operational RPC, SET ROLE, fixtures, credentials or row output.
-- psql conditionals keep 002 free of references to tables not created yet.
begin transaction isolation level repeatable read read only;
set local timezone='UTC';
select :'stage'='002' as verify_legacy_only \gset
\if :verify_legacy_only
with base_tables(name) as (values ('profiles'),('restaurant_profiles'),('courier_profiles'),('delivery_requests'),
 ('delivery_private_details'),('delivery_applications'),('delivery_status_history')),
base_relations as (
 select e.name,c.oid,c.relrowsecurity,
   coalesce(has_table_privilege('authenticated',c.oid,'SELECT'),false) as client_select,
   coalesce(has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'),false) as anon_access,
   coalesce(has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE,TRUNCATE'),false) as client_write
 from base_tables e left join pg_namespace n on n.nspname='public'
 left join pg_class c on c.relnamespace=n.oid and c.relname=e.name and c.relkind in ('r','p')
), legacy_signatures(signature) as (values
 ('public.create_delivery_request(text,text,text,text,text,text,integer,timestamptz)'),('public.apply_to_delivery(uuid)'),
 ('public.withdraw_application(uuid)'),('public.select_courier(uuid)'),('public.cancel_delivery(uuid)'),
 ('public.advance_delivery(uuid,public.delivery_status)'),('public.set_availability(boolean)'),
 ('public.update_my_profile(text,text,text,text,text,text,public.transport_type,text)'),('public.get_operational_profile(uuid)')
), legacy_rpc as (
 select p.oid,p.prosecdef,coalesce('search_path=""'=any(p.proconfig),false) as safe_path,
   coalesce(has_function_privilege('anon',p.oid,'EXECUTE'),false) as anon_execute,
   coalesce(has_function_privilege('authenticated',p.oid,'EXECUTE'),false) as client_execute
 from legacy_signatures s left join pg_proc p on p.oid=to_regprocedure(s.signature)
), new_relations(schema_name,name) as (values
 ('public','courier_location_preferences'),('public','courier_locations'),('public','notification_preferences'),
 ('public','notifications'),('public','push_devices'),('private','push_outbox'),('private','push_configuration'),
 ('public','courier_vehicle_details'),('public','courier_equipment')
), new_columns(table_name,name) as (values
 ('restaurant_profiles','latitude'),('restaurant_profiles','longitude'),('restaurant_profiles','location_accuracy_m'),('restaurant_profiles','location_updated_at'),
 ('delivery_requests','pickup_latitude'),('delivery_requests','pickup_longitude'),('delivery_requests','pickup_accuracy_m'),
 ('delivery_requests','pickup_location_updated_at'),('delivery_requests','pickup_captured_at'),
 ('delivery_private_details','delivery_latitude'),('delivery_private_details','delivery_longitude'),
 ('delivery_private_details','delivery_accuracy_m'),('delivery_private_details','delivery_location_updated_at'),('delivery_private_details','delivery_captured_at')
), new_functions(schema_name,name) as (values
 ('public','set_restaurant_location'),('public','create_delivery_request_v13'),('public','set_courier_location_preferences'),
 ('public','publish_courier_location'),('public','clear_my_courier_location'),('public','get_delivery_tracking'),
 ('public','get_applicant_distances'),('public','mark_notifications_read'),('public','update_notification_preferences'),
 ('public','register_push_device'),('public','unregister_push_device'),('public','get_app_capabilities'),
 ('public','claim_push_batch'),('public','revalidate_push_target'),('public','complete_push_attempt'),
 ('public','get_my_vehicle_equipment'),('public','save_my_vehicle_equipment'),('public','get_delivery_courier_equipment'),
 ('private','initialize_notification_preferences'),('private','initialize_location_preferences'),('private','validate_location'),
 ('private','haversine_m'),('private','clear_location_after_address_change'),('private','revoke_terminal_location'),
 ('private','revoke_unavailable_location'),('private','emit_notification'),('private','notify_application_event'),
 ('private','notify_delivery_event'),('private','notification_is_current'),('private','push_target_is_valid'),('private','require_push_worker'),
 ('private','vehicle_equipment_text'),('private','guard_courier_vehicle_transport'),('private','guard_courier_equipment_compatibility'),
 ('private','invalidate_equipment_after_transport_change'),('private','project_courier_equipment')
), checks as (
 select 'stage_valid' as name,:'stage'='002' as passed
 union all select 'read_only',current_setting('transaction_read_only')='on'
 union all select 'roles_exist',(select count(*)=3 from pg_roles where rolname in ('anon','authenticated','service_role'))
 union all select 'v1_relations_rls_and_grants',bool_and(oid is not null and coalesce(relrowsecurity,false) and client_select and not anon_access and not client_write) from base_relations
 union all select 'v1_rpc_contract',bool_and(oid is not null and coalesce(prosecdef,false) and safe_path and client_execute and not anon_execute) from legacy_rpc
 union all select 'auth_api_columns',to_regprocedure('auth.uid()') is not null and to_regprocedure('auth.jwt()') is not null
   and (select count(*)=3 from pg_attribute where attrelid=to_regclass('auth.sessions') and attname in ('id','user_id','not_after') and attnum>0 and not attisdropped)
   and (select count(*)=2 from pg_attribute where attrelid=to_regclass('auth.users') and attname in ('email_confirmed_at','banned_until') and attnum>0 and not attisdropped)
 union all select 'auth_trigger_original',exists(select 1 from pg_trigger t join pg_proc p on p.oid=t.tgfoid
   where t.tgrelid=to_regclass('auth.users') and t.tgname='on_auth_user_created' and not t.tgisinternal and t.tgenabled in ('O','A')
   and t.tgfoid=to_regprocedure('private.handle_new_user()') and p.prosecdef and 'search_path=""'=any(p.proconfig)
   and not has_function_privilege('anon',p.oid,'EXECUTE') and not has_function_privilege('authenticated',p.oid,'EXECUTE'))
 union all select 'private_lifecycle_v2',coalesce((select
   position('(d.restaurant_id=auth.uid()andd.statusin(' in regexp_replace(p.prosrc,'[[:space:]]','','g'))>0
   and position('(d.assigned_courier_id=auth.uid()andd.statusin(' in regexp_replace(p.prosrc,'[[:space:]]','','g'))>0
   and position('email_confirmed_at is not null' in p.prosrc)>0 and position('u.banned_until <= now()' in p.prosrc)>0
   and p.prosecdef and 'search_path=""'=any(p.proconfig)
   and not has_function_privilege('anon',p.oid,'EXECUTE') and has_function_privilege('authenticated',p.oid,'EXECUTE')
   from pg_proc p where p.oid=to_regprocedure('private.can_read_private_details(uuid)')),false)
 union all select 'private_details_policy',exists(select 1 from pg_policies where schemaname='public' and tablename='delivery_private_details' and cmd='SELECT' and qual like '%can_read_private_details%')
 union all select 'active_delivery_uniqueness',count(*)=2 and bool_and(i.indisunique and i.indisvalid and i.indisready and i.indpred is not null)
   from pg_index i join pg_class c on c.oid=i.indexrelid join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relname in ('one_active_delivery_per_courier','one_accepted_application_per_delivery')
 union all select 'no_v13_relations',not exists(select 1 from new_relations e join pg_namespace n on n.nspname=e.schema_name join pg_class c on c.relnamespace=n.oid and c.relname=e.name)
 union all select 'no_v13_columns',not exists(select 1 from new_columns e join pg_namespace n on n.nspname='public'
   join pg_class c on c.relnamespace=n.oid and c.relname=e.table_name join pg_attribute a on a.attrelid=c.oid and a.attname=e.name and a.attnum>0 and not a.attisdropped)
 union all select 'no_v13_functions',not exists(select 1 from new_functions e join pg_namespace n on n.nspname=e.schema_name join pg_proc p on p.pronamespace=n.oid and p.proname=e.name)
 union all select 'no_v13_equipment_enum',to_regtype('public.courier_equipment_type') is null
 union all select 'no_v13_triggers',not exists(select 1 from pg_trigger t where not t.tgisinternal and t.tgname in (
   'urkuflash_notification_preferences','urkuflash_location_preferences','restaurant_location_address_changed','courier_location_unavailable',
   'delivery_location_terminal','application_notifications','delivery_notifications','courier_vehicle_transport_guard','courier_equipment_compatibility_guard','courier_equipment_transport_changed'))
 union all select 'no_v13_constraints',not exists(select 1 from pg_constraint k join pg_namespace n on n.oid=k.connamespace
   where n.nspname in ('public','private') and k.conname in ('restaurant_location_pair','restaurant_location_accuracy','pickup_location_pair',
     'pickup_location_accuracy','delivery_location_pair','delivery_location_accuracy','vehicle_fields_match_transport','no_capacity_for_none'))
 union all select 'no_v13_indexes',not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname in ('public','private') and c.relname in ('courier_locations_expiry','courier_locations_request','notifications_user_date','notifications_unread','push_devices_user','push_outbox_pending'))
 union all select 'no_v13_policies',not exists(select 1 from pg_policy p where p.polname in ('courier_location_preferences_self','courier_locations_self',
   'notification_preferences_self','notifications_self','push_devices_self','courier_vehicle_details_self','courier_equipment_self'))
 union all select 'realtime_not_all_tables',not exists(select 1 from pg_publication where pubname='supabase_realtime' and puballtables)
)
select jsonb_build_object('read_only',current_setting('transaction_read_only'),'stage',:'stage',
 'ok',bool_and(coalesce(passed,false)),'checks',jsonb_object_agg(name,coalesce(passed,false))) as stage_verification from checks;
\else
with parameters as (select :'stage'::text as stage),
relations(schema_name,table_name,min_stage,client_select) as (values
 ('public','profiles','003',true),('public','restaurant_profiles','003',true),('public','courier_profiles','003',true),
 ('public','delivery_requests','003',true),('public','delivery_private_details','003',true),
 ('public','delivery_applications','003',true),('public','delivery_status_history','003',true),
 ('public','courier_location_preferences','003',true),('public','courier_locations','003',true),
 ('public','notification_preferences','003',true),('public','notifications','003',true),('public','push_devices','003',true),
 ('private','push_outbox','003',false),('private','push_configuration','003',false),
 ('public','courier_vehicle_details','004',true),('public','courier_equipment','004',true)
), relation_checks as (
 select r.*,c.oid,c.relrowsecurity,
   coalesce(has_table_privilege('authenticated',c.oid,'SELECT'),false) as authenticated_select,
   coalesce(has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'),false) as anon_access,
   coalesce(has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE,TRUNCATE'),false) as client_write
 from relations r cross join parameters s
 left join pg_namespace n on n.nspname=r.schema_name
 left join pg_class c on c.relnamespace=n.oid and c.relname=r.table_name and c.relkind in ('r','p')
 where r.min_stage<=s.stage
), signatures(signature,min_stage,scope) as (values
 ('public.create_delivery_request(text,text,text,text,text,text,integer,timestamptz)','003','MOBILE'),
 ('public.apply_to_delivery(uuid)','003','MOBILE'),('public.withdraw_application(uuid)','003','MOBILE'),
 ('public.select_courier(uuid)','003','MOBILE'),('public.cancel_delivery(uuid)','003','MOBILE'),
 ('public.advance_delivery(uuid,public.delivery_status)','003','MOBILE'),('public.set_availability(boolean)','003','MOBILE'),
 ('public.update_my_profile(text,text,text,text,text,text,public.transport_type,text)','003','MOBILE'),
 ('public.get_operational_profile(uuid)','003','MOBILE'),
 ('public.set_restaurant_location(uuid,double precision,double precision,double precision)','003','MOBILE'),
 ('public.create_delivery_request_v13(uuid,text,text,text,text,text,text,integer,timestamptz,double precision,double precision,double precision,double precision,double precision,double precision,timestamptz,timestamptz)','003','MOBILE'),
 ('public.set_courier_location_preferences(uuid,boolean,boolean)','003','MOBILE'),
 ('public.publish_courier_location(uuid,double precision,double precision,double precision,timestamptz,uuid)','003','MOBILE'),
 ('public.clear_my_courier_location(uuid)','003','MOBILE'),('public.get_delivery_tracking(uuid)','003','MOBILE'),
 ('public.get_applicant_distances(uuid)','003','MOBILE'),('public.mark_notifications_read(uuid,uuid[])','003','MOBILE'),
 ('public.update_notification_preferences(uuid,boolean,boolean)','003','MOBILE'),
 ('public.register_push_device(uuid,uuid,text)','003','MOBILE'),('public.unregister_push_device(uuid,uuid)','003','MOBILE'),
 ('public.get_app_capabilities()','003','MOBILE'),
 ('public.claim_push_batch(uuid,integer,integer)','003','WORKER'),('public.revalidate_push_target(uuid,uuid)','003','WORKER'),
 ('public.complete_push_attempt(uuid,uuid,text,text,text,timestamptz)','003','WORKER'),
 ('public.get_my_vehicle_equipment(uuid)','004','MOBILE'),
 ('public.save_my_vehicle_equipment(uuid,public.transport_type,jsonb,jsonb)','004','MOBILE'),
 ('public.get_delivery_courier_equipment(uuid,uuid,uuid)','004','MOBILE')
), rpc_checks as (
 select s.*,p.oid,p.prosecdef,coalesce('search_path=""'=any(p.proconfig),false) as safe_path,
   coalesce(has_function_privilege('anon',p.oid,'EXECUTE'),false) as anon_execute,
   coalesce(has_function_privilege('authenticated',p.oid,'EXECUTE'),false) as authenticated_execute,
   coalesce(has_function_privilege('service_role',p.oid,'EXECUTE'),false) as service_execute
 from signatures s cross join parameters a left join pg_proc p on p.oid=to_regprocedure(s.signature)
 where s.min_stage<=a.stage
), internal_helpers(name,min_stage) as (values
 ('initialize_notification_preferences','003'),('initialize_location_preferences','003'),('validate_location','003'),
 ('haversine_m','003'),('clear_location_after_address_change','003'),('revoke_terminal_location','003'),
 ('revoke_unavailable_location','003'),('emit_notification','003'),('notify_application_event','003'),
 ('notify_delivery_event','003'),('notification_is_current','003'),('push_target_is_valid','003'),('require_push_worker','003'),
 ('vehicle_equipment_text','004'),('guard_courier_vehicle_transport','004'),('guard_courier_equipment_compatibility','004'),
 ('invalidate_equipment_after_transport_change','004'),('project_courier_equipment','004')
), helper_checks as (
 select h.name,p.oid,coalesce('search_path=""'=any(p.proconfig),false) as safe_path,
   coalesce(has_function_privilege('anon',p.oid,'EXECUTE'),false) as anon_execute,
   coalesce(has_function_privilege('authenticated',p.oid,'EXECUTE'),false) as authenticated_execute
 from internal_helpers h cross join parameters s
 left join pg_namespace n on n.nspname='private' left join pg_proc p on p.pronamespace=n.oid and p.proname=h.name
 where h.min_stage<=s.stage
), triggers(schema_name,table_name,trigger_name,function_name,min_stage) as (values
 ('auth','users','on_auth_user_created','handle_new_user','003'),
 ('public','profiles','urkuflash_notification_preferences','initialize_notification_preferences','003'),
 ('public','courier_profiles','urkuflash_location_preferences','initialize_location_preferences','003'),
 ('public','restaurant_profiles','restaurant_location_address_changed','clear_location_after_address_change','003'),
 ('public','courier_profiles','courier_location_unavailable','revoke_unavailable_location','003'),
 ('public','delivery_requests','delivery_location_terminal','revoke_terminal_location','003'),
 ('public','delivery_applications','application_notifications','notify_application_event','003'),
 ('public','delivery_status_history','delivery_notifications','notify_delivery_event','003'),
 ('public','courier_vehicle_details','courier_vehicle_transport_guard','guard_courier_vehicle_transport','004'),
 ('public','courier_equipment','courier_equipment_compatibility_guard','guard_courier_equipment_compatibility','004'),
 ('public','courier_profiles','courier_equipment_transport_changed','invalidate_equipment_after_transport_change','004')
), trigger_checks as (
 select e.trigger_name,t.oid,t.tgenabled,p.proname=e.function_name and pn.nspname='private' as correct_binding
 from triggers e cross join parameters s
 left join pg_namespace n on n.nspname=e.schema_name
 left join pg_class c on c.relnamespace=n.oid and c.relname=e.table_name
 left join pg_trigger t on t.tgrelid=c.oid and t.tgname=e.trigger_name and not t.tgisinternal
 left join pg_proc p on p.oid=t.tgfoid left join pg_namespace pn on pn.oid=p.pronamespace
 where e.min_stage<=s.stage
), coordinate_columns(table_name,column_name,type_name) as (values
 ('restaurant_profiles','latitude','float8'),('restaurant_profiles','longitude','float8'),
 ('restaurant_profiles','location_accuracy_m','float8'),('restaurant_profiles','location_updated_at','timestamptz'),
 ('delivery_requests','pickup_latitude','float8'),('delivery_requests','pickup_longitude','float8'),
 ('delivery_requests','pickup_accuracy_m','float8'),('delivery_requests','pickup_location_updated_at','timestamptz'),('delivery_requests','pickup_captured_at','timestamptz'),
 ('delivery_private_details','delivery_latitude','float8'),('delivery_private_details','delivery_longitude','float8'),
 ('delivery_private_details','delivery_accuracy_m','float8'),('delivery_private_details','delivery_location_updated_at','timestamptz'),('delivery_private_details','delivery_captured_at','timestamptz')
), coordinate_checks as (
 select e.column_name,a.attnum is not null and not a.attnotnull and ty.typname=e.type_name as valid
 from coordinate_columns e left join pg_namespace n on n.nspname='public'
 left join pg_class c on c.relnamespace=n.oid and c.relname=e.table_name
 left join pg_attribute a on a.attrelid=c.oid and a.attname=e.column_name and a.attnum>0 and not a.attisdropped
 left join pg_type ty on ty.oid=a.atttypid
), policies(table_name,name,min_stage) as (values
 ('courier_location_preferences','courier_location_preferences_self','003'),('courier_locations','courier_locations_self','003'),
 ('notification_preferences','notification_preferences_self','003'),('notifications','notifications_self','003'),('push_devices','push_devices_self','003'),
 ('courier_vehicle_details','courier_vehicle_details_self','004'),('courier_equipment','courier_equipment_self','004')
), policy_checks as (
 select e.name,p.oid is not null and p.polcmd='r' and p.polpermissive
   and p.polroles=array[(select oid from pg_roles where rolname='authenticated')]
   and position('auth.uid()' in pg_get_expr(p.polqual,p.polrelid))>0
   and (select count(*)=1 from pg_policy a where a.polrelid=c.oid) as valid
 from policies e cross join parameters s left join pg_namespace n on n.nspname='public'
 left join pg_class c on c.relnamespace=n.oid and c.relname=e.table_name
 left join pg_policy p on p.polrelid=c.oid and p.polname=e.name where e.min_stage<=s.stage
), constraints(schema_name,table_name,name,min_stage) as (values
 ('public','restaurant_profiles','restaurant_location_pair','003'),('public','restaurant_profiles','restaurant_location_accuracy','003'),
 ('public','delivery_requests','pickup_location_pair','003'),('public','delivery_requests','pickup_location_accuracy','003'),
 ('public','delivery_private_details','delivery_location_pair','003'),('public','delivery_private_details','delivery_location_accuracy','003'),
 ('public','notifications','notifications_user_id_event_key_key','003'),('public','push_devices','push_devices_installation_id_key','003'),
 ('public','push_devices','push_devices_expo_push_token_key','003'),('private','push_outbox','push_outbox_notification_id_device_id_key','003'),
 ('public','courier_vehicle_details','vehicle_fields_match_transport','004'),('public','courier_equipment','no_capacity_for_none','004')
), constraint_checks as (
 select e.name,k.oid is not null and k.convalidated as valid
 from constraints e cross join parameters s left join pg_namespace n on n.nspname=e.schema_name
 left join pg_class c on c.relnamespace=n.oid and c.relname=e.table_name
 left join pg_constraint k on k.conrelid=c.oid and k.conname=e.name where e.min_stage<=s.stage
), capability as (
 select regexp_replace(p.prosrc,'[[:space:]]','','g') as body from pg_proc p where p.oid=to_regprocedure('public.get_app_capabilities()')
), checks as (
 select 'stage_valid' as name,(select stage in ('003','004') from parameters) as passed
 union all select 'read_only',current_setting('transaction_read_only')='on'
 union all select 'relations_exist',bool_and(oid is not null) from relation_checks
 union all select 'all_relations_rls',bool_and(coalesce(relrowsecurity,false)) from relation_checks
 union all select 'client_select_grants',bool_and(authenticated_select=client_select and not anon_access) from relation_checks
 union all select 'no_client_direct_dml',bool_and(not client_write) from relation_checks
 union all select 'rpc_signatures_and_security',bool_and(oid is not null and coalesce(prosecdef,false) and safe_path and not anon_execute) from rpc_checks
 union all select 'mobile_rpc_grants',bool_and(authenticated_execute) from rpc_checks where scope='MOBILE'
 union all select 'worker_rpc_service_only',bool_and(service_execute and not authenticated_execute) from rpc_checks where scope='WORKER'
 union all select 'internal_helpers_restricted',bool_and(oid is not null and safe_path and not anon_execute and not authenticated_execute) from helper_checks
 union all select 'trigger_bindings_enabled',bool_and(oid is not null and tgenabled in ('O','A') and coalesce(correct_binding,false)) from trigger_checks
 union all select 'gps_columns_nullable_and_typed',bool_and(coalesce(valid,false)) from coordinate_checks
 union all select 'new_self_select_policies_only',bool_and(coalesce(valid,false)) from policy_checks
 union all select 'constraints_and_deduplication',bool_and(coalesce(valid,false)) from constraint_checks
 union all select 'active_delivery_uniqueness',count(*)=2 and bool_and(i.indisunique and i.indisvalid and i.indisready and i.indpred is not null)
   from pg_index i join pg_class c on c.oid=i.indexrelid join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relname in ('one_active_delivery_per_courier','one_accepted_application_per_delivery')
 union all select 'private_details_policy_unchanged',exists(select 1 from pg_policies where schemaname='public' and tablename='delivery_private_details'
   and cmd='SELECT' and qual like '%can_read_private_details%')
 union all select 'private_lifecycle_v2',coalesce((select
   position('(d.restaurant_id=auth.uid()andd.statusin(' in regexp_replace(p.prosrc,'[[:space:]]','','g'))>0
   and position('(d.assigned_courier_id=auth.uid()andd.statusin(' in regexp_replace(p.prosrc,'[[:space:]]','','g'))>0
   and position('email_confirmed_at is not null' in p.prosrc)>0 and position('u.banned_until <= now()' in p.prosrc)>0
   from pg_proc p where p.oid=to_regprocedure('private.can_read_private_details(uuid)')),false)
 union all select 'preferences_backfilled',not exists(select 1 from public.profiles p left join public.notification_preferences n on n.user_id=p.id where n.user_id is null)
   and not exists(select 1 from public.courier_profiles c left join public.courier_location_preferences p on p.courier_id=c.user_id where p.courier_id is null)
 union all select 'no_terminal_tracking',not exists(select 1 from public.courier_locations l join public.delivery_requests d on d.id=l.request_id where d.status in ('DELIVERED','CANCELLED'))
 union all select 'push_off',(select count(*)=1 and bool_and(singleton and not enabled) from private.push_configuration)
 union all select 'capability_stage',(select coalesce(bool_and(
   position('''schema_version'','||case when s.stage='003' then '3' else '4' end in c.body)>0
   and position('''location'',true' in c.body)>0 and position('''notifications'',true' in c.body)>0
   and position('''push'',coalesce((selectenabledfromprivate.push_configurationwheresingleton),false)' in c.body)>0
   and case when s.stage='004' then position('''equipment'',true' in c.body)>0 else position('''equipment''' in c.body)=0 end),false)
   from capability c cross join parameters s)
 union all select 'stage004_objects',case when (select stage from parameters)='003' then
   to_regclass('public.courier_vehicle_details') is null and to_regclass('public.courier_equipment') is null
   and to_regtype('public.courier_equipment_type') is null
   and not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where
     (n.nspname='public' and p.proname in ('get_my_vehicle_equipment','save_my_vehicle_equipment','get_delivery_courier_equipment')) or
     (n.nspname='private' and p.proname in ('vehicle_equipment_text','guard_courier_vehicle_transport','guard_courier_equipment_compatibility','invalidate_equipment_after_transport_change','project_courier_equipment')))
   else (select count(*)=6 and array_agg(e.enumlabel::text order by e.enumsortorder)=array['THERMAL_BACKPACK','RIGID_THERMAL_BOX','STANDARD_BACKPACK','DELIVERY_BOX','CAR_TRUNK','NONE']
     from pg_type t join pg_namespace n on n.oid=t.typnamespace join pg_enum e on e.enumtypid=t.oid where n.nspname='public' and t.typname='courier_equipment_type') end
 union all select 'realtime_notifications_only',not exists(select 1 from pg_publication where pubname='supabase_realtime' and puballtables)
   and (not exists(select 1 from pg_publication where pubname='supabase_realtime') or exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='notifications'))
   and not exists(select 1 from pg_publication_tables where (schemaname='private') or (schemaname='public' and tablename in ('courier_locations','delivery_private_details','courier_vehicle_details','courier_equipment','push_devices')))
)
select jsonb_build_object('read_only',current_setting('transaction_read_only'),'stage',(select stage from parameters),
  'ok',bool_and(coalesce(passed,false)),'checks',jsonb_object_agg(name,coalesce(passed,false))) as stage_verification
from checks;
\endif
commit;
