import type { AutoLockMinutes, SecurityMetadata } from '../types/vault';

export const PIN_LENGTH = 6;
export const PBKDF2_ITERATIONS = 310_000;

const MAGIC_HEADER = 'DIGITAL_VAULT_KEY_V1:';
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function getSubtleCrypto(): SubtleCrypto {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || !cryptoObj.subtle) {
    throw new Error(
      'Web Crypto API is unavailable in this browser context. A secure context (HTTPS or localhost) is required.'
    );
  }
  return cryptoObj.subtle;
}

function getRandomBytes(length: number): Uint8Array {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || !cryptoObj.getRandomValues) {
    throw new Error('Cryptographically secure random generator is unavailable.');
  }
  const bytes = new Uint8Array(length);
  cryptoObj.getRandomValues(bytes);
  return bytes;
}

export function isValidSixDigitPin(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function derivePinWrappingKey(
  pin: string,
  salt: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const pinBytes = textEncoder.encode(pin);

  try {
    const baseKey = await subtle.importKey(
      'raw',
      toArrayBuffer(pinBytes),
      'PBKDF2',
      false,
      ['deriveKey']
    );

    return await subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: toArrayBuffer(salt),
        iterations,
        hash: 'SHA-256',
      },
      baseKey,
      {
        name: 'AES-GCM',
        length: 256,
      },
      false,
      ['encrypt', 'decrypt']
    );
  } finally {
    pinBytes.fill(0);
  }
}

async function importVaultDataKey(masterKeyBytes: Uint8Array): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  return subtle.importKey(
    'raw',
    toArrayBuffer(masterKeyBytes),
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

function buildKeyPayload(masterKeyBytes: Uint8Array): Uint8Array {
  const headerBytes = textEncoder.encode(MAGIC_HEADER);
  const payload = new Uint8Array(headerBytes.length + masterKeyBytes.length);
  payload.set(headerBytes, 0);
  payload.set(masterKeyBytes, headerBytes.length);
  return payload;
}

function extractMasterKeyFromPayload(payload: Uint8Array): Uint8Array {
  const headerBytes = textEncoder.encode(MAGIC_HEADER);
  if (payload.length !== headerBytes.length + 32) {
    throw new Error('Decrypted key payload length mismatch.');
  }
  const actualHeader = textDecoder.decode(payload.slice(0, headerBytes.length));
  if (actualHeader !== MAGIC_HEADER) {
    throw new Error('Decrypted key verification header mismatch.');
  }
  return payload.slice(headerBytes.length);
}

export async function createPinVaultRecord(
  pin: string,
  autoLockMinutes: AutoLockMinutes = 5
): Promise<{ metadata: SecurityMetadata; vaultKey: CryptoKey }> {
  if (!isValidSixDigitPin(pin)) {
    throw new Error('PIN must be exactly 6 numeric digits.');
  }

  const subtle = getSubtleCrypto();
  const salt = getRandomBytes(16);
  const iv = getRandomBytes(12);
  const masterKeyBytes = getRandomBytes(32);
  const payload = buildKeyPayload(masterKeyBytes);

  try {
    const wrappingKey = await derivePinWrappingKey(
      pin,
      salt,
      PBKDF2_ITERATIONS
    );

    const encryptedBuffer = await subtle.encrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      wrappingKey,
      toArrayBuffer(payload)
    );

    const vaultKey = await importVaultDataKey(masterKeyBytes);
    const now = new Date().toISOString();

    const metadata: SecurityMetadata = {
      id: 'primary_lock',
      version: 1,
      kdf: 'PBKDF2-SHA256',
      iterations: PBKDF2_ITERATIONS,
      saltB64: bytesToBase64(salt),
      ivB64: bytesToBase64(iv),
      encryptedKeyBlobB64: bytesToBase64(new Uint8Array(encryptedBuffer)),
      autoLockMinutes,
      createdAt: now,
      updatedAt: now,
    };

    return { metadata, vaultKey };
  } finally {
    masterKeyBytes.fill(0);
    payload.fill(0);
  }
}

async function decryptMasterKeyBytes(
  pin: string,
  metadata: SecurityMetadata
): Promise<Uint8Array> {
  if (!isValidSixDigitPin(pin)) {
    throw new Error('PIN must be exactly 6 numeric digits.');
  }

  const subtle = getSubtleCrypto();
  const salt = base64ToBytes(metadata.saltB64);
  const iv = base64ToBytes(metadata.ivB64);
  const encryptedBlob = base64ToBytes(metadata.encryptedKeyBlobB64);

  const wrappingKey = await derivePinWrappingKey(
    pin,
    salt,
    metadata.iterations
  );

  let decryptedBuffer: ArrayBuffer;
  try {
    decryptedBuffer = await subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      wrappingKey,
      toArrayBuffer(encryptedBlob)
    );
  } catch {
    throw new Error('INCORRECT_PIN');
  }

  const decryptedBytes = new Uint8Array(decryptedBuffer);
  try {
    return extractMasterKeyFromPayload(decryptedBytes);
  } finally {
    decryptedBytes.fill(0);
  }
}

export async function verifyPinAndUnlock(
  pin: string,
  metadata: SecurityMetadata
): Promise<CryptoKey> {
  const masterKeyBytes = await decryptMasterKeyBytes(pin, metadata);
  try {
    return await importVaultDataKey(masterKeyBytes);
  } finally {
    masterKeyBytes.fill(0);
  }
}

export async function changePinInVaultRecord(
  currentPin: string,
  newPin: string,
  metadata: SecurityMetadata
): Promise<{ metadata: SecurityMetadata; vaultKey: CryptoKey }> {
  if (!isValidSixDigitPin(currentPin) || !isValidSixDigitPin(newPin)) {
    throw new Error('PIN must be exactly 6 numeric digits.');
  }
  if (currentPin === newPin) {
    throw new Error('New PIN must be different from your current PIN.');
  }

  const masterKeyBytes = await decryptMasterKeyBytes(currentPin, metadata);
  const payload = buildKeyPayload(masterKeyBytes);

  try {
    const subtle = getSubtleCrypto();
    const newSalt = getRandomBytes(16);
    const newIv = getRandomBytes(12);
    const newWrappingKey = await derivePinWrappingKey(
      newPin,
      newSalt,
      PBKDF2_ITERATIONS
    );

    const encryptedBuffer = await subtle.encrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(newIv) },
      newWrappingKey,
      toArrayBuffer(payload)
    );

    const vaultKey = await importVaultDataKey(masterKeyBytes);

    const updatedMetadata: SecurityMetadata = {
      ...metadata,
      iterations: PBKDF2_ITERATIONS,
      saltB64: bytesToBase64(newSalt),
      ivB64: bytesToBase64(newIv),
      encryptedKeyBlobB64: bytesToBase64(new Uint8Array(encryptedBuffer)),
      updatedAt: new Date().toISOString(),
    };

    return { metadata: updatedMetadata, vaultKey };
  } finally {
    masterKeyBytes.fill(0);
    payload.fill(0);
  }
}
