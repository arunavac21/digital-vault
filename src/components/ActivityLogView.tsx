import React, { useMemo, useState } from 'react';
import {
  Clock,
  Filter,
  History,
  Search,
  Trash2,
} from 'lucide-react';
import {
  filterActivities,
  formatActivityTimestamp,
  groupActivitiesByDate,
  MAX_ACTIVITY_ENTRIES,
} from '../services/vaultActivityDb';
import type {
  ActivityCategory,
  ActivityEventType,
  ActivityItem,
  NavSection,
} from '../types/vault';
import { ActivityEventIcon } from './ActivityEventIcon';
import { BottomSheetModal } from './BottomSheetModal';
import { HighlightText } from './HighlightText';

interface ActivityLogViewProps {
  activities: ActivityItem[];
  onClearHistory: () => Promise<void>;
  onNavigate?: (section: NavSection) => void;
}

const CATEGORY_TABS: { id: 'all' | ActivityCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'files', label: 'Files & Folders' },
  { id: 'notes', label: 'Secure Notes' },
  { id: 'credentials', label: 'Demo Logins' },
  { id: 'security', label: 'Security & PIN' },
  { id: 'system', label: 'Theme & Backup' },
];

const EVENT_TYPE_OPTIONS: { value: 'all' | ActivityEventType; label: string }[] =
  [
    { value: 'all', label: 'All Activity Types' },
    { value: 'file_uploaded', label: 'File uploaded' },
    { value: 'file_renamed', label: 'File renamed' },
    { value: 'file_moved', label: 'File moved' },
    { value: 'file_deleted', label: 'File deleted (Recycle Bin)' },
    { value: 'file_restored', label: 'File restored' },
    { value: 'file_permanently_deleted', label: 'File permanently deleted' },
    { value: 'folder_created', label: 'Folder created' },
    { value: 'folder_renamed', label: 'Folder renamed' },
    { value: 'folder_deleted', label: 'Folder deleted' },
    { value: 'note_created', label: 'Note created' },
    { value: 'note_edited', label: 'Note edited' },
    { value: 'note_pinned', label: 'Note pinned' },
    { value: 'note_unpinned', label: 'Note unpinned' },
    { value: 'note_deleted', label: 'Note deleted (Recycle Bin)' },
    { value: 'note_restored', label: 'Note restored' },
    { value: 'note_permanently_deleted', label: 'Note permanently deleted' },
    { value: 'credential_created', label: 'Demo credential created' },
    { value: 'credential_edited', label: 'Demo credential edited' },
    { value: 'credential_deleted', label: 'Demo credential deleted' },
    { value: 'credential_restored', label: 'Demo credential restored' },
    {
      value: 'credential_permanently_deleted',
      label: 'Demo credential permanently deleted',
    },
    { value: 'theme_changed', label: 'Theme changed' },
    { value: 'backup_exported', label: 'Backup exported' },
    { value: 'backup_restored', label: 'Backup restored' },
    { value: 'pin_changed', label: 'PIN changed' },
    { value: 'biometric_enabled', label: 'Biometric unlock enabled' },
    { value: 'biometric_disabled', label: 'Biometric unlock disabled' },
  ];

const CATEGORY_LABELS: Record<ActivityCategory, string> = {
  files: 'Files & Folders',
  notes: 'Secure Notes',
  credentials: 'Demo Logins',
  security: 'Security',
  system: 'Theme & Backup',
};

