-- Run only in an isolated test database after all ordered migrations. Fixtures are rolled back.
-- This is a backend contract/security test, NOT evidence of email delivery or two-device tests.
begin;

create function pg_temp.assert_true(p_value boolean, p_message text) returns void
language plpgsql as $$ begin
  if p_value is distinct from true then raise exception 'ASSERTION FAILED: %', p_message; end if;
end $$;
create function pg_temp.expect_error(p_command text, p_sqlstate text) returns void
language plpgsql as $$ begin
  begin
    execute p_command;
  exception when others then
    if sqlstate = p_sqlstate then return; end if;
    raise exception 'Expected SQLSTATE %, got %: %', p_sqlstate, sqlstate, sqlerrm;
  end;
  raise exception 'Expected SQLSTATE %, command unexpectedly succeeded: %', p_sqlstate, p_command;
end $$;

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('10000000-0000-0000-0000-000000000001','pending@test.invalid',now(),'{"role":"RESTAURANT","full_name":"Responsable Pendiente","phone":"0990000001","business_name":"Pendiente","address":"Calle de prueba 1"}'),
('10000000-0000-0000-0000-000000000002','approved@test.invalid',now(),'{"role":"RESTAURANT","full_name":"Responsable Aprobado","phone":"0990000002","business_name":"Aprobado","address":"Calle de prueba 2"}'),
('20000000-0000-0000-0000-000000000001','courier1@test.invalid',now(),'{"role":"COURIER","full_name":"Repartidor Uno","phone":"0990000011","transport":"BICYCLE","sector":"Urcuquí"}'),
('20000000-0000-0000-0000-000000000002','courier2@test.invalid',now(),'{"role":"COURIER","full_name":"Repartidor Dos","phone":"0990000012","transport":"MOTORCYCLE","sector":"Yachay"}'),
('20000000-0000-0000-0000-000000000003','unconfirmed@test.invalid',null,'{"role":"COURIER","full_name":"Sin Confirmar","phone":"0990000013","transport":"WALK","sector":"Urcuquí"}');

select pg_temp.assert_true((select approval_status = 'PENDING' from public.restaurant_profiles where user_id='10000000-0000-0000-0000-000000000001'), 'New restaurant starts PENDING');
select pg_temp.assert_true((select availability = 'UNAVAILABLE' from public.courier_profiles where user_id='20000000-0000-0000-0000-000000000001'), 'Courier starts UNAVAILABLE');
update public.restaurant_profiles set approval_status='APPROVED' where user_id='10000000-0000-0000-0000-000000000002';

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
select pg_temp.expect_error($cmd$select public.create_delivery_request('Pedido','Calle recogida','Yachay','Dirección privada','','',250)$cmd$,'42501');
select pg_temp.expect_error($cmd$update public.restaurant_profiles set approval_status='APPROVED' where user_id=auth.uid()$cmd$,'42501');
select pg_temp.expect_error($cmd$update public.profiles set role='COURIER' where id=auth.uid()$cmd$,'42501');
select pg_temp.assert_true((select count(*)=1 from public.profiles), 'Only own complete profile is visible');

select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
select pg_temp.expect_error($cmd$select public.create_delivery_request('Pedido','Calle recogida','Yachay','Dirección privada','','',0)$cmd$,'23514');
select set_config('urkuflash.test_request',public.create_delivery_request('Pedido principal','Recogida 123','Yachay','Destino privado 456','Portón azul','Paquete cerrado',250)::text,true);
select set_config('urkuflash.test_second_request',public.create_delivery_request('Segundo pedido','Recogida 123','Urcuquí','Destino privado 789','','',300)::text,true);
select pg_temp.assert_true((select count(*)=2 from public.delivery_requests), 'Owner sees both requests');
select pg_temp.assert_true((select count(*)=2 from public.delivery_private_details), 'Owner sees recipient addresses');

select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000003',true);
select pg_temp.expect_error($cmd$select public.set_availability(true)$cmd$,'42501');
select pg_temp.assert_true((select count(*)=0 from public.delivery_requests), 'Unconfirmed courier cannot browse requests');

