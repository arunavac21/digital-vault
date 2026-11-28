import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Fingerprint,
  Info,
  Loader2,
  Lock,
  Shield,
  ShieldCheck,
} from 'lucide-react';
import {
  authenticateWithBiometrics,
  BiometricAuthError,
  type BiometricSupportStatus,
  detectBiometricSupport,
  isBiometricUnlockReady,
} from '../services/vaultBiometrics';
import {
  PIN_LENGTH,
  createPinVaultRecord,
  verifyPinAndUnlock,
} from '../services/vaultCrypto';
import { saveSecurityMetadata } from '../services/vaultSecurityDb';
import type { SecurityMetadata } from '../types/vault';
import { PinIndicators } from './PinIndicators';
import { PinKeypad } from './PinKeypad';

export type UnlockSuccessPayload =
  | {
      method: 'pin';
      vaultKey: CryptoKey;
      metadata: SecurityMetadata;
    }
  | {
      method: 'biometric';
      metadata: SecurityMetadata;
    };

interface LockScreenProps {
  mode: 'setup' | 'unlock';
  securityMetadata: SecurityMetadata | null;
  lockReason?: string | null;
  onUnlockSuccess: (payload: UnlockSuccessPayload) => void;
}

const MAX_ATTEMPTS_BEFORE_COOLDOWN = 5;
const COOLDOWN_SECONDS = 15;

