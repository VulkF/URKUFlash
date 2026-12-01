-- Independent black-box privacy/regression audit on local PostgreSQL.
-- auth.users rows below are isolated SQL fixtures, NOT real Auth registrations.
-- No external service, production mutation, device, email or vehicle is tested.
begin;
create function pg_temp.assert_true(p_value boolean,p_message text) returns void language plpgsql as $$ begin
  if p_value is distinct from true then raise exception 'AUDIT ASSERTION FAILED: %',p_message; end if;
end $$;
create function pg_temp.expect_error(p_command text,p_sqlstate text) returns void language plpgsql as $$ begin
  begin execute p_command; exception when others then
    if sqlstate=p_sqlstate then return; end if;
    raise exception 'Audit expected %, got %: %',p_sqlstate,sqlstate,sqlerrm;
  end;
  raise exception 'Audit expected %, command unexpectedly succeeded',p_sqlstate;
end $$;

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('61000000-0000-4000-8000-000000000001','equipment-owner-a@test.invalid',now(),'{"role":"RESTAURANT","full_name":"Responsable Audit Uno","phone":"0996100001","business_name":"Local Audit Uno","address":"Recogida audit uno"}'),
('61000000-0000-4000-8000-000000000002','equipment-owner-b@test.invalid',now(),'{"role":"RESTAURANT","full_name":"Responsable Audit Dos","phone":"0996100002","business_name":"Local Audit Dos","address":"Recogida audit dos"}'),
('62000000-0000-4000-8000-000000000001','equipment-courier-a@test.invalid',now(),'{"role":"COURIER","full_name":"Courier Audit Uno","phone":"0996200001","transport":"CAR","sector":"Yachay","plate":"FORGED-METADATA","vehicle":{"plate":"FORGED-METADATA"}}'),
('62000000-0000-4000-8000-000000000002','equipment-courier-b@test.invalid',now(),'{"role":"COURIER","full_name":"Courier Audit Dos","phone":"0996200002","transport":"MOTORCYCLE","sector":"Yachay"}'),
('62000000-0000-4000-8000-000000000003','equipment-unconfirmed@test.invalid',null,'{"role":"COURIER","full_name":"Courier Audit Pendiente","phone":"0996200003","transport":"CAR","sector":"Yachay","email_confirmed":true,"is_admin":true}');
update public.restaurant_profiles set approval_status='APPROVED' where user_id in ('61000000-0000-4000-8000-000000000001','61000000-0000-4000-8000-000000000002');

set local role authenticated;
select set_config('request.jwt.claim.sub','62000000-0000-4000-8000-000000000001',true);
select pg_temp.assert_true(public.get_my_vehicle_equipment(auth.uid())->>'vehicle' is null,'Untrusted signup metadata does not create a vehicle or plate');
select pg_temp.assert_true(jsonb_array_length(public.get_my_vehicle_equipment(auth.uid())->'equipment')=0,'A legacy profile has no invented equipment declaration');
select public.save_my_vehicle_equipment(auth.uid(),'CAR',
  '{"brand":"Toyota","model":"Yaris","color":"Rojo","plate":"AAA-1234","reference_notes":"AUDIT_PRIVATE_VEHICLE_NOTE"}',
  '[{"type":"THERMAL_BACKPACK","capacity_liters":24.50,"notes":"AUDIT_PRIVATE_EQUIPMENT_NOTE"},{"type":"CAR_TRUNK","capacity_liters":300}]');
select pg_temp.assert_true(public.get_my_vehicle_equipment(auth.uid())#>>'{vehicle,plate}'='AAA-1234','Courier reads own complete plate');
select pg_temp.assert_true(public.get_my_vehicle_equipment(auth.uid())->>'declared_only'='true','Identification is a self-declaration, not administrative verification');
select pg_temp.assert_true(position('AAA-1234' in public.get_operational_profile(auth.uid())::text)=0,'Even self V1 general projection was not expanded with a plate');
select public.set_availability(true);
select set_config('request.jwt.claim.sub','62000000-0000-4000-8000-000000000002',true);
select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE',
  '{"brand":"Honda","model":"Wave","color":"Azul","plate":"BBB-123A","reference_notes":"AUDIT_OTHER_PRIVATE_NOTE"}',
  '[{"type":"STANDARD_BACKPACK"}]');
