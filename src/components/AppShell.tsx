import React, { useState } from 'react';
import {
  FileText,
  Fingerprint,
  FolderLock,
  History,
  KeyRound,
  LayoutDashboard,
  Lock,
  Plus,
  Settings,
  Shield,
  Upload,
} from 'lucide-react';
import type {
  DemoCredential,
  NavSection,
  SecureNote,
  VaultFile,
  VaultFolder,
  VaultProfile,
} from '../types/vault';
import { GlobalHeaderSearch } from './GlobalHeaderSearch';

interface AppShellProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onQuickUpload: () => void;
  onQuickNewNote: () => void;
  onLockVault: () => void;
  profile: VaultProfile;
  files: VaultFile[];
  folders: VaultFolder[];
  notes: SecureNote[];
  credentials: DemoCredential[];
  recentSearches: string[];
  onRecordRecentSearch: (query: string) => void;
  onRemoveRecentSearch: (query: string) => void;
  onClearRecentSearches: () => void;
  onSelectFile: (file: VaultFile) => void;
  onSelectNote: (note: SecureNote) => void;
  onSelectCredential: (entry: DemoCredential) => void;
  biometricReady: boolean;
  biometricConfigured: boolean;
  children: React.ReactNode;
}

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    mobileLabel: 'Home',
    icon: LayoutDashboard,
  },
  {
    id: 'files',
    label: 'File Vault',
    mobileLabel: 'Files',
    icon: FolderLock,
  },
  {
    id: 'notes',
    label: 'Secure Notes',
    mobileLabel: 'Notes',
    icon: FileText,
  },
  {
    id: 'passwords',
    label: 'Password Manager',
    mobileLabel: 'Passwords',
    icon: KeyRound,
  },
  {
    id: 'settings',
    label: 'Settings',
    mobileLabel: 'Settings',
    icon: Settings,
  },
];

const SIDEBAR_ITEMS: {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  ...NAV_ITEMS.slice(0, 4),
  {
    id: 'activity',
    label: 'Activity Log',
    icon: History,
  },
  NAV_ITEMS[4],
];

const SECTION_TITLES: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  files: 'File Vault',
  notes: 'Secure Notes',
  passwords: 'Password Manager',
  activity: 'Activity Log',
  settings: 'Settings',
};

