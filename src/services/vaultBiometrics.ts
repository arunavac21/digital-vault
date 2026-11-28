import type { BiometricCredentialBinding } from '../types/vault';
import { base64ToBytes, bytesToBase64 } from './vaultCrypto';

export interface BiometricSupportStatus {
  checked: boolean;
  supported: boolean;
  reason?: string;
}

export function isBiometricUnlockReady(params: {
  binding?: BiometricCredentialBinding | null;
  support: BiometricSupportStatus;
  hostname?: string;
}): boolean {
  const { binding, support } = params;
  if (!binding?.enabled || !binding.credentialIdB64 || !binding.rpId) {
    return false;
  }
  if (!support.checked || !support.supported) {
    return false;
  }
  const activeHostname =
    params.hostname ??
    (typeof window !== 'undefined' ? window.location.hostname : '');
  if (!activeHostname) {
    return false;
  }
  return binding.rpId === activeHostname;
}

export type BiometricErrorCode =
  | 'UNSUPPORTED'
  | 'CANCELLED'
  | 'BLOCKED'
  | 'VERIFICATION_FAILED';

export class BiometricAuthError extends Error {
  code: BiometricErrorCode;

  constructor(message: string, code: BiometricErrorCode) {
    super(message);
    this.name = 'BiometricAuthError';
    this.code = code;
  }
}

const textDecoder = new TextDecoder();
const textEncoder = new TextEncoder();

export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function base64UrlToBytes(b64url: string): Uint8Array {
  const padded =
    b64url.replace(/-/g, '+').replace(/_/g, '/') +
    '='.repeat((4 - (b64url.length % 4)) % 4);
  return base64ToBytes(padded);
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

/**
 * Converts an ASN.1 DER-encoded ECDSA signature (SEQUENCE { r INTEGER, s INTEGER })
 * into the fixed-width IEEE P1363 raw format (r || s) required by Web Crypto subtle.verify.
 */
export function derSignatureToP1363(
  der: Uint8Array,
  coordinateSize = 32
): Uint8Array {
  if (der.length < 8 || der[0] !== 0x30) {
    throw new BiometricAuthError(
      'Invalid ECDSA signature container from authenticator.',
      'VERIFICATION_FAILED'
    );
  }

  let offset = 1;
  let seqLen = der[offset++];
  if ((seqLen & 0x80) !== 0) {
    const lenBytes = seqLen & 0x7f;
    if (lenBytes !== 1 || offset >= der.length) {
      throw new BiometricAuthError(
        'Invalid ECDSA signature length encoding.',
        'VERIFICATION_FAILED'
      );
    }
    seqLen = der[offset++];
  }

  if (offset + seqLen !== der.length) {
    throw new BiometricAuthError(
      'Malformed ECDSA signature sequence length.',
      'VERIFICATION_FAILED'
    );
  }

  const readInteger = (): Uint8Array => {
    if (offset + 2 > der.length || der[offset] !== 0x02) {
      throw new BiometricAuthError(
        'Malformed ECDSA signature integer component.',
        'VERIFICATION_FAILED'
      );
    }
    offset += 1;
    const len = der[offset++];
    if (len === 0 || offset + len > der.length) {
      throw new BiometricAuthError(
        'Invalid ECDSA integer component length.',
        'VERIFICATION_FAILED'
      );
    }
    let slice = der.slice(offset, offset + len);
    offset += len;

    while (slice.length > 0 && slice[0] === 0x00) {
      slice = slice.slice(1);
    }
    if (slice.length > coordinateSize) {
      throw new BiometricAuthError(
        'ECDSA integer exceeds curve coordinate width.',
        'VERIFICATION_FAILED'
      );
    }

    const padded = new Uint8Array(coordinateSize);
    padded.set(slice, coordinateSize - slice.length);
    return padded;
  };

  const r = readInteger();
  const s = readInteger();
  if (offset !== der.length) {
    throw new BiometricAuthError(
      'Unexpected trailing bytes in ECDSA signature.',
      'VERIFICATION_FAILED'
    );
  }

  const p1363 = new Uint8Array(coordinateSize * 2);
  p1363.set(r, 0);
  p1363.set(s, coordinateSize);
  return p1363;
}

export function validateWebAuthnClientData(params: {
  clientDataBytes: Uint8Array;
  expectedType: 'webauthn.create' | 'webauthn.get';
  expectedChallengeBytes: Uint8Array;
  expectedOrigin: string;
}): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(textDecoder.decode(params.clientDataBytes));
  } catch {
    throw new BiometricAuthError(
      'Authenticator returned unreadable clientDataJSON.',
      'VERIFICATION_FAILED'
    );
  }

  if (typeof parsed !== 'object' || parsed === null) {
    throw new BiometricAuthError(
      'Authenticator returned invalid client data.',
      'VERIFICATION_FAILED'
    );
  }

  const record = parsed as Record<string, unknown>;
  const expectedChallenge = bytesToBase64Url(params.expectedChallengeBytes);

  if (record.type !== params.expectedType) {
    throw new BiometricAuthError(
      'WebAuthn response type mismatch.',
      'VERIFICATION_FAILED'
    );
  }
  if (record.challenge !== expectedChallenge) {
    throw new BiometricAuthError(
      'WebAuthn challenge verification failed.',
      'VERIFICATION_FAILED'
    );
  }
  if (record.origin !== params.expectedOrigin) {
    throw new BiometricAuthError(
      'WebAuthn origin verification failed.',
      'VERIFICATION_FAILED'
    );
  }
}

