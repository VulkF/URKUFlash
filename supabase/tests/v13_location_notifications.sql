-- Isolated local PostgreSQL contract tests. No real Auth service, GPS or push.
begin;
create function pg_temp.assert_true(p_value boolean,p_message text) returns void language plpgsql as $$ begin
  if p_value is distinct from true then raise exception 'ASSERTION FAILED: %',p_message; end if;
end $$;
create function pg_temp.expect_error(p_command text,p_sqlstate text) returns void language plpgsql as $$ begin
  begin execute p_command; exception when others then
    if sqlstate=p_sqlstate then return; end if;
    raise exception 'Expected %, got %: %',p_sqlstate,sqlstate,sqlerrm;
  end;
  raise exception 'Expected %, command unexpectedly succeeded',p_sqlstate;
end $$;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('41000000-0000-4000-8000-000000000001','v13r1@test.invalid',now(),'{"role":"RESTAURANT","full_name":"Responsable Uno","phone":"0991111111","business_name":"Restaurante de prueba","address":"Recogida de prueba"}'),
('41000000-0000-4000-8000-000000000002','v13r2@test.invalid',now(),'{"role":"RESTAURANT","full_name":"Responsable Dos","phone":"0991111112","business_name":"Otro restaurante","address":"Otra recogida de prueba"}'),
('42000000-0000-4000-8000-000000000001','v13c1@test.invalid',now(),'{"role":"COURIER","full_name":"Repartidor Uno","phone":"0992222221","transport":"BICYCLE","sector":"Yachay"}'),
('42000000-0000-4000-8000-000000000002','v13c2@test.invalid',now(),'{"role":"COURIER","full_name":"Repartidor Dos","phone":"0992222222","transport":"MOTORCYCLE","sector":"Yachay"}'),
('42000000-0000-4000-8000-000000000003','v13unconfirmed@test.invalid',null,'{"role":"COURIER","full_name":"Sin Confirmar","phone":"0992222223","transport":"WALK","sector":"Yachay"}');
insert into auth.sessions(id,user_id) values
('43000000-0000-4000-8000-000000000001','42000000-0000-4000-8000-000000000001'),
('43000000-0000-4000-8000-000000000002','42000000-0000-4000-8000-000000000002');
update public.restaurant_profiles set approval_status='APPROVED' where user_id='41000000-0000-4000-8000-000000000001';
select pg_temp.assert_true((select count(*)=5 from public.notification_preferences),'New accounts receive own notification preferences');
select pg_temp.assert_true((select count(*)=3 from public.courier_location_preferences where not share_for_applications and not share_during_delivery),'Location consent defaults off');

