import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  FileText,
  FolderLock,
  FolderPlus,
  HardDrive,
  History,
  KeyRound,
  Plus,
  Search,
  Upload,
} from 'lucide-react';
import { formatBytes } from '../data/sampleVaultData';
import { formatActivityTimestamp } from '../services/vaultActivityDb';
import type {
  ActivityItem,
  CredentialCategory,
  DemoCredential,
  NavSection,
  SecureNote,
  VaultFile,
  VaultFolder,
  VaultProfile,
} from '../types/vault';
import { ActivityEventIcon } from './ActivityEventIcon';
import { getSearchExcerpt, HighlightText } from './HighlightText';

interface DashboardViewProps {
  profile: VaultProfile;
  files: VaultFile[];
  folders: VaultFolder[];
  notes: SecureNote[];
  credentials: DemoCredential[];
  activity: ActivityItem[];
  onNavigate: (section: NavSection) => void;
  onOpenUpload: () => void;
  onOpenNewFolder: () => void;
  onOpenNewNote: () => void;
  onSelectFile: (file: VaultFile) => void;
  onSelectNote: (note: SecureNote) => void;
  onSelectCredential?: (entry: DemoCredential) => void;
}

const PLANNED_QUOTA_BYTES = 15 * 1024 * 1024 * 1024; // 15 GB sample quota

const DEMO_CREDENTIAL_CATEGORIES: CredentialCategory[] = [
  'Banking',
  'Work',
  'Social',
  'Developer',
];

function formatShortDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  files,
  folders,
  notes,
  credentials,
  activity,
  onNavigate,
  onOpenUpload,
  onOpenNewFolder,
  onOpenNewNote,
  onSelectFile,
  onSelectNote,
  onSelectCredential,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const storageBreakdown = useMemo(() => {
    const totals = {
      Documents: 0,
      Images: 0,
      PDFs: 0,
      Others: 0,
    };
    files.forEach((f) => {
      totals[f.category] += f.sizeBytes;
    });
    const usedBytes = Object.values(totals).reduce((acc, v) => acc + v, 0);
    const percentUsed = Math.min(100, (usedBytes / PLANNED_QUOTA_BYTES) * 100);
    return { totals, usedBytes, percentUsed };
  }, [files]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;

    return {
      files: files.filter(
        (f) =>
          f.name.toLowerCase().includes(q) ||
          f.category.toLowerCase().includes(q)
      ),
      notes: notes.filter(
        (n) =>
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) ||
          n.category.toLowerCase().includes(q) ||
          (n.tags || []).some((t) => t.toLowerCase().includes(q))
      ),
      credentials: credentials.filter(
        (c) =>
          c.service.toLowerCase().includes(q) ||
          c.website.toLowerCase().includes(q) ||
          c.username.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q)
      ),
    };
  }, [searchQuery, files, notes, credentials]);

  const totalMatches = searchResults
    ? searchResults.files.length +
      searchResults.notes.length +
      searchResults.credentials.length
    : 0;

  const credentialSummary = useMemo(() => {
    const counts: Record<CredentialCategory, number> = {
      Banking: 0,
      Work: 0,
      Social: 0,
      Developer: 0,
    };
    credentials.forEach((cred) => {
      counts[cred.category] = (counts[cred.category] || 0) + 1;
    });
    const recentEntries = [...credentials]
      .sort((a, b) =>
        (b.createdAt || b.updatedAt).localeCompare(a.createdAt || a.updatedAt)
      )
      .slice(0, 3);
    return { counts, recentEntries };
  }, [credentials]);

  return (
    <div className="space-y-6">
      {/* Welcome Heading + Tagline */}
      <section className="space-y-1.5">
        <p className="text-xs font-medium vault-text-muted">
          Your Digital World. One Secure Place.
        </p>
        <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight vault-text-primary text-balance">
          Welcome back, {profile.displayName.split(' ')[0]}
        </h2>
      </section>

      {/* Dashboard Search Bar */}
      <section aria-label="Search vault">
        <div className="relative">
          <Search className="w-4 h-4 vault-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search files, notes, or demo entries..."
            aria-label="Search files, notes, or demo entries"
            className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-2xl vault-glass text-sm vault-text-primary placeholder:text-[var(--vault-placeholder)] focus:outline-none focus:border-[var(--vault-accent)] focus:ring-1 focus:ring-[var(--vault-accent)] transition-colors"
          />
        </div>

        {searchResults && (
          <div className="mt-3 vault-glass rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs vault-text-muted">
              <span>
                {totalMatches} {totalMatches === 1 ? 'result' : 'results'} in
                sample vault
              </span>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="vault-text-accent hover:underline font-medium"
              >
                Clear
              </button>
            </div>

            {totalMatches === 0 ? (
              <p className="text-sm vault-text-muted py-2">
                No matching files, notes, or demo credentials found.
              </p>
            ) : (
              <div className="vault-divide">
                {searchResults.files.slice(0, 4).map((file) => (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => onSelectFile(file)}
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left vault-hover-row rounded-lg px-2 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <FolderLock className="w-4 h-4 vault-text-accent shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium vault-text-primary truncate">
                          <HighlightText text={file.name} query={searchQuery} />
                        </p>
                        <p className="text-xs vault-text-muted">
                          File · <HighlightText text={file.category} query={searchQuery} /> · {formatBytes(file.sizeBytes)}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 vault-text-faint shrink-0" />
                  </button>
                ))}
                {searchResults.notes.slice(0, 4).map((note) => (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => onSelectNote(note)}
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left vault-hover-row rounded-lg px-2 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <FileText className="w-4 h-4 vault-text-secondary-accent shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium vault-text-primary truncate">
                          <HighlightText text={note.title} query={searchQuery} />
                        </p>
                        <p className="text-xs vault-text-muted truncate">
                          Note ·{' '}
                          <HighlightText
                            text={note.category}
                            query={searchQuery}
                          />
                        </p>
                        {note.content && (
                          <p className="text-xs vault-text-secondary truncate mt-0.5">
                            <HighlightText
                              text={getSearchExcerpt(
                                note.content,
                                searchQuery,
                                55,
                                22,
                                true
                              )}
                              query={searchQuery}
                            />
                          </p>
                        )}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 vault-text-faint shrink-0" />
                  </button>
                ))}
                {searchResults.credentials.slice(0, 3).map((cred) => (
                  <button
                    key={cred.id}
                    type="button"
                    onClick={() =>
                      onSelectCredential
                        ? onSelectCredential(cred)
                        : onNavigate('passwords')
                    }
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left vault-hover-row rounded-lg px-2 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <KeyRound className="w-4 h-4 vault-text-accent shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium vault-text-primary truncate">
                          <HighlightText text={cred.service} query={searchQuery} />
                        </p>
                        <p className="text-xs vault-text-muted truncate">
                          Demo Credential · <HighlightText text={cred.website} query={searchQuery} /> · <HighlightText text={cred.username} query={searchQuery} />
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 vault-text-faint shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Primary Overview Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Storage Overview Card */}
        <div className="lg:col-span-7 vault-glass vault-accent-border rounded-2xl p-5 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-medium vault-text-muted">
                <HardDrive className="w-4 h-4 vault-text-accent" />
                <span>Storage Overview (Sample Preview)</span>
              </div>
              <div className="flex items-baseline gap-2 pt-1">
                <span className="font-display text-2xl sm:text-3xl font-bold vault-text-primary tabular-nums">
                  {formatBytes(storageBreakdown.usedBytes)}
                </span>
                <span className="text-xs sm:text-sm vault-text-muted tabular-nums">
                  of 15.00 GB local preview
                </span>
              </div>
            </div>
            <span className="font-mono text-xs vault-text-secondary tabular-nums">
              {storageBreakdown.percentUsed.toFixed(1)}%
            </span>
          </div>

          {/* Segmented Bar */}
          <div className="space-y-3">
            <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800/90 overflow-hidden flex">
              {(
                [
                  { key: 'Images', color: 'vault-bg-accent' },
                  { key: 'PDFs', color: 'bg-[var(--vault-secondary)]' },
                  { key: 'Documents', color: 'bg-sky-500 dark:bg-sky-400' },
                  { key: 'Others', color: 'bg-slate-400' },
                ] as const
              ).map((seg) => {
                const bytes = storageBreakdown.totals[seg.key];
                const widthPct =
                  storageBreakdown.usedBytes > 0
                    ? Math.max(
                        bytes > 0 ? 4 : 0,
                        (bytes / storageBreakdown.usedBytes) * 100
                      )
                    : 0;
                return (
                  <div
                    key={seg.key}
                    style={{ width: `${widthPct}%` }}
                    className={`${seg.color} h-full transition-all duration-300`}
                    title={`${seg.key}: ${formatBytes(bytes)}`}
                  />
                );
              })}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-xs">
              <div className="flex items-center justify-between sm:block">
                <span className="vault-text-muted">Images</span>
                <p className="font-mono vault-text-secondary tabular-nums mt-0.5">
                  {formatBytes(storageBreakdown.totals.Images)}
                </p>
              </div>
              <div className="flex items-center justify-between sm:block">
                <span className="vault-text-muted">PDFs</span>
                <p className="font-mono vault-text-secondary tabular-nums mt-0.5">
                  {formatBytes(storageBreakdown.totals.PDFs)}
                </p>
              </div>
              <div className="flex items-center justify-between sm:block">
                <span className="vault-text-muted">Documents</span>
                <p className="font-mono vault-text-secondary tabular-nums mt-0.5">
                  {formatBytes(storageBreakdown.totals.Documents)}
                </p>
              </div>
              <div className="flex items-center justify-between sm:block">
                <span className="vault-text-muted">Others</span>
                <p className="font-mono vault-text-secondary tabular-nums mt-0.5">
                  {formatBytes(storageBreakdown.totals.Others)}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Total Files & Total Notes Cards */}
        <div className="lg:col-span-5 grid grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('files')}
            className="vault-glass rounded-2xl p-5 text-left hover:border-[var(--vault-accent)]/40 transition-colors flex flex-col justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)]"
          >
            <div className="w-10 h-10 rounded-xl vault-bg-accent-soft border vault-border-accent-soft flex items-center justify-center">
              <FolderLock className="w-5 h-5 vault-text-accent" />
            </div>
            <div>
              <p className="text-xs vault-text-muted">Total Files</p>
              <p className="font-display text-3xl font-bold vault-text-primary tabular-nums mt-1">
                {files.length}
              </p>
              <p className="text-xs vault-text-muted mt-1 tabular-nums">
                {folders.length} folders
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('notes')}
            className="vault-glass rounded-2xl p-5 text-left hover:border-[var(--vault-secondary)]/45 transition-colors flex flex-col justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-secondary)]"
          >
            <div className="w-10 h-10 rounded-xl vault-bg-secondary-soft border vault-border-secondary-soft flex items-center justify-center">
              <FileText className="w-5 h-5 vault-text-secondary-accent" />
            </div>
            <div>
              <p className="text-xs vault-text-muted">Secure Notes</p>
              <p className="font-display text-3xl font-bold vault-text-primary tabular-nums mt-1">
                {notes.length}
              </p>
              <p className="text-xs vault-text-muted mt-1 tabular-nums">
                {notes.filter((n) => n.pinned).length} pinned
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Quick Action Buttons */}
      <section aria-labelledby="quick-actions-heading" className="space-y-3">
        <h3
          id="quick-actions-heading"
          className="text-sm font-semibold vault-text-secondary"
        >
          Quick Actions
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={onOpenUpload}
            className="min-h-[52px] vault-glass rounded-2xl px-4 py-3 flex items-center gap-3 hover:border-[var(--vault-accent)]/40 active:scale-[0.99] transition-all text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)]"
          >
            <Upload className="w-4 h-4 vault-text-accent shrink-0" />
            <span className="text-sm font-medium vault-text-primary truncate">
              Upload File
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenNewFolder}
            className="min-h-[52px] vault-glass rounded-2xl px-4 py-3 flex items-center gap-3 hover:border-[var(--vault-accent)]/40 active:scale-[0.99] transition-all text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)]"
          >
            <FolderPlus className="w-4 h-4 vault-text-accent shrink-0" />
            <span className="text-sm font-medium vault-text-primary truncate">
              New Folder
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenNewNote}
            className="min-h-[52px] vault-glass rounded-2xl px-4 py-3 flex items-center gap-3 hover:border-[var(--vault-secondary)]/45 active:scale-[0.99] transition-all text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-secondary)]"
          >
            <Plus className="w-4 h-4 vault-text-secondary-accent shrink-0" />
            <span className="text-sm font-medium vault-text-primary truncate">
              Create Note
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('passwords')}
            className="min-h-[52px] vault-glass rounded-2xl px-4 py-3 flex items-center gap-3 hover:border-[var(--vault-secondary)]/45 active:scale-[0.99] transition-all text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-secondary)]"
          >
            <KeyRound className="w-4 h-4 vault-text-secondary-accent shrink-0" />
            <span className="text-sm font-medium vault-text-primary truncate">
              Demo Logins
            </span>
          </button>
        </div>
      </section>

      {/* Demo Credentials Summary (Phase 3C) */}
      <section
        aria-labelledby="demo-credentials-summary-heading"
        className="vault-glass rounded-2xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl vault-bg-accent-soft border vault-border-accent-soft flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4 vault-text-accent" />
            </div>
            <div className="min-w-0">
              <h3
                id="demo-credentials-summary-heading"
                className="text-sm font-semibold vault-text-primary"
              >
                Demo Credentials Overview
              </h3>
              <p className="text-xs text-amber-700 dark:text-amber-300/90">
                DEMO DATA ONLY · Fictional educational entries
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('passwords')}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border vault-surface-btn hover:border-[var(--vault-accent)]/50 text-xs font-medium flex items-center gap-1.5 transition-colors"
          >
            <span>Open Manager</span>
            <ArrowRight className="w-3.5 h-3.5 vault-text-accent" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Total & Category Breakdown */}
          <div className="lg:col-span-5 rounded-xl vault-surface-subtle border p-4 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs vault-text-muted">
                Total Demo Entries
              </span>
              <span className="font-display text-2xl font-bold vault-text-primary tabular-nums">
                {credentials.length}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              {DEMO_CREDENTIAL_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onNavigate('passwords')}
                  className="rounded-xl border vault-surface-btn hover:border-[var(--vault-accent)]/40 px-3 py-2 text-left transition-colors"
                >
                  <p className="text-[11px] vault-text-muted truncate">{cat}</p>
                  <p className="font-display text-lg font-semibold vault-text-primary tabular-nums mt-0.5">
                    {credentialSummary.counts[cat]}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* Recently Added Demo Entries */}
          <div className="lg:col-span-7 rounded-xl vault-surface-subtle border p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium vault-text-secondary">
                Recently Added Demo Entries
              </span>
              <span className="text-[11px] vault-text-faint tabular-nums">
                Latest {credentialSummary.recentEntries.length}
              </span>
            </div>

            {credentialSummary.recentEntries.length === 0 ? (
              <div className="py-4 text-center space-y-2">
                <p className="text-xs vault-text-muted">
                  No demo credentials stored yet.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('passwords')}
                  className="text-xs font-medium vault-text-accent hover:underline"
                >
                  Add a fictional demo entry
                </button>
              </div>
            ) : (
              <div className="vault-divide">
                {credentialSummary.recentEntries.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() =>
                      onSelectCredential
                        ? onSelectCredential(entry)
                        : onNavigate('passwords')
                    }
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left vault-hover-row rounded-lg px-2 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium vault-text-primary truncate">
                        {entry.service}
                      </p>
                      <p className="text-xs vault-text-muted truncate">
                        {entry.category} · {entry.username} ·{' '}
                        {formatShortDate(entry.createdAt || entry.updatedAt)}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 vault-text-faint shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Recent Activity */}
      <section aria-labelledby="recent-activity-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3
            id="recent-activity-heading"
            className="text-sm font-semibold vault-text-secondary"
          >
            Recent Activity
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('activity')}
            className="text-xs font-medium vault-text-accent hover:underline flex items-center gap-1"
          >
            <span>View Full Log</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="vault-glass rounded-2xl vault-divide">
          {activity.length === 0 ? (
            <div className="px-4 py-6 text-center space-y-2">
              <History className="w-5 h-5 vault-text-accent mx-auto" />
              <p className="text-xs vault-text-muted">
                No vault activity recorded yet. Uploads, notes, demo entries,
                and settings changes will appear here.
              </p>
            </div>
          ) : (
            activity.slice(0, 6).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate('activity')}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left vault-hover-row transition-colors first:rounded-t-2xl last:rounded-b-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--vault-accent)]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg vault-surface-subtle border flex items-center justify-center shrink-0">
                    <ActivityEventIcon
                      iconKey={item.iconKey}
                      className="w-4 h-4"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium vault-text-primary truncate">
                      {item.action}
                      {item.itemName ? ` · ${item.itemName}` : ''}
                    </p>
                    <p className="text-xs vault-text-muted truncate tabular-nums">
                      {item.description} ·{' '}
                      {formatActivityTimestamp(item.createdAt)}
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 vault-text-faint shrink-0" />
              </button>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
