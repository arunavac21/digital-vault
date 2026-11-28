import React from 'react';
import { Delete, Eye, EyeOff } from 'lucide-react';

interface PinKeypadProps {
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  showDigits: boolean;
  onToggleShow: () => void;
  disabled?: boolean;
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export const PinKeypad: React.FC<PinKeypadProps> = ({
  onDigit,
  onBackspace,
  showDigits,
  onToggleShow,
  disabled = false,
}) => {
  return (
    <div
      className="grid grid-cols-3 gap-2.5 sm:gap-3 max-w-[300px] mx-auto w-full select-none"
      role="group"
      aria-label="PIN number pad"
    >
      {DIGITS.map((digit) => (
        <button
          key={digit}
          type="button"
          disabled={disabled}
          onClick={() => onDigit(digit)}
          className="min-h-[54px] sm:min-h-[56px] rounded-2xl vault-glass hover:border-[var(--vault-accent)]/50 vault-hover-row active:scale-95 disabled:opacity-45 disabled:pointer-events-none font-display text-xl font-semibold vault-text-primary transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)]"
        >
          {digit}
        </button>
      ))}

      <button
        type="button"
        disabled={disabled}
        onClick={onToggleShow}
        aria-pressed={showDigits}
        aria-label={showDigits ? 'Hide PIN digits' : 'Show PIN digits'}
        className="min-h-[54px] sm:min-h-[56px] rounded-2xl vault-surface-subtle border vault-border-default hover:border-[var(--vault-accent)]/40 vault-hover-row active:scale-95 disabled:opacity-45 flex items-center justify-center gap-1.5 text-xs font-medium vault-text-secondary transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)]"
      >
        {showDigits ? (
          <>
            <EyeOff className="w-4 h-4 vault-text-accent" />
            <span>Hide</span>
          </>
        ) : (
          <>
            <Eye className="w-4 h-4 vault-text-muted" />
            <span>Show</span>
          </>
        )}
      </button>

      <button
        type="button"
        disabled={disabled}
        onClick={() => onDigit('0')}
        className="min-h-[54px] sm:min-h-[56px] rounded-2xl vault-glass hover:border-[var(--vault-accent)]/50 vault-hover-row active:scale-95 disabled:opacity-45 disabled:pointer-events-none font-display text-xl font-semibold vault-text-primary transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)]"
      >
        0
      </button>

      <button
        type="button"
        disabled={disabled}
        onClick={onBackspace}
        aria-label="Delete last digit"
        className="min-h-[54px] sm:min-h-[56px] rounded-2xl vault-surface-subtle border vault-border-default hover:border-[var(--vault-accent)]/40 vault-hover-row active:scale-95 disabled:opacity-45 flex items-center justify-center vault-text-secondary hover:text-[var(--vault-text)] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)]"
      >
        <Delete className="w-5 h-5" />
      </button>
    </div>
  );
};
