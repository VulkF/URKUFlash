import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

// Upgrade rehearsal on an isolated real PostgreSQL engine. Auth rows below are
// synthetic SQL fixtures, not remote accounts or substitutes for hosted Auth.
const db = new PGlite();
const restaurant = '51000000-0000-4000-8000-000000000001';
const courier1 = '52000000-0000-4000-8000-000000000001';
const courier2 = '52000000-0000-4000-8000-000000000002';
let checks = 0;
function verify(actual, expected, label) {
  assert.deepEqual(actual, expected, label);
  checks++;
}
async function scalar(sql, params = []) {
  const result = await db.query(sql, params);
  return Object.values(result.rows[0])[0];
}
async function asUser(userId) {
  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [userId]);
}
async function createLegacy(title) {
  return scalar("select public.create_delivery_request($1,'Recogida de prueba','Yachay','Destino ficticio de prueba','','',100)", [title]);
}
const tables = [
  ['profiles', 'id'], ['restaurant_profiles', 'user_id'], ['courier_profiles', 'user_id'],
  ['delivery_requests', 'id'], ['delivery_private_details', 'request_id'],
  ['delivery_applications', 'id'], ['delivery_status_history', 'id'],
];
const snapshots = new Map();
try {
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,banned_until timestamptz,raw_user_meta_data jsonb not null default '{}'::jsonb);
    create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('sub',current_setting('request.jwt.claim.sub',true),'role',current_setting('request.jwt.claim.role',true),'session_id',current_setting('request.jwt.claim.session_id',true)) $$;
    grant usage on schema auth to anon,authenticated,service_role;
    grant execute on function auth.uid(),auth.jwt() to anon,authenticated,service_role;
  `);
  for (const name of ['202611240001_initial.sql', '202611240002_private_details_lifecycle.sql']) {
    await db.exec(await readFile(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8'));
  }
  const users = [
    [restaurant, 'restaurant-upgrade@test.invalid', { role: 'RESTAURANT', full_name: 'Responsable Prueba', phone: '0993333331', business_name: 'Negocio previo', address: 'Recogida previa de prueba' }],
    [courier1, 'courier1-upgrade@test.invalid', { role: 'COURIER', full_name: 'Repartidor Uno', phone: '0993333332', transport: 'BICYCLE', sector: 'Yachay' }],
    [courier2, 'courier2-upgrade@test.invalid', { role: 'COURIER', full_name: 'Repartidor Dos', phone: '0993333333', transport: 'MOTORCYCLE', sector: 'Urcuquí' }],
  ];
  for (const [id, email, metadata] of users) {
    await db.query('insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values($1,$2,now(),$3::jsonb)', [id, email, JSON.stringify(metadata)]);
  }
  await db.query("update public.restaurant_profiles set approval_status='APPROVED' where user_id=$1", [restaurant]);
  for (const courier of [courier1, courier2]) { await asUser(courier); await db.exec('select public.set_availability(true)'); }
  await asUser(restaurant);
  const activeId = await createLegacy('Previo a migración: recogido');
  const openId = await createLegacy('Previo a migración: abierto');
  const cancelledId = await createLegacy('Previo a migración: cancelado');
  await db.query('select public.cancel_delivery($1)', [cancelledId]);
  await asUser(courier1);
  const application1 = await scalar('select public.apply_to_delivery($1)', [activeId]);
  await asUser(courier2);
  await scalar('select public.apply_to_delivery($1)', [activeId]);
  await asUser(restaurant);
  await db.query('select public.select_courier($1)', [application1]);
  await asUser(courier1);
  await db.query("select public.advance_delivery($1,'PICKED_UP')", [activeId]);
  await db.exec('reset role');
  verify(await scalar('select count(*)::int from public.profiles'), 3, 'Three existing V1 profiles before migration');
  verify(await scalar('select count(*)::int from public.delivery_requests'), 3, 'Three existing requests before migration');
  verify(await scalar('select count(*)::int from public.delivery_status_history'), 6, 'Existing state history before migration');

  // Capture every original column, not merely row counts. New null columns are
  // intentionally excluded when comparing the exact old records after upgrade.
  for (const [table, key] of tables) {
    const columns = await db.query("select attname from pg_attribute where attrelid=$1::regclass and attnum>0 and not attisdropped order by attnum", [`public.${table}`]);
    const projection = columns.rows.map(({ attname }) => `"${attname.replaceAll('"', '""')}"`).join(',');
    const query = `select row_to_json(previous)::text as value from (select ${projection} from public.${table} order by "${key}") previous`;
    snapshots.set(table, { query, rows: (await db.query(query)).rows });
  }
  const authBefore = (await db.query('select id,email,email_confirmed_at,raw_user_meta_data from auth.users order by id')).rows;
  await db.exec(await readFile(new URL('../supabase/migrations/202612010003_location_notifications.sql', import.meta.url), 'utf8'));
  for (const [table, snapshot] of snapshots) verify((await db.query(snapshot.query)).rows, snapshot.rows, `${table}: every existing V1 field preserved`);
  verify((await db.query('select id,email,email_confirmed_at,raw_user_meta_data from auth.users order by id')).rows, authBefore, 'Existing Auth identities/metadata unchanged');
  verify(await scalar('select count(*)::int from public.notification_preferences'), 3, 'Preferences backfilled for all existing users');
  verify(await scalar('select count(*)::int from public.courier_location_preferences where not share_for_applications and not share_during_delivery'), 2, 'Location settings backfilled with no implicit consent');
  verify(await scalar('select count(*)::int from public.notifications'), 0, 'Old history does not generate retroactive notifications');
  verify(await scalar('select count(*)::int from public.delivery_requests where pickup_latitude is null and pickup_longitude is null'), 3, 'Existing requests retain optional empty GPS');

  // Continue the pre-existing delivery with UNMODIFIED V1 RPCs after upgrade.
  await asUser(courier1);
  verify(await scalar('select public.get_app_capabilities()'), { schema_version: 3, location: true, notifications: true, push: false }, 'Confirmed old user can discover V1.3 without configured push');
  await db.query("select public.advance_delivery($1,'IN_TRANSIT')", [activeId]);
  await db.query("select public.advance_delivery($1,'DELIVERED')", [activeId]);
  verify(await scalar('select status from public.delivery_requests where id=$1', [activeId]), 'DELIVERED', 'Pre-existing V1 delivery can finish after upgrade');
  await asUser(restaurant);
  verify(await scalar("select count(*)::int from public.notifications where type in ('ORDER_IN_TRANSIT','ORDER_DELIVERED')"), 2, 'Only new post-upgrade state events notify the owner');
  const legacyId = await createLegacy('Creado con RPC V1 después de migración');
  verify(await scalar('select pickup_latitude is null and pickup_longitude is null from public.delivery_requests where id=$1', [legacyId]), true, 'V1 publication still works without any new parameters');
  await asUser(courier2);
  const oldOpenApplication = await scalar('select public.apply_to_delivery($1)', [openId]);
  await asUser(restaurant);
  await db.query('select public.select_courier($1)', [oldOpenApplication]);
  await db.query('select public.cancel_delivery($1)', [openId]);
  verify(await scalar('select status from public.delivery_requests where id=$1', [openId]), 'CANCELLED', 'Old OPEN request remains assignable/cancellable through V1');
  verify(await scalar('select status from public.delivery_applications where id=$1', [oldOpenApplication]), 'CANCELLED', 'V1 application status rules continue after upgrade');
  // Prepare nonempty V1.3 data BEFORE 004: GPS, consent, inbox, registered
  // synthetic device/outbox and enabled server flag. No network is used.
  await asUser(restaurant);
  await db.query('select public.set_restaurant_location($1,-0.4,-78.16,5)', [restaurant]);
  await asUser(courier1);
  await db.query('select public.set_courier_location_preferences($1,true,false)', [courier1]);
  await db.query('select public.publish_courier_location($1,-0.401,-78.161,8)', [courier1]);
  await db.exec('reset role');
  await db.query('insert into auth.sessions(id,user_id) values($1,$2)', ['53000000-0000-4000-8000-000000000001', courier1]);
  await db.exec('update private.push_configuration set enabled=true where singleton');
  await asUser(courier1);
  await db.query("select set_config('request.jwt.claim.session_id',$1,false)", ['53000000-0000-4000-8000-000000000001']);
  await db.query('select public.update_notification_preferences($1,true,true)', [courier1]);
  await db.query('select public.register_push_device($1,$2,$3)', [courier1, '54000000-0000-4000-8000-000000000001', 'ExpoPushToken[upgrade_fixture_token]']);
  await asUser(restaurant);
  await db.query("select public.create_delivery_request_v13($1,'Previo a004 con GPS','Recogida de prueba','Yachay','Destino ficticio reservado','','',100,null,-0.4,-78.16,-0.42,-78.18,5,9)", [restaurant]);
  await db.exec('reset role');
  verify(await scalar('select count(*)::int from private.push_outbox'), 1, 'A real local outbox record exists before 004');
  const beforeEquipment = new Map();
  const preservedTables = [
    ...tables.map(([table, key]) => ['public', table, key]),
    ['public', 'courier_location_preferences', 'courier_id'], ['public', 'courier_locations', 'courier_id'],
    ['public', 'notification_preferences', 'user_id'], ['public', 'notifications', 'id'],
    ['public', 'push_devices', 'id'], ['private', 'push_outbox', 'id'], ['private', 'push_configuration', 'singleton'],
  ];
  for (const [schema, table, key] of preservedTables) {
    const query = `select row_to_json(previous)::text as value from (select * from ${schema}.${table} order by "${key}") previous`;
    beforeEquipment.set(`${schema}.${table}`, { query, rows: (await db.query(query)).rows });
  }
  const authBeforeEquipment = (await db.query('select id,email,email_confirmed_at,raw_user_meta_data from auth.users order by id')).rows;
  await db.exec(await readFile(new URL('../supabase/migrations/202612010004_courier_vehicle_equipment.sql', import.meta.url), 'utf8'));
  for (const [table, snapshot] of beforeEquipment) verify((await db.query(snapshot.query)).rows, snapshot.rows, `${table}: V1/V1.3 records unchanged by 004`);
  verify((await db.query('select id,email,email_confirmed_at,raw_user_meta_data from auth.users order by id')).rows, authBeforeEquipment, '004 does not add vehicle data to Auth or alter users');
  verify(await scalar('select count(*)::int from public.courier_vehicle_details'), 0, '004 does not invent vehicle identification for old users');
  verify(await scalar('select count(*)::int from public.courier_equipment'), 0, '004 does not invent equipment or NONE for old users');
  await asUser(courier1);
  verify(await scalar('select public.get_app_capabilities()'), { schema_version: 4, location: true, notifications: true, equipment: true, push: true }, '004 adds independent capability and preserves previous push activation');
  const equipment = await scalar('select public.get_my_vehicle_equipment($1)', [courier1]);
  verify(equipment.vehicle, null, 'Existing courier reads optional empty vehicle after 004');
  verify(equipment.equipment, [], 'Existing courier reads optional empty equipment after 004');
  await db.exec("select public.update_my_profile('Repartidor Uno','0993333332',null,null,null,null,'WALK','Yachay')");
  verify(await scalar('select transport from public.courier_profiles where user_id=auth.uid()'), 'WALK', 'V1 transport update remains valid with no new equipment data');
  await asUser(restaurant);
  const afterEquipmentId = await createLegacy('RPC V1 después de004 sin vehículo');
  await asUser(courier1);
  const afterEquipmentApplication = await scalar('select public.apply_to_delivery($1)', [afterEquipmentId]);
  await asUser(restaurant);
  await db.query('select public.select_courier($1)', [afterEquipmentApplication]);
  await asUser(courier1);
  for (const state of ['PICKED_UP', 'IN_TRANSIT', 'DELIVERED']) await db.query('select public.advance_delivery($1,$2::public.delivery_status)', [afterEquipmentId, state]);
  verify(await scalar('select status from public.delivery_requests where id=$1', [afterEquipmentId]), 'DELIVERED', 'Full legacy delivery remains possible without completing vehicle/equipment');
  verify(await scalar('select count(*)::int from public.delivery_status_history where request_id=$1', [afterEquipmentId]), 5, 'State history remains complete after 004');
  console.log(`Upgrade rehearsal passed: ${checks} assertions, existing V1/V1.3 data preserved through 003/004, V1 delivery RPCs continued.`);
  console.log('Isolated embedded PostgreSQL only. No hosted schema, Auth users or Android devices were changed.');
} catch (error) {
  console.error('Upgrade rehearsal failed:', { code: error.code, message: String(error.message).slice(0, 300) });
  process.exitCode = 1;
} finally { await db.close(); }