set local role authenticated;
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000003',true);
select pg_temp.expect_error('select public.get_app_capabilities()','42501');
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000001',true);
select public.set_availability(true);
select pg_temp.expect_error('select public.set_restaurant_location(auth.uid(),-0.4,-78.1)','42501');
select pg_temp.expect_error($cmd$select public.set_courier_location_preferences('42000000-0000-4000-8000-000000000002',true,true)$cmd$,'42501');
select pg_temp.expect_error($cmd$select public.publish_courier_location('42000000-0000-4000-8000-000000000001',-0.4,-78.1)$cmd$,'42501');
select public.set_courier_location_preferences('42000000-0000-4000-8000-000000000001',true,true);
select pg_temp.expect_error($cmd$select public.publish_courier_location('42000000-0000-4000-8000-000000000002',-0.4,-78.1)$cmd$,'42501');
select pg_temp.expect_error($cmd$select public.publish_courier_location('42000000-0000-4000-8000-000000000001',91,-78.1)$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.publish_courier_location('42000000-0000-4000-8000-000000000001','NaN'::float8,-78.1)$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.publish_courier_location('42000000-0000-4000-8000-000000000001',-0.4,'Infinity'::float8)$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.publish_courier_location('42000000-0000-4000-8000-000000000001',-0.4,-78.1,-1)$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.publish_courier_location('42000000-0000-4000-8000-000000000001',null,-78.1)$cmd$,'23514');
select pg_temp.expect_error($cmd$select public.publish_courier_location('42000000-0000-4000-8000-000000000001',-0.4,-78.1,10,clock_timestamp()-interval '121 seconds')$cmd$,'23514');
select public.publish_courier_location('42000000-0000-4000-8000-000000000001',-0.401,-78.161,8);
select pg_temp.assert_true((select count(*)=1 from public.courier_locations),'Consented one-shot location stored for own courier');
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000002',true);
select public.set_availability(true);
select pg_temp.assert_true((select count(*)=0 from public.courier_locations),'Other courier cannot read raw locations');
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000001',true);
select pg_temp.assert_true((public.get_app_capabilities()->>'schema_version')::integer>=3,'Capabilities report compatible V1.3 schema');
select pg_temp.assert_true(public.get_app_capabilities()->>'push'='false','Capabilities never claim external push configuration verified');
select public.set_restaurant_location(auth.uid(),-0.4,-78.16,5);
select pg_temp.expect_error($cmd$select public.set_restaurant_location('41000000-0000-4000-8000-000000000002',0,0,5)$cmd$,'42501');
select pg_temp.assert_true((select latitude=-0.4 and location_accuracy_m=5 and location_updated_at is not null from public.restaurant_profiles where user_id=auth.uid()),'Restaurant stores own fix, precision and time');
select pg_temp.expect_error('select public.set_restaurant_location(auth.uid(),0,181)','23514');
select pg_temp.expect_error($cmd$select public.create_delivery_request_v13('41000000-0000-4000-8000-000000000002','Sesión antigua','Recogida de prueba','Yachay','Destino de prueba','','',100)$cmd$,'42501');
select set_config('urkuflash.v13_main',public.create_delivery_request_v13(auth.uid(),'Prueba geo','Recogida de prueba','Yachay','DESTINO_SECRETO_V13','REFERENCIA_PRIVADA','Prueba',100,null,-0.4,-78.16,-0.42,-78.18,7,12,now(),now())::text,true);
select pg_temp.assert_true((select pickup_accuracy_m=7 and pickup_location_updated_at is not null and pickup_captured_at is not null from public.delivery_requests where id=current_setting('urkuflash.v13_main')::uuid),'Request retains pickup coordinates, precision and timestamps atomically');
select pg_temp.assert_true((select delivery_latitude=-0.42 and delivery_accuracy_m=12 and delivery_location_updated_at is not null from public.delivery_private_details where request_id=current_setting('urkuflash.v13_main')::uuid),'Destination coordinates and precision remain private');
select pg_temp.assert_true((select count(*)=0 from public.courier_locations),'Restaurant cannot enumerate courier coordinates');
select pg_temp.assert_true(public.get_delivery_tracking(current_setting('urkuflash.v13_main')::uuid) is null,'No tracking while OPEN');
select pg_temp.expect_error($cmd$select public.create_delivery_request_v13(auth.uid(),'Inválida','Recogida válida','Yachay','Destino válido','','',100,null,91,0)$cmd$,'23514');
select pg_temp.assert_true((select count(*)=1 from public.delivery_requests),'Invalid geo create did not leave a partial request');