export async function validateWebAuthnAuthenticatorData(params: {
  authDataBytes: Uint8Array;
  expectedRpId: string;
}): Promise<void> {
  if (params.authDataBytes.length < 37) {
    throw new BiometricAuthError(
      'Authenticator data is incomplete.',
      'VERIFICATION_FAILED'
    );
  }

  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new BiometricAuthError(
      'Web Crypto API is unavailable to verify authenticator data.',
      'UNSUPPORTED'
    );
  }

  const expectedRpIdHash = new Uint8Array(
    await subtle.digest('SHA-256', toArrayBuffer(textEncoder.encode(params.expectedRpId)))
  );
  const actualRpIdHash = params.authDataBytes.slice(0, 32);

  let diff = 0;
  for (let i = 0; i < 32; i += 1) {
    diff |= expectedRpIdHash[i] ^ actualRpIdHash[i];
  }
  if (diff !== 0) {
    throw new BiometricAuthError(
      'WebAuthn relying party verification failed.',
      'VERIFICATION_FAILED'
    );
  }

  const flags = params.authDataBytes[32];
  const userPresent = (flags & 0x01) !== 0;
  const userVerified = (flags & 0x04) !== 0;

  if (!userPresent || !userVerified) {
    throw new BiometricAuthError(
      'Device user verification (biometrics) was not confirmed by the authenticator.',
      'VERIFICATION_FAILED'
    );
  }
}

export async function verifyWebAuthnAssertionSignature(params: {
  publicKeySpkiB64: string;
  publicKeyAlg: number;
  authenticatorData: Uint8Array;
  clientDataJSON: Uint8Array;
  signature: Uint8Array;
}): Promise<void> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new BiometricAuthError(
      'Web Crypto API is unavailable to verify biometric signature.',
      'UNSUPPORTED'
    );
  }

  const clientDataHash = new Uint8Array(
    await subtle.digest('SHA-256', toArrayBuffer(params.clientDataJSON))
  );
  const signedData = new Uint8Array(
    params.authenticatorData.length + clientDataHash.length
  );
  signedData.set(params.authenticatorData, 0);
  signedData.set(clientDataHash, params.authenticatorData.length);

  const spkiBytes = base64ToBytes(params.publicKeySpkiB64);

  if (params.publicKeyAlg === -7) {
    const publicKey = await subtle.importKey(
      'spki',
      toArrayBuffer(spkiBytes),
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );
    const p1363Sig = derSignatureToP1363(params.signature, 32);
    const valid = await subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      publicKey,
      toArrayBuffer(p1363Sig),
      toArrayBuffer(signedData)
    );
    if (!valid) {
      throw new BiometricAuthError(
        'Biometric cryptographic signature could not be verified.',
        'VERIFICATION_FAILED'
      );
    }
    return;
  }

  if (params.publicKeyAlg === -257) {
    const publicKey = await subtle.importKey(
      'spki',
      toArrayBuffer(spkiBytes),
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const valid = await subtle.verify(
      { name: 'RSASSA-PKCS1-v1_5' },
      publicKey,
      toArrayBuffer(params.signature),
      toArrayBuffer(signedData)
    );
    if (!valid) {
      throw new BiometricAuthError(
        'Biometric cryptographic signature could not be verified.',
        'VERIFICATION_FAILED'
      );
    }
    return;
  }

  throw new BiometricAuthError(
    `Unsupported WebAuthn public key algorithm (${params.publicKeyAlg}).`,
    'VERIFICATION_FAILED'
  );
}

