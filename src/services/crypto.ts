import * as ExpoCrypto from 'expo-crypto';

type RandomArray = Parameters<typeof ExpoCrypto.getRandomValues>[0];
type DigestData = Parameters<typeof ExpoCrypto.digest>[1];
type DigestAlgorithm = string | { name: string };
type PkceDigest = (algorithm: DigestAlgorithm, data: DigestData) => Promise<ArrayBuffer>;

interface CryptoBridge {
  getRandomValues?: <T extends RandomArray>(array: T) => T;
  subtle?: { digest?: PkceDigest };
}
export interface PkceRuntime {
  crypto?: CryptoBridge;
  TextEncoder?: unknown;
  btoa?: unknown;
}

/**
 * Supply only the WebCrypto operations used by Supabase PKCE on Android.
 * Hermes provides TextEncoder/btoa; all cryptography is delegated to Expo.
 * Existing WebCrypto objects and methods are preserved. This is not a full
 * SubtleCrypto implementation (for example, JWT signature verification).
 */
export function installPkceCrypto(runtime: PkceRuntime = globalThis as unknown as PkceRuntime): void {
  if (typeof runtime.TextEncoder !== 'function' || typeof runtime.btoa !== 'function') {
    // auth-js otherwise silently chooses the weaker "plain" challenge method.
    throw new Error('El motor de Android no dispone de la codificación necesaria para una autenticación segura.');
  }
  const crypto = runtime.crypto ?? (runtime.crypto = {});
  if (typeof crypto.getRandomValues !== 'function') {
    crypto.getRandomValues = <T extends RandomArray>(array: T): T => ExpoCrypto.getRandomValues(array);
  }
  const subtle = crypto.subtle ?? (crypto.subtle = {});
  if (typeof subtle.digest !== 'function') {
    subtle.digest = async (algorithm: DigestAlgorithm, data: DigestData): Promise<ArrayBuffer> => {
      const name = typeof algorithm === 'string' ? algorithm : algorithm?.name;
      if (typeof name !== 'string' || name.toUpperCase() !== 'SHA-256') {
        throw new Error('La autenticación solo permite el algoritmo SHA-256.');
      }
      let bytes: Uint8Array<ArrayBuffer>;
      if (ArrayBuffer.isView(data)) {
        // Preserve the exact byte range of subarrays and DataViews, then take
        // the same snapshot that WebCrypto takes when digest() is called.
        bytes = new Uint8Array(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
      } else if (data instanceof ArrayBuffer) {
        bytes = new Uint8Array(new Uint8Array(data));
      } else {
        throw new TypeError('SHA-256 requiere un ArrayBuffer o una vista de bytes.');
      }
      return ExpoCrypto.digest(ExpoCrypto.CryptoDigestAlgorithm.SHA256, bytes);
    };
  }
}

installPkceCrypto();