select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000001',true);
select pg_temp.assert_true((select count(*)=1 from public.notifications where type='NEW_DELIVERY_REQUEST'),'Eligible courier receives canonical new-request notification');
select pg_temp.assert_true((select count(*)=0 from public.delivery_private_details),'Applicant cannot read destination coordinates');
select set_config('urkuflash.v13_app1',public.apply_to_delivery(current_setting('urkuflash.v13_main')::uuid)::text,true);
select pg_temp.expect_error($cmd$select public.apply_to_delivery(current_setting('urkuflash.v13_main')::uuid)$cmd$,'23505');
select pg_temp.expect_error($cmd$select public.get_applicant_distances(current_setting('urkuflash.v13_main')::uuid)$cmd$,'42501');
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000002',true);
select set_config('urkuflash.v13_app2',public.apply_to_delivery(current_setting('urkuflash.v13_main')::uuid)::text,true);
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000001',true);
select pg_temp.assert_true((select count(*)=2 from public.notifications where type='NEW_APPLICATION'),'Two distinct applications create two owner notifications, no duplicate on failed apply');
select set_config('urkuflash.owner_notification',(select id::text from public.notifications where type='NEW_APPLICATION' order by id limit 1),true);
select pg_temp.assert_true((select count(*)=2 from public.get_applicant_distances(current_setting('urkuflash.v13_main')::uuid)),'Owner sees distance result for pending applicants only');
select pg_temp.assert_true((select distance_m is not null and distance_m%100=0 from public.get_applicant_distances(current_setting('urkuflash.v13_main')::uuid) where courier_id='42000000-0000-4000-8000-000000000001'),'Consented applicant distance is approximate to 100m');
select pg_temp.assert_true((select distance_m is null from public.get_applicant_distances(current_setting('urkuflash.v13_main')::uuid) where courier_id='42000000-0000-4000-8000-000000000002'),'No distance without explicit applicant consent');
select pg_temp.assert_true((select bool_and(not (to_jsonb(x) ? 'latitude') and not (to_jsonb(x) ? 'longitude')) from public.get_applicant_distances(current_setting('urkuflash.v13_main')::uuid) x),'Distance projection contains no exact coordinates');
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000001',true);
select public.set_courier_location_preferences('42000000-0000-4000-8000-000000000001',false,true);
select pg_temp.assert_true((select count(*)=0 from public.courier_locations),'Revoking application consent removes the one-shot fix');
select public.set_courier_location_preferences('42000000-0000-4000-8000-000000000001',true,true);
select public.publish_courier_location('42000000-0000-4000-8000-000000000001',-0.401,-78.161,8);
select public.mark_notifications_read(auth.uid(),array[current_setting('urkuflash.owner_notification')::uuid]);
select public.mark_notifications_read(auth.uid());
select pg_temp.assert_true((select count(*)=0 from public.notifications where read_at is null),'User can mark own notifications read');
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000001',true);
select pg_temp.assert_true((select read_at is null from public.notifications where id=current_setting('urkuflash.owner_notification')::uuid),'Foreign mark-read attempt did not change owner notification');
select public.select_courier(current_setting('urkuflash.v13_app1')::uuid);
select pg_temp.assert_true(public.get_delivery_tracking(current_setting('urkuflash.v13_main')::uuid) is null,'Idle sample is not reused as active delivery tracking');
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000002',true);
select pg_temp.assert_true((select count(*)=1 from public.notifications where type='APPLICATION_REJECTED'),'Rejected courier receives only its own canonical outcome');
select pg_temp.expect_error($cmd$select public.get_delivery_tracking(current_setting('urkuflash.v13_main')::uuid)$cmd$,'42501');
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000001',true);
select pg_temp.assert_true((select count(*)=1 from public.notifications where type='COURIER_SELECTED'),'Selected courier receives canonical assignment');
select pg_temp.expect_error($cmd$select public.publish_courier_location('42000000-0000-4000-8000-000000000001',-0.4,-78.16)$cmd$,'42501');
select public.publish_courier_location('42000000-0000-4000-8000-000000000001',-0.4,-78.16,9,null,current_setting('urkuflash.v13_main')::uuid);
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000002',true);
select pg_temp.expect_error($cmd$select public.get_delivery_tracking(current_setting('urkuflash.v13_main')::uuid)$cmd$,'42501');
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000001',true);
select pg_temp.assert_true((public.get_delivery_tracking(current_setting('urkuflash.v13_main')::uuid)->>'latitude')::float8=-0.4,'Only request owner sees selected active courier fix');
reset role;
update public.courier_locations set expires_at=now()-interval '1 second';
set local role authenticated;
select pg_temp.assert_true(public.get_delivery_tracking(current_setting('urkuflash.v13_main')::uuid) is null,'Expired sample is unavailable without a background cleanup job');
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000001',true);
select public.publish_courier_location('42000000-0000-4000-8000-000000000001',-0.4,-78.16,9,null,current_setting('urkuflash.v13_main')::uuid);
select public.set_courier_location_preferences('42000000-0000-4000-8000-000000000001',true,false);
select pg_temp.assert_true((select count(*)=0 from public.courier_locations),'Revoking active tracking consent removes last active fix');
select public.set_courier_location_preferences('42000000-0000-4000-8000-000000000001',true,true);
select public.publish_courier_location('42000000-0000-4000-8000-000000000001',-0.4,-78.16,9,null,current_setting('urkuflash.v13_main')::uuid);
select public.advance_delivery(current_setting('urkuflash.v13_main')::uuid,'PICKED_UP');
select public.advance_delivery(current_setting('urkuflash.v13_main')::uuid,'IN_TRANSIT');
select public.advance_delivery(current_setting('urkuflash.v13_main')::uuid,'DELIVERED');
select pg_temp.assert_true((select count(*)=0 from public.courier_locations),'Terminal state removes stored active location in same transaction');
select pg_temp.expect_error($cmd$select public.publish_courier_location('42000000-0000-4000-8000-000000000001',-0.4,-78.16,9,null,current_setting('urkuflash.v13_main')::uuid)$cmd$,'42501');
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000001',true);
select pg_temp.assert_true(public.get_delivery_tracking(current_setting('urkuflash.v13_main')::uuid) is null,'Owner tracking is revoked after DELIVERED');
select pg_temp.assert_true((select count(*)=0 from public.delivery_private_details where request_id=current_setting('urkuflash.v13_main')::uuid),'Destination GPS is revoked for owner after terminal state');
select pg_temp.assert_true((select count(*)=3 from public.notifications where type in ('ORDER_PICKED_UP','ORDER_IN_TRANSIT','ORDER_DELIVERED')),'Owner receives exactly the three valid operational status events');
select pg_temp.assert_true((select bool_and(title not like '%DESTINO_SECRETO%' and body not like '%DESTINO_SECRETO%' and body not like '%REFERENCIA_PRIVADA%' and body not like '%099222222%' and body not like '%-78.16%') from public.notifications),'Notification copy contains no private payload');