export const ActivityLogView: React.FC<ActivityLogViewProps> = ({
  activities,
  onClearHistory,
  onNavigate,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<
    'all' | ActivityCategory
  >('all');
  const [eventTypeFilter, setEventTypeFilter] = useState<
    'all' | ActivityEventType
  >('all');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  const filteredItems = useMemo(
    () =>
      filterActivities(activities, {
        searchQuery,
        category: activeCategory,
        eventType: eventTypeFilter,
      }),
    [activities, searchQuery, activeCategory, eventTypeFilter]
  );

  const groupedTimeline = useMemo(
    () => groupActivitiesByDate(filteredItems),
    [filteredItems]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    activeCategory !== 'all' ||
    eventTypeFilter !== 'all';

  const handleConfirmClear = async () => {
    setClearing(true);
    try {
      await onClearHistory();
      setConfirmClearOpen(false);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Clear History Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold vault-text-primary">
            Activity Log
          </h2>
          <p className="text-xs vault-text-muted mt-0.5 tabular-nums">
            {activities.length} of {MAX_ACTIVITY_ENTRIES} max events in
            IndexedDB · Never logs PINs, passwords, or private contents
          </p>
        </div>

        <button
          type="button"
          disabled={activities.length === 0}
          onClick={() => setConfirmClearOpen(true)}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-500/10 border border-rose-500/35 hover:bg-rose-500/20 disabled:opacity-40 disabled:cursor-not-allowed text-sm font-medium text-rose-700 dark:text-rose-300 flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
        >
          <Trash2 className="w-4 h-4" />
          <span>Clear History</span>
        </button>
      </div>

      {/* Search + Specific Type Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 vault-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by item name, action, or description..."
            aria-label="Search activity log"
            className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl vault-glass text-sm vault-text-primary placeholder:text-[var(--vault-placeholder)] focus:outline-none focus:border-[var(--vault-accent)] transition-colors"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 vault-text-muted shrink-0" />
          <label htmlFor="activity-type-select" className="sr-only">
            Filter by specific activity type
          </label>
          <select
            id="activity-type-select"
            value={eventTypeFilter}
            onChange={(e) =>
              setEventTypeFilter(e.target.value as 'all' | ActivityEventType)
            }
            className="min-h-[44px] flex-1 sm:flex-none px-3.5 py-2 rounded-xl border vault-select text-sm"
          >
            {EVENT_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Category Tabs */}
      <div
        role="tablist"
        aria-label="Activity categories"
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        {CATEGORY_TABS.map((tab) => {
          const isActive = activeCategory === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveCategory(tab.id)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)] ${
                isActive
                  ? 'vault-bg-accent-soft vault-text-primary border vault-border-accent-soft'
                  : 'vault-text-muted hover:text-[var(--vault-text)] vault-hover-row border border-transparent'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Timeline Content or Empty State */}
      {groupedTimeline.length === 0 ? (
        <div className="vault-glass rounded-2xl p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl vault-bg-accent-soft border vault-border-accent-soft flex items-center justify-center mx-auto">
            <History className="w-5 h-5 vault-text-accent" />
          </div>
          <p className="text-sm font-medium vault-text-primary">
            {hasActiveFilters
              ? 'No activity records match your filters'
              : 'No activity recorded yet'}
          </p>
          <p className="text-xs vault-text-muted max-w-md mx-auto leading-relaxed">
            {hasActiveFilters
              ? 'Try clearing your search query or switching back to All activity types.'
              : 'Actions across File Vault, Folders, Secure Notes, Demo Credentials, Recycle Bin, Backups, Theme, and PIN changes appear here automatically.'}
          </p>
          {hasActiveFilters && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveCategory('all');
                  setEventTypeFilter('all');
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl border vault-surface-btn text-xs sm:text-sm font-medium transition-colors"
              >
                Clear Filters
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {groupedTimeline.map(({ group, items }) => (
            <section key={group} aria-label={`${group} activity`} className="space-y-3">
              <div className="flex items-center justify-between gap-2 px-1">
                <h3 className="font-display text-sm font-semibold tracking-wide uppercase vault-text-secondary">
                  {group}
                </h3>
                <span className="font-mono text-xs vault-text-faint tabular-nums">
                  {items.length} {items.length === 1 ? 'event' : 'events'}
                </span>
              </div>

              <div className="relative pl-5 sm:pl-6 space-y-3 before:content-[''] before:absolute before:left-[15px] sm:before:left-[19px] before:top-3 before:bottom-3 before:w-[2px] before:bg-gradient-to-b before:from-[var(--vault-accent)]/55 before:via-[var(--vault-secondary)]/45 before:to-transparent">
                {items.map((item) => {
                  const isPurpleCategory =
                    item.category === 'notes' ||
                    item.type === 'theme_changed';

                  return (
                    <article
                      key={item.id}
                      className="relative flex items-start gap-3 sm:gap-4"
                    >
                      {/* Timeline Node */}
                      <div
                        aria-hidden="true"
                        className={`-ml-5 sm:-ml-6 mt-2.5 w-8 h-8 sm:w-9 sm:h-9 rounded-xl border flex items-center justify-center shrink-0 bg-[var(--vault-surface-solid)] ${
                          isPurpleCategory
                            ? 'vault-border-secondary-soft shadow-[0_0_12px_rgba(var(--vault-secondary-rgb),0.18)]'
                            : 'vault-border-accent-soft shadow-[0_0_12px_rgba(var(--vault-accent-rgb),0.15)]'
                        }`}
                      >
                        <ActivityEventIcon
                          iconKey={item.iconKey}
                          className="w-4 h-4"
                        />
                      </div>

                      {/* Timeline Entry Card */}
                      <div className="flex-1 min-w-0 vault-glass rounded-2xl p-4 hover:border-[var(--vault-border-strong)] transition-colors space-y-1.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-3">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                            <h4 className="text-sm font-semibold vault-text-primary">
                              <HighlightText text={item.action} query={searchQuery} />
                            </h4>
                            {item.itemName && (
                              <span className="text-xs font-mono vault-text-accent truncate max-w-full">
                                <HighlightText text={item.itemName} query={searchQuery} />
                              </span>
                            )}
                          </div>

                          <time
                            dateTime={item.createdAt}
                            className="font-mono text-[11px] vault-text-muted tabular-nums flex items-center gap-1 shrink-0"
                          >
                            <Clock className="w-3 h-3 vault-text-faint" />
                            <span>{formatActivityTimestamp(item.createdAt)}</span>
                          </time>
                        </div>

                        <p className="text-xs vault-text-secondary leading-relaxed">
                          <HighlightText text={item.description} query={searchQuery} />
                        </p>

                        <div className="flex items-center justify-between gap-2 pt-1 text-[11px] vault-text-muted">
                          <span>
                            {CATEGORY_LABELS[item.category]} · {item.type}
                          </span>
                          {onNavigate && item.section !== 'activity' && (
                            <button
                              type="button"
                              onClick={() => onNavigate(item.section)}
                              className="vault-text-accent hover:underline font-medium shrink-0"
                            >
                              Open section
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Clear Activity Confirmation Modal */}
      <BottomSheetModal
        open={confirmClearOpen}
        onClose={() => !clearing && setConfirmClearOpen(false)}
        title="Clear Activity History?"
        subtitle="Only timeline history logs will be erased"
      >
        <div className="space-y-4">
          <p className="text-sm vault-text-secondary leading-relaxed">
            This permanently deletes all {activities.length} recorded timeline
            entries from IndexedDB. Your files, folders, notes, demo
            credentials, Recycle Bin items, and PIN settings will{' '}
            <strong className="vault-text-primary">not</strong> be affected.
          </p>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={clearing}
              onClick={() => setConfirmClearOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium vault-text-secondary vault-hover-row"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={clearing}
              onClick={() => void handleConfirmClear()}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-sm font-semibold text-white disabled:opacity-50"
            >
              {clearing ? 'Clearing...' : 'Confirm Clear Log'}
            </button>
          </div>
        </div>
      </BottomSheetModal>
    </div>
  );
};
