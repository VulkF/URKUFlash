import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire, registerHooks } from 'node:module';
import { webcrypto } from 'node:crypto';

// Node cannot load the Android native module. The adapter under test is the
// actual application module; only Expo's native boundary is replaced with
// Node's real CSPRNG/SHA-256, not a JavaScript reimplementation of cryptography.
const nativeBoundary = `
import { webcrypto } from 'node:crypto';
export const CryptoDigestAlgorithm = { SHA256: 'SHA-256' };
export const calls = { random: 0, digest: 0, inputs: [] };
export function getRandomValues(array) { calls.random++; return webcrypto.getRandomValues(array); }
export async function digest(algorithm, data) {
  calls.digest++;
  calls.inputs.push(Array.from(new Uint8Array(data.buffer, data.byteOffset, data.byteLength)));
  return webcrypto.subtle.digest(algorithm, data);
}
`;
const boundaryUrl = `data:text/javascript,${encodeURIComponent(nativeBoundary)}`;

test('PKCE bridge uses native-boundary CSPRNG and produces the RFC 7636 S256 challenge', async () => {
  const originalCrypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  const hooks = registerHooks({ resolve(specifier, context, nextResolve) {
    return specifier === 'expo-crypto' ? { url: boundaryUrl, shortCircuit: true } : nextResolve(specifier, context);
  } });
  try {
    Object.defineProperty(globalThis, 'crypto', { configurable: true, writable: true, value: undefined });
    const { installPkceCrypto } = await import('../src/services/crypto.ts');
    const provider = await import(boundaryUrl);
    const require = createRequire(import.meta.url);
    const helpers = require('../node_modules/@supabase/auth-js/dist/main/lib/helpers.js');
    const verifier = helpers.generatePKCEVerifier();
    assert.equal(verifier.length, 112);
    assert.match(verifier, /^[a-f0-9]{112}$/);
    assert.equal(provider.calls.random, 1);

    const rfcVerifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
    const challenge = await helpers.generatePKCEChallenge(rfcVerifier);
    assert.equal(challenge, 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
    assert.notEqual(challenge, rfcVerifier);
    assert.equal(provider.calls.digest, 1);

    const storage = new Map<string, string>();
    const result = await helpers.getCodeChallengeAndMethod({
      getItem: async (key: string) => storage.get(key) ?? null,
      setItem: async (key: string, value: string) => { storage.set(key, value); },
      removeItem: async (key: string) => { storage.delete(key); },
    }, 'pkce-test');
    assert.equal(result[1], 's256');

    const runtime: Parameters<typeof installPkceCrypto>[0] = { TextEncoder, btoa };
    installPkceCrypto(runtime);
    const bytes = new Uint8Array([0, 97, 98, 99, 255]);
    const digest = runtime!.crypto!.subtle!.digest!;
    const expected = await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode('abc'));
    assert.deepEqual(new Uint8Array(await digest({ name: 'SHA-256' }, bytes.subarray(1, 4))), new Uint8Array(expected));
    assert.deepEqual(new Uint8Array(await digest('sha-256', new DataView(bytes.buffer, 1, 3))), new Uint8Array(expected));
    assert.deepEqual(new Uint8Array(await digest('SHA-256', new TextEncoder().encode('abc').buffer)), new Uint8Array(expected));
    assert.deepEqual(provider.calls.inputs.slice(-3), [[97, 98, 99], [97, 98, 99], [97, 98, 99]]);
    await assert.rejects(digest('SHA-1', bytes), /SHA-256/);
    await assert.rejects(digest('SHA-256', 'abc' as unknown as ArrayBuffer), /ArrayBuffer/);

    const existingRandom = <T extends Uint8Array>(array: T): T => array;
    const existingDigest = async (): Promise<ArrayBuffer> => new ArrayBuffer(0);
    const crypto = { getRandomValues: existingRandom, subtle: { digest: existingDigest }, marker: 'preserved' };
    const existingRuntime = { TextEncoder, btoa, crypto };
    installPkceCrypto(existingRuntime as unknown as Parameters<typeof installPkceCrypto>[0]);
    assert.equal(existingRuntime.crypto, crypto);
    assert.equal(existingRuntime.crypto.getRandomValues, existingRandom);
    assert.equal(existingRuntime.crypto.subtle.digest, existingDigest);
    assert.equal(existingRuntime.crypto.marker, 'preserved');
    assert.throws(() => installPkceCrypto({}), /codificación/);
  } finally {
    hooks.deregister();
    if (originalCrypto) Object.defineProperty(globalThis, 'crypto', originalCrypto);
    else delete (globalThis as { crypto?: unknown }).crypto;
  }
});