-- A cancellation delivers only the affected courier event and revokes tracking.
select set_config('urkuflash.v13_cancel',public.create_delivery_request('Cancelación prueba','Recogida de prueba','Yachay','Destino de prueba','','',100)::text,true);
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000002',true);
select public.set_courier_location_preferences('42000000-0000-4000-8000-000000000002',false,true);
select set_config('urkuflash.v13_cancel_app',public.apply_to_delivery(current_setting('urkuflash.v13_cancel')::uuid)::text,true);
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000001',true);
select public.select_courier(current_setting('urkuflash.v13_cancel_app')::uuid);
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000002',true);
select public.publish_courier_location('42000000-0000-4000-8000-000000000002',-0.4,-78.16,7,null,current_setting('urkuflash.v13_cancel')::uuid);
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000001',true);
select public.cancel_delivery(current_setting('urkuflash.v13_cancel')::uuid);
select pg_temp.assert_true(public.get_delivery_tracking(current_setting('urkuflash.v13_cancel')::uuid) is null,'Cancel revokes owner tracking');
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000002',true);
select pg_temp.assert_true((select count(*)=0 from public.courier_locations),'Cancellation clears selected courier sample');
select pg_temp.assert_true((select count(*)=1 from public.notifications where request_id=current_setting('urkuflash.v13_cancel')::uuid and type='ORDER_CANCELLED'),'Affected selected courier receives one cancellation notification');
reset role;
select private.emit_notification('42000000-0000-4000-8000-000000000002','ORDER_CANCELLED',current_setting('urkuflash.v13_cancel')::uuid,'delivery:'||current_setting('urkuflash.v13_cancel')||':CANCELLED');
select pg_temp.assert_true((select count(*)=1 from public.notifications where user_id='42000000-0000-4000-8000-000000000002' and request_id=current_setting('urkuflash.v13_cancel')::uuid and type='ORDER_CANCELLED'),'Canonical event key prevents duplicate persistence');
select pg_temp.assert_true((select count(*)=0 from public.courier_locations),'No courier location history remains after both terminal deliveries');