function getPermissionsPolicyBlockedReason(): string | null {
  if (typeof document === 'undefined') return null;
  const docWithPolicy = document as unknown as {
    permissionsPolicy?: { allowsFeature?: (feature: string) => boolean };
    featurePolicy?: { allowsFeature?: (feature: string) => boolean };
  };
  const policy = docWithPolicy.permissionsPolicy || docWithPolicy.featurePolicy;
  if (policy && typeof policy.allowsFeature === 'function') {
    const canCreate = policy.allowsFeature('publickey-credentials-create');
    const canGet = policy.allowsFeature('publickey-credentials-get');
    if (!canCreate || !canGet) {
      return 'Biometric authentication is disabled inside this embedded frame permissions policy. Open the app in a standalone browser tab to use device biometrics.';
    }
  }
  return null;
}

export async function detectBiometricSupport(): Promise<BiometricSupportStatus> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      checked: true,
      supported: false,
      reason: 'Browser environment is unavailable.',
    };
  }

  if (!window.isSecureContext) {
    return {
      checked: true,
      supported: false,
      reason:
        'Biometric authentication requires a secure HTTPS (or localhost) connection.',
    };
  }

  if (!globalThis.crypto?.subtle || !globalThis.crypto?.getRandomValues) {
    return {
      checked: true,
      supported: false,
      reason: 'Web Crypto API is unavailable in this browser context.',
    };
  }

  if (
    typeof window.PublicKeyCredential !== 'function' ||
    !navigator.credentials ||
    typeof navigator.credentials.create !== 'function' ||
    typeof navigator.credentials.get !== 'function'
  ) {
    return {
      checked: true,
      supported: false,
      reason:
        'This browser does not support WebAuthn device biometric authentication.',
    };
  }

  const policyReason = getPermissionsPolicyBlockedReason();
  if (policyReason) {
    return {
      checked: true,
      supported: false,
      reason: policyReason,
    };
  }

  if (
    typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !==
    'function'
  ) {
    return {
      checked: true,
      supported: false,
      reason:
        'Unable to verify platform biometric authenticator availability in this browser.',
    };
  }

  try {
    const available =
      await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    if (!available) {
      return {
        checked: true,
        supported: false,
        reason:
          'No built-in platform biometric authenticator (Fingerprint, Face ID, Touch ID, or Windows Hello) with device screen lock was detected on this device.',
      };
    }

    return {
      checked: true,
      supported: true,
    };
  } catch {
    return {
      checked: true,
      supported: false,
      reason:
        'Could not verify platform biometric support in this browser context.',
    };
  }
}