select public.set_availability(true);
select pg_temp.assert_true((select count(*)=0 from public.courier_vehicle_details where courier_id='62000000-0000-4000-8000-000000000001'),'RLS hides another courier vehicle, including its plate');
select pg_temp.assert_true((select count(*)=0 from public.courier_equipment where courier_id='62000000-0000-4000-8000-000000000001'),'RLS hides another courier raw equipment rows');
select pg_temp.expect_error($cmd$select public.get_my_vehicle_equipment('62000000-0000-4000-8000-000000000001')$cmd$,'42501');

-- Create historical, cancellation, current and pending relationships first.
-- Later the exact same restaurant/courier pair has one active request, one
-- delivered request, one cancelled request and one OPEN candidacy together.
select set_config('request.jwt.claim.sub','61000000-0000-4000-8000-000000000001',true);
select set_config('equipment_audit.delivered',public.create_delivery_request('Audit terminada','Recogida audit uno','Yachay','AUDIT_PRIVATE_DESTINATION','','',200)::text,true);
select set_config('equipment_audit.cancelled',public.create_delivery_request('Audit cancelada','Recogida audit uno','Yachay','AUDIT_PRIVATE_DESTINATION','','',200)::text,true);
select set_config('equipment_audit.active',public.create_delivery_request('Audit activa','Recogida audit uno','Yachay','AUDIT_PRIVATE_DESTINATION','','',200)::text,true);
select set_config('equipment_audit.open',public.create_delivery_request('Audit candidatura','Recogida audit uno','Yachay','AUDIT_PRIVATE_DESTINATION','','',200)::text,true);
select set_config('request.jwt.claim.sub','61000000-0000-4000-8000-000000000002',true);
select set_config('equipment_audit.other_owner_open',public.create_delivery_request('Audit otro local','Recogida audit dos','Yachay','AUDIT_OTHER_PRIVATE_DESTINATION','','',200)::text,true);
select set_config('request.jwt.claim.sub','62000000-0000-4000-8000-000000000001',true);
select set_config('equipment_audit.app_delivered',public.apply_to_delivery(current_setting('equipment_audit.delivered')::uuid)::text,true);
select set_config('equipment_audit.app_cancelled',public.apply_to_delivery(current_setting('equipment_audit.cancelled')::uuid)::text,true);
select set_config('equipment_audit.app_active',public.apply_to_delivery(current_setting('equipment_audit.active')::uuid)::text,true);
select set_config('equipment_audit.app_open',public.apply_to_delivery(current_setting('equipment_audit.open')::uuid)::text,true);
select public.apply_to_delivery(current_setting('equipment_audit.other_owner_open')::uuid);
select set_config('request.jwt.claim.sub','62000000-0000-4000-8000-000000000002',true);
select set_config('equipment_audit.app_rejected',public.apply_to_delivery(current_setting('equipment_audit.active')::uuid)::text,true);