export const LockScreen: React.FC<LockScreenProps> = ({
  mode,
  securityMetadata,
  lockReason,
  onUnlockSuccess,
}) => {
  const [setupStep, setSetupStep] = useState<'enter' | 'confirm'>('enter');
  const [firstPin, setFirstPin] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [showDigits, setShowDigits] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [biometricNotice, setBiometricNotice] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [busyMode, setBusyMode] = useState<'pin' | 'biometric'>('pin');
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [showLimitsInfo, setShowLimitsInfo] = useState(false);
  const [biometricSupport, setBiometricSupport] =
    useState<BiometricSupportStatus>({
      checked: false,
      supported: false,
    });

  // Cooldown timer for repeated failed unlock attempts
  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownLeft]);

  // Verify genuine device/browser WebAuthn capability when biometric unlock is configured
  const biometricBinding = securityMetadata?.biometric;
  const isBiometricConfigured = Boolean(
    mode === 'unlock' && biometricBinding?.enabled && biometricBinding.credentialIdB64
  );

  useEffect(() => {
    if (!isBiometricConfigured) {
      setBiometricSupport({ checked: true, supported: false });
      return;
    }

    let active = true;
    void detectBiometricSupport().then((status) => {
      if (!active) return;
      setBiometricSupport(status);
    });
    return () => {
      active = false;
    };
  }, [isBiometricConfigured]);

  const currentHostname =
    typeof window !== 'undefined' ? window.location.hostname : '';
  const biometricMatchesDomain = Boolean(
    biometricBinding?.rpId && biometricBinding.rpId === currentHostname
  );
  const canUseBiometricUnlock =
    mode === 'unlock' &&
    isBiometricUnlockReady({
      binding: biometricBinding,
      support: biometricSupport,
      hostname: currentHostname,
    });

  const handleDigit = useCallback(
    (digit: string) => {
      if (isBusy || cooldownLeft > 0) return;
      setErrorMsg(null);
      setBiometricNotice(null);
      setPinInput((prev) => (prev.length < PIN_LENGTH ? prev + digit : prev));
    },
    [isBusy, cooldownLeft]
  );

  const handleBackspace = useCallback(() => {
    if (isBusy || cooldownLeft > 0) return;
    setErrorMsg(null);
    setPinInput((prev) => prev.slice(0, -1));
  }, [isBusy, cooldownLeft]);

  const submitUnlock = useCallback(
    async (pinToVerify: string) => {
      if (!securityMetadata) {
        setErrorMsg('Security metadata is unavailable. Please reload the app.');
        return;
      }
      if (pinToVerify.length !== PIN_LENGTH) {
        setErrorMsg('Please enter all 6 digits.');
        return;
      }

      setBusyMode('pin');
      setIsBusy(true);
      setErrorMsg(null);
      setBiometricNotice(null);
      try {
        const vaultKey = await verifyPinAndUnlock(
          pinToVerify,
          securityMetadata
        );
        setPinInput('');
        setFailedAttempts(0);
        onUnlockSuccess({
          method: 'pin',
          vaultKey,
          metadata: securityMetadata,
        });
      } catch (err) {
        setPinInput('');
        if (err instanceof Error && err.message === 'INCORRECT_PIN') {
          const nextAttempts = failedAttempts + 1;
          setFailedAttempts(nextAttempts);
          if (nextAttempts >= MAX_ATTEMPTS_BEFORE_COOLDOWN) {
            setCooldownLeft(COOLDOWN_SECONDS);
            setErrorMsg(
              `Incorrect PIN (${nextAttempts} failed attempts). Please wait ${COOLDOWN_SECONDS} seconds.`
            );
          } else {
            setErrorMsg(
              'Incorrect PIN. Please check your 6-digit code and try again.'
            );
          }
        } else {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Unable to verify PIN in this browser context.'
          );
        }
      } finally {
        setIsBusy(false);
      }
    },
    [securityMetadata, failedAttempts, onUnlockSuccess]
  );

  const handleBiometricUnlock = useCallback(async () => {
    if (
      !securityMetadata ||
      !biometricBinding?.enabled ||
      !canUseBiometricUnlock ||
      isBusy ||
      cooldownLeft > 0
    ) {
      return;
    }

    setBusyMode('biometric');
    setIsBusy(true);
    setErrorMsg(null);
    setBiometricNotice(null);

    try {
      await authenticateWithBiometrics(biometricBinding);
      setPinInput('');
      setFailedAttempts(0);
      onUnlockSuccess({
        method: 'biometric',
        metadata: securityMetadata,
      });
    } catch (err) {
      if (err instanceof BiometricAuthError) {
        if (err.code === 'CANCELLED') {
          setBiometricNotice(
            'Biometric prompt cancelled. Enter your 6-digit PIN to unlock.'
          );
        } else {
          setBiometricNotice(err.message);
        }
      } else {
        setBiometricNotice(
          'Biometric verification could not be completed. Use your 6-digit PIN to unlock.'
        );
      }
    } finally {
      setIsBusy(false);
    }
  }, [
    securityMetadata,
    biometricBinding,
    canUseBiometricUnlock,
    isBusy,
    cooldownLeft,
    onUnlockSuccess,
  ]);

  const handleSetupContinue = useCallback(() => {
    if (pinInput.length !== PIN_LENGTH) {
      setErrorMsg('Please enter a complete 6-digit PIN before continuing.');
      return;
    }
    setErrorMsg(null);
    setFirstPin(pinInput);
    setPinInput('');
    setSetupStep('confirm');
  }, [pinInput]);

  const submitSetupConfirm = useCallback(
    async (confirmPin: string) => {
      if (confirmPin.length !== PIN_LENGTH) {
        setErrorMsg('Please enter all 6 digits to confirm your PIN.');
        return;
      }
      if (confirmPin !== firstPin) {
        setErrorMsg('PINs do not match. Re-enter the 6-digit PIN to confirm.');
        setPinInput('');
        return;
      }

      setBusyMode('pin');
      setIsBusy(true);
      setErrorMsg(null);
      try {
        const { metadata, vaultKey } = await createPinVaultRecord(confirmPin, 5);
        await saveSecurityMetadata(metadata);
        setFirstPin('');
        setPinInput('');
        onUnlockSuccess({
          method: 'pin',
          vaultKey,
          metadata,
        });
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Could not store security metadata in IndexedDB.'
        );
      } finally {
        setIsBusy(false);
      }
    },
    [firstPin, onUnlockSuccess]
  );

  // Auto-verify when the 6th digit is entered in Unlock mode or Setup Confirm step
  useEffect(() => {
    if (pinInput.length !== PIN_LENGTH || isBusy || cooldownLeft > 0) return;
    if (mode === 'unlock') {
      void submitUnlock(pinInput);
    } else if (mode === 'setup' && setupStep === 'confirm') {
      void submitSetupConfirm(pinInput);
    }
  }, [
    pinInput,
    mode,
    setupStep,
    isBusy,
    cooldownLeft,
    submitUnlock,
    submitSetupConfirm,
  ]);

  // Physical keyboard support (0-9, Backspace, Enter)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (mode === 'setup' && setupStep === 'enter') {
          handleSetupContinue();
        } else if (mode === 'setup' && setupStep === 'confirm') {
          void submitSetupConfirm(pinInput);
        } else if (mode === 'unlock') {
          void submitUnlock(pinInput);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleDigit,
    handleBackspace,
    mode,
    setupStep,
    pinInput,
    handleSetupContinue,
    submitSetupConfirm,
    submitUnlock,
  ]);

  const handleBackToEnter = () => {
    setSetupStep('enter');
    setFirstPin('');
    setPinInput('');
    setErrorMsg(null);
  };

  return (
    <div className="min-h-screen vault-app-bg vault-grid-backdrop flex flex-col items-center justify-center px-4 py-6 sm:py-10">
      <div className="w-full max-w-md space-y-5">
        {/* Brand Identity */}
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl vault-bg-accent-soft border vault-border-accent-soft vault-accent-glow flex items-center justify-center mx-auto">
            {mode === 'setup' ? (
              <ShieldCheck className="w-6 h-6 vault-text-accent" />
            ) : (
              <Shield className="w-6 h-6 vault-text-accent" />
            )}
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-wider vault-text-primary">
            DIGITAL VAULT
          </h1>
          <p className="text-xs vault-text-muted">
            Your Digital World. One Secure Place.
          </p>
        </div>

        {/* Main PIN Card */}
        <section className="vault-glass vault-accent-border rounded-3xl p-5 sm:p-7 space-y-6">
          <div className="text-center space-y-1.5">
            {mode === 'setup' ? (
              <>
                <p className="text-xs font-medium vault-text-accent">
                  First-Time Setup · Step {setupStep === 'enter' ? '1' : '2'} of
                  2
                </p>
                <h2 className="font-display text-xl font-semibold vault-text-primary">
                  {setupStep === 'enter'
                    ? 'Create a 6-Digit PIN'
                    : 'Confirm Your 6-Digit PIN'}
                </h2>
                <p className="text-xs vault-text-muted">
                  {setupStep === 'enter'
                    ? 'Choose 6 digits to protect local access to your vault.'
                    : 'Re-enter the same 6 digits to verify.'}
                </p>
              </>
            ) : (
              <>
                <div className="inline-flex items-center gap-1.5 text-xs font-medium vault-text-accent">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Vault Locked</span>
                </div>
                <h2 className="font-display text-xl font-semibold vault-text-primary">
                  Enter Your 6-Digit PIN
                </h2>
                <p className="text-xs vault-text-muted">
                  {lockReason || 'Enter your PIN to unlock DIGITAL VAULT.'}
                </p>
              </>
            )}
          </div>

          {/* 6 Separate PIN Input Indicators */}
          <PinIndicators
            value={pinInput}
            showDigits={showDigits}
            hasError={Boolean(errorMsg)}
            disabled={isBusy || cooldownLeft > 0}
            label={
              mode === 'setup'
                ? setupStep === 'enter'
                  ? 'Create 6-digit PIN'
                  : 'Confirm 6-digit PIN'
                : 'Unlock 6-digit PIN'
            }
          />

          {/* Status / Validation Message */}
          <div className="min-h-[24px] flex items-center justify-center text-center">
            {isBusy ? (
              <p className="text-xs vault-text-accent flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>
                  {busyMode === 'biometric'
                    ? 'Waiting for device biometric verification...'
                    : mode === 'setup'
                      ? 'Deriving PBKDF2 key and saving to IndexedDB...'
                      : 'Verifying PIN with Web Crypto...'}
                </span>
              </p>
            ) : cooldownLeft > 0 ? (
              <p
                role="alert"
                className="text-xs text-rose-600 dark:text-rose-300 flex items-center gap-1.5"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span className="tabular-nums">
                  Too many attempts. Wait {cooldownLeft}s to retry.
                </span>
              </p>
            ) : errorMsg ? (
              <p
                role="alert"
                className="text-xs text-rose-600 dark:text-rose-300 flex items-center gap-1.5"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{errorMsg}</span>
              </p>
            ) : biometricNotice ? (
              <p
                role="status"
                className="text-xs text-amber-700 dark:text-amber-300 flex items-center gap-1.5"
              >
                <Info className="w-3.5 h-3.5 shrink-0" />
                <span>{biometricNotice}</span>
              </p>
            ) : (
              <p className="text-xs vault-text-faint">
                Tap the keypad or use your keyboard digits
              </p>
            )}
          </div>

          {/* Numeric Keypad */}
          <PinKeypad
            onDigit={handleDigit}
            onBackspace={handleBackspace}
            showDigits={showDigits}
            onToggleShow={() => setShowDigits((s) => !s)}
            disabled={isBusy || cooldownLeft > 0}
          />

          {/* Optional WebAuthn Biometric Unlock (only when configured & supported on current device/domain) */}
          {isBiometricConfigured && (
            <div className="pt-1 border-t vault-border-default space-y-2">
              {canUseBiometricUnlock ? (
                <button
                  type="button"
                  disabled={isBusy || cooldownLeft > 0}
                  onClick={() => void handleBiometricUnlock()}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl vault-bg-accent-soft border vault-border-accent-soft text-sm font-semibold vault-text-accent hover:brightness-110 disabled:opacity-50 flex items-center justify-center gap-2 transition-all"
                >
                  {isBusy && busyMode === 'biometric' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Fingerprint className="w-4 h-4" />
                  )}
                  <span>Unlock with Biometrics</span>
                </button>
              ) : biometricSupport.checked ? (
                <p className="text-[11px] vault-text-muted text-center leading-relaxed">
                  {!biometricMatchesDomain
                    ? 'Biometric unlock was configured on another domain. Enter your 6-digit PIN to unlock.'
                    : biometricSupport.reason ||
                      'Biometric unlock is unavailable in this browser context. Use your 6-digit PIN.'}
                </p>
              ) : null}
            </div>
          )}

          {/* Step Controls for First-Time Setup */}
          {mode === 'setup' && (
            <div className="flex items-center justify-between gap-3 pt-1">
              {setupStep === 'confirm' ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleBackToEnter}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium vault-text-secondary vault-hover-row flex items-center gap-1.5 transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Change First PIN</span>
                </button>
              ) : (
                <span className="text-xs vault-text-faint tabular-nums">
                  {pinInput.length}/6 digits
                </span>
              )}

              {setupStep === 'enter' ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleSetupContinue}
                  className={`min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold transition-all ${
                    pinInput.length === PIN_LENGTH
                      ? 'vault-btn-primary hover:brightness-110'
                      : 'border vault-surface-btn vault-text-muted'
                  }`}
                >
                  Continue
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void submitSetupConfirm(pinInput)}
                  className={`min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold transition-all ${
                    pinInput.length === PIN_LENGTH
                      ? 'vault-btn-primary hover:brightness-110'
                      : 'border vault-surface-btn vault-text-muted'
                  }`}
                >
                  Confirm PIN
                </button>
              )}
            </div>
          )}
        </section>

        {/* Honest Browser Security Disclosure */}
        <div className="text-center space-y-2">
          <button
            type="button"
            onClick={() => setShowLimitsInfo((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs vault-text-muted hover:text-[var(--vault-text)] transition-colors py-1"
          >
            <Info className="w-3.5 h-3.5" />
            <span>
              {showLimitsInfo
                ? 'Hide local security notes'
                : 'About local Web Crypto PIN & biometric security'}
            </span>
          </button>

          {showLimitsInfo && (
            <div className="vault-glass rounded-2xl p-4 text-left text-xs vault-text-secondary space-y-1.5 leading-relaxed">
              <p className="font-medium vault-text-primary">
                Browser-Based Local Security Notice
              </p>
              <p>
                Your PIN is never stored in plaintext. It derives a key using
                Web Crypto PBKDF2-SHA256 (310,000 iterations) with a random salt
                to wrap an AES-GCM key in IndexedDB.
              </p>
              <p className="vault-text-muted">
                When enabled, optional biometric unlock uses WebAuthn platform
                authentication handled by your device OS. No fingerprints, facial
                data, or biometric secrets are collected or stored by DIGITAL VAULT.
              </p>
              <p className="vault-text-muted">
                Limitations: This local browser lock is not equivalent to a
                professionally audited password manager or hardware enclave. A
                6-digit PIN has a limited search space if local device storage is
                extracted, and clearing browser data removes your lock setup.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
