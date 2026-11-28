import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Clock,
  FileText,
  FolderLock,
  KeyRound,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { formatBytes } from '../data/sampleVaultData';
import type {
  DemoCredential,
  NavSection,
  SecureNote,
  VaultFile,
  VaultFolder,
} from '../types/vault';
import {
  filterVaultItemsGlobally,
  getCategorySuggestions,
  type GlobalSearchScope,
} from '../utils/globalSearch';
import { getSearchExcerpt, HighlightText } from './HighlightText';

interface GlobalHeaderSearchProps {
  files: VaultFile[];
  folders: VaultFolder[];
  notes: SecureNote[];
  credentials: DemoCredential[];
  recentSearches: string[];
  mobileExpanded: boolean;
  onToggleMobileExpanded: (expanded: boolean) => void;
  onRecordRecentSearch: (query: string) => void;
  onRemoveRecentSearch: (query: string) => void;
  onClearRecentSearches: () => void;
  onSelectFile: (file: VaultFile) => void;
  onSelectNote: (note: SecureNote) => void;
  onSelectCredential: (entry: DemoCredential) => void;
  onNavigate: (section: NavSection) => void;
}

const MAX_RESULTS_PER_GROUP = 6;
const MAX_RESULTS_SINGLE_SCOPE = 15;

