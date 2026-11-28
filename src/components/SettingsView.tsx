import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  DatabaseBackup,
  Download,
  Fingerprint,
  History,
  Info,
  KeyRound,
  Loader2,
  Lock,
  Palette,
  ShieldCheck,
  UploadCloud,
  User,
} from 'lucide-react';
import { VAULT_THEMES } from '../data/vaultThemes';
import type { BackupProgress } from '../services/vaultBackup';
import type { BiometricSupportStatus } from '../services/vaultBiometrics';
import type {
  AutoLockMinutes,
  BiometricCredentialBinding,
  StorageEstimateInfo,
  TrashedVaultFile,
  VaultFile,
  VaultProfile,
  VaultThemeId,
} from '../types/vault';
import { FileVaultStorageChart } from './FileVaultStorageChart';

export interface BackupBannerState {
  tone: 'success' | 'error';
  message: string;
  detail?: string;
}

interface SettingsViewProps {
  profile: VaultProfile;
  theme: VaultThemeId;
  autoLockMinutes: AutoLockMinutes;
  biometricBinding?: BiometricCredentialBinding;
  biometricSupport: BiometricSupportStatus;
  biometricBusy: boolean;
  biometricStatus: BackupBannerState | null;
  activityCount: number;
  files: VaultFile[];
  trashedFiles: TrashedVaultFile[];
  storageEstimate: StorageEstimateInfo;
  isExportingBackup: boolean;
  isValidatingBackup: boolean;
  backupProgress: BackupProgress | null;
  backupStatus: BackupBannerState | null;
  onChangeTheme: (theme: VaultThemeId) => void;
  onChangeAutoLock: (minutes: AutoLockMinutes) => void;
  onEnableBiometricUnlock: () => Promise<void>;
  onDisableBiometricUnlock: () => Promise<void>;
  onDismissBiometricStatus: () => void;
  onOpenChangePin: () => void;
  onLockVaultNow: () => void;
  onUpdateProfileName: (name: string) => void;
  onOpenBackupPreview: () => void;
  onExportBackup: () => Promise<void>;
  onSelectBackupFile: (file: File) => Promise<void>;
  onDismissBackupStatus: () => void;
  onOpenActivityLog: () => void;
  onOpenRecycleBin: () => void;
  onResetSampleData: () => void;
}

