import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMoneyToCents, nextCourierStatus, isTerminal } from '../src/domain/delivery.ts';
import { validateRegistration } from '../src/domain/validation.ts';

test('USD se convierte a centavos exactos y rechaza valores ambiguos', () => {
  for (const [input, expected] of [['2.30', 230], ['0,01', 1], ['15', 1500], ['0002.05', 205]] as const) assert.equal(parseMoneyToCents(input), expected);
  for (const input of ['0', '-1', 'NaN', '1e2', '1.234', '2,000.50', 'Infinity', '', '10001']) assert.equal(parseMoneyToCents(input), null, input);
});
test('acciones operativas solo avanzan un estado y nunca alteran terminales', () => {
  assert.equal(nextCourierStatus('ASSIGNED'), 'PICKED_UP');
  assert.equal(nextCourierStatus('PICKED_UP'), 'IN_TRANSIT');
  assert.equal(nextCourierStatus('IN_TRANSIT'), 'DELIVERED');
  for (const status of ['OPEN', 'DELIVERED', 'CANCELLED'] as const) assert.equal(nextCourierStatus(status), null);
  assert.equal(isTerminal('DELIVERED'), true); assert.equal(isTerminal('CANCELLED'), true); assert.equal(isTerminal('IN_TRANSIT'), false);
});
test('registro valida datos obligatorios específicos por rol', () => {
  const courier = { role: 'COURIER' as const, full_name: 'Ana Pérez', phone: '0991234567', email: 'ana@example.com', password: 'secure123', transport: 'BICYCLE' as const, sector: 'Yachay' };
  assert.equal(validateRegistration(courier), null);
  assert.ok(validateRegistration({ ...courier, sector: '' }));
  assert.ok(validateRegistration({ ...courier, email: 'invalid' }));
  assert.ok(validateRegistration({ ...courier, password: 'short' }));
  assert.ok(validateRegistration({ ...courier, role: 'RESTAURANT' }));
  assert.equal(validateRegistration({ ...courier, role: 'RESTAURANT', business_name: 'Café Urcuquí', address: 'Calle Bolívar 123' }), null);
  assert.ok(validateRegistration({ ...courier, role: 'RESTAURANT', business_name: 'Café', address: 'Bolívar 123', ruc: '123' }));
  assert.ok(validateRegistration({ ...courier, role: 'RESTAURANT', business_name: '🦅', address: 'Bolívar 123' }));
  assert.ok(validateRegistration({ ...courier, role: 'RESTAURANT', business_name: 'Café', address: '🦅🦅a' }));
});

test('registro de repartidor rechaza sector de un carácter antes de enviar a Auth', () => {
  const courier = { role: 'COURIER' as const, full_name: 'Ana Pérez', phone: '0991234567', email: 'ana@example.com', password: 'secure123', transport: 'BICYCLE' as const, sector: 'Yachay' };
  for (const sector of ['A', ' A ', '   ', ' 🦅 ']) {
    assert.equal(validateRegistration({ ...courier, sector }), 'Ingresa un sector habitual de al menos 2 caracteres.');
  }
  assert.equal(validateRegistration({ ...courier, sector: ' YT ' }), null);
});