-- Push registration uses only a confirmed user's own live Auth session.
-- Simulate the future ADMIN-authorized activation in this isolated database;
-- this does not configure or verify any external FCM/Expo transport.
reset role;
select pg_temp.assert_true(not has_table_privilege('authenticated','private.push_configuration','UPDATE'),'Client cannot activate server push configuration');
update private.push_configuration set enabled=true where singleton;
set local role authenticated;
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.session_id','43000000-0000-4000-8000-000000000001',true);
select pg_temp.assert_true(public.get_app_capabilities()->>'push'='true','Capabilities reflect deliberate local administrator activation');
select pg_temp.expect_error($cmd$select public.update_notification_preferences('42000000-0000-4000-8000-000000000002',true,true)$cmd$,'42501');
select pg_temp.expect_error($cmd$select public.mark_notifications_read('42000000-0000-4000-8000-000000000002')$cmd$,'42501');
select pg_temp.expect_error($cmd$select public.register_push_device('42000000-0000-4000-8000-000000000002','44000000-0000-4000-8000-000000000001','ExpoPushToken[test_token_courier_one]')$cmd$,'42501');
select pg_temp.expect_error($cmd$select public.unregister_push_device('42000000-0000-4000-8000-000000000002','44000000-0000-4000-8000-000000000001')$cmd$,'42501');
select pg_temp.expect_error($cmd$select public.register_push_device(auth.uid(),'44000000-0000-4000-8000-000000000001','ExpoPushToken[test_token_courier_one]')$cmd$,'42501');
select public.update_notification_preferences(auth.uid(),true,true);
select pg_temp.expect_error($cmd$select public.register_push_device(auth.uid(),'44000000-0000-4000-8000-000000000001','not-a-push-token')$cmd$,'23514');
select public.register_push_device(auth.uid(),'44000000-0000-4000-8000-000000000001','ExpoPushToken[test_token_courier_one]');
select pg_temp.assert_true((select count(*)=1 from public.push_devices where user_id=auth.uid() and enabled and expires_at<=now()+interval '15 minutes'),'Own push registration has a bounded lease');
select pg_temp.expect_error($cmd$select public.claim_push_batch('45000000-0000-4000-8000-000000000001')$cmd$,'42501');
select pg_temp.expect_error($cmd$insert into public.notifications(user_id,type,title,body,request_id,event_key) values(auth.uid(),'NEW_DELIVERY_REQUEST','Falsa','Falsa',current_setting('urkuflash.v13_main')::uuid,'client-forged')$cmd$,'42501');
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000002',true);
select pg_temp.assert_true((select count(*)=0 from public.push_devices),'Tokens cannot be read by another authenticated user');
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000001',true);
select set_config('urkuflash.push_request',public.create_delivery_request('Push prueba','Recogida de prueba','Yachay','Destino de prueba','','',100)::text,true);
reset role;
select pg_temp.assert_true((select count(*)=1 from private.push_outbox),'One enabled opted-in device creates one server-only outbox row');
set local role service_role;
select set_config('request.jwt.claim.role','service_role',true);
select set_config('urkuflash.claim',(select outbox_id::text from public.claim_push_batch('45000000-0000-4000-8000-000000000001',25,120) limit 1),true);
select pg_temp.assert_true(current_setting('urkuflash.claim')<>'','Service can claim a valid send target');
select pg_temp.assert_true((select count(*)=0 from public.claim_push_batch('45000000-0000-4000-8000-000000000002',25,120)),'Another worker cannot claim the leased row');
select pg_temp.assert_true(public.revalidate_push_target(current_setting('urkuflash.claim')::uuid,'45000000-0000-4000-8000-000000000001'),'Service revalidates target immediately before send');
select pg_temp.expect_error($cmd$select public.complete_push_attempt(current_setting('urkuflash.claim')::uuid,'45000000-0000-4000-8000-000000000002','FAILED')$cmd$,'42501');
select public.complete_push_attempt(current_setting('urkuflash.claim')::uuid,'45000000-0000-4000-8000-000000000001','TICKETED','ticket-test-1');
select pg_temp.assert_true((select count(*)=0 from public.claim_push_batch('45000000-0000-4000-8000-000000000001',25,120)),'Ticketed payload is not resent while waiting for receipt');
reset role;
update private.push_outbox set available_at=now()-interval '1 second' where id=current_setting('urkuflash.claim')::uuid;
set local role service_role;
select pg_temp.assert_true((select stage='RECEIPT' and ticket_id='ticket-test-1' from public.claim_push_batch('45000000-0000-4000-8000-000000000001',25,120)),'Next stage checks receipt, not a second notification send');
select public.complete_push_attempt(current_setting('urkuflash.claim')::uuid,'45000000-0000-4000-8000-000000000001','DELIVERED');
reset role;
select pg_temp.assert_true((select status='DELIVERED' and send_attempts=1 and receipt_attempts=1 from private.push_outbox where id=current_setting('urkuflash.claim')::uuid),'Receipt acceptance records transport outcome without duplicate send');