select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
select pg_temp.assert_true((select count(*)=2 from public.delivery_requests), 'Different confirmed courier sees open requests');
select pg_temp.assert_true((select count(*)=0 from public.delivery_private_details), 'Unselected courier cannot read exact destination');
select pg_temp.assert_true(public.get_operational_profile('10000000-0000-0000-0000-000000000002')->>'business_name'='Aprobado', 'Restaurant name is projected for opportunity');
select pg_temp.assert_true(public.get_operational_profile('10000000-0000-0000-0000-000000000002')->>'phone' is null, 'Restaurant contact stays private before selection');
select pg_temp.expect_error($cmd$select public.apply_to_delivery(current_setting('urkuflash.test_request')::uuid)$cmd$,'42501');
select public.set_availability(true);
select set_config('urkuflash.test_application1',public.apply_to_delivery(current_setting('urkuflash.test_request')::uuid)::text,true);
select set_config('urkuflash.test_application_other_request',public.apply_to_delivery(current_setting('urkuflash.test_second_request')::uuid)::text,true);
select pg_temp.expect_error($cmd$select public.apply_to_delivery(current_setting('urkuflash.test_request')::uuid)$cmd$,'23505');

select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
select public.set_availability(true);
select set_config('urkuflash.test_application2',public.apply_to_delivery(current_setting('urkuflash.test_request')::uuid)::text,true);
select pg_temp.assert_true((select count(*)=1 from public.delivery_applications), 'Courier sees only own applications');
select pg_temp.expect_error($cmd$select public.withdraw_application(current_setting('urkuflash.test_application1')::uuid)$cmd$,'42501');
select pg_temp.expect_error($cmd$select public.select_courier(current_setting('urkuflash.test_application1')::uuid)$cmd$,'42501');

select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
select pg_temp.assert_true((select count(*)=0 from public.delivery_requests), 'Other restaurant cannot read requests');
select pg_temp.expect_error($cmd$select public.cancel_delivery(current_setting('urkuflash.test_request')::uuid)$cmd$,'42501');
select pg_temp.expect_error($cmd$select public.select_courier(current_setting('urkuflash.test_application1')::uuid)$cmd$,'42501');

select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
select pg_temp.assert_true((select count(*)=3 from public.delivery_applications), 'Owner sees applicants on own requests');
select pg_temp.assert_true(public.get_operational_profile('20000000-0000-0000-0000-000000000001')->>'transport'='BICYCLE', 'Owner can read applicant transport');
select pg_temp.assert_true(public.get_operational_profile('20000000-0000-0000-0000-000000000001')->>'phone' is null, 'Applicant phone hidden before selection');
select public.select_courier(current_setting('urkuflash.test_application1')::uuid);
select pg_temp.assert_true((select status='ASSIGNED' and assigned_courier_id='20000000-0000-0000-0000-000000000001' from public.delivery_requests where id=current_setting('urkuflash.test_request')::uuid), 'One courier assigned');
select pg_temp.assert_true((select status='REJECTED' from public.delivery_applications where id=current_setting('urkuflash.test_application2')::uuid), 'Other pending applicant automatically rejected');
select pg_temp.expect_error($cmd$select public.select_courier(current_setting('urkuflash.test_application2')::uuid)$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.select_courier(current_setting('urkuflash.test_application_other_request')::uuid)$cmd$,'23514');
select pg_temp.assert_true(public.get_operational_profile('20000000-0000-0000-0000-000000000001')->>'phone'='0990000011', 'Owner contact authorized after assignment');
select pg_temp.assert_true((select count(*)=1 from public.delivery_private_details where request_id=current_setting('urkuflash.test_request')::uuid), 'Owner reads recipient address while ASSIGNED');

select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
select pg_temp.assert_true((select count(*)=0 from public.delivery_private_details), 'Rejected courier cannot read private address');
select pg_temp.expect_error($cmd$select public.advance_delivery(current_setting('urkuflash.test_request')::uuid,'PICKED_UP')$cmd$,'42501');

select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
select pg_temp.assert_true((select count(*)=1 from public.delivery_private_details), 'Selected courier sees only assigned private address');
select pg_temp.expect_error($cmd$select public.advance_delivery(current_setting('urkuflash.test_request')::uuid,'DELIVERED')$cmd$,'23514');
select pg_temp.expect_error($cmd$update public.delivery_requests set status='DELIVERED' where id=current_setting('urkuflash.test_request')::uuid$cmd$,'42501');
select pg_temp.expect_error($cmd$insert into public.delivery_status_history(request_id,to_status,actor_id) values(current_setting('urkuflash.test_request')::uuid,'DELIVERED',auth.uid())$cmd$,'42501');
select public.advance_delivery(current_setting('urkuflash.test_request')::uuid,'PICKED_UP');

