import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  Copy,
  Dices,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { filterAndSortDemoCredentials } from '../services/vaultCredentialsDb';
import type {
  CredentialCategory,
  CredentialSortOption,
  DemoCredential,
  TrashedDemoCredential,
  TrashedSecureNote,
  TrashedVaultFile,
  VaultFolder,
} from '../types/vault';
import { HighlightText } from './HighlightText';
import { PasswordGeneratorView } from './PasswordGeneratorView';
import { RecycleBinView } from './RecycleBinView';

interface PasswordManagerViewProps {
  credentials: DemoCredential[];
  trashedCredentials: TrashedDemoCredential[];
  trashedFiles: TrashedVaultFile[];
  trashedNotes: TrashedSecureNote[];
  folders: VaultFolder[];
  showRecycleBin: boolean;
  onToggleRecycleBin: (show: boolean) => void;
  onOpenAddCredential: (prefillDemoPassword?: string) => void;
  onEditCredential: (entry: DemoCredential) => void;
  onDeleteCredential: (credentialId: string) => void;
  onCopySuccess: (label: string) => void;
  onRestoreTrashedFile: (fileId: string) => Promise<void>;
  onPermanentlyDeleteTrashedFile: (fileId: string) => Promise<void>;
  onRestoreTrashedNote: (noteId: string) => Promise<void>;
  onPermanentlyDeleteTrashedNote: (noteId: string) => Promise<void>;
  onRestoreTrashedCredential: (credentialId: string) => Promise<void>;
  onPermanentlyDeleteTrashedCredential: (credentialId: string) => Promise<void>;
  onEmptyRecycleBin: () => Promise<void>;
}

const CREDENTIAL_CATEGORIES: ('All' | CredentialCategory)[] = [
  'All',
  'Banking',
  'Work',
  'Social',
  'Developer',
];

function formatDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export const PasswordManagerView: React.FC<PasswordManagerViewProps> = ({
  credentials,
  trashedCredentials,
  trashedFiles,
  trashedNotes,
  folders,
  showRecycleBin,
  onToggleRecycleBin,
  onOpenAddCredential,
  onEditCredential,
  onDeleteCredential,
  onCopySuccess,
  onRestoreTrashedFile,
  onPermanentlyDeleteTrashedFile,
  onRestoreTrashedNote,
  onPermanentlyDeleteTrashedNote,
  onRestoreTrashedCredential,
  onPermanentlyDeleteTrashedCredential,
  onEmptyRecycleBin,
}) => {
  const [activeCategory, setActiveCategory] = useState<
    'All' | CredentialCategory
  >('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<CredentialSortOption>('newest');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showGeneratorView, setShowGeneratorView] = useState(false);

  const totalRecycleBinCount =
    trashedFiles.length + trashedNotes.length + trashedCredentials.length;

  const filteredCredentials = useMemo(
    () =>
      filterAndSortDemoCredentials(credentials, {
        searchQuery,
        category: activeCategory,
        sortBy,
      }),
    [credentials, searchQuery, activeCategory, sortBy]
  );

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopy = async (id: string, value: string, label: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(value);
      }
    } catch {
      // Clipboard API may be blocked in restricted contexts; toast still confirms action
    }
    setCopiedId(id);
    onCopySuccess(label);
    window.setTimeout(() => {
      setCopiedId((current) => (current === id ? null : current));
    }, 1800);
  };

  const hasActiveFilters =
    searchQuery.trim().length > 0 || activeCategory !== 'All';

  if (showRecycleBin) {
    return (
      <RecycleBinView
        trashedFiles={trashedFiles}
        trashedNotes={trashedNotes}
        trashedCredentials={trashedCredentials}
        folders={folders}
        backLabel="Back to Password Manager"
        initialFilter="credentials"
        onBackToVault={() => onToggleRecycleBin(false)}
        onRestoreFile={onRestoreTrashedFile}
        onPermanentlyDeleteFile={onPermanentlyDeleteTrashedFile}
        onRestoreNote={onRestoreTrashedNote}
        onPermanentlyDeleteNote={onPermanentlyDeleteTrashedNote}
        onRestoreCredential={onRestoreTrashedCredential}
        onPermanentlyDeleteCredential={onPermanentlyDeleteTrashedCredential}
        onEmptyRecycleBin={onEmptyRecycleBin}
      />
    );
  }

  if (showGeneratorView) {
    return (
      <PasswordGeneratorView
        onBack={() => setShowGeneratorView(false)}
        onUseInNewEntry={(demoPassword) => {
          setShowGeneratorView(false);
          onOpenAddCredential(demoPassword);
        }}
        onCopySuccess={onCopySuccess}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold vault-text-primary">
            Password Manager (Demo)
          </h2>
          <p className="text-xs vault-text-muted mt-0.5 tabular-nums">
            DEMO DATA ONLY · {credentials.length} fictional{' '}
            {credentials.length === 1 ? 'entry' : 'entries'} in IndexedDB
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleRecycleBin(true)}
            aria-label={`Open Recycle Bin (${totalRecycleBinCount} items)`}
            className="min-h-[44px] px-3.5 py-2 rounded-xl vault-glass text-sm font-medium vault-text-secondary hover:border-rose-500/50 hover:text-rose-600 dark:hover:text-rose-200 flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)]"
          >
            <Trash2 className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            <span>Recycle Bin</span>
            {totalRecycleBinCount > 0 && (
              <span className="text-xs font-mono tabular-nums text-rose-700 dark:text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-md px-1.5 py-0.5">
                {totalRecycleBinCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowGeneratorView(true)}
            className="min-h-[44px] px-3.5 py-2 rounded-xl vault-glass text-sm font-medium vault-text-primary hover:border-[var(--vault-secondary)]/50 flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)]"
          >
            <Dices className="w-4 h-4 vault-text-secondary-accent" />
            <span>Demo Generator</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenAddCredential()}
            className="min-h-[44px] px-4 py-2 rounded-xl vault-btn-primary text-sm font-semibold hover:brightness-110 flex items-center gap-2 transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)]"
          >
            <Plus className="w-4 h-4" />
            <span>Add Demo Entry</span>
          </button>
        </div>
      </div>

      {/* Prominent DEMO DATA Notice */}
      <div
        role="note"
        className="vault-glass border vault-border-secondary-soft rounded-2xl p-4 flex items-start gap-3"
      >
        <div className="w-9 h-9 rounded-xl vault-bg-secondary-soft border vault-border-secondary-soft flex items-center justify-center shrink-0 mt-0.5">
          <AlertTriangle className="w-4 h-4 vault-text-secondary-accent" />
        </div>
        <div className="space-y-1 min-w-0">
          <p className="text-sm font-semibold vault-text-primary">
            DEMO DATA ONLY — Educational Preview (Not a Secure Password Manager)
          </p>
          <p className="text-xs vault-text-secondary leading-relaxed">
            This module stores fictional example entries in local IndexedDB to
            demonstrate vault organization. Never enter, store, or rely on this
            demo for real passwords or personal accounts.
          </p>
        </div>
      </div>

      {/* Search + Sort Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 vault-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by website, app name, or demo username..."
            aria-label="Search demo credentials"
            className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl vault-glass text-sm vault-text-primary placeholder:text-[var(--vault-placeholder)] focus:outline-none focus:border-[var(--vault-accent)] transition-colors"
          />
        </div>

        <div className="flex items-center gap-2">
          <ArrowUpDown className="w-4 h-4 vault-text-muted shrink-0" />
          <label htmlFor="cred-sort-select" className="sr-only">
            Sort demo credentials
          </label>
          <select
            id="cred-sort-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as CredentialSortOption)}
            className="min-h-[44px] flex-1 sm:flex-none px-3.5 py-2 rounded-xl border vault-select text-sm"
          >
            <option value="newest">Date: Newest first</option>
            <option value="oldest">Date: Oldest first</option>
            <option value="alpha-asc">Name: A to Z</option>
            <option value="alpha-desc">Name: Z to A</option>
          </select>
        </div>
      </div>

      {/* Category Filter */}
      <div
        role="tablist"
        aria-label="Credential categories"
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        {CREDENTIAL_CATEGORIES.map((category) => {
          const isActive = activeCategory === category;
          return (
            <button
              key={category}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveCategory(category)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)] ${
                isActive
                  ? 'vault-bg-accent-soft vault-text-primary border vault-border-accent-soft'
                  : 'vault-text-muted hover:text-[var(--vault-text)] vault-hover-row border border-transparent'
              }`}
            >
              {category}
            </button>
          );
        })}
      </div>

      {/* Credential Cards or Empty State */}
      {filteredCredentials.length === 0 ? (
        <div className="vault-glass rounded-2xl p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl vault-bg-accent-soft border vault-border-accent-soft flex items-center justify-center mx-auto">
            <KeyRound className="w-5 h-5 vault-text-accent" />
          </div>
          <p className="text-sm font-medium vault-text-primary">
            {hasActiveFilters
              ? 'No demo entries match your search or category filter'
              : 'No demo entries stored yet'}
          </p>
          <p className="text-xs vault-text-muted max-w-sm mx-auto">
            {hasActiveFilters
              ? 'Clear your search query or select All categories.'
              : 'Add a fictional demo entry to test masked display, search, sorting, and Recycle Bin recovery.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveCategory('All');
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl border vault-surface-btn text-xs sm:text-sm font-medium transition-colors"
              >
                Clear Filters
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenAddCredential()}
              className="min-h-[44px] px-4 py-2 rounded-xl vault-bg-accent-soft border vault-border-accent-soft text-xs sm:text-sm font-medium vault-text-accent hover:brightness-110 inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Add Demo Entry</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredCredentials.map((cred) => {
            const isRevealed = Boolean(revealedIds[cred.id]);
            const isUserCopied = copiedId === `${cred.id}-user`;
            const isPassCopied = copiedId === `${cred.id}-pass`;

            return (
              <article
                key={cred.id}
                className="vault-glass rounded-2xl p-5 space-y-4 hover:border-[var(--vault-border-strong)] transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl vault-bg-accent-soft border vault-border-accent-soft flex items-center justify-center shrink-0">
                      <KeyRound className="w-5 h-5 vault-text-accent" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-semibold vault-text-primary truncate">
                        <HighlightText text={cred.service} query={searchQuery} />
                      </h3>
                      <p className="text-xs vault-text-muted truncate mt-0.5 tabular-nums">
                        DEMO DATA · {cred.category} ·{' '}
                        {formatDate(cred.updatedAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEditCredential(cred)}
                      aria-label={`Edit demo entry ${cred.service}`}
                      className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl vault-text-muted hover:text-[var(--vault-text)] vault-hover-row transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCredential(cred.id)}
                      aria-label={`Move ${cred.service} to Recycle Bin`}
                      className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl vault-text-muted hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {cred.description && (
                  <p className="text-xs vault-text-secondary leading-relaxed line-clamp-2">
                    <HighlightText text={cred.description} query={searchQuery} />
                  </p>
                )}

                {/* Website */}
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="vault-text-muted flex items-center gap-1.5 shrink-0">
                      <Globe className="w-3.5 h-3.5" />
                      Website
                    </span>
                    <span className="font-mono vault-text-secondary truncate">
                      <HighlightText text={cred.website} query={searchQuery} />
                    </span>
                  </div>

                  {/* Username */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] vault-text-muted">
                        Demo Username
                      </p>
                      <p className="font-mono text-xs sm:text-sm vault-text-primary truncate">
                        <HighlightText text={cred.username} query={searchQuery} />
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(
                          `${cred.id}-user`,
                          cred.username,
                          `Copied demo username for ${cred.service}`
                        )
                      }
                      aria-label={`Copy username for ${cred.service}`}
                      className="min-h-[42px] min-w-[42px] px-3 rounded-xl border vault-surface-btn flex items-center justify-center gap-1.5 text-xs transition-colors shrink-0"
                    >
                      {isUserCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 vault-text-accent" />
                          <span className="vault-text-accent">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Masked Fictional Password */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t vault-border-default">
                    <div className="min-w-0">
                      <p className="text-[11px] vault-text-muted">
                        Fictional Demo Password
                      </p>
                      <p className="font-mono text-xs sm:text-sm vault-text-primary truncate">
                        {isRevealed ? cred.samplePassword : '••••••••••••'}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleReveal(cred.id)}
                        aria-pressed={isRevealed}
                        aria-label={
                          isRevealed
                            ? `Hide demo password for ${cred.service}`
                            : `Reveal demo password for ${cred.service}`
                        }
                        className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border vault-surface-btn transition-colors"
                      >
                        {isRevealed ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(
                            `${cred.id}-pass`,
                            cred.samplePassword,
                            `Copied demo password for ${cred.service}`
                          )
                        }
                        aria-label={`Copy demo password for ${cred.service}`}
                        className="min-h-[42px] px-3 rounded-xl border vault-surface-btn flex items-center justify-center gap-1.5 text-xs transition-colors"
                      >
                        {isPassCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5 vault-text-accent" />
                            <span className="vault-text-accent">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
