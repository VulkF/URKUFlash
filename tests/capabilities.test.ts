import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isMissingCapabilities, parseCapabilities } from '../src/domain/capabilities.ts';

test('V1 backend and malformed capability flags leave optional features disabled', () => {
  for (const data of [null, {}, { schema_version: 1, location: true }, { schema_version: 3, location: 'true', notifications: 1 }]) assert.deepEqual(parseCapabilities(data), { location: false, notifications: false, equipment: false });
  assert.deepEqual(parseCapabilities({ schema_version: 3, location: true, notifications: true, push: false, equipment: true }), { location: true, notifications: true, equipment: false });
  assert.deepEqual(parseCapabilities({ schema_version: 4, location: true, notifications: true, equipment: true }), { location: true, notifications: true, equipment: true });
  assert.equal(parseCapabilities({ schema_version: 4, equipment: 'true' }).equipment, false);
});
test('A missing capability RPC is distinct from a network or authorization failure', () => {
  assert.equal(isMissingCapabilities({ code: 'PGRST202' }), true);
  assert.equal(isMissingCapabilities({ code: '42883', message: 'get_app_capabilities does not exist' }), true);
  for (const error of [{ code: '42501' }, { code: '42883', message: 'other_function missing' }, new Error('Failed to fetch'), { status: 500 }, null]) assert.equal(isMissingCapabilities(error), false);
});
