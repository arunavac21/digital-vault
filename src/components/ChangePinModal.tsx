import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, Loader2 } from 'lucide-react';
import {
  PIN_LENGTH,
  changePinInVaultRecord,
  verifyPinAndUnlock,
} from '../services/vaultCrypto';
import { saveSecurityMetadata } from '../services/vaultSecurityDb';
import type { SecurityMetadata } from '../types/vault';
import { BottomSheetModal } from './BottomSheetModal';
import { PinIndicators } from './PinIndicators';
import { PinKeypad } from './PinKeypad';

interface ChangePinModalProps {
  open: boolean;
  securityMetadata: SecurityMetadata;
  onClose: () => void;
  onPinChanged: (updatedMeta: SecurityMetadata, newKey: CryptoKey) => void;
}

type ChangeStep = 'current' | 'new' | 'confirm';

export const ChangePinModal: React.FC<ChangePinModalProps> = ({
  open,
  securityMetadata,
  onClose,
  onPinChanged,
}) => {
  const [step, setStep] = useState<ChangeStep>('current');
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [showDigits, setShowDigits] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // Reset modal state whenever opened/closed
  useEffect(() => {
    if (open) {
      setStep('current');
      setCurrentPin('');
      setNewPin('');
      setPinInput('');
      setShowDigits(false);
      setErrorMsg(null);
      setIsBusy(false);
    }
  }, [open]);

  const handleDigit = useCallback(
    (digit: string) => {
      if (isBusy) return;
      setErrorMsg(null);
      setPinInput((prev) => (prev.length < PIN_LENGTH ? prev + digit : prev));
    },
    [isBusy]
  );

  const handleBackspace = useCallback(() => {
    if (isBusy) return;
    setErrorMsg(null);
    setPinInput((prev) => prev.slice(0, -1));
  }, [isBusy]);

  const verifyCurrentAndAdvance = useCallback(
    async (enteredCurrent: string) => {
      if (enteredCurrent.length !== PIN_LENGTH) {
        setErrorMsg('Please enter your complete 6-digit current PIN.');
        return;
      }
      setIsBusy(true);
      setErrorMsg(null);
      try {
        await verifyPinAndUnlock(enteredCurrent, securityMetadata);
        setCurrentPin(enteredCurrent);
        setPinInput('');
        setStep('new');
      } catch (err) {
        setPinInput('');
        if (err instanceof Error && err.message === 'INCORRECT_PIN') {
          setErrorMsg('Current PIN is incorrect. Please try again.');
        } else {
          setErrorMsg(
            err instanceof Error ? err.message : 'Unable to verify current PIN.'
          );
        }
      } finally {
        setIsBusy(false);
      }
    },
    [securityMetadata]
  );

  const advanceToConfirm = useCallback(
    (enteredNew: string) => {
      if (enteredNew.length !== PIN_LENGTH) {
        setErrorMsg('Please enter a complete 6-digit new PIN.');
        return;
      }
      if (enteredNew === currentPin) {
        setErrorMsg('New PIN must be different from your current PIN.');
        setPinInput('');
        return;
      }
      setErrorMsg(null);
      setNewPin(enteredNew);
      setPinInput('');
      setStep('confirm');
    },
    [currentPin]
  );

  const finalizePinChange = useCallback(
    async (confirmedNew: string) => {
      if (confirmedNew.length !== PIN_LENGTH) {
        setErrorMsg('Please enter all 6 digits to confirm your new PIN.');
        return;
      }
      if (confirmedNew !== newPin) {
        setErrorMsg('New PINs do not match. Please re-enter to confirm.');
        setPinInput('');
        return;
      }

      setIsBusy(true);
      setErrorMsg(null);
      try {
        const { metadata, vaultKey } = await changePinInVaultRecord(
          currentPin,
          confirmedNew,
          securityMetadata
        );
        await saveSecurityMetadata(metadata);
        setCurrentPin('');
        setNewPin('');
        setPinInput('');
        onPinChanged(metadata, vaultKey);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Failed to update PIN in IndexedDB.'
        );
      } finally {
        setIsBusy(false);
      }
    },
    [currentPin, newPin, securityMetadata, onPinChanged]
  );

  // Auto-advance when 6th digit is entered
  useEffect(() => {
    if (!open || pinInput.length !== PIN_LENGTH || isBusy) return;
    if (step === 'current') {
      void verifyCurrentAndAdvance(pinInput);
    } else if (step === 'confirm') {
      void finalizePinChange(pinInput);
    }
  }, [
    open,
    pinInput,
    step,
    isBusy,
    verifyCurrentAndAdvance,
    finalizePinChange,
  ]);

  // Keyboard support while modal is open
  useEffect(() => {
    if (!open) return;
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
        if (step === 'current') void verifyCurrentAndAdvance(pinInput);
        else if (step === 'new') advanceToConfirm(pinInput);
        else void finalizePinChange(pinInput);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    open,
    step,
    pinInput,
    handleDigit,
    handleBackspace,
    verifyCurrentAndAdvance,
    advanceToConfirm,
    finalizePinChange,
  ]);

  const stepMeta = {
    current: {
      subtitle: 'Step 1 of 3 · Verify your current 6-digit PIN',
      heading: 'Enter Current PIN',
    },
    new: {
      subtitle: 'Step 2 of 3 · Choose a new 6-digit PIN',
      heading: 'Enter New PIN',
    },
    confirm: {
      subtitle: 'Step 3 of 3 · Re-enter new PIN to confirm',
      heading: 'Confirm New PIN',
    },
  }[step];

  return (
    <BottomSheetModal
      open={open}
      onClose={onClose}
      title="Change Vault PIN"
      subtitle={stepMeta.subtitle}
    >
      <div className="space-y-5">
        <div className="text-center space-y-1">
          <h3 className="font-display text-lg font-semibold vault-text-primary">
            {stepMeta.heading}
          </h3>
          <p className="text-xs vault-text-muted">
            Re-wraps your local AES-GCM key with a fresh random salt.
          </p>
        </div>

        <PinIndicators
          value={pinInput}
          showDigits={showDigits}
          hasError={Boolean(errorMsg)}
          disabled={isBusy}
          label={stepMeta.heading}
        />

        <div className="min-h-[22px] flex items-center justify-center text-center">
          {isBusy ? (
            <p className="text-xs vault-text-accent flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>
                {step === 'current'
                  ? 'Verifying current PIN...'
                  : 'Updating encrypted PIN metadata...'}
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
          ) : (
            <p className="text-xs vault-text-faint tabular-nums">
              {pinInput.length}/6 digits entered
            </p>
          )}
        </div>

        <PinKeypad
          onDigit={handleDigit}
          onBackspace={handleBackspace}
          showDigits={showDigits}
          onToggleShow={() => setShowDigits((s) => !s)}
          disabled={isBusy}
        />

        <div className="flex items-center justify-between gap-2 pt-1">
          {step === 'new' ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setStep('current');
                setCurrentPin('');
                setPinInput('');
                setErrorMsg(null);
              }}
              className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium vault-text-secondary vault-hover-row flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          ) : step === 'confirm' ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setStep('new');
                setNewPin('');
                setPinInput('');
                setErrorMsg(null);
              }}
              className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium vault-text-secondary vault-hover-row flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Edit New PIN</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              onClick={onClose}
              className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium vault-text-muted hover:text-[var(--vault-text)] vault-hover-row"
            >
              Cancel
            </button>
          )}

          {step === 'current' && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void verifyCurrentAndAdvance(pinInput)}
              className={`min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold transition-all ${
                pinInput.length === PIN_LENGTH
                  ? 'vault-btn-primary hover:brightness-110'
                  : 'border vault-surface-btn vault-text-muted'
              }`}
            >
              Verify Current
            </button>
          )}

          {step === 'new' && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => advanceToConfirm(pinInput)}
              className={`min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold transition-all ${
                pinInput.length === PIN_LENGTH
                  ? 'vault-btn-primary hover:brightness-110'
                  : 'border vault-surface-btn vault-text-muted'
              }`}
            >
              Continue
            </button>
          )}

          {step === 'confirm' && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void finalizePinChange(pinInput)}
              className={`min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold transition-all ${
                pinInput.length === PIN_LENGTH
                  ? 'vault-btn-primary hover:brightness-110'
                  : 'border vault-surface-btn vault-text-muted'
              }`}
            >
              Save New PIN
            </button>
          )}
        </div>
      </div>
    </BottomSheetModal>
  );
};