select set_config('request.jwt.claim.sub','61000000-0000-4000-8000-000000000001',true);
select set_config('equipment_audit.open_dto',public.get_delivery_courier_equipment(auth.uid(),current_setting('equipment_audit.open')::uuid,'62000000-0000-4000-8000-000000000001')::text,true);
select pg_temp.assert_true(current_setting('equipment_audit.open_dto')::jsonb#>>'{vehicle,brand}'='Toyota','Owner sees useful vehicle summary for an actual applicant');
select pg_temp.assert_true(current_setting('equipment_audit.open_dto')::jsonb#>>'{vehicle,plate}' is null,'OPEN applicant never exposes full plate');
select pg_temp.assert_true(position('AUDIT_PRIVATE_' in current_setting('equipment_audit.open_dto'))=0,'OPEN summary excludes vehicle and equipment free-text private notes');
select pg_temp.assert_true(not (current_setting('equipment_audit.open_dto')::jsonb ?| array['phone','email','delivery_address','latitude','longitude']),'Equipment DTO does not add contacts, recipient address or coordinates');
select pg_temp.assert_true((select count(*)=0 from public.courier_vehicle_details),'Restaurant cannot enumerate raw vehicle table through RLS');
select pg_temp.expect_error($cmd$select public.get_delivery_courier_equipment('61000000-0000-4000-8000-000000000002',current_setting('equipment_audit.open')::uuid,'62000000-0000-4000-8000-000000000001')$cmd$,'42501');

select public.select_courier(current_setting('equipment_audit.app_delivered')::uuid);
select pg_temp.assert_true(public.get_delivery_courier_equipment(auth.uid(),current_setting('equipment_audit.delivered')::uuid,'62000000-0000-4000-8000-000000000001')#>>'{vehicle,plate}'='AAA-1234','Owner of this exact active assignment receives its selected plate');
select set_config('request.jwt.claim.sub','62000000-0000-4000-8000-000000000001',true);
select public.advance_delivery(current_setting('equipment_audit.delivered')::uuid,'PICKED_UP');
select public.advance_delivery(current_setting('equipment_audit.delivered')::uuid,'IN_TRANSIT');
select public.advance_delivery(current_setting('equipment_audit.delivered')::uuid,'DELIVERED');
select set_config('request.jwt.claim.sub','61000000-0000-4000-8000-000000000001',true);
select public.select_courier(current_setting('equipment_audit.app_cancelled')::uuid);
select public.cancel_delivery(current_setting('equipment_audit.cancelled')::uuid);
select public.select_courier(current_setting('equipment_audit.app_active')::uuid);
select pg_temp.assert_true(public.get_delivery_courier_equipment(auth.uid(),current_setting('equipment_audit.active')::uuid,'62000000-0000-4000-8000-000000000001')#>>'{vehicle,plate}'='AAA-1234','Current active exact context still permits the complete plate');
select pg_temp.assert_true(public.get_delivery_courier_equipment(auth.uid(),current_setting('equipment_audit.delivered')::uuid,'62000000-0000-4000-8000-000000000001')#>>'{vehicle,plate}' is null,'Historical delivered context cannot borrow permission from another active request with same users');
select pg_temp.assert_true(public.get_delivery_courier_equipment(auth.uid(),current_setting('equipment_audit.cancelled')::uuid,'62000000-0000-4000-8000-000000000001')#>>'{vehicle,plate}' is null,'Cancelled context cannot borrow permission from another active request with same users');
select set_config('equipment_audit.open_dto',public.get_delivery_courier_equipment(auth.uid(),current_setting('equipment_audit.open')::uuid,'62000000-0000-4000-8000-000000000001')::text,true);
select pg_temp.assert_true(current_setting('equipment_audit.open_dto')::jsonb#>>'{vehicle,plate}' is null,'OPEN context cannot borrow permission from another active request with same users');
select pg_temp.assert_true(position('AUDIT_PRIVATE_' in current_setting('equipment_audit.open_dto'))=0,'Notes remain private in OPEN even when pair has another active assignment');
select pg_temp.assert_true(public.get_delivery_courier_equipment(auth.uid(),current_setting('equipment_audit.active')::uuid,'62000000-0000-4000-8000-000000000002')#>>'{vehicle,plate}' is null,'Rejected applicant does not gain selected applicant plate permission');
select pg_temp.assert_true(position('AAA-1234' in public.get_operational_profile('62000000-0000-4000-8000-000000000001')::text)=0,'General V1 projection stays plate-free even while the pair has active contact permission');
select pg_temp.assert_true((select count(*)=0 from public.delivery_private_details where request_id in (current_setting('equipment_audit.delivered')::uuid,current_setting('equipment_audit.cancelled')::uuid)),'Equipment projection does not regress terminal recipient privacy');

select set_config('request.jwt.claim.sub','61000000-0000-4000-8000-000000000002',true);
select pg_temp.assert_true(public.get_delivery_courier_equipment(auth.uid(),current_setting('equipment_audit.other_owner_open')::uuid,'62000000-0000-4000-8000-000000000001')#>>'{vehicle,plate}' is null,'Different restaurant with a genuine candidacy still cannot read active plate from another owner');
select pg_temp.expect_error($cmd$select public.get_delivery_courier_equipment(auth.uid(),current_setting('equipment_audit.active')::uuid,'62000000-0000-4000-8000-000000000001')$cmd$,'42501');
select set_config('request.jwt.claim.sub','62000000-0000-4000-8000-000000000002',true);
select pg_temp.expect_error($cmd$select public.get_delivery_courier_equipment(auth.uid(),current_setting('equipment_audit.active')::uuid,'62000000-0000-4000-8000-000000000001')$cmd$,'42501');
select set_config('request.jwt.claim.sub','62000000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"role":"service_role","is_admin":true,"email_confirmed":true}',true);
select pg_temp.expect_error('select public.get_my_vehicle_equipment(auth.uid())','42501');
select set_config('request.jwt.claims','{}',true);
reset role;
set local role anon;
select pg_temp.expect_error($cmd$select public.get_my_vehicle_equipment('62000000-0000-4000-8000-000000000001')$cmd$,'42501');
select pg_temp.expect_error('select plate from public.courier_vehicle_details','42501');
reset role;
set local role authenticated;

-- V1 transport edits must remain valid, archive new incompatible data, and
-- neither alter manual assignment nor invent NONE after invalidating a trunk.
select set_config('request.jwt.claim.sub','62000000-0000-4000-8000-000000000001',true);
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment('62000000-0000-4000-8000-000000000002','CAR',null,'[]')$cmd$,'42501');
select public.update_my_profile('Courier Audit Uno','0996200001',null,null,null,null,'WALK','Yachay');
select pg_temp.assert_true(public.get_my_vehicle_equipment(auth.uid())->>'vehicle' is null,'Legacy V1 transport switch to WALK does not expose previous vehicle');
select pg_temp.assert_true((select count(*)=1 from public.courier_vehicle_details where courier_id=auth.uid() and not is_active),'Previous vehicle archived without deleting the owner data');
select pg_temp.assert_true(not exists(select 1 from jsonb_array_elements(public.get_my_vehicle_equipment(auth.uid())->'equipment') e where e->>'type' in ('CAR_TRUNK','NONE')),'Incompatible trunk is inactive and NONE was not invented');
select pg_temp.assert_true(exists(select 1 from jsonb_array_elements(public.get_my_vehicle_equipment(auth.uid())->'equipment') e where e->>'type'='THERMAL_BACKPACK' and (e->>'capacity_liters')::numeric=24.50),'Portable equipment and its individual capacity survive V1 transport change');
select pg_temp.assert_true((select availability='AVAILABLE' from public.courier_profiles where user_id=auth.uid()),'Equipment changes do not implicitly toggle availability');
select pg_temp.assert_true((select status='ASSIGNED' and assigned_courier_id=auth.uid() from public.delivery_requests where id=current_setting('equipment_audit.active')::uuid),'Vehicle editing does not replace or automatically change restaurant selection');
select public.update_my_profile('Courier Audit Uno','0996200001',null,null,null,null,'CAR','Yachay');
select public.save_my_vehicle_equipment(auth.uid(),'CAR','{"brand":"Kia","model":"Rio","color":"Blanco","plate":"CCC-4567"}','[{"type":"STANDARD_BACKPACK"}]');
select public.update_my_profile('Courier Audit Uno','0996200001',null,null,null,null,'MOTORCYCLE','Yachay');
select pg_temp.assert_true(public.get_my_vehicle_equipment(auth.uid())->>'vehicle' is null,'CAR to MOTORCYCLE also invalidates previous identification despite similar required fields');
select pg_temp.assert_true((select count(*)=1 from public.courier_vehicle_details where courier_id=auth.uid() and not is_active),'Identification invalidation remains non-destructive after a second edit');
select pg_temp.assert_true(public.get_my_vehicle_equipment(auth.uid())->'equipment' @> '[{"type":"STANDARD_BACKPACK"}]','Portable equipment survives motorized transport change');
select set_config('request.jwt.claim.sub','61000000-0000-4000-8000-000000000001',true);
select pg_temp.assert_true((select status='OPEN' and assigned_courier_id is null from public.delivery_requests where id=current_setting('equipment_audit.open')::uuid),'A pending application is never assigned automatically after equipment updates');
select pg_temp.expect_error($cmd$select public.select_courier(current_setting('equipment_audit.app_open')::uuid)$cmd$,'23514');
select set_config('request.jwt.claim.sub','62000000-0000-4000-8000-000000000001',true);
select public.advance_delivery(current_setting('equipment_audit.active')::uuid,'PICKED_UP');
select public.advance_delivery(current_setting('equipment_audit.active')::uuid,'IN_TRANSIT');
select public.advance_delivery(current_setting('equipment_audit.active')::uuid,'DELIVERED');
select pg_temp.assert_true((select status='DELIVERED' from public.delivery_requests where id=current_setting('equipment_audit.active')::uuid),'Legacy delivery flow still completes after new operational profile edits');
select pg_temp.assert_true((select bool_and(position('AAA-1234' in body||title)=0 and position('BBB-123A' in body||title)=0 and position('AUDIT_PRIVATE_' in body||title)=0) from public.notifications),'Canonical notifications never include plates, vehicle notes or recipient details');
reset role;
select pg_temp.assert_true((select count(*)=5 from public.profiles),'Audit does not delete accounts while editing operational data');
select 'Independent equipment privacy audit passed; local SQL fixtures only.' as result;
rollback;
