import React from 'react';
import { PIN_LENGTH } from '../services/vaultCrypto';

interface PinIndicatorsProps {
  value: string;
  showDigits: boolean;
  hasError?: boolean;
  disabled?: boolean;
  label?: string;
}

export const PinIndicators: React.FC<PinIndicatorsProps> = ({
  value,
  showDigits,
  hasError = false,
  disabled = false,
  label = '6-digit PIN entry',
}) => {
  const slots = Array.from({ length: PIN_LENGTH }, (_, index) => {
    const digit = value[index] ?? '';
    const isFilled = digit !== '';
    const isActive = !disabled && index === value.length;

    return { index, digit, isFilled, isActive };
  });

  return (
    <div
      role="group"
      aria-label={`${label}, ${value.length} of ${PIN_LENGTH} digits entered`}
      className="grid grid-cols-6 gap-2 sm:gap-3 max-w-[320px] mx-auto w-full"
    >
      {slots.map(({ index, digit, isFilled, isActive }) => (
        <div
          key={index}
          aria-hidden="true"
          className={`h-13 sm:h-14 rounded-xl border flex items-center justify-center font-mono text-xl font-semibold transition-all duration-150 select-none ${
            hasError
              ? 'border-rose-500/80 bg-rose-500/10 text-rose-700 dark:text-rose-200 shadow-[0_0_14px_rgba(244,63,94,0.2)]'
              : isActive
                ? 'border-[var(--vault-accent)] vault-bg-accent-soft vault-text-primary shadow-[0_0_16px_rgba(var(--vault-accent-rgb),0.25)]'
                : isFilled
                  ? 'border-[var(--vault-accent)]/55 vault-surface-subtle vault-text-primary'
                  : 'vault-surface-subtle vault-border-strong vault-text-faint'
          }`}
        >
          {isFilled ? (
            showDigits ? (
              <span>{digit}</span>
            ) : (
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--vault-text)] shadow-[0_0_8px_rgba(var(--vault-accent-rgb),0.6)]" />
            )
          ) : (
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-700" />
          )}
        </div>
      ))}
    </div>
  );
};