-- Logout/revocation between claim and send invalidates the target and lease.
set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000001',true);
select public.create_delivery_request('Revocar prueba','Recogida de prueba','Yachay','Destino de prueba','','',100);
set local role service_role;
select set_config('request.jwt.claim.role','service_role',true);
select set_config('urkuflash.claim2',(select outbox_id::text from public.claim_push_batch('45000000-0000-4000-8000-000000000001',25,120) limit 1),true);
set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000001',true);
select public.unregister_push_device(auth.uid(),'44000000-0000-4000-8000-000000000001');
select pg_temp.assert_true((select not enabled and expo_push_token is null from public.push_devices),'Logout revokes and clears own token');
set local role service_role;
select set_config('request.jwt.claim.role','service_role',true);
select pg_temp.assert_true(not public.revalidate_push_target(current_setting('urkuflash.claim2')::uuid,'45000000-0000-4000-8000-000000000001'),'Revoked token cannot be sent after claim');
select pg_temp.expect_error($cmd$select public.complete_push_attempt(current_setting('urkuflash.claim2')::uuid,'45000000-0000-4000-8000-000000000001','TICKETED','stale-ticket')$cmd$,'42501');

-- Rebinding an installation to another account never sends the previous account's queue.
set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000001',true);
select public.register_push_device(auth.uid(),'44000000-0000-4000-8000-000000000001','ExpoPushToken[test_token_courier_one]');
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000001',true);
select public.create_delivery_request('Reasignar token prueba','Recogida de prueba','Yachay','Destino de prueba','','',100);
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claim.session_id','43000000-0000-4000-8000-000000000002',true);
select public.update_notification_preferences(auth.uid(),true,true);
select public.register_push_device(auth.uid(),'44000000-0000-4000-8000-000000000001','ExpoPushToken[test_token_courier_two]');
select pg_temp.assert_true((select count(*)=1 from public.push_devices where user_id=auth.uid()),'Installation ownership changes atomically to current session');
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000001',true);
select public.unregister_push_device(auth.uid(),'44000000-0000-4000-8000-000000000001');
select pg_temp.assert_true((select count(*)=0 from public.push_devices),'Previous owner cannot inspect or revoke rebound device');
set local role service_role;
select set_config('request.jwt.claim.role','service_role',true);
select pg_temp.assert_true((select count(*)=0 from public.claim_push_batch('45000000-0000-4000-8000-000000000001',25,120)),'Old queued notification is cancelled after account rebinding');

-- Provider permanent error disables the device, preserving notification history.
set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000001',true);
select public.create_delivery_request('Proveedor prueba','Recogida de prueba','Yachay','Destino de prueba','','',100);
set local role service_role;
select set_config('request.jwt.claim.role','service_role',true);
select set_config('urkuflash.claim3',(select outbox_id::text from public.claim_push_batch('45000000-0000-4000-8000-000000000001',25,120) limit 1),true);
select public.complete_push_attempt(current_setting('urkuflash.claim3')::uuid,'45000000-0000-4000-8000-000000000001','FAILED',null,'DeviceNotRegistered');
reset role;
select pg_temp.assert_true((select not enabled and expo_push_token is null from public.push_devices where installation_id='44000000-0000-4000-8000-000000000001'),'DeviceNotRegistered revokes the bad token');
select pg_temp.assert_true((select count(*)>0 from public.notifications),'Revoking tokens does not delete persistent notifications');

