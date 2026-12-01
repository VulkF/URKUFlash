import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAuthLink } from '../src/domain/authLink.ts';

test('Auth links accept exact callback and reset paths with PKCE codes', () => {
  assert.deepEqual(parseAuthLink('urkuflash://auth/callback?code=valid-code'), { mode: 'code', code: 'valid-code', recovery: false });
  assert.deepEqual(parseAuthLink('urkuflash://auth/reset-password?code=recovery-code'), { mode: 'code', code: 'recovery-code', recovery: true });
});
test('Auth links preserve fragment tokens even when a query is already present', () => {
  assert.deepEqual(parseAuthLink('urkuflash://auth/callback?source=email#access_token=access&refresh_token=refresh&type=recovery'), { mode: 'tokens', accessToken: 'access', refreshToken: 'refresh', recovery: true });
});
test('Unrelated or deceptive schemes, hosts and callback prefixes cannot create sessions', () => {
  for (const url of ['https://auth/callback?code=a', 'urkuflash://auth.evil/callback?code=a', 'urkuflash://auth/callback/evil?code=a', 'urkuflash://auth/reset-password-extra?code=a', 'urkuflash://delivery/a', 'bad URL']) assert.equal(parseAuthLink(url), null);
});
test('Auth callback errors never echo provider descriptions containing private data', () => {
  assert.throws(() => parseAuthLink('urkuflash://auth/callback#error=access_denied&error_code=otp_expired&error_description=private-token'), (error: Error) => /venció/.test(error.message) && !error.message.includes('private-token'));
  assert.throws(() => parseAuthLink('urkuflash://auth/callback?error_description=private-token'), (error: Error) => !error.message.includes('private-token'));
});
test('Incomplete recovery links fail while a sessionless confirmation permits password login', () => {
  assert.throws(() => parseAuthLink('urkuflash://auth/reset-password'), /incompleto/);
  assert.throws(() => parseAuthLink('urkuflash://auth/callback#access_token=only-one'), /incompleto/);
  assert.deepEqual(parseAuthLink('urkuflash://auth/callback'), { mode: 'confirmation', recovery: false });
});