select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
select pg_temp.assert_true((select count(*)=1 from public.delivery_private_details where request_id=current_setting('urkuflash.test_request')::uuid), 'Owner reads recipient address while PICKED_UP');
select pg_temp.expect_error($cmd$select public.cancel_delivery(current_setting('urkuflash.test_request')::uuid)$cmd$,'23514');
select public.cancel_delivery(current_setting('urkuflash.test_second_request')::uuid);
select pg_temp.assert_true((select status='CANCELLED' from public.delivery_applications where id=current_setting('urkuflash.test_application_other_request')::uuid), 'Cancellation updates pending application');
select pg_temp.assert_true((select count(*)=0 from public.delivery_private_details where request_id=current_setting('urkuflash.test_second_request')::uuid), 'Owner recipient access revoked after cancellation from OPEN');

select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
select public.advance_delivery(current_setting('urkuflash.test_request')::uuid,'IN_TRANSIT');
select pg_temp.assert_true((select count(*)=1 from public.delivery_private_details where request_id=current_setting('urkuflash.test_request')::uuid), 'Selected courier reads recipient address while IN_TRANSIT');
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
select pg_temp.assert_true((select count(*)=1 from public.delivery_private_details where request_id=current_setting('urkuflash.test_request')::uuid), 'Owner reads recipient address while IN_TRANSIT');
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
select public.advance_delivery(current_setting('urkuflash.test_request')::uuid,'DELIVERED');
select pg_temp.assert_true((select count(*)=0 from public.delivery_private_details), 'Recipient address revoked after delivery');
select pg_temp.assert_true(public.get_operational_profile('10000000-0000-0000-0000-000000000002')->>'phone' is null, 'Contact revoked after delivery');
select pg_temp.assert_true((select count(*)=5 from public.delivery_status_history where request_id=current_setting('urkuflash.test_request')::uuid), 'Courier history includes all five transitions');
select pg_temp.assert_true((select status='DELIVERED' from public.delivery_requests where id=current_setting('urkuflash.test_request')::uuid), 'Courier sees final delivery in history');
select pg_temp.expect_error($cmd$select public.advance_delivery(current_setting('urkuflash.test_request')::uuid,'PICKED_UP')$cmd$,'23514');

