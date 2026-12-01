-- Optional vehicle/equipment validation against isolated PostgreSQL fixtures.
-- These SQL users are not real Auth registrations or inspected vehicles.
begin;
create function pg_temp.assert_true(p_value boolean,p_message text) returns void language plpgsql as $$ begin
  if p_value is distinct from true then raise exception 'EQUIPMENT ASSERTION FAILED: %',p_message; end if;
end $$;
create function pg_temp.expect_error(p_command text,p_sqlstate text) returns void language plpgsql as $$ begin
  begin execute p_command; exception when others then
    if sqlstate=p_sqlstate then return; end if;
    raise exception 'Expected %, got %: %',p_sqlstate,sqlstate,sqlerrm;
  end;
  raise exception 'Expected %, operation unexpectedly succeeded',p_sqlstate;
end $$;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('63000000-0000-4000-8000-000000000001','vehicle-moto@test.invalid',now(),'{"role":"COURIER","full_name":"Moto Prueba","phone":"0996300001","transport":"MOTORCYCLE","sector":"Yachay"}'),
('63000000-0000-4000-8000-000000000002','vehicle-car@test.invalid',now(),'{"role":"COURIER","full_name":"Auto Prueba","phone":"0996300002","transport":"CAR","sector":"Yachay"}'),
('63000000-0000-4000-8000-000000000003','vehicle-bike@test.invalid',now(),'{"role":"COURIER","full_name":"Bici Prueba","phone":"0996300003","transport":"BICYCLE","sector":"Yachay"}'),
('63000000-0000-4000-8000-000000000004','vehicle-walk@test.invalid',now(),'{"role":"COURIER","full_name":"Caminante Prueba","phone":"0996300004","transport":"WALK","sector":"Yachay"}'),
('64000000-0000-4000-8000-000000000001','vehicle-restaurant@test.invalid',now(),'{"role":"RESTAURANT","full_name":"Responsable Prueba","phone":"0996400001","business_name":"Restaurante Prueba","address":"Recogida de prueba"}');
select pg_temp.assert_true((select count(*)=0 from public.courier_vehicle_details),'Legacy signup with all four modes needs no vehicle declaration');
select pg_temp.assert_true((select count(*)=0 from public.courier_equipment),'Legacy signup has no implicit NONE or equipment');
set local role authenticated;
select set_config('request.jwt.claim.sub','63000000-0000-4000-8000-000000000001',true);
select pg_temp.assert_true(public.get_app_capabilities()->>'schema_version'='4' and public.get_app_capabilities()->>'equipment'='true','Equipment is a separate capability on schema4');
select pg_temp.assert_true(public.get_my_vehicle_equipment(auth.uid())->>'vehicle' is null,'Older courier can open the section without completing it');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'CAR',null,'[]')$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE','{"brand":"Honda","model":"Wave","color":"Azul"}','[]')$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE','{"brand":"Honda","color":"Azul","plate":"ABC-123"}','[]')$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE','{"brand":"Honda","model":"Wave","plate":"ABC-123"}','[]')$cmd$,'23514');
select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE','{"brand":"Honda","model":"Wave","color":"Azul","plate":"abc-1234","reference_notes":"Referencia reservada"}',
  '[{"type":"THERMAL_BACKPACK","capacity_liters":40.50,"notes":"Observación reservada"},{"type":"DELIVERY_BOX"}]');