-- A lost SEND worker may already have reached the provider: never resend it.
set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claim.session_id','43000000-0000-4000-8000-000000000002',true);
select public.register_push_device(auth.uid(),'44000000-0000-4000-8000-000000000001','ExpoPushToken[test_token_courier_two]');
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000001',true);
select public.create_delivery_request('Lease ambiguo prueba','Recogida de prueba','Yachay','Destino de prueba','','',100);
set local role service_role;
select set_config('request.jwt.claim.role','service_role',true);
select set_config('urkuflash.ambiguous',(select outbox_id::text from public.claim_push_batch('45000000-0000-4000-8000-000000000001',25,120) limit 1),true);
reset role;
update private.push_outbox set lease_until=now()-interval '1 second' where id=current_setting('urkuflash.ambiguous')::uuid;
set local role service_role;
select pg_temp.assert_true((select count(*)=0 from public.claim_push_batch('45000000-0000-4000-8000-000000000002',25,120)),'Expired SEND lease cannot be automatically reclaimed/resubmitted');
select pg_temp.expect_error($cmd$select public.complete_push_attempt(current_setting('urkuflash.ambiguous')::uuid,'45000000-0000-4000-8000-000000000001','TICKETED','late-ticket')$cmd$,'42501');
reset role;
select pg_temp.assert_true((select status='FAILED' and error_code='ambiguous_delivery' and send_attempts=1 from private.push_outbox where id=current_setting('urkuflash.ambiguous')::uuid),'Ambiguous SEND is recorded once as failed, preserving inbox');

-- Receipt reads remain safe after expiry/rebinding; stale provider errors must
-- never clear a replacement account's token on the same installation.
set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000001',true);
select public.create_delivery_request('Receipt binding prueba','Recogida de prueba','Yachay','Destino de prueba','','',100);
set local role service_role;
select set_config('request.jwt.claim.role','service_role',true);
select set_config('urkuflash.oldbinding',(select outbox_id::text from public.claim_push_batch('45000000-0000-4000-8000-000000000001',25,120) limit 1),true);
select public.complete_push_attempt(current_setting('urkuflash.oldbinding')::uuid,'45000000-0000-4000-8000-000000000001','TICKETED','ticket-old-binding');
set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claim.session_id','43000000-0000-4000-8000-000000000001',true);
select public.register_push_device(auth.uid(),'44000000-0000-4000-8000-000000000001','ExpoPushToken[test_token_courier_one]');
reset role;
update private.push_outbox set available_at=now()-interval '1 second' where id=current_setting('urkuflash.oldbinding')::uuid;
update public.push_devices set expires_at=now()-interval '1 second';
set local role service_role;
select set_config('request.jwt.claim.role','service_role',true);
select pg_temp.assert_true((select stage='RECEIPT' and expo_push_token is null from public.claim_push_batch('45000000-0000-4000-8000-000000000001',25,120)),'Receipt claim needs no live device registration and exposes no rebound token');
select pg_temp.assert_true(public.revalidate_push_target(current_setting('urkuflash.oldbinding')::uuid,'45000000-0000-4000-8000-000000000001'),'Receipt lookup remains authorized without delivering to a device');
select public.complete_push_attempt(current_setting('urkuflash.oldbinding')::uuid,'45000000-0000-4000-8000-000000000001','FAILED',null,'DeviceNotRegistered');
reset role;
select pg_temp.assert_true((select enabled and expo_push_token='ExpoPushToken[test_token_courier_one]' and user_id='42000000-0000-4000-8000-000000000001' from public.push_devices where installation_id='44000000-0000-4000-8000-000000000001'),'Stale DeviceNotRegistered cannot disable a different token/session binding');

