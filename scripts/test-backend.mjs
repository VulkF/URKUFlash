import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

// Real embedded PostgreSQL tests. auth.users/auth.uid are minimal Supabase fixtures,
// not an imitation of the remote Auth HTTP service or email delivery.
const migrationsDirectory = new URL('../supabase/migrations/', import.meta.url);
const contractPaths = [
  new URL('../supabase/tests/backend_contract.sql', import.meta.url),
  new URL('../supabase/tests/v13_location_notifications.sql', import.meta.url),
  new URL('../supabase/tests/courier_equipment_contract.sql', import.meta.url),
  new URL('../supabase/tests/courier_equipment_privacy_audit.sql', import.meta.url),
];
const db = new PGlite();
try {
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (
      id uuid primary key,
      email text,
      email_confirmed_at timestamptz,
      banned_until timestamptz,
      raw_user_meta_data jsonb not null default '{}'::jsonb
    );
    create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create function auth.jwt() returns jsonb language sql stable as $$
      select jsonb_strip_nulls(jsonb_build_object(
        'sub',nullif(current_setting('request.jwt.claim.sub',true),''),
        'role',nullif(current_setting('request.jwt.claim.role',true),''),
        'session_id',nullif(current_setting('request.jwt.claim.session_id',true),'')
      )) || coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)
    $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    grant usage on schema auth to service_role;
    grant execute on function auth.jwt() to anon,authenticated,service_role;
  `);
  const migrationNames = (await readdir(migrationsDirectory)).filter((name) => name.endsWith('.sql')).sort();
  for (const name of migrationNames) {
    const migrationPath = new URL(name, migrationsDirectory);
    const migration = await readFile(migrationPath, 'utf8');
    await db.exec(migration);
    console.log(`Migration applied: ${fileURLToPath(migrationPath)}`);
    if (name === '202611240001_initial.sql') {
      // Initial schema is versioned once, never reset by an accidental rerun.
      let rerunRejected = false;
      try {
        await db.exec(migration);
      } catch (error) {
        await db.exec('rollback');
        if (error.code !== '42710') throw error;
        rerunRejected = true;
      }
      if (!rerunRejected) throw new Error('Expected the already-applied initial migration to be rejected.');
      console.log('Initial migration rerun rejected atomically; existing schema preserved.');
    } else if (name === '202611240002_private_details_lifecycle.sql') {
      await db.exec(migration);
      console.log('Privacy migration reapplied successfully: idempotent helper replacement.');
    } else if (name === '202612010003_location_notifications.sql') {
      let rejected = false;
      try { await db.exec(migration); }
      catch (error) {
        await db.exec('rollback');
        if (error.code !== '42701') throw error;
        rejected = true;
      }
      if (!rejected) throw new Error('Expected duplicate additive migration to be rejected.');
      console.log('V1.3 migration rerun rejected atomically; existing V1/V1.3 schema preserved.');
    } else if (name === '202612010004_courier_vehicle_equipment.sql') {
      let rejected = false;
      try { await db.exec(migration); }
      catch (error) {
        await db.exec('rollback');
        if (error.code !== '42710') throw error;
        rejected = true;
      }
      if (!rejected) throw new Error('Expected duplicate equipment migration to be rejected.');
      console.log('Equipment migration rerun rejected atomically; existing data/schema preserved.');
    }
  }
  let assertionCount = 0;
  for (const contractPath of contractPaths) {
    const contract = await readFile(contractPath, 'utf8');
    const results = await db.exec(contract);
    const output = results.flatMap((result) => result.rows ?? []).filter((row) => row.result);
    for (const row of output) console.log(row.result);
    const count = (contract.match(/select pg_temp\.(?:assert_true|expect_error)\(/g) ?? []).length;
    assertionCount += count;
    console.log(`${count} assertions passed: ${fileURLToPath(contractPath)}`);
  }
  console.log(`${assertionCount} total backend assertions passed on embedded PostgreSQL.`);
  const remaining = await db.query('select count(*)::int as count from public.profiles');
  if (remaining.rows[0].count !== 0) throw new Error('Test transaction did not roll back its fixtures.');
  console.log('Confirmed fixture rollback: no test accounts persisted.');
  const review = await db.exec(await readFile(new URL('./review-v13-schema.sql', import.meta.url), 'utf8'));
  if (!review.some((result) => result.rows?.some((row) => row.read_only === 'on'))) throw new Error('Schema review did not run read-only.');
  console.log('Optional schema-review SQL syntax validated locally in READ ONLY mode (not an acceptance assertion).');
  console.log('Not covered: real Auth/email, hosted Realtime, multiple independent DB connections, Android devices.');
} catch (error) {
  console.error('Backend test failed:', { code: error.code, message: error.message, where: error.where });
  process.exitCode = 1;
} finally {
  await db.close();
}
