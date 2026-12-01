import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

// Local PostgreSQL fixtures only. No network, Auth service, email or device.
const runtimeSql = await readFile(new URL('./runtime-v13-readonly.sql', import.meta.url), 'utf8');
const runner = await readFile(new URL('./test-backend.mjs', import.meta.url), 'utf8');
const bootstrap = runner.match(/await db\.exec\(\x60([\s\S]*?)\x60\);/)?.[1];
assert.ok(bootstrap, 'Local SQL fixture bootstrap must be found.');
const db = new PGlite();
let runs = 0;

async function snapshot() {
  const tables = (await db.query("select schemaname,tablename from pg_tables where schemaname in ('public','private','auth') order by schemaname,tablename")).rows;
  const values = {};
  for (const { schemaname, tablename } of tables) {
    assert.match(schemaname, /^[a-z_]+$/);
    assert.match(tablename, /^[a-z_]+$/);
    const query = "select count(*)::int as count,md5(coalesce(string_agg(md5(to_jsonb(t)::text),'' order by to_jsonb(t)::text),'')) as fingerprint from "
      + '"' + schemaname + '"."' + tablename + '" t';
    values[schemaname + '.' + tablename] = (await db.query(query)).rows[0];
  }
  return values;
}

async function context() {
  return (await db.query("select current_user as role,current_setting('role') as role_setting,current_setting('request.jwt.claim.sub',true) as subject,current_setting('request.jwt.claim.role',true) as claim_role,current_setting('request.jwt.claims',true) as claims")).rows[0];
}