-- Auth session revocation and device registration expiry independently block SEND.
set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000001',true);
select public.register_push_device(auth.uid(),'44000000-0000-4000-8000-000000000001','ExpoPushToken[test_token_courier_one]');
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000001',true);
select public.create_delivery_request('Sesión revocada prueba','Recogida de prueba','Yachay','Destino de prueba','','',100);
reset role;
delete from auth.sessions where id='43000000-0000-4000-8000-000000000001';
set local role service_role;
select set_config('request.jwt.claim.role','service_role',true);
select pg_temp.assert_true((select count(*)=0 from public.claim_push_batch('45000000-0000-4000-8000-000000000001',25,120)),'Revoked Auth session prevents a queued SEND');
reset role;
insert into auth.sessions(id,user_id) values('43000000-0000-4000-8000-000000000001','42000000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000001',true);
select public.register_push_device(auth.uid(),'44000000-0000-4000-8000-000000000001','ExpoPushToken[test_token_courier_one]');
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000001',true);
select public.create_delivery_request('Token vencido prueba','Recogida de prueba','Yachay','Destino de prueba','','',100);
reset role;
update public.push_devices set expires_at=now()-interval '1 second';
set local role service_role;
select set_config('request.jwt.claim.role','service_role',true);
select pg_temp.assert_true((select count(*)=0 from public.claim_push_batch('45000000-0000-4000-8000-000000000001',25,120)),'Expired device registration prevents queued SEND');
reset role;

-- Rotation within the SAME user is also a new binding: an already claimed
-- payload still contains the old token and must not be authorized for SEND.
set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000001',true);
select public.register_push_device(auth.uid(),'44000000-0000-4000-8000-000000000001','ExpoPushToken[test_token_courier_one]');
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000001',true);
select public.create_delivery_request('Token rotado prueba','Recogida de prueba','Yachay','Destino de prueba','','',100);
set local role service_role;
select set_config('request.jwt.claim.role','service_role',true);
select set_config('urkuflash.rotated',(select outbox_id::text from public.claim_push_batch('45000000-0000-4000-8000-000000000001',25,120) limit 1),true);
set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.sub','42000000-0000-4000-8000-000000000001',true);
select public.register_push_device(auth.uid(),'44000000-0000-4000-8000-000000000001','ExpoPushToken[rotated_token_courier_one]');
set local role service_role;
select set_config('request.jwt.claim.role','service_role',true);
select pg_temp.assert_true(not public.revalidate_push_target(current_setting('urkuflash.rotated')::uuid,'45000000-0000-4000-8000-000000000001'),'Same-user token rotation invalidates a previously claimed SEND');
reset role;
select pg_temp.assert_true((select status='CANCELLED' from private.push_outbox where id=current_setting('urkuflash.rotated')::uuid),'Rotated stale SEND is cancelled without retry');
select pg_temp.assert_true((select enabled and expo_push_token='ExpoPushToken[rotated_token_courier_one]' from public.push_devices where installation_id='44000000-0000-4000-8000-000000000001'),'Cancelling old SEND preserves the replacement token');
set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000001',true);
select public.create_delivery_request('Pausa servidor prueba','Recogida de prueba','Yachay','Destino de prueba','','',100);
set local role service_role;
select set_config('request.jwt.claim.role','service_role',true);
select set_config('urkuflash.paused',(select outbox_id::text from public.claim_push_batch('45000000-0000-4000-8000-000000000001',25,120) limit 1),true);
reset role;
update private.push_configuration set enabled=false where singleton;
set local role service_role;
select pg_temp.assert_true(not public.revalidate_push_target(current_setting('urkuflash.paused')::uuid,'45000000-0000-4000-8000-000000000001'),'Server push deactivation blocks a claimed SEND');
set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',true);
select pg_temp.assert_true(public.get_app_capabilities()->>'push'='false','Capabilities return to disabled after administrator deactivation');
reset role;
select pg_temp.assert_true(not has_function_privilege('authenticated','public.complete_push_attempt(uuid,uuid,text,text,text,timestamptz)','EXECUTE'),'Mobile client cannot finish push worker attempts');
select pg_temp.assert_true(not has_table_privilege('authenticated','private.push_outbox','SELECT'),'Outbox never readable by client');
select pg_temp.assert_true((select count(*)=0 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') and p.prosecdef and (p.proconfig is null or not ('search_path=""'=any(p.proconfig)))),'All SECURITY DEFINER functions retain a safe search_path');
select 'V1.3 location/notification assertions passed; fixtures rolled back.' as result;
rollback;
