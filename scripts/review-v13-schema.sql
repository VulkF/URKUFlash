-- OPTIONAL READ-ONLY PREFLIGHT for the Dashboard SQL Editor.
-- No user IDs/emails/phones/coordinates/plates/tokens or row contents are read.
-- Reading this file does not authorize deployment. Not executed remotely.
begin transaction isolation level repeatable read read only;
select current_setting('transaction_read_only') as read_only,
  transaction_timestamp() at time zone 'UTC' as checked_at_utc;
with expected(schema_name,table_name) as (values
  ('public','profiles'),('public','restaurant_profiles'),('public','courier_profiles'),
  ('public','delivery_requests'),('public','delivery_private_details'),
  ('public','delivery_applications'),('public','delivery_status_history'),
  ('public','notifications'),('public','courier_locations'),
  ('public','courier_vehicle_details'),('public','courier_equipment')
)
select e.schema_name,e.table_name,c.oid is not null as exists,c.relrowsecurity as rls_enabled
from expected e
left join pg_namespace n on n.nspname=e.schema_name
left join pg_class c on c.relnamespace=n.oid and c.relname=e.table_name and c.relkind in ('r','p')
order by e.schema_name,e.table_name;
select
  (select count(*) from public.profiles) as existing_profiles,
  (select count(*) from public.delivery_requests) as existing_requests,
  (select count(*) from public.delivery_applications) as existing_applications,
  (select count(*) from public.delivery_status_history) as existing_history_events;
commit;