const AUTO_LOCK_OPTIONS: { value: AutoLockMinutes; label: string }[] = [
  { value: 1, label: '1 minute' },
  { value: 5, label: '5 minutes' },
  { value: 15, label: '15 minutes' },
  { value: 30, label: '30 minutes' },
  { value: 0, label: 'Manual & reload only' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  profile,
  theme,
  autoLockMinutes,
  biometricBinding,
  biometricSupport,
  biometricBusy,
  biometricStatus,
  activityCount,
  files,
  trashedFiles,
  storageEstimate,
  isExportingBackup,
  isValidatingBackup,
  backupProgress,
  backupStatus,
  onChangeTheme,
  onChangeAutoLock,
  onEnableBiometricUnlock,
  onDisableBiometricUnlock,
  onDismissBiometricStatus,
  onOpenChangePin,
  onLockVaultNow,
  onUpdateProfileName,
  onOpenBackupPreview,
  onExportBackup,
  onSelectBackupFile,
  onDismissBackupStatus,
  onOpenActivityLog,
  onOpenRecycleBin,
  onResetSampleData,
}) => {
  const [nameInput, setNameInput] = useState(profile.displayName);
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setNameInput(profile.displayName);
  }, [profile.displayName]);

  const handleProfileSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (trimmed) {
      onUpdateProfileName(trimmed);
    }
  };

  const handleBackupFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await onSelectBackupFile(file);
  };

  const backupBusy = isExportingBackup || isValidatingBackup;
  const activeThemeDef =
    VAULT_THEMES.find((item) => item.id === theme) ?? VAULT_THEMES[0];

  return (
    <div className="space-y-5 w-full">
      <div>
        <h2 className="font-display text-2xl font-bold vault-text-primary">
          Settings
        </h2>
        <p className="text-xs vault-text-muted mt-0.5">
          PIN lock controls, auto-lock timing, appearance themes, backups, and vault info
        </p>
      </div>

      {/* 1. Theme Selection */}
      <section
        aria-labelledby="settings-themes-heading"
        className="vault-glass vault-accent-border rounded-2xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Palette className="w-4 h-4 vault-text-accent" />
            <h3
              id="settings-themes-heading"
              className="font-display text-base font-semibold vault-text-primary"
            >
              Theme
            </h3>
          </div>
          <span className="text-xs font-medium vault-text-accent">
            Active: {activeThemeDef.name}
          </span>
        </div>

        <p className="text-xs vault-text-muted">
          Choose your preferred interface theme. Your selection is saved locally
          in IndexedDB and persists across reloads without modifying vault files,
          notes, or demo entries.
        </p>

        <div
          role="radiogroup"
          aria-label="Application themes"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3"
        >
          {VAULT_THEMES.map((item) => {
            const isActive = item.id === theme;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={isActive}
                onClick={() => onChangeTheme(item.id)}
                className={`group rounded-2xl border p-3.5 text-left flex flex-col gap-3 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)] ${
                  isActive
                    ? 'vault-bg-accent-soft vault-accent-border'
                    : 'vault-surface-subtle hover:border-[var(--vault-accent)]/45'
                }`}
              >
                {/* Miniature Theme UI Preview */}
                <div
                  aria-hidden="true"
                  style={{
                    backgroundColor: item.preview.canvas,
                    borderColor: item.preview.border,
                  }}
                  className="w-full h-20 rounded-xl border p-2 flex gap-2 overflow-hidden shadow-inner"
                >
                  {/* Mini Sidebar */}
                  <div
                    style={{ backgroundColor: item.preview.sidebar }}
                    className="w-6 rounded-lg p-1 flex flex-col items-center gap-1 shrink-0"
                  >
                    <span
                      style={{ backgroundColor: item.preview.accent }}
                      className="w-3 h-3 rounded-md"
                    />
                    <span
                      style={{ backgroundColor: item.preview.muted, opacity: 0.45 }}
                      className="w-2.5 h-1 rounded-full"
                    />
                    <span
                      style={{ backgroundColor: item.preview.muted, opacity: 0.35 }}
                      className="w-2.5 h-1 rounded-full"
                    />
                  </div>

                  {/* Mini Content Cards */}
                  <div className="flex-1 flex flex-col justify-between gap-1.5 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        style={{ backgroundColor: item.preview.text, opacity: 0.85 }}
                        className="h-1.5 w-14 rounded-full"
                      />
                      <span
                        style={{ backgroundColor: item.preview.accent }}
                        className="h-2.5 w-6 rounded-md"
                      />
                    </div>

                    <div
                      style={{
                        backgroundColor: item.preview.card,
                        borderColor: item.preview.border,
                      }}
                      className="flex-1 rounded-lg border px-2 py-1.5 flex items-center justify-between gap-2"
                    >
                      <div className="space-y-1">
                        <span
                          style={{ backgroundColor: item.preview.text, opacity: 0.85 }}
                          className="block h-1.5 w-12 rounded-full"
                        />
                        <span
                          style={{ backgroundColor: item.preview.muted, opacity: 0.6 }}
                          className="block h-1 w-9 rounded-full"
                        />
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          style={{ backgroundColor: item.preview.accent }}
                          className="w-2.5 h-2.5 rounded-full"
                        />
                        <span
                          style={{ backgroundColor: item.preview.secondary }}
                          className="w-2.5 h-2.5 rounded-full"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Theme Title & Active Status */}
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold vault-text-primary truncate">
                      {item.name}
                    </p>
                    <p className="text-[11px] vault-text-muted leading-snug mt-0.5 line-clamp-2">
                      {item.description}
                    </p>
                  </div>

                  {isActive && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md vault-btn-primary text-[11px] font-semibold shrink-0">
                      <Check className="w-3 h-3" />
                      <span>Active</span>
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Profile Placeholder */}
      <section className="vault-glass rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <User className="w-4 h-4 vault-text-accent" />
          <h3 className="font-display text-base font-semibold vault-text-primary">
            Profile (Sample Placeholder)
          </h3>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <img
            src={profile.avatarUrl}
            alt={profile.displayName}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-2xl object-cover border vault-border-strong vault-surface-subtle shrink-0"
          />
          <form
            onSubmit={handleProfileSave}
            className="flex-1 flex flex-col sm:flex-row gap-2.5"
          >
            <div className="flex-1">
              <label
                htmlFor="profile-display-name"
                className="block text-xs vault-text-muted mb-1"
              >
                Display Name (Session Preview)
              </label>
              <input
                id="profile-display-name"
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                maxLength={40}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border vault-input text-sm"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="min-h-[44px] px-4 py-2 rounded-xl vault-bg-accent-soft border vault-border-accent-soft text-sm font-medium vault-text-accent hover:brightness-110 transition-all whitespace-nowrap"
              >
                Update Preview
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* 3. Security & App Lock (Phase 2) */}
      <section className="vault-glass rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 vault-text-accent" />
            <h3 className="font-display text-base font-semibold vault-text-primary">
              Security & App Lock
            </h3>
          </div>
          <span className="text-xs font-medium vault-text-accent">
            6-Digit PIN Active
          </span>
        </div>

        <p className="text-xs vault-text-secondary leading-relaxed">
          PIN verification uses Web Crypto PBKDF2-SHA256 (310,000 iterations)
          with a random salt and AES-GCM key wrapping stored in IndexedDB. Your
          PIN is never stored in plaintext, and reloading the page always locks
          the vault.
        </p>

        {/* PIN Actions */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onOpenChangePin}
            className="min-h-[44px] px-4 py-2 rounded-xl vault-btn-primary text-sm font-semibold hover:brightness-110 flex items-center gap-2 transition-all"
          >
            <KeyRound className="w-4 h-4" />
            <span>Change PIN</span>
          </button>

          <button
            type="button"
            onClick={onLockVaultNow}
            className="min-h-[44px] px-4 py-2 rounded-xl border vault-surface-btn hover:border-[var(--vault-accent)]/50 text-sm font-medium flex items-center gap-2 transition-colors"
          >
            <Lock className="w-4 h-4 vault-text-accent" />
            <span>Lock Vault Now</span>
          </button>
        </div>

        {/* Auto-Lock Setting */}
        <div className="pt-3 border-t vault-border-default space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-medium vault-text-secondary">
            <Clock className="w-4 h-4 vault-text-secondary-accent" />
            <label htmlFor="auto-lock-select">Inactivity Auto-Lock</label>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <select
              id="auto-lock-select"
              value={autoLockMinutes}
              onChange={(e) =>
                onChangeAutoLock(Number(e.target.value) as AutoLockMinutes)
              }
              className="min-h-[44px] px-3.5 py-2 rounded-xl border vault-select text-sm sm:w-64"
            >
              {AUTO_LOCK_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="text-xs vault-text-muted">
              {autoLockMinutes === 0
                ? 'Locks when you tap Lock or reload the page.'
                : `Locks automatically after ${autoLockMinutes} ${
                    autoLockMinutes === 1 ? 'minute' : 'minutes'
                  } of inactivity and on every reload.`}
            </p>
          </div>
        </div>

        {/* Optional Biometric Unlock (WebAuthn Platform Authenticator) */}
        <div className="pt-3 border-t vault-border-default space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium vault-text-secondary">
              <Fingerprint className="w-4 h-4 vault-text-accent" />
              <span>Biometric Unlock (Optional)</span>
            </div>
            <span
              className={`text-xs font-medium ${
                biometricBinding?.enabled
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : biometricSupport.checked && !biometricSupport.supported
                    ? 'vault-text-muted'
                    : 'vault-text-accent'
              }`}
            >
              {biometricBinding?.enabled
                ? 'Enabled on this device'
                : !biometricSupport.checked
                  ? 'Checking device support...'
                  : biometricSupport.supported
                    ? 'Supported · Off'
                    : 'Unsupported on this browser/device'}
            </span>
          </div>

          <p className="text-xs vault-text-secondary leading-relaxed">
            Use your device&apos;s built-in WebAuthn platform authenticator
            (Fingerprint, Face ID, Touch ID, or Windows Hello) to unlock
            quickly. Your 6-digit PIN always remains active as the primary
            fallback.
          </p>

          {biometricSupport.checked && !biometricSupport.supported && (
            <div className="rounded-xl vault-surface-subtle border p-3 flex items-start gap-2.5 text-xs vault-text-secondary leading-relaxed">
              <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold vault-text-primary">
                  Biometric authentication is unavailable here
                </p>
                <p className="vault-text-muted mt-0.5">
                  {biometricSupport.reason ||
                    'This browser or device does not expose a user-verifying platform authenticator.'}
                </p>
              </div>
            </div>
          )}

          {biometricBinding?.enabled &&
            biometricSupport.checked &&
            biometricSupport.supported &&
            typeof window !== 'undefined' &&
            biometricBinding.rpId !== window.location.hostname && (
              <div className="rounded-xl vault-surface-subtle border p-3 flex items-start gap-2.5 text-xs vault-text-secondary leading-relaxed">
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold vault-text-primary">
                    Biometric credential registered on a different domain
                  </p>
                  <p className="vault-text-muted mt-0.5">
                    Disable and re-enable biometric unlock here to bind a local
                    WebAuthn passkey for this host.
                  </p>
                </div>
              </div>
            )}

          <div className="flex flex-wrap items-center gap-3">
            {biometricBinding?.enabled ? (
              <button
                type="button"
                disabled={biometricBusy}
                onClick={() => void onDisableBiometricUnlock()}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 disabled:opacity-55 text-sm font-medium flex items-center gap-2 transition-colors"
              >
                {biometricBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Fingerprint className="w-4 h-4" />
                )}
                <span>
                  {biometricBusy
                    ? 'Updating...'
                    : 'Disable Biometric Unlock'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={
                  biometricBusy ||
                  !biometricSupport.checked ||
                  !biometricSupport.supported
                }
                onClick={() => void onEnableBiometricUnlock()}
                className="min-h-[44px] px-4 py-2 rounded-xl vault-bg-accent-soft border vault-border-accent-soft text-sm font-medium vault-text-accent hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed flex items-center gap-2 transition-all"
              >
                {biometricBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Fingerprint className="w-4 h-4" />
                )}
                <span>
                  {biometricBusy
                    ? 'Verify on Device...'
                    : 'Enable Biometric Unlock'}
                </span>
              </button>
            )}

            {biometricBinding?.enabled && (
              <span className="text-xs vault-text-muted">
                Verified{' '}
                {new Date(biometricBinding.enabledAt).toLocaleDateString()}
              </span>
            )}
          </div>

          {biometricStatus && (
            <div
              role={biometricStatus.tone === 'error' ? 'alert' : 'status'}
              className={`rounded-xl border p-3 flex items-start justify-between gap-3 text-xs ${
                biometricStatus.tone === 'error'
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200'
                  : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
              }`}
            >
              <div className="flex items-start gap-2 min-w-0">
                {biometricStatus.tone === 'error' ? (
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                )}
                <div className="space-y-0.5 min-w-0">
                  <p className="font-semibold">{biometricStatus.message}</p>
                  {biometricStatus.detail && (
                    <p className="opacity-90 leading-relaxed">
                      {biometricStatus.detail}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onDismissBiometricStatus}
                className="text-xs opacity-75 hover:opacity-100 px-2 py-1 rounded-lg vault-hover-row shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          <p className="text-[11px] vault-text-muted leading-relaxed">
            Privacy guarantee: Biometric verification runs entirely inside your
            device&apos;s hardware/OS authenticator via WebAuthn. DIGITAL VAULT
            never accesses, collects, transmits, or stores fingerprints, facial
            data, or biometric secrets.
          </p>
        </div>

        {/* Honest Browser Security Limitations */}
        <div className="rounded-xl vault-surface-subtle border p-4 space-y-1.5 text-xs vault-text-secondary leading-relaxed">
          <p className="font-semibold vault-text-primary">
            Browser-Based Local Security Limitations
          </p>
          <p>
            This browser lock is designed for personal local privacy and UI
            protection—it is not equivalent to a professionally audited password
            manager or hardware-backed security enclave.
          </p>
          <ul className="list-disc pl-4 space-y-1 vault-text-muted pt-1">
            <li>
              A 6-digit numeric PIN has 1,000,000 possible combinations, so it
              cannot withstand unlimited offline guessing if an attacker copies
              local browser IndexedDB files.
            </li>
            <li>
              Malicious browser extensions, shared OS accounts, or physical
              device compromise can inspect memory while the vault is unlocked.
            </li>
            <li>
              Local files, notes, and educational demo entries are stored in
              browser IndexedDB; clearing browser site data permanently erases
              vault data and resets your PIN lock configuration.
            </li>
          </ul>
        </div>
      </section>

      {/* 4. Backup & Restore */}
      <section className="vault-glass rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <DatabaseBackup className="w-4 h-4 vault-text-accent" />
            <h3 className="font-display text-base font-semibold vault-text-primary">
              Backup & Restore
            </h3>
          </div>
          <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
            Local Unencrypted JSON Archive
          </span>
        </div>

        <p className="text-xs vault-text-secondary leading-relaxed">
          Export a complete local backup containing your files, binary file
          contents, folders, Secure Notes, categories, Demo Password Manager
          entries, Recycle Bin items, and app preferences. PIN hashes, salts,
          and encryption keys are never included, and nothing leaves your
          device.
        </p>

        {/* Honest Unencrypted Backup Warning */}
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/12 p-3.5 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-amber-950 dark:text-amber-100">
              Backup files are NOT encrypted
            </p>
            <p className="opacity-90 mt-0.5">
              Exported backups contain readable file payloads, notes, and demo
              entries so they can be restored across browsers. Store exported
              backup files in a private, trusted location.
            </p>
          </div>
        </div>

        <input
          ref={backupFileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={(e) => void handleBackupFileSelected(e)}
          className="hidden"
          aria-hidden="true"
        />

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={backupBusy}
            onClick={() => void onExportBackup()}
            className="min-h-[44px] px-4 py-2 rounded-xl vault-btn-primary text-sm font-semibold hover:brightness-110 disabled:opacity-55 flex items-center gap-2 transition-all"
          >
            {isExportingBackup ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>
              {isExportingBackup ? 'Exporting Backup...' : 'Export Backup'}
            </span>
          </button>

          <button
            type="button"
            disabled={backupBusy}
            onClick={() => backupFileInputRef.current?.click()}
            className="min-h-[44px] px-4 py-2 rounded-xl vault-bg-accent-soft border vault-border-accent-soft text-sm font-medium vault-text-accent hover:brightness-110 disabled:opacity-55 flex items-center gap-2 transition-all"
          >
            {isValidatingBackup ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <UploadCloud className="w-4 h-4" />
            )}
            <span>
              {isValidatingBackup ? 'Validating Backup...' : 'Restore Backup'}
            </span>
          </button>

          <button
            type="button"
            disabled={backupBusy}
            onClick={onOpenBackupPreview}
            className="min-h-[44px] px-4 py-2 rounded-xl border vault-surface-btn text-sm font-medium disabled:opacity-50 transition-colors"
          >
            Inspect Structure
          </button>

          <button
            type="button"
            disabled={backupBusy}
            onClick={onResetSampleData}
            className="min-h-[44px] px-4 py-2 rounded-xl border vault-surface-btn text-sm font-medium vault-text-secondary disabled:opacity-50 transition-colors"
          >
            Reset Profile Preview
          </button>
        </div>

        {/* Backup / Validation Progress */}
        {backupBusy && backupProgress && (
          <div className="rounded-xl vault-surface-subtle border p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="vault-text-primary truncate flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 vault-text-accent animate-spin shrink-0" />
                <span className="truncate">{backupProgress.stage}</span>
              </span>
              <span className="font-mono vault-text-accent tabular-nums shrink-0">
                {backupProgress.percent}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                style={{ width: `${backupProgress.percent}%` }}
                className="h-full vault-bg-accent transition-all duration-150"
              />
            </div>
          </div>
        )}

        {/* Export / Restore Status Message */}
        {backupStatus && (
          <div
            role={backupStatus.tone === 'error' ? 'alert' : 'status'}
            className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 text-xs ${
              backupStatus.tone === 'error'
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200'
                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              {backupStatus.tone === 'error' ? (
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              )}
              <div className="space-y-0.5 min-w-0">
                <p className="font-semibold">{backupStatus.message}</p>
                {backupStatus.detail && (
                  <p className="opacity-90 leading-relaxed">
                    {backupStatus.detail}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onDismissBackupStatus}
              className="text-xs opacity-75 hover:opacity-100 px-2 py-1 rounded-lg vault-hover-row shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}
      </section>

      {/* 5. File Vault Storage Consumption */}
      <FileVaultStorageChart
        files={files}
        trashedFiles={trashedFiles}
        storageEstimate={storageEstimate}
        onOpenRecycleBin={onOpenRecycleBin}
      />

      {/* 6. Activity History */}
      <section className="vault-glass rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <History className="w-4 h-4 vault-text-accent" />
            <h3 className="font-display text-base font-semibold vault-text-primary">
              Activity Log
            </h3>
          </div>
          <p className="text-xs vault-text-muted tabular-nums">
            {activityCount} {activityCount === 1 ? 'event' : 'events'} stored
            locally in IndexedDB across files, notes, demo entries, and settings.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenActivityLog}
          className="min-h-[44px] px-4 py-2 rounded-xl vault-bg-accent-soft border vault-border-accent-soft text-sm font-medium vault-text-accent hover:brightness-110 transition-all shrink-0"
        >
          Open Activity Log
        </button>
      </section>

      {/* 6. App Information */}
      <section className="vault-glass rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2.5">
          <Info className="w-4 h-4 vault-text-secondary" />
          <h3 className="font-display text-base font-semibold vault-text-primary">
            App Information
          </h3>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm pt-1">
          <div>
            <dt className="text-xs vault-text-muted">Application</dt>
            <dd className="font-medium vault-text-primary mt-0.5">
              DIGITAL VAULT
            </dd>
          </div>
          <div>
            <dt className="text-xs vault-text-muted">Tagline</dt>
            <dd className="vault-text-secondary mt-0.5">
              Your Digital World. One Secure Place.
            </dd>
          </div>
          <div>
            <dt className="text-xs vault-text-muted">Active Theme</dt>
            <dd className="vault-text-secondary mt-0.5">{activeThemeDef.name}</dd>
          </div>
          <div>
            <dt className="text-xs vault-text-muted">Data Scope</dt>
            <dd className="vault-text-secondary mt-0.5">
              Local IndexedDB storage · Password Manager is DEMO ONLY
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
};
