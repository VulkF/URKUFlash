import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import type { Transport } from '../src/models/types.ts';
import type { CourierEquipmentProfile, EquipmentDraft, EquipmentType } from '../src/equipment/types.ts';

const hook = registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier === './types' && context.parentURL?.endsWith('/equipment/validation.ts') ? './types.ts' : specifier, context);
} });
const { canReadSelectedIdentification, draftFromProfile, makeEquipmentPayload, publicEquipmentProfile, readCapacityLiters, toggleEquipment } = await import('../src/equipment/validation.ts');
hook.deregister();
const empty = (transport: Transport = 'MOTORCYCLE') => draftFromProfile(null, transport);
const vehicle = (): EquipmentDraft => ({ ...empty(), includeVehicle: true, brand: 'Marca de prueba', model: 'Modelo de prueba', color: 'Rojo', plate: 'abc-1234', referenceNotes: '' });

test('legacy users in all four transport modes can leave all new information incomplete', () => {
  for (const transport of ['MOTORCYCLE', 'CAR', 'BICYCLE', 'WALK'] as const) assert.deepEqual(makeEquipmentPayload(transport, empty(transport)), { vehicle: null, equipment: [] });
  assert.equal(makeEquipmentPayload('CAR', { ...vehicle(), includeVehicle: false }).vehicle, null);
});
test('motor vehicle opt-in requires identification and normalizes only valid plate shapes', () => {
  for (const transport of ['MOTORCYCLE', 'CAR'] as const) {
    const result = makeEquipmentPayload(transport, vehicle());
    assert.equal(result.vehicle?.plate, 'ABC-1234');
    for (const field of ['brand', 'model', 'color', 'plate'] as const) assert.throws(() => makeEquipmentPayload(transport, { ...vehicle(), [field]: '' }));
  }
  for (const plate of ['--ABC', 'ABC--', '-AB', 'AB-', 'A', 'A@123', 'ÁBC123', 'A'.repeat(21)]) assert.throws(() => makeEquipmentPayload('CAR', { ...vehicle(), plate }), plate);
  assert.equal(makeEquipmentPayload('CAR', { ...vehicle(), plate: '  ab  123  ' }).vehicle?.plate, 'AB 123');
});
test('bicycle requires only color while WALK always clears every vehicle field', () => {
  const bicycle = { ...vehicle(), brand: '', model: '', color: 'Azul' };
  assert.deepEqual(makeEquipmentPayload('BICYCLE', bicycle).vehicle, { brand: null, model: null, color: 'Azul', plate: null, reference_notes: null });
  assert.throws(() => makeEquipmentPayload('BICYCLE', { ...bicycle, color: '' }));
  assert.equal(makeEquipmentPayload('WALK', vehicle()).vehicle, null);
  const notes = { type: 'THERMAL_BACKPACK' as const, capacityLiters: '20', notes: '' };
  assert.equal(makeEquipmentPayload('WALK', { ...vehicle(), equipment: [notes] }).equipment[0].capacity_liters, 20);
});
test('NONE toggles exclusively, remains distinct from an empty list and cannot have capacity', () => {
  const thermal = { type: 'THERMAL_BACKPACK' as const, capacityLiters: '30', notes: '' };
  assert.deepEqual(toggleEquipment([thermal], 'NONE'), [{ type: 'NONE', capacityLiters: '', notes: '' }]);
  assert.deepEqual(toggleEquipment([{ type: 'NONE', capacityLiters: '', notes: '' }], 'THERMAL_BACKPACK'), [{ type: 'THERMAL_BACKPACK', capacityLiters: '', notes: '' }]);
  assert.deepEqual(toggleEquipment([{ type: 'NONE', capacityLiters: '', notes: '' }], 'NONE'), []);
  assert.throws(() => makeEquipmentPayload('CAR', { ...empty(), equipment: [thermal, { type: 'NONE', capacityLiters: '', notes: '' }] }));
  assert.throws(() => makeEquipmentPayload('WALK', { ...empty(), equipment: [{ type: 'NONE', capacityLiters: '1', notes: '' }] }));
});
test('equipment combinations validate per-item capacities, type compatibility and duplicates', () => {
  const portable: EquipmentType[] = ['THERMAL_BACKPACK', 'RIGID_THERMAL_BOX', 'STANDARD_BACKPACK', 'DELIVERY_BOX'];
  for (const transport of ['MOTORCYCLE', 'CAR', 'BICYCLE', 'WALK'] as const) {
    const payload = makeEquipmentPayload(transport, { ...empty(transport), equipment: portable.map((type, index) => ({ type, capacityLiters: index === 0 ? '' : '12,5', notes: '' })) });
    assert.equal(payload.equipment.length, 4); assert.equal(payload.equipment[0].capacity_liters, null); assert.equal(payload.equipment[1].capacity_liters, 12.5);
  }
  const trunk = { type: 'CAR_TRUNK' as const, capacityLiters: '120', notes: '' };
  assert.equal(makeEquipmentPayload('CAR', { ...empty('CAR'), equipment: [trunk] }).equipment[0].capacity_liters, 120);
  for (const transport of ['MOTORCYCLE', 'BICYCLE', 'WALK'] as const) assert.throws(() => makeEquipmentPayload(transport, { ...empty(transport), equipment: [trunk] }));
  assert.throws(() => makeEquipmentPayload('CAR', { ...empty(), equipment: [trunk, trunk] }));
  assert.throws(() => makeEquipmentPayload('CAR', { ...empty(), equipment: [{ ...trunk, type: 'UNKNOWN' as EquipmentType }] }));
});
test('capacity and Unicode text have documented finite technical bounds, not physical guarantees', () => {
  assert.equal(readCapacityLiters(''), null); assert.equal(readCapacityLiters('0.01'), 0.01); assert.equal(readCapacityLiters('10000'), 10000);
  for (const value of ['0', '-1', 'Infinity', 'NaN', '1e2', '10000.01', '1.234', '2,000.1']) assert.throws(() => readCapacityLiters(value));
  assert.equal(makeEquipmentPayload('CAR', { ...vehicle(), brand: 'Ñ'.repeat(80) }).vehicle?.brand?.length, 80);
  assert.throws(() => makeEquipmentPayload('CAR', { ...vehicle(), brand: 'Ñ'.repeat(81) }));
  assert.throws(() => makeEquipmentPayload('CAR', { ...vehicle(), color: 'x'.repeat(41) }));
  assert.throws(() => makeEquipmentPayload('CAR', { ...vehicle(), referenceNotes: 'x'.repeat(501) }));
});
const profile: CourierEquipmentProfile = { courier_id: 'courier-test', transport: 'CAR', availability: 'AVAILABLE', vehicle: { brand: 'Marca', model: 'Modelo', color: 'Azul', plate: 'SECRET-123', reference_notes: 'PRIVATE-VEHICLE-REFERENCE' }, equipment: [{ type: 'CAR_TRUNK', capacity_liters: 200, notes: 'PRIVATE-EQUIPMENT-NOTE' }, { type: 'THERMAL_BACKPACK', capacity_liters: 30, notes: null }], updated_at: null, declared_only: true };
test('public applicant projection removes plate and all private notes even from a full authorized DTO', () => {
  const projection = publicEquipmentProfile(profile); const json = JSON.stringify(projection);
  for (const forbidden of ['plate', 'SECRET-123', 'reference_notes', 'PRIVATE-VEHICLE-REFERENCE', 'notes', 'PRIVATE-EQUIPMENT-NOTE']) assert.equal(json.includes(forbidden), false, forbidden);
  assert.equal(projection.availability, 'AVAILABLE'); assert.equal(projection.vehicle?.color, 'Azul'); assert.equal(projection.equipment[0].capacity_liters, 200);
});
test('selected identification is bound to this exact active request, owner and courier', () => {
  const request = { id: 'request-A', restaurant_id: 'owner-A', assigned_courier_id: 'courier-A', status: 'ASSIGNED' as const };
  assert.equal(canReadSelectedIdentification(request, 'request-A', 'owner-A', 'courier-A'), true);
  for (const status of ['OPEN', 'DELIVERED', 'CANCELLED'] as const) assert.equal(canReadSelectedIdentification({ ...request, status }, 'request-A', 'owner-A', 'courier-A'), false);
  assert.equal(canReadSelectedIdentification({ ...request, id: 'request-B' }, 'request-A', 'owner-A', 'courier-A'), false);
  assert.equal(canReadSelectedIdentification(request, 'request-A', 'owner-B', 'courier-A'), false);
  assert.equal(canReadSelectedIdentification(request, 'request-A', 'owner-A', 'courier-B'), false);
});
test('changing transport does not seed a new vehicle with another mode plate or an incompatible trunk', () => {
  const walking = draftFromProfile(profile, 'WALK'); assert.equal(walking.includeVehicle, false); assert.equal(walking.plate, ''); assert.equal(walking.brand, '');
  const bicycle = draftFromProfile(profile, 'BICYCLE'); assert.equal(bicycle.includeVehicle, false); assert.equal(bicycle.plate, ''); assert.equal(bicycle.equipment.some((item) => item.type === 'CAR_TRUNK'), false);
  assert.equal(bicycle.equipment.some((item) => item.type === 'THERMAL_BACKPACK'), true);
});
