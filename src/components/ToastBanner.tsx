import React from 'react';
import { CheckCircle2, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'accent' | 'neutral';
}

interface ToastBannerProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export const ToastBanner: React.FC<ToastBannerProps> = ({ toast, onDismiss }) => {
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-sm z-50"
    >
      <div className="vault-glass vault-accent-border rounded-xl px-4 py-3 flex items-center justify-between gap-3 shadow-xl">
        <div className="flex items-center gap-2.5 min-w-0">
          {toast.tone === 'neutral' ? (
            <Info className="w-4 h-4 shrink-0 vault-text-secondary" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 vault-text-accent" />
          )}
          <span className="text-sm vault-text-primary truncate">{toast.text}</span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg vault-text-muted hover:text-[var(--vault-text)] vault-hover-row transition-colors shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
