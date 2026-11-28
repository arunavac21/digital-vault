import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  DatabaseBackup,
  FileText,
  Folder,
  KeyRound,
  Layers,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { formatBytes } from '../data/sampleVaultData';
import {
  getVaultThemeDefinition,
  resolveVaultThemeId,
} from '../data/vaultThemes';
import type {
  BackupProgress,
  ValidatedVaultBackup,
} from '../services/vaultBackup';
import { BottomSheetModal } from './BottomSheetModal';

interface RestoreBackupModalProps {
  open: boolean;
  filename: string;
  backup: ValidatedVaultBackup | null;
  isRestoring: boolean;
  progress: BackupProgress | null;
  errorMessage: string | null;
  onClose: () => void;
  onConfirmRestore: (
    mode: 'merge' | 'replace',
    applySettings: boolean
  ) => Promise<void>;
}

function formatExportDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const RestoreBackupModal: React.FC<RestoreBackupModalProps> = ({
  open,
  filename,
  backup,
  isRestoring,
  progress,
  errorMessage,
  onClose,
  onConfirmRestore,
}) => {
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [applySettings, setApplySettings] = useState(true);

  useEffect(() => {
    if (open) {
      setMode('merge');
      setApplySettings(true);
    }
  }, [open, filename]);

  if (!backup) return null;

  const { summary } = backup;
  const totalTrashed =
    summary.trashedFileCount +
    summary.trashedNoteCount +
    summary.trashedCredentialCount;
  const hasSettings =
    Boolean(backup.settings.theme) ||
    Boolean(backup.settings.accentTheme) ||
    Boolean(backup.settings.displayName) ||
    backup.settings.autoLockMinutes !== undefined;

  const settingsSummaryParts: string[] = [];
  if (backup.settings.theme || backup.settings.accentTheme) {
    const resolvedTheme = resolveVaultThemeId({
      theme: backup.settings.theme,
      accentTheme: backup.settings.accentTheme,
    });
    settingsSummaryParts.push(getVaultThemeDefinition(resolvedTheme).name);
  }
  if (backup.settings.displayName) {
    settingsSummaryParts.push(backup.settings.displayName);
  }
  if (backup.settings.autoLockMinutes !== undefined) {
    settingsSummaryParts.push(
      backup.settings.autoLockMinutes === 0
        ? 'Manual lock'
        : `${backup.settings.autoLockMinutes}m auto-lock`
    );
  }

  return (
    <BottomSheetModal
      open={open}
      onClose={() => {
        if (!isRestoring) onClose();
      }}
      title="Confirm Backup Restore"
      subtitle={`${filename} · Validated archive (v${backup.formatVersion})`}
    >
      <div className="space-y-4">
        {/* Archive Overview */}
        <div className="rounded-2xl vault-surface-subtle border p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="vault-text-muted">
              Exported {formatExportDate(backup.exportedAt)}
            </span>
            <span className="font-mono text-amber-700 dark:text-amber-300 tabular-nums">
              Unencrypted JSON · {formatBytes(summary.totalFileBytes)} files
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl vault-code-surface border px-3 py-2.5 flex items-center gap-2.5">
              <Folder className="w-4 h-4 vault-text-accent shrink-0" />
              <div className="min-w-0">
                <p className="font-semibold vault-text-primary tabular-nums">
                  {summary.folderCount} Folders
                </p>
                <p className="vault-text-muted tabular-nums">
                  {summary.fileCount} files ({summary.fileBlobCount} binaries)
                </p>
              </div>
            </div>

            <div className="rounded-xl vault-code-surface border px-3 py-2.5 flex items-center gap-2.5">
              <FileText className="w-4 h-4 vault-text-secondary-accent shrink-0" />
              <div className="min-w-0">
                <p className="font-semibold vault-text-primary tabular-nums">
                  {summary.noteCount} Notes
                </p>
                <p className="vault-text-muted tabular-nums">
                  {summary.noteCategoryCount} categories
                </p>
              </div>
            </div>

            <div className="rounded-xl vault-code-surface border px-3 py-2.5 flex items-center gap-2.5">
              <KeyRound className="w-4 h-4 vault-text-accent shrink-0" />
              <div className="min-w-0">
                <p className="font-semibold vault-text-primary tabular-nums">
                  {summary.credentialCount} Demo Entries
                </p>
                <p className="vault-text-muted">Fictional logins</p>
              </div>
            </div>

            <div className="rounded-xl vault-code-surface border px-3 py-2.5 flex items-center gap-2.5">
              <Trash2 className="w-4 h-4 vault-text-muted shrink-0" />
              <div className="min-w-0">
                <p className="font-semibold vault-text-primary tabular-nums">
                  {totalTrashed} Recycle Bin
                </p>
                <p className="vault-text-muted">Recoverable items</p>
              </div>
            </div>
          </div>
        </div>

        {/* Archive Warnings (if any) */}
        {backup.warnings.length > 0 && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-1 text-xs text-amber-900 dark:text-amber-200">
            {backup.warnings.map((w, i) => (
              <div key={i} className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        {/* Restore Mode Selection */}
        <div className="space-y-2">
          <p className="text-xs font-medium vault-text-secondary">
            Choose Restore Mode
          </p>
          <div className="grid grid-cols-1 gap-2.5">
            <button
              type="button"
              disabled={isRestoring}
              onClick={() => setMode('merge')}
              className={`min-h-[56px] w-full text-left rounded-xl border p-3.5 transition-all flex items-start gap-3 ${
                mode === 'merge'
                  ? 'vault-border-accent-soft vault-bg-accent-soft'
                  : 'vault-surface-subtle hover:border-[var(--vault-border-strong)]'
              }`}
            >
              <Layers
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  mode === 'merge' ? 'vault-text-accent' : 'vault-text-muted'
                }`}
              />
              <div className="space-y-0.5">
                <p className="text-sm font-medium vault-text-primary">
                  Merge with Existing Vault (Recommended)
                </p>
                <p className="text-xs vault-text-muted leading-relaxed">
                  Keeps all current vault items intact and imports only missing
                  folders, files, notes, and demo entries.
                </p>
              </div>
            </button>

            <button
              type="button"
              disabled={isRestoring}
              onClick={() => setMode('replace')}
              className={`min-h-[56px] w-full text-left rounded-xl border p-3.5 transition-all flex items-start gap-3 ${
                mode === 'replace'
                  ? 'border-rose-500/70 bg-rose-500/12'
                  : 'vault-surface-subtle hover:border-[var(--vault-border-strong)]'
              }`}
            >
              <RefreshCw
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  mode === 'replace' ? 'text-rose-600 dark:text-rose-400' : 'vault-text-muted'
                }`}
              />
              <div className="space-y-0.5">
                <p className="text-sm font-medium vault-text-primary">
                  Replace All Vault Data
                </p>
                <p className="text-xs vault-text-muted leading-relaxed">
                  Replaces current files, folders, notes, demo entries, and
                  Recycle Bin contents with this backup. Your current 6-digit
                  PIN lock remains unchanged.
                </p>
              </div>
            </button>
          </div>
        </div>

        {mode === 'replace' && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200 leading-relaxed"
          >
            <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <span>
              Replacing vault data permanently clears existing local files,
              notes, and demo entries that are not inside this backup file.
            </span>
          </div>
        )}

        {/* Settings Checkbox */}
        {hasSettings && (
          <label className="flex items-start gap-3 rounded-xl vault-surface-subtle border p-3.5 cursor-pointer">
            <input
              type="checkbox"
              disabled={isRestoring}
              checked={applySettings}
              onChange={(e) => setApplySettings(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border vault-input accent-[var(--vault-accent)]"
            />
            <div className="text-xs space-y-0.5">
              <p className="font-medium vault-text-secondary">
                Restore saved app preferences
              </p>
              <p className="vault-text-muted">
                {settingsSummaryParts.join(' · ')} (PIN secrets are never
                included)
              </p>
            </div>
          </label>
        )}

        {/* Restore Progress */}
        {isRestoring && progress && (
          <div className="rounded-xl vault-surface-subtle border p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="vault-text-secondary truncate flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 vault-text-accent animate-spin shrink-0" />
                <span className="truncate">{progress.stage}</span>
              </span>
              <span className="font-mono vault-text-accent tabular-nums shrink-0">
                {progress.percent}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                style={{ width: `${progress.percent}%` }}
                className="h-full vault-bg-accent transition-all duration-150"
              />
            </div>
          </div>
        )}

        {/* Error Display */}
        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 flex items-start gap-2 text-xs text-rose-800 dark:text-rose-200"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            disabled={isRestoring}
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium vault-text-secondary vault-hover-row disabled:opacity-45 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isRestoring}
            onClick={() => void onConfirmRestore(mode, applySettings)}
            className={`min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 disabled:opacity-50 transition-all ${
              mode === 'replace'
                ? 'bg-rose-600 text-white hover:bg-rose-500'
                : 'vault-btn-primary hover:brightness-110'
            }`}
          >
            {isRestoring ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <DatabaseBackup className="w-4 h-4" />
            )}
            <span>
              {isRestoring
                ? 'Restoring...'
                : mode === 'replace'
                ? 'Replace & Restore'
                : 'Merge & Restore'}
            </span>
          </button>
        </div>
      </div>
    </BottomSheetModal>
  );
};