select pg_temp.assert_true(public.get_my_vehicle_equipment(auth.uid())#>>'{vehicle,plate}'='ABC-1234','Motor plate normalized to uppercase for own profile');
select pg_temp.assert_true(jsonb_array_length(public.get_my_vehicle_equipment(auth.uid())->'equipment')=2,'Courier can declare multiple distinct compatible types');
select pg_temp.assert_true(public.get_my_vehicle_equipment(auth.uid())->'equipment' @> '[{"type":"THERMAL_BACKPACK","capacity_liters":40.50}]','Capacity belongs to its equipment item');
select pg_temp.assert_true(public.get_my_vehicle_equipment(auth.uid())->'equipment' @> '[{"type":"DELIVERY_BOX","capacity_liters":null}]','Capacity is optional, not a shared aggregate');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE','{"brand":"Otra","model":"Otra","color":"Otro","plate":"ZZZ-999"}','[{"type":"UNKNOWN"}]')$cmd$,'23514');
select pg_temp.assert_true(public.get_my_vehicle_equipment(auth.uid())#>>'{vehicle,plate}'='ABC-1234','Invalid equipment does not partially replace the vehicle');
select pg_temp.assert_true(jsonb_array_length(public.get_my_vehicle_equipment(auth.uid())->'equipment')=2,'Invalid atomic save preserves prior equipment');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE',null,'[{"type":"NONE"},{"type":"THERMAL_BACKPACK"}]')$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE',null,'[{"type":"THERMAL_BACKPACK"},{"type":"THERMAL_BACKPACK"}]')$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE',null,'[{"type":"NONE","capacity_liters":1}]')$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE',null,'[{"type":"CAR_TRUNK"}]')$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE',null,'[{"type":"DELIVERY_BOX","capacity_liters":0}]')$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE',null,'[{"type":"DELIVERY_BOX","capacity_liters":-1}]')$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE',null,'[{"type":"DELIVERY_BOX","capacity_liters":10000.01}]')$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE',null,'[{"type":"DELIVERY_BOX","capacity_liters":1.234}]')$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE',null,'[{"type":"DELIVERY_BOX","capacity_liters":"NaN"}]')$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE',null,jsonb_build_array(jsonb_build_object('type','DELIVERY_BOX','capacity_liters','Infinity'::float8)))$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE',null,'[{"type":"DELIVERY_BOX","capacity_liters":"40"}]')$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE',null,'{}')$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE','[]','[]')$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE','{"brand":"Honda","model":"Wave","color":"Azul","plate":"ABC-123","is_admin":true}','[]')$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE',null,'[{"type":"DELIVERY_BOX","availability":"AVAILABLE"}]')$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE',jsonb_build_object('brand',repeat('A',81),'model','Wave','color','Azul','plate','ABC-123'),'[]')$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE','{"brand":"Honda","model":"Wave","color":"Azul","plate":"https://private"}','[]')$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'MOTORCYCLE',null,jsonb_build_array(jsonb_build_object('type','DELIVERY_BOX','notes',repeat('A',501))))$cmd$,'23514');
select pg_temp.expect_error($cmd$update public.courier_vehicle_details set plate='ATTACK-123' where courier_id=auth.uid()$cmd$,'42501');
select pg_temp.expect_error($cmd$insert into public.courier_equipment(courier_id,type) values(auth.uid(),'NONE')$cmd$,'42501');
reset role;
select pg_temp.assert_true((select not(raw_user_meta_data ? 'plate') and not(raw_user_meta_data ? 'vehicle') from auth.users where id='63000000-0000-4000-8000-000000000001'),'New profile RPC did not write plate or vehicle into Auth metadata');
set local role authenticated;
select set_config('request.jwt.claim.sub','63000000-0000-4000-8000-000000000002',true);
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'CAR','{"brand":"Kia","model":"Rio","color":"Blanco"}','[]')$cmd$,'23514');
select public.save_my_vehicle_equipment(auth.uid(),'CAR','{"brand":"Kia","model":"Rio","color":"Blanco","plate":"XYZ-456"}',
  '[{"type":"CAR_TRUNK","capacity_liters":300},{"type":"RIGID_THERMAL_BOX","capacity_liters":20}]');