select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
select pg_temp.assert_true((select status='DELIVERED' from public.delivery_requests where id=current_setting('urkuflash.test_request')::uuid), 'Restaurant sees final delivery in history');
select pg_temp.assert_true((select count(*)=0 from public.delivery_private_details where request_id=current_setting('urkuflash.test_request')::uuid), 'Owner recipient access revoked after DELIVERED');
select pg_temp.expect_error($cmd$select public.cancel_delivery(current_setting('urkuflash.test_request')::uuid)$cmd$,'23514');
select pg_temp.expect_error($cmd$delete from public.delivery_requests where id=current_setting('urkuflash.test_request')::uuid$cmd$,'42501');
select set_config('urkuflash.test_withdraw_request',public.create_delivery_request('Retiro de prueba','Recogida 123','Yachay','Destino privado 123','','',200)::text,true);
select set_config('urkuflash.test_cancel_assigned',public.create_delivery_request('Cancelación asignada','Recogida 123','Yachay','Destino privado 123','','',200)::text,true);
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
select set_config('urkuflash.test_withdraw_application',public.apply_to_delivery(current_setting('urkuflash.test_withdraw_request')::uuid)::text,true);
select public.withdraw_application(current_setting('urkuflash.test_withdraw_application')::uuid);
select pg_temp.assert_true((select status='WITHDRAWN' from public.delivery_applications where id=current_setting('urkuflash.test_withdraw_application')::uuid), 'Pending author can withdraw');
select pg_temp.expect_error($cmd$select public.apply_to_delivery(current_setting('urkuflash.test_withdraw_request')::uuid)$cmd$,'23505');
select set_config('urkuflash.test_cancel_application',public.apply_to_delivery(current_setting('urkuflash.test_cancel_assigned')::uuid)::text,true);
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
select public.select_courier(current_setting('urkuflash.test_cancel_application')::uuid);
select pg_temp.assert_true((select count(*)=1 from public.delivery_private_details where request_id=current_setting('urkuflash.test_cancel_assigned')::uuid), 'Owner reads assigned cancellation-test address before cancellation');
select public.cancel_delivery(current_setting('urkuflash.test_cancel_assigned')::uuid);
select pg_temp.assert_true((select count(*)=0 from public.delivery_private_details where request_id=current_setting('urkuflash.test_cancel_assigned')::uuid), 'Owner recipient access revoked after cancellation from ASSIGNED');
select public.cancel_delivery(current_setting('urkuflash.test_withdraw_request')::uuid);
select pg_temp.assert_true((select status='CANCELLED' from public.delivery_applications where id=current_setting('urkuflash.test_cancel_application')::uuid), 'Assigned cancellation cancels accepted application');
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
select pg_temp.assert_true((select count(*)=0 from public.delivery_private_details), 'Assigned cancellation immediately revokes private address');
select pg_temp.assert_true(public.get_operational_profile('10000000-0000-0000-0000-000000000002')->>'phone' is null, 'Assigned cancellation revokes contact');
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
select public.update_my_profile('Responsable Aprobado','0990000002','Nuevo nombre comercial','Calle de prueba 2',null,null,null,null);
select pg_temp.assert_true((select approval_status='PENDING' from public.restaurant_profiles where user_id=auth.uid()), 'Commercial identity edit requires reapproval');
select pg_temp.expect_error($cmd$select public.create_delivery_request('Pedido','Calle recogida','Yachay','Dirección privada','','',250)$cmd$,'42501');

select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
select pg_temp.assert_true((select count(*)=0 from public.delivery_requests where status='OPEN'), 'Cancelled requests disappear from opportunities');
reset role;

select pg_temp.assert_true((select count(*)=7 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('profiles','restaurant_profiles','courier_profiles','delivery_requests','delivery_private_details','delivery_applications','delivery_status_history') and c.relrowsecurity), 'RLS enabled on all seven tables');
select pg_temp.assert_true(not has_function_privilege('anon','public.select_courier(uuid)','EXECUTE'), 'Anonymous role cannot call selection RPC');
select pg_temp.assert_true(not has_table_privilege('authenticated','public.delivery_requests','UPDATE'), 'Authenticated has no direct update privilege');
select pg_temp.assert_true((select count(*)=1 from pg_indexes where schemaname='public' and indexname='one_active_delivery_per_courier' and indexdef like 'CREATE UNIQUE INDEX%'), 'Active courier unique index exists');
select pg_temp.assert_true((select count(*)=1 from pg_indexes where schemaname='public' and indexname='one_accepted_application_per_delivery' and indexdef like 'CREATE UNIQUE INDEX%'), 'Accepted application unique index exists');
select pg_temp.assert_true((select count(*)=0 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') and p.prosecdef and (p.proconfig is null or not ('search_path=""' = any(p.proconfig)))), 'Every SECURITY DEFINER uses an empty search_path');

-- Exercise the final database barrier independently of the owner RPC checks.
insert into public.delivery_requests(id,restaurant_id,title,pickup_address,destination_sector,fee_cents,status,assigned_courier_id)
values('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','Index test','Recogida 123','Yachay',100,'ASSIGNED','20000000-0000-0000-0000-000000000001');
select pg_temp.expect_error($cmd$insert into public.delivery_requests(restaurant_id,title,pickup_address,destination_sector,fee_cents,status,assigned_courier_id) values('10000000-0000-0000-0000-000000000002','Index test two','Recogida 123','Yachay',100,'ASSIGNED','20000000-0000-0000-0000-000000000001')$cmd$,'23505');
select pg_temp.expect_error($cmd$update public.delivery_applications set status='ACCEPTED' where id=current_setting('urkuflash.test_application2')::uuid$cmd$,'23505');
select pg_temp.expect_error($cmd$update public.profiles set role='COURIER' where id='10000000-0000-0000-0000-000000000002'$cmd$,'23514');
select 'Backend contract assertions passed; fixtures rolled back.' as result;
rollback;
