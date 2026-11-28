import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface BottomSheetModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export const BottomSheetModal: React.FC<BottomSheetModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center vault-modal-overlay backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vault-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg vault-glass rounded-t-3xl sm:rounded-2xl border vault-border-strong shadow-2xl overflow-hidden max-h-[88vh] flex flex-col transition-transform duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <div className="w-10 h-1 rounded-full bg-slate-400/60 dark:bg-slate-600/80" />
        </div>

        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b vault-border-default">
          <div className="min-w-0">
            <h2
              id="vault-modal-title"
              className="text-lg font-semibold vault-text-primary truncate"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs vault-text-muted mt-0.5 truncate">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[44px] min-w-[44px] -mr-2 -my-1 flex items-center justify-center rounded-xl vault-text-muted hover:text-[var(--vault-text)] vault-hover-row transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};