async function runRuntime(label, expectedOk = true) {
  const before = await snapshot();
  const contextBefore = await context();
  const results = await db.exec(runtimeSql);
  const report = results.flatMap((r) => r.rows ?? []).find((row) => row.runtime_v13_readonly)?.runtime_v13_readonly;
  assert.equal(report?.ok, expectedOk, label + ': unexpected runtime outcome');
  assert.equal(report.read_only, 'on');
  assert.equal(report.initial_role_restored, true);
  for (const field of ['auth_login_tested', 'signed_jwt_tested', 'physical_device_tested', 'write_rpcs_called']) assert.equal(report[field], false);
  assert.equal(report.pass + report.skip + report.fail, report.checks.length);
  assert.equal(report.checks.filter((c) => c.status === 'FAIL').length, report.fail);
  assert.equal(new Set(report.checks.map((c) => c.name)).size, report.checks.length);
  assert.doesNotMatch(JSON.stringify(report), /[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/i);
  assert.doesNotMatch(JSON.stringify(report), /LOCAL_SECRET|QA-PLATE|PRIVATE_FIXTURE|@/);
  assert.deepEqual(await snapshot(), before, label + ': database rows changed');
  const contextAfter = await context();
  for (const name of Object.keys(contextBefore)) {
    assert.equal(contextAfter[name] ?? '', contextBefore[name] ?? '', label + ': context not restored (' + name + ')');
  }
  assert.equal((await db.query("select current_setting('transaction_read_only') as value")).rows[0].value, 'off');
  assert.equal((await db.query("select coalesce(current_setting('urkuflash.runtime_v13_report',true),'') as value")).rows[0].value, '');
  runs += 1;
  console.log(label + ': PASS ' + report.pass + ', SKIP ' + report.skip + ', FAIL ' + report.fail + '; rows/context preserved.');
  return report;
}

try {
  await db.exec(bootstrap);
  const migrationDir = new URL('../supabase/migrations/', import.meta.url);
  for (const name of (await readdir(migrationDir)).filter((n) => n.endsWith('.sql')).sort()) await db.exec(await readFile(new URL(name, migrationDir), 'utf8'));
  const empty = await runRuntime('Empty local database');
  assert.equal(empty.existing_role_actors_selected, 0);
  assert.ok(empty.checks.some((c) => c.name === 'owner_plate_active' && c.status === 'SKIP'));
  const audit = await readFile(new URL('../supabase/tests/courier_equipment_privacy_audit.sql', import.meta.url), 'utf8');
  const start = audit.indexOf('insert into auth.users');
  const end = audit.indexOf('\nset local role authenticated;', start);
  assert.ok(start >= 0 && end > start);
  await db.exec(audit.slice(start, end));
  await db.exec([
    "insert into public.courier_vehicle_details(courier_id,transport_snapshot,brand,model,color,plate,reference_notes) values",
    "('62000000-0000-4000-8000-000000000001','CAR','Local','QA','Local','QA-PLATE-1','PRIVATE_FIXTURE_REFERENCE'),",
    "('62000000-0000-4000-8000-000000000002','MOTORCYCLE','Local','QA','Local','QA-PLATE-2',null);",
    "insert into public.courier_equipment(courier_id,type,capacity_liters,notes) values",
    "('62000000-0000-4000-8000-000000000001','THERMAL_BACKPACK',30,'PRIVATE_FIXTURE_NOTES'),",
    "('62000000-0000-4000-8000-000000000002','NONE',null,null);",
    "insert into public.delivery_requests(id,restaurant_id,title,pickup_address,destination_sector,fee_cents,status,assigned_courier_id) values",
    "('63000000-0000-4000-8000-000000000001','61000000-0000-4000-8000-000000000001','Local QA','LOCAL_SECRET_PICKUP','QA',100,'OPEN',null),",
    "('63000000-0000-4000-8000-000000000002','61000000-0000-4000-8000-000000000001','Local QA','LOCAL_SECRET_PICKUP','QA',100,'ASSIGNED','62000000-0000-4000-8000-000000000001'),",
    "('63000000-0000-4000-8000-000000000003','61000000-0000-4000-8000-000000000001','Local QA','LOCAL_SECRET_PICKUP','QA',100,'DELIVERED','62000000-0000-4000-8000-000000000001');",
    "insert into public.delivery_applications(request_id,courier_id,status) values",
    "('63000000-0000-4000-8000-000000000001','62000000-0000-4000-8000-000000000001','PENDING'),",
    "('63000000-0000-4000-8000-000000000002','62000000-0000-4000-8000-000000000001','ACCEPTED'),",
    "('63000000-0000-4000-8000-000000000003','62000000-0000-4000-8000-000000000001','ACCEPTED');",
    "insert into public.delivery_private_details(request_id,delivery_address) select id,'LOCAL_SECRET_DESTINATION' from public.delivery_requests;",
    "insert into public.delivery_status_history(request_id,to_status,actor_id) values",
    "('63000000-0000-4000-8000-000000000002','ASSIGNED','61000000-0000-4000-8000-000000000001'),",
    "('63000000-0000-4000-8000-000000000003','DELIVERED','62000000-0000-4000-8000-000000000001');",
    "update public.courier_location_preferences set share_during_delivery=true,share_for_applications=true;",
    "insert into public.courier_locations(courier_id,request_id,latitude,longitude,captured_at,expires_at) values",
    "('62000000-0000-4000-8000-000000000001','63000000-0000-4000-8000-000000000002',0,0,now(),now()+interval '120 seconds'),",
    "('62000000-0000-4000-8000-000000000002',null,0,0,now(),now()+interval '120 seconds');",
    "insert into public.push_devices(user_id,installation_id,enabled,expires_at) values",
    "('62000000-0000-4000-8000-000000000001',gen_random_uuid(),false,now()+interval '15 minutes'),",
    "('62000000-0000-4000-8000-000000000002',gen_random_uuid(),false,now()+interval '15 minutes');",
  ].join('\n'));
  const populated = await runRuntime('Populated local database');
  assert.equal(populated.existing_role_actors_selected, 2);
  for (const name of ['owner_plate_open', 'owner_plate_active', 'owner_plate_terminal', 'courier_own_plate_readable',
    'owner_active_private_details', 'owner_terminal_private_details', 'courier_active_private_details',
    'courier_terminal_private_details', 'owner_current_consented_tracking_readable', 'foreign_request_equipment_denied',
    'restaurant_foreign_courier_vehicle_details_hidden', 'restaurant_foreign_courier_equipment_hidden',
    'restaurant_foreign_courier_locations_hidden']) {
    assert.equal(populated.checks.find((c) => c.name === name)?.status, 'PASS', name + ': fixture coverage missing');
  }
  await db.exec("select set_config('request.jwt.claim.sub','LOCAL_SENTINEL',false),set_config('request.jwt.claim.role','postgres',false),set_config('request.jwt.claims','{}',false)");
  await runRuntime('Preexisting local claim settings');
  await db.exec('alter table public.notification_preferences disable row level security');
  const broken = await runRuntime('Deliberately broken local RLS', false);
  assert.ok(broken.checks.some((c) => c.name.endsWith('_foreign_notification_preferences_hidden') && c.status === 'FAIL'));
  await db.exec('alter table public.notification_preferences enable row level security');
  await db.exec('drop function public.get_delivery_tracking(uuid)');
  const missing = await runRuntime('Missing local read RPC', false);
  assert.equal(missing.checks.find((c) => c.name === 'required_read_rpcs_present')?.status, 'FAIL');
  assert.ok(missing.checks.some((c) => c.name === 'owner_current_consented_tracking_readable' && c.status === 'SKIP' && c.reason === 'read_rpc_absent'));
  console.log(runs + ' isolated runtime scenarios passed; no remote calls or Auth service were used.');
} finally {
  await db.close();
}