export const AppShell: React.FC<AppShellProps> = ({
  activeSection,
  onNavigate,
  onQuickUpload,
  onQuickNewNote,
  onLockVault,
  profile,
  files,
  folders,
  notes,
  credentials,
  recentSearches,
  onRecordRecentSearch,
  onRemoveRecentSearch,
  onClearRecentSearches,
  onSelectFile,
  onSelectNote,
  onSelectCredential,
  biometricReady,
  biometricConfigured,
  children,
}) => {
  const [mobileSearchExpanded, setMobileSearchExpanded] = useState(false);
  const showNoteAction = activeSection === 'notes';
  const biometricStatusLabel = biometricReady
    ? 'Biometric Unlock active and ready'
    : biometricConfigured
      ? 'Biometric Unlock configured, unavailable on this browser or domain'
      : 'Biometric Unlock inactive';

  return (
    <div className="min-h-screen vault-app-bg vault-grid-backdrop flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r vault-sidebar backdrop-blur-md z-30">
        <div className="h-16 px-5 flex items-center gap-3 border-b vault-border-default">
          <div className="w-9 h-9 rounded-xl vault-bg-accent-soft border vault-border-accent-soft flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5 vault-text-accent" />
          </div>
          <span className="font-display text-base font-bold tracking-wider vault-text-primary whitespace-nowrap">
            DIGITAL VAULT
          </span>
        </div>

        <nav
          aria-label="Primary navigation"
          className="flex-1 px-3 py-5 space-y-1.5 overflow-y-auto"
        >
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)] ${
                  isActive
                    ? 'vault-bg-accent-soft vault-text-primary border vault-border-accent-soft shadow-[0_0_18px_rgba(var(--vault-accent-rgb),0.12)]'
                    : 'vault-text-muted hover:text-[var(--vault-text)] vault-hover-row border border-transparent'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'vault-text-accent' : 'vault-text-muted'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t vault-border-default space-y-2">
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="w-full flex items-center gap-3 p-2 rounded-xl vault-hover-row transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)]"
          >
            <img
              src={profile.avatarUrl}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border vault-border-strong shrink-0 vault-surface-subtle"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium vault-text-primary truncate">
                {profile.displayName}
              </p>
              <p className="text-xs vault-text-muted truncate">
                {profile.vaultLabel}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onLockVault}
            className="w-full min-h-[40px] px-3 py-2 rounded-xl border vault-surface-btn hover:border-[var(--vault-accent)]/40 text-xs font-medium vault-text-secondary flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)]"
          >
            <Lock className="w-3.5 h-3.5 vault-text-accent" />
            <span>Lock Vault</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Consistent App Header (52px mobile, 64px desktop) */}
        <header className="sticky top-0 z-30 h-[52px] lg:h-16 vault-header backdrop-blur-md border-b overflow-x-clip">
          <div className="w-full max-w-[1600px] mx-auto h-full px-3 sm:px-6 lg:px-8 xl:px-10 flex items-center justify-between gap-1.5 sm:gap-4">
            {/* Brand on mobile / Section title on desktop */}
            <div
              className={`${
                mobileSearchExpanded ? 'hidden md:flex' : 'flex'
              } items-center gap-2 sm:gap-2.5 min-w-0 shrink`}
            >
              <div className="lg:hidden w-8 h-8 rounded-lg vault-bg-accent-soft border vault-border-accent-soft flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4 vault-text-accent" />
              </div>
              <span className="lg:hidden max-[379px]:hidden font-display text-xs sm:text-sm font-bold tracking-wider vault-text-primary whitespace-nowrap truncate">
                DIGITAL VAULT
              </span>
              <h1 className="hidden lg:block font-display text-lg font-semibold vault-text-primary whitespace-nowrap">
                {SECTION_TITLES[activeSection]}
              </h1>
            </div>

            {/* Global Header Search (inline on md+, expandable trigger on mobile) */}
            <div
              className={
                mobileSearchExpanded
                  ? 'flex-1 flex items-center min-w-0 md:justify-center'
                  : 'flex items-center justify-end md:flex-1 md:justify-center min-w-0'
              }
            >
              <GlobalHeaderSearch
                files={files}
                folders={folders}
                notes={notes}
                credentials={credentials}
                recentSearches={recentSearches}
                mobileExpanded={mobileSearchExpanded}
                onToggleMobileExpanded={setMobileSearchExpanded}
                onRecordRecentSearch={onRecordRecentSearch}
                onRemoveRecentSearch={onRemoveRecentSearch}
                onClearRecentSearches={onClearRecentSearches}
                onSelectFile={onSelectFile}
                onSelectNote={onSelectNote}
                onSelectCredential={onSelectCredential}
                onNavigate={onNavigate}
              />
            </div>

            {/* Activity Log + Biometric Readiness Indicator + Lock Trigger + Contextual Primary Action */}
            <div
              className={`${
                mobileSearchExpanded ? 'hidden md:flex' : 'flex'
              } items-center gap-1.5 sm:gap-2 shrink-0`}
            >
              <button
                type="button"
                onClick={() => onNavigate('activity')}
                aria-label="Open Activity Log"
                aria-current={activeSection === 'activity' ? 'page' : undefined}
                title="Activity Log"
                className={`min-h-[38px] lg:min-h-[40px] min-w-[36px] sm:min-w-[40px] px-2 sm:px-2.5 rounded-xl border flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)] ${
                  activeSection === 'activity'
                    ? 'vault-bg-accent-soft vault-border-accent-soft vault-text-primary'
                    : 'vault-surface-btn hover:border-[var(--vault-accent)]/50 vault-text-secondary'
                }`}
              >
                <History className="w-4 h-4 vault-text-accent" />
                <span className="hidden sm:inline text-xs font-medium">
                  Activity
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('settings')}
                aria-label={`${biometricStatusLabel}. Open Settings.`}
                title={biometricStatusLabel}
                data-biometric-ready={biometricReady ? 'true' : 'false'}
                className={`min-h-[38px] lg:min-h-[40px] min-w-[36px] sm:min-w-[40px] px-2 sm:px-2.5 rounded-xl border flex items-center justify-center gap-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)] ${
                  biometricReady
                    ? 'vault-biometric-active hover:brightness-110'
                    : 'vault-surface-btn hover:border-[var(--vault-accent)]/50 vault-text-muted'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-full shrink-0 transition-all ${
                    biometricReady
                      ? 'vault-biometric-dot-active'
                      : 'bg-slate-400/55 dark:bg-slate-500/65'
                  }`}
                />
                <Fingerprint
                  className={`w-4 h-4 shrink-0 ${
                    biometricReady
                      ? 'text-green-600 dark:text-green-400'
                      : 'vault-text-muted'
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={onLockVault}
                aria-label="Lock vault"
                title="Lock Vault"
                className="min-h-[38px] lg:min-h-[40px] min-w-[36px] sm:min-w-[40px] px-2 sm:px-2.5 rounded-xl border vault-surface-btn hover:border-[var(--vault-accent)]/50 vault-text-secondary flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)]"
              >
                <Lock className="w-4 h-4 vault-text-accent" />
                <span className="hidden sm:inline text-xs font-medium">
                  Lock
                </span>
              </button>

              {showNoteAction ? (
                <button
                  type="button"
                  onClick={onQuickNewNote}
                  aria-label="New Note"
                  className="min-h-[38px] lg:min-h-[40px] px-2.5 sm:px-3.5 lg:px-4 py-1.5 rounded-xl vault-btn-primary font-semibold text-xs sm:text-sm flex items-center gap-1.5 hover:brightness-110 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)]"
                >
                  <Plus className="w-4 h-4" />
                  <span className="hidden min-[360px]:inline">New Note</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onQuickUpload}
                  aria-label="Upload Files"
                  className="min-h-[38px] lg:min-h-[40px] px-2.5 sm:px-3.5 lg:px-4 py-1.5 rounded-xl vault-btn-primary font-semibold text-xs sm:text-sm flex items-center gap-1.5 hover:brightness-110 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)]"
                >
                  <Upload className="w-4 h-4" />
                  <span className="hidden min-[360px]:inline">Upload</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Content Viewport */}
        <main className="flex-1 w-full max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8 xl:px-10 pt-5 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (60px height, <=15% total sticky height with 52px header) */}
      <nav
        aria-label="Bottom navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] vault-bottom-nav backdrop-blur-lg border-t"
      >
        <div className="grid grid-cols-5 h-full max-w-md mx-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--vault-accent)] ${
                  isActive
                    ? 'vault-text-accent'
                    : 'vault-text-muted hover:text-[var(--vault-text)]'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-3 right-3 h-[2px] rounded-b-full vault-bg-accent shadow-[0_0_10px_rgba(var(--vault-accent-rgb),0.8)]"
                  />
                )}
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium tracking-tight leading-none truncate max-w-full">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