select pg_temp.assert_true(public.get_my_vehicle_equipment(auth.uid())->'equipment' @> '[{"type":"CAR_TRUNK","capacity_liters":300}]','CAR can declare its trunk independently of portable equipment');
select public.update_my_profile('Auto Prueba','0996300002',null,null,null,null,'WALK','Yachay');
select pg_temp.assert_true(public.get_my_vehicle_equipment(auth.uid())->>'vehicle' is null,'Legacy WALK transport change hides previous motorized vehicle');
select pg_temp.assert_true((select count(*)=1 from public.courier_vehicle_details where courier_id=auth.uid() and not is_active),'Transport change preserves inactive vehicle row');
select pg_temp.assert_true((select count(*)=1 from public.courier_equipment where courier_id=auth.uid() and type='CAR_TRUNK' and not is_active),'Transport change preserves but invalidates incompatible trunk');
select pg_temp.assert_true(public.get_my_vehicle_equipment(auth.uid())->'equipment' @> '[{"type":"RIGID_THERMAL_BOX"}]','Portable gear remains compatible on foot');
select public.update_my_profile('Auto Prueba','0996300002',null,null,null,null,'CAR','Yachay');
select pg_temp.assert_true(public.get_my_vehicle_equipment(auth.uid())->>'vehicle' is null,'Returning to CAR does not reactivate an earlier vehicle');
select pg_temp.assert_true(not(public.get_my_vehicle_equipment(auth.uid())->'equipment' @> '[{"type":"CAR_TRUNK"}]'),'Returning to CAR does not implicitly reactivate an old trunk');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'WALK',null,'[]')$cmd$,'23514');
select set_config('request.jwt.claim.sub','63000000-0000-4000-8000-000000000003',true);
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'BICYCLE','{}','[]')$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'BICYCLE','{"color":"Verde","plate":"ABC-123"}','[]')$cmd$,'23514');
select public.save_my_vehicle_equipment(auth.uid(),'BICYCLE','{"color":"Verde"}','[{"type":"STANDARD_BACKPACK","capacity_liters":15.25}]');
select pg_temp.assert_true(public.get_my_vehicle_equipment(auth.uid())#>>'{vehicle,brand}' is null and public.get_my_vehicle_equipment(auth.uid())#>>'{vehicle,model}' is null,'Bicycle brand/model are optional');
select pg_temp.assert_true(public.get_my_vehicle_equipment(auth.uid())#>>'{vehicle,color}'='Verde' and public.get_my_vehicle_equipment(auth.uid())#>>'{vehicle,plate}' is null,'Bicycle records color without plate');
select set_config('request.jwt.claim.sub','63000000-0000-4000-8000-000000000004',true);
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'WALK','{"color":"Rojo"}','[]')$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'WALK',null,'[{"type":"CAR_TRUNK"}]')$cmd$,'23514');
select public.save_my_vehicle_equipment(auth.uid(),'WALK',null,'[{"type":"THERMAL_BACKPACK","capacity_liters":12},{"type":"RIGID_THERMAL_BOX"},{"type":"STANDARD_BACKPACK"},{"type":"DELIVERY_BOX"}]');
select pg_temp.assert_true(jsonb_array_length(public.get_my_vehicle_equipment(auth.uid())->'equipment')=4,'All four portable types are allowed on foot without invented physical limits');
select public.save_my_vehicle_equipment(auth.uid(),'WALK',null,'[{"type":"NONE"}]');
select pg_temp.assert_true(public.get_my_vehicle_equipment(auth.uid())->'equipment'='[{"type":"NONE","capacity_liters":null,"notes":null}]'::jsonb,'NONE is an explicit exclusive declaration without liters');
select public.save_my_vehicle_equipment(auth.uid(),'WALK',null,'[]');
select pg_temp.assert_true(jsonb_array_length(public.get_my_vehicle_equipment(auth.uid())->'equipment')=0,'Empty list remains distinct from explicit NONE');
select pg_temp.assert_true((select count(*)=5 from public.courier_equipment where courier_id=auth.uid() and not is_active),'Removing selections archives rows without deletion');
select set_config('request.jwt.claim.sub','64000000-0000-4000-8000-000000000001',true);
select pg_temp.expect_error('select public.get_my_vehicle_equipment(auth.uid())','42501');
select pg_temp.expect_error($cmd$select public.save_my_vehicle_equipment(auth.uid(),'CAR',null,'[]')$cmd$,'42501');
reset role;
update private.push_configuration set enabled=true where singleton;
set local role authenticated;
select pg_temp.assert_true(public.get_app_capabilities()->>'equipment'='true' and public.get_app_capabilities()->>'push'='true','Schema4 equipment capability preserves the independent server push flag');
reset role;
select pg_temp.assert_true((select count(*)=2 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('courier_vehicle_details','courier_equipment') and c.relrowsecurity),'RLS enabled on both new tables');
select pg_temp.assert_true(not has_function_privilege('anon','public.save_my_vehicle_equipment(uuid,public.transport_type,jsonb,jsonb)','EXECUTE'),'Anonymous client cannot save declarations');
select pg_temp.assert_true((select count(*)=0 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') and p.prosecdef and (p.proconfig is null or not('search_path=""'=any(p.proconfig)))),'New SECURITY DEFINER functions retain safe search_path');
select 'Courier vehicle/equipment validation passed; local SQL fixtures rolled back.' as result;
rollback;