export const GlobalHeaderSearch: React.FC<GlobalHeaderSearchProps> = ({
  files,
  folders,
  notes,
  credentials,
  recentSearches,
  mobileExpanded,
  onToggleMobileExpanded,
  onRecordRecentSearch,
  onRemoveRecentSearch,
  onClearRecentSearches,
  onSelectFile,
  onSelectNote,
  onSelectCredential,
  onNavigate,
}) => {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<GlobalSearchScope>('all');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const desktopInputRef = useRef<HTMLInputElement | null>(null);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);
  const recordDebounceRef = useRef<number | null>(null);

  const folderNameMap = useMemo(() => {
    const map = new Map<string, string>();
    folders.forEach((folder) => map.set(folder.id, folder.name));
    return map;
  }, [folders]);

  const categorySuggestions = useMemo(
    () =>
      getCategorySuggestions({
        query,
        files,
        notes,
        scope,
      }),
    [query, files, notes, scope]
  );

  const results = useMemo(
    () =>
      filterVaultItemsGlobally({
        query,
        files,
        notes,
        credentials,
        categoryFilter: selectedCategory,
      }),
    [query, files, notes, credentials, selectedCategory]
  );

  const hasQuery = query.trim().length > 0;
  const showRecentSearches = isOpen && !hasQuery && recentSearches.length > 0;
  const showDropdown = isOpen && (hasQuery || recentSearches.length > 0);

  const cancelPendingRecord = () => {
    if (recordDebounceRef.current !== null) {
      window.clearTimeout(recordDebounceRef.current);
      recordDebounceRef.current = null;
    }
  };

  const commitRecentSearch = (rawQuery: string) => {
    cancelPendingRecord();
    const trimmed = rawQuery.trim();
    if (!trimmed) return;
    onRecordRecentSearch(trimmed);
  };

  // Record paused non-trivial search queries (>= 2 chars) after 1.2s without polling keystrokes
  useEffect(() => {
    cancelPendingRecord();
    const trimmed = query.trim();
    if (!isOpen || trimmed.length < 2) return;

    recordDebounceRef.current = window.setTimeout(() => {
      onRecordRecentSearch(trimmed);
      recordDebounceRef.current = null;
    }, 1200);

    return () => {
      cancelPendingRecord();
    };
  }, [query, isOpen, onRecordRecentSearch]);

  // Focus mobile input & open dropdown when expanded
  useEffect(() => {
    if (mobileExpanded) {
      setIsOpen(true);
      mobileInputRef.current?.focus();
    }
  }, [mobileExpanded]);

  // Close dropdown on outside click or Escape key
  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        if (mobileExpanded) {
          onToggleMobileExpanded(false);
        }
      } else if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === 'k'
      ) {
        e.preventDefault();
        if (window.innerWidth < 768) {
          onToggleMobileExpanded(true);
        } else {
          desktopInputRef.current?.focus();
        }
        setIsOpen(true);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileExpanded, onToggleMobileExpanded]);

  const closeAndReset = () => {
    setIsOpen(false);
    onToggleMobileExpanded(false);
  };

  const handleClear = () => {
    cancelPendingRecord();
    setQuery('');
    setScope('all');
    setSelectedCategory(null);
    setIsOpen(recentSearches.length > 0);
    if (mobileExpanded) {
      mobileInputRef.current?.focus();
    } else {
      desktopInputRef.current?.focus();
    }
  };

  const handleRunRecentSearch = (term: string) => {
    setQuery(term);
    setScope('all');
    setSelectedCategory(null);
    setIsOpen(true);
    commitRecentSearch(term);
    if (mobileExpanded) {
      mobileInputRef.current?.focus();
    } else {
      desktopInputRef.current?.focus();
    }
  };

  const visibleFiles =
    scope === 'all'
      ? results.files.slice(0, MAX_RESULTS_PER_GROUP)
      : scope === 'files'
        ? results.files.slice(0, MAX_RESULTS_SINGLE_SCOPE)
        : [];

  const visibleNotes =
    scope === 'all'
      ? results.notes.slice(0, MAX_RESULTS_PER_GROUP)
      : scope === 'notes'
        ? results.notes.slice(0, MAX_RESULTS_SINGLE_SCOPE)
        : [];

  const visibleCredentials =
    scope === 'all'
      ? results.credentials.slice(0, MAX_RESULTS_PER_GROUP)
      : scope === 'credentials'
        ? results.credentials.slice(0, MAX_RESULTS_SINGLE_SCOPE)
        : [];

  const visibleCount =
    visibleFiles.length + visibleNotes.length + visibleCredentials.length;

  const scopeTabs: {
    id: GlobalSearchScope;
    label: string;
    count: number;
  }[] = [
    { id: 'all', label: 'All', count: results.totalMatches },
    { id: 'files', label: 'Files', count: results.files.length },
    { id: 'notes', label: 'Notes', count: results.notes.length },
    { id: 'credentials', label: 'Demo Logins', count: results.credentials.length },
  ];

  const renderInputField = (
    ref: React.RefObject<HTMLInputElement | null>,
    extraClassName = ''
  ) => (
    <div className={`relative flex-1 min-w-0 ${extraClassName}`}>
      <Search className="w-4 h-4 vault-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        ref={ref}
        type="search"
        value={query}
        onFocus={() => setIsOpen(true)}
        onChange={(e) => {
          const nextValue = e.target.value;
          setQuery(nextValue);
          if (!nextValue.trim()) {
            setSelectedCategory(null);
          }
          setIsOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && query.trim()) {
            commitRecentSearch(query);
            setIsOpen(true);
          }
        }}
        placeholder="Search files, notes, demo entries by title or category..."
        aria-label="Global search by title or category"
        aria-expanded={showDropdown}
        className="w-full min-h-[38px] lg:min-h-[40px] pl-9 pr-9 py-1.5 rounded-xl border vault-input text-xs sm:text-sm transition-colors"
      />
      {hasQuery && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear search query"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center vault-text-muted hover:text-[var(--vault-text)] vault-hover-row transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );

  return (
    <div
      ref={containerRef}
      className={
        mobileExpanded
          ? 'relative flex-1 flex items-center gap-2 min-w-0'
          : 'relative md:flex-1 md:max-w-xl min-w-0'
      }
    >
      {/* Mobile Compact Search Trigger (when collapsed) */}
      {!mobileExpanded && (
        <button
          type="button"
          onClick={() => onToggleMobileExpanded(true)}
          aria-label="Search vault"
          title="Search files, notes, and demo credentials"
          className="md:hidden min-h-[38px] min-w-[38px] px-2.5 rounded-xl border vault-surface-btn hover:border-[var(--vault-accent)]/50 vault-text-secondary flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)]"
        >
          <Search className="w-4 h-4 vault-text-accent" />
        </button>
      )}

      {/* Mobile Expanded Search Input */}
      {mobileExpanded && (
        <div className="md:hidden flex items-center gap-2 flex-1 min-w-0">
          {renderInputField(mobileInputRef)}
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              onToggleMobileExpanded(false);
            }}
            aria-label="Close search"
            className="min-h-[38px] px-2.5 rounded-xl border vault-surface-btn text-xs font-medium vault-text-secondary shrink-0"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Desktop / Tablet Inline Search Input */}
      <div className="hidden md:flex items-center w-full">
        {renderInputField(desktopInputRef)}
      </div>

      {/* Results / Recent Searches Popover Dropdown */}
      {showDropdown && (
        <div
          role="region"
          aria-label={
            showRecentSearches ? 'Recent searches' : 'Global search results'
          }
          className="fixed left-3 right-3 top-[56px] md:absolute md:left-1/2 md:-translate-x-1/2 md:right-auto md:top-full md:mt-2 md:w-[min(34rem,calc(100vw-2rem))] z-50 rounded-2xl border vault-border-strong bg-[var(--vault-surface-solid)] shadow-2xl overflow-hidden"
        >
          {showRecentSearches ? (
            <>
              <div className="px-3.5 py-2.5 border-b vault-border-default flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold vault-text-secondary">
                  <Clock className="w-3.5 h-3.5 vault-text-accent" />
                  <span>Recent Searches</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    cancelPendingRecord();
                    onClearRecentSearches();
                    setIsOpen(false);
                  }}
                  aria-label="Clear all recent searches"
                  title="Clear all recent searches"
                  className="min-h-[30px] px-2.5 py-1 rounded-lg border vault-surface-btn hover:border-rose-500/45 text-xs font-medium vault-text-secondary hover:text-rose-600 dark:hover:text-rose-300 inline-flex items-center gap-1.5 transition-colors shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear All</span>
                </button>
              </div>

              <ul className="max-h-[60vh] overflow-y-auto p-2 vault-divide">
                {recentSearches.map((term) => (
                  <li
                    key={term.toLowerCase()}
                    className="flex items-center gap-1 rounded-xl vault-hover-row transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => handleRunRecentSearch(term)}
                      className="flex-1 min-h-[44px] px-2.5 py-2 flex items-center justify-between gap-3 text-left min-w-0"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Clock className="w-3.5 h-3.5 vault-text-muted shrink-0" />
                        <span className="text-sm vault-text-primary truncate">
                          {term}
                        </span>
                      </span>
                      <span className="text-[11px] vault-text-accent font-medium shrink-0">
                        Run
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveRecentSearch(term)}
                      aria-label={`Remove "${term}" from recent searches`}
                      title="Remove recent search"
                      className="min-w-[36px] min-h-[36px] mr-1 rounded-lg flex items-center justify-center vault-text-muted hover:text-[var(--vault-text)] transition-colors shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              {/* Interactive Type Filter Tabs */}
              <div className="px-3 py-2.5 border-b vault-border-default flex items-center justify-between gap-2 flex-wrap">
                <div
                  role="tablist"
                  aria-label="Filter global search results"
                  className="flex items-center gap-1 overflow-x-auto"
                >
                  {scopeTabs.map((tab) => {
                    const active = scope === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setScope(tab.id);
                          if (tab.id === 'credentials') {
                            setSelectedCategory(null);
                          }
                        }}
                        className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                          active
                            ? 'vault-bg-accent-soft vault-text-accent border vault-border-accent-soft'
                            : 'vault-text-muted hover:text-[var(--vault-text)] vault-hover-row border border-transparent'
                        }`}
                      >
                        {tab.label} ({tab.count})
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleClear}
                  className="text-xs vault-text-muted hover:text-[var(--vault-text)] px-1.5 py-1 rounded-md vault-hover-row shrink-0"
                >
                  Clear
                </button>
              </div>

              {/* Real-Time File & Note Category Filtering Suggestions */}
              {(categorySuggestions.length > 0 || selectedCategory) && (
                <div
                  aria-label="Category filter suggestions"
                  className="px-3 py-2 border-b vault-border-default bg-[var(--vault-surface-subtle)]/55 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium vault-text-muted">
                      <Tag className="w-3 h-3 vault-text-accent" />
                      <span>
                        {selectedCategory
                          ? `Filtered by category: ${selectedCategory}`
                          : 'Filter by category'}
                      </span>
                    </span>
                    {selectedCategory && (
                      <button
                        type="button"
                        onClick={() => setSelectedCategory(null)}
                        className="text-[11px] font-medium vault-text-accent hover:underline"
                      >
                        Clear filter
                      </button>
                    )}
                  </div>

                  {categorySuggestions.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {categorySuggestions.map((item) => {
                        const isActive =
                          selectedCategory?.toLowerCase() ===
                          item.category.toLowerCase();
                        const isFileOnly =
                          item.fileCount > 0 && item.noteCount === 0;
                        const isNoteOnly =
                          item.noteCount > 0 && item.fileCount === 0;

                        return (
                          <button
                            key={item.category.toLowerCase()}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() =>
                              setSelectedCategory((prev) =>
                                prev?.toLowerCase() ===
                                item.category.toLowerCase()
                                  ? null
                                  : item.category
                              )
                            }
                            className={`min-h-[30px] px-2.5 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                              isActive
                                ? 'vault-bg-accent-soft vault-border-accent-soft vault-text-accent'
                                : 'vault-surface-btn hover:border-[var(--vault-accent)]/45 vault-text-secondary'
                            }`}
                          >
                            {isFileOnly ? (
                              <FolderLock className="w-3 h-3 vault-text-accent shrink-0" />
                            ) : isNoteOnly ? (
                              <FileText className="w-3 h-3 vault-text-secondary-accent shrink-0" />
                            ) : (
                              <Tag className="w-3 h-3 vault-text-accent shrink-0" />
                            )}
                            <span>
                              <HighlightText text={item.category} query={query} />
                            </span>
                            <span className="text-[11px] vault-text-muted tabular-nums">
                              ({item.matchingCount})
                            </span>
                            {isActive && <X className="w-3 h-3 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Matching Items */}
              <div className="max-h-[65vh] overflow-y-auto p-2">
                {visibleCount === 0 ? (
                  <div className="px-3 py-6 text-center space-y-2">
                    <p className="text-sm font-medium vault-text-primary">
                      No matching items in{' '}
                      {selectedCategory
                        ? `${selectedCategory}`
                        : scope === 'all'
                          ? 'vault'
                          : scope === 'files'
                            ? 'Files'
                            : scope === 'notes'
                              ? 'Secure Notes'
                              : 'Demo Logins'}
                    </p>
                    <p className="text-xs vault-text-muted">
                      Try searching by title or category (e.g., Documents, PDFs,
                      Finance, Banking, Developer).
                    </p>
                    {selectedCategory && (
                      <button
                        type="button"
                        onClick={() => setSelectedCategory(null)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border vault-surface-btn text-xs font-medium vault-text-accent"
                      >
                        Clear category filter
                      </button>
                    )}
                  </div>
                ) : (
              <div className="vault-divide">
                {visibleFiles.map((file) => {
                  const folderName = file.folderId
                    ? folderNameMap.get(file.folderId) || 'Folder'
                    : 'Main Vault';
                  return (
                    <button
                      key={`file-${file.id}`}
                      type="button"
                      onClick={() => {
                        commitRecentSearch(query);
                        onSelectFile(file);
                        closeAndReset();
                      }}
                      className="w-full min-h-[48px] px-2.5 py-2 rounded-xl flex items-center justify-between gap-3 text-left vault-hover-row transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <FolderLock className="w-4 h-4 vault-text-accent shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium vault-text-primary truncate">
                            <HighlightText text={file.name} query={query} />
                          </p>
                          <p className="text-xs vault-text-muted truncate">
                            File ·{' '}
                            <HighlightText text={file.category} query={query} />{' '}
                            · {folderName} · {formatBytes(file.sizeBytes)}
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 vault-text-faint shrink-0" />
                    </button>
                  );
                })}

                {visibleNotes.map((note) => (
                  <button
                    key={`note-${note.id}`}
                    type="button"
                    onClick={() => {
                      commitRecentSearch(query);
                      onSelectNote(note);
                      closeAndReset();
                    }}
                    className="w-full min-h-[48px] px-2.5 py-2 rounded-xl flex items-center justify-between gap-3 text-left vault-hover-row transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <FileText className="w-4 h-4 vault-text-secondary-accent shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium vault-text-primary truncate">
                          <HighlightText text={note.title} query={query} />
                        </p>
                        <p className="text-xs vault-text-muted truncate">
                          Note ·{' '}
                          <HighlightText text={note.category} query={query} />
                          {note.pinned ? ' · Pinned' : ''}
                        </p>
                        {note.content && (
                          <p className="text-xs vault-text-secondary truncate mt-0.5">
                            <HighlightText
                              text={getSearchExcerpt(
                                note.content,
                                query,
                                55,
                                22,
                                true
                              )}
                              query={query}
                            />
                          </p>
                        )}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 vault-text-faint shrink-0" />
                  </button>
                ))}

                {visibleCredentials.map((cred) => (
                  <button
                    key={`cred-${cred.id}`}
                    type="button"
                    onClick={() => {
                      commitRecentSearch(query);
                      onSelectCredential(cred);
                      closeAndReset();
                    }}
                    className="w-full min-h-[48px] px-2.5 py-2 rounded-xl flex items-center justify-between gap-3 text-left vault-hover-row transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <KeyRound className="w-4 h-4 vault-text-accent shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium vault-text-primary truncate">
                          <HighlightText text={cred.service} query={query} />
                        </p>
                        <p className="text-xs vault-text-muted truncate">
                          Demo Login ·{' '}
                          <HighlightText text={cred.category} query={query} /> ·{' '}
                          {cred.username}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 vault-text-faint shrink-0" />
                  </button>
                ))}
              </div>
                )}
              </div>

              {/* Quick Section Footer */}
              {results.totalMatches > 0 && (
                <div className="px-3 py-2 border-t vault-border-default flex items-center justify-between gap-2 text-[11px] vault-text-muted">
                  <span className="tabular-nums">
                    Showing {visibleCount} of {results.totalMatches} matches
                  </span>
                  <div className="flex items-center gap-3">
                    {results.files.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          commitRecentSearch(query);
                          onNavigate('files');
                          closeAndReset();
                        }}
                        className="vault-text-accent hover:underline font-medium"
                      >
                        Files
                      </button>
                    )}
                    {results.notes.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          commitRecentSearch(query);
                          onNavigate('notes');
                          closeAndReset();
                        }}
                        className="vault-text-accent hover:underline font-medium"
                      >
                        Notes
                      </button>
                    )}
                    {results.credentials.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          commitRecentSearch(query);
                          onNavigate('passwords');
                          closeAndReset();
                        }}
                        className="vault-text-accent hover:underline font-medium"
                      >
                        Passwords
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