function mapWebAuthnDomError(
  err: unknown,
  action: 'setup' | 'unlock'
): BiometricAuthError {
  if (err instanceof BiometricAuthError) return err;
  const domErr = err as { name?: string; message?: string };
  const name = domErr?.name || '';
  const rawMessage = domErr?.message || '';

  if (name === 'AbortError') {
    return new BiometricAuthError(
      action === 'setup'
        ? 'Biometric setup was cancelled before verification completed.'
        : 'Biometric prompt was cancelled. Enter your 6-digit PIN to unlock.',
      'CANCELLED'
    );
  }

  if (name === 'SecurityError') {
    return new BiometricAuthError(
      'Biometric authentication is blocked by this origin or embedded iframe policy. Use your 6-digit PIN instead.',
      'BLOCKED'
    );
  }

  if (name === 'NotSupportedError') {
    return new BiometricAuthError(
      'This device or browser does not support a compatible WebAuthn platform biometric authenticator.',
      'UNSUPPORTED'
    );
  }

  if (name === 'NotAllowedError') {
    const lower = rawMessage.toLowerCase();
    if (lower.includes('permissions policy') || lower.includes('feature policy')) {
      return new BiometricAuthError(
        'Biometric authentication is blocked inside this embedded preview frame. Open in a direct browser tab or unlock with your 6-digit PIN.',
        'BLOCKED'
      );
    }
    return new BiometricAuthError(
      action === 'setup'
        ? 'Biometric verification was cancelled or timed out. Biometric unlock was not enabled.'
        : 'Biometric verification was cancelled or did not complete. Enter your 6-digit PIN to unlock.',
      'CANCELLED'
    );
  }

  return new BiometricAuthError(
    rawMessage ||
      (action === 'setup'
        ? 'Device biometric verification could not be completed.'
        : 'Biometric authentication failed. Use your 6-digit PIN to unlock.'),
    'VERIFICATION_FAILED'
  );
}

/**
 * Registers a non-extractable WebAuthn platform authenticator keypair on this device.
 * Stores ONLY public WebAuthn descriptor fields (credential ID, RP ID, and public key SPKI).
 * Never collects, accesses, or stores fingerprints, facial data, or private keys.
 */
export async function registerPlatformBiometricCredential(): Promise<BiometricCredentialBinding> {
  const support = await detectBiometricSupport();
  if (!support.supported) {
    throw new BiometricAuthError(
      support.reason || 'Biometric authentication is unsupported on this device.',
      'UNSUPPORTED'
    );
  }

  const rpId = window.location.hostname;
  if (!rpId) {
    throw new BiometricAuthError(
      'A valid hostname is required for WebAuthn biometric registration.',
      'UNSUPPORTED'
    );
  }

  const challenge = new Uint8Array(32);
  globalThis.crypto.getRandomValues(challenge);
  const ephemeralUserHandle = new Uint8Array(16);
  globalThis.crypto.getRandomValues(ephemeralUserHandle);

  let created: Credential | null;
  try {
    created = await navigator.credentials.create({
      publicKey: {
        challenge: toArrayBuffer(challenge),
        rp: {
          name: 'DIGITAL VAULT',
          id: rpId,
        },
        user: {
          id: toArrayBuffer(ephemeralUserHandle),
          name: 'digital-vault-owner',
          displayName: 'DIGITAL VAULT Owner',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60_000,
        attestation: 'none',
      },
    });
  } catch (err) {
    throw mapWebAuthnDomError(err, 'setup');
  }

  if (!created || !(created instanceof PublicKeyCredential)) {
    throw new BiometricAuthError(
      'Device did not return a valid biometric credential.',
      'VERIFICATION_FAILED'
    );
  }

  const response = created.response as AuthenticatorAttestationResponse;
  validateWebAuthnClientData({
    clientDataBytes: new Uint8Array(response.clientDataJSON),
    expectedType: 'webauthn.create',
    expectedChallengeBytes: challenge,
    expectedOrigin: window.location.origin,
  });

  if (typeof response.getAuthenticatorData === 'function') {
    const authData = response.getAuthenticatorData();
    await validateWebAuthnAuthenticatorData({
      authDataBytes: new Uint8Array(authData),
      expectedRpId: rpId,
    });
  }

  const rawIdBytes = new Uint8Array(created.rawId);
  if (rawIdBytes.length === 0) {
    throw new BiometricAuthError(
      'Invalid credential identifier returned by device authenticator.',
      'VERIFICATION_FAILED'
    );
  }

  let publicKeySpkiB64: string | undefined;
  let publicKeyAlg: number | undefined;

  if (
    typeof response.getPublicKey === 'function' &&
    typeof response.getPublicKeyAlgorithm === 'function'
  ) {
    const spkiBuffer = response.getPublicKey();
    const alg = response.getPublicKeyAlgorithm();
    if (spkiBuffer && (alg === -7 || alg === -257)) {
      publicKeySpkiB64 = bytesToBase64(new Uint8Array(spkiBuffer));
      publicKeyAlg = alg;
    }
  }

  const transports =
    typeof response.getTransports === 'function'
      ? response.getTransports()
      : ['internal'];

  return {
    enabled: true,
    credentialIdB64: bytesToBase64(rawIdBytes),
    rpId,
    publicKeySpkiB64,
    publicKeyAlg,
    transports: transports.length > 0 ? transports : ['internal'],
    enabledAt: new Date().toISOString(),
  };
}

/**
 * Verifies the user via WebAuthn platform authenticator user verification (`userVerification: 'required'`),
 * checking challenge, origin, rpIdHash, UP/UV flags, and public-key signature before allowing unlock.
 */
export async function authenticateWithBiometrics(
  binding: BiometricCredentialBinding
): Promise<void> {
  if (!binding.enabled || !binding.credentialIdB64) {
    throw new BiometricAuthError(
      'Biometric unlock is not configured on this device.',
      'UNSUPPORTED'
    );
  }

  const support = await detectBiometricSupport();
  if (!support.supported) {
    throw new BiometricAuthError(
      support.reason || 'Biometric authentication is unavailable here.',
      'UNSUPPORTED'
    );
  }

  if (binding.rpId !== window.location.hostname) {
    throw new BiometricAuthError(
      'Biometric credential belongs to a different domain. Use your 6-digit PIN to unlock.',
      'UNSUPPORTED'
    );
  }

  const challenge = new Uint8Array(32);
  globalThis.crypto.getRandomValues(challenge);
  const credentialIdBytes = base64ToBytes(binding.credentialIdB64);

  let assertion: Credential | null;
  try {
    assertion = await navigator.credentials.get({
      publicKey: {
        challenge: toArrayBuffer(challenge),
        rpId: binding.rpId,
        allowCredentials: [
          {
            type: 'public-key',
            id: toArrayBuffer(credentialIdBytes),
            transports: (binding.transports?.includes('internal')
              ? ['internal']
              : binding.transports?.length
                ? binding.transports
                : ['internal']) as AuthenticatorTransport[],
          },
        ],
        userVerification: 'required',
        timeout: 60_000,
      },
    });
  } catch (err) {
    throw mapWebAuthnDomError(err, 'unlock');
  }

  if (!assertion || !(assertion instanceof PublicKeyCredential)) {
    throw new BiometricAuthError(
      'Biometric verification did not return an assertion. Use your 6-digit PIN.',
      'VERIFICATION_FAILED'
    );
  }

  const returnedIdB64 = bytesToBase64(new Uint8Array(assertion.rawId));
  if (returnedIdB64 !== binding.credentialIdB64) {
    throw new BiometricAuthError(
      'Returned biometric credential does not match this vault.',
      'VERIFICATION_FAILED'
    );
  }

  const response = assertion.response as AuthenticatorAssertionResponse;
  const clientDataBytes = new Uint8Array(response.clientDataJSON);
  const authDataBytes = new Uint8Array(response.authenticatorData);
  const signatureBytes = new Uint8Array(response.signature);

  validateWebAuthnClientData({
    clientDataBytes,
    expectedType: 'webauthn.get',
    expectedChallengeBytes: challenge,
    expectedOrigin: window.location.origin,
  });

  await validateWebAuthnAuthenticatorData({
    authDataBytes,
    expectedRpId: binding.rpId,
  });

  if (binding.publicKeySpkiB64 && binding.publicKeyAlg) {
    await verifyWebAuthnAssertionSignature({
      publicKeySpkiB64: binding.publicKeySpkiB64,
      publicKeyAlg: binding.publicKeyAlg,
      authenticatorData: authDataBytes,
      clientDataJSON: clientDataBytes,
      signature: signatureBytes,
    });
  }
}
