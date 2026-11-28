import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  File,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  KeyRound,
  Pin,
  RotateCcw,
  Star,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { formatBytes } from '../data/sampleVaultData';
import type {
  FileCategory,
  TrashedDemoCredential,
  TrashedSecureNote,
  TrashedVaultFile,
  VaultFolder,
} from '../types/vault';
import { BottomSheetModal } from './BottomSheetModal';

interface RecycleBinViewProps {
  trashedFiles: TrashedVaultFile[];
  trashedNotes: TrashedSecureNote[];
  trashedCredentials: TrashedDemoCredential[];
  folders: VaultFolder[];
  backLabel?: string;
  initialFilter?: 'all' | 'files' | 'notes' | 'credentials';
  onBackToVault: () => void;
  onRestoreFile: (fileId: string) => Promise<void>;
  onPermanentlyDeleteFile: (fileId: string) => Promise<void>;
  onRestoreNote: (noteId: string) => Promise<void>;
  onPermanentlyDeleteNote: (noteId: string) => Promise<void>;
  onRestoreCredential: (credentialId: string) => Promise<void>;
  onPermanentlyDeleteCredential: (credentialId: string) => Promise<void>;
  onEmptyRecycleBin: () => Promise<void>;
}

type BinEntry =
  | { kind: 'file'; deletedAt: string; item: TrashedVaultFile }
  | { kind: 'note'; deletedAt: string; item: TrashedSecureNote }
  | { kind: 'credential'; deletedAt: string; item: TrashedDemoCredential };

function getFileIcon(category: FileCategory) {
  switch (category) {
    case 'Images':
      return <ImageIcon className="w-5 h-5 vault-text-accent" />;
    case 'PDFs':
      return <FileText className="w-5 h-5 vault-text-secondary-accent" />;
    case 'Documents':
      return <FileSpreadsheet className="w-5 h-5 text-sky-600 dark:text-sky-400" />;
    default:
      return <File className="w-5 h-5 vault-text-muted" />;
  }
}

function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const RecycleBinView: React.FC<RecycleBinViewProps> = ({
  trashedFiles,
  trashedNotes,
  trashedCredentials,
  folders,
  backLabel = 'Back to File Vault',
  initialFilter = 'all',
  onBackToVault,
  onRestoreFile,
  onPermanentlyDeleteFile,
  onRestoreNote,
  onPermanentlyDeleteNote,
  onRestoreCredential,
  onPermanentlyDeleteCredential,
  onEmptyRecycleBin,
}) => {
  const [filterKind, setFilterKind] = useState<
    'all' | 'files' | 'notes' | 'credentials'
  >(initialFilter);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [isEmptying, setIsEmptying] = useState(false);
  const [confirmPermanentTarget, setConfirmPermanentTarget] =
    useState<BinEntry | null>(null);
  const [confirmEmptyOpen, setConfirmEmptyOpen] = useState(false);

  const existingFolderIds = useMemo(
    () => new Set(folders.map((f) => f.id)),
    [folders]
  );

  const totalCount =
    trashedFiles.length + trashedNotes.length + trashedCredentials.length;

  const totalTrashedBytes = useMemo(
    () => trashedFiles.reduce((sum, f) => sum + f.sizeBytes, 0),
    [trashedFiles]
  );

  const unifiedEntries = useMemo<BinEntry[]>(() => {
    const fileEntries: BinEntry[] = trashedFiles.map((file) => ({
      kind: 'file',
      deletedAt: file.deletedAt,
      item: file,
    }));
    const noteEntries: BinEntry[] = trashedNotes.map((note) => ({
      kind: 'note',
      deletedAt: note.deletedAt,
      item: note,
    }));
    const credEntries: BinEntry[] = trashedCredentials.map((cred) => ({
      kind: 'credential',
      deletedAt: cred.deletedAt,
      item: cred,
    }));

    return [...fileEntries, ...noteEntries, ...credEntries]
      .filter((entry) => {
        if (filterKind === 'files') return entry.kind === 'file';
        if (filterKind === 'notes') return entry.kind === 'note';
        if (filterKind === 'credentials') return entry.kind === 'credential';
        return true;
      })
      .sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
  }, [trashedFiles, trashedNotes, trashedCredentials, filterKind]);

  const handleRestore = async (entry: BinEntry) => {
    const key = `${entry.kind}:${entry.item.id}`;
    setBusyKey(key);
    try {
      if (entry.kind === 'file') {
        await onRestoreFile(entry.item.id);
      } else if (entry.kind === 'note') {
        await onRestoreNote(entry.item.id);
      } else {
        await onRestoreCredential(entry.item.id);
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmPermanentDelete = async () => {
    if (!confirmPermanentTarget) return;
    const key = `${confirmPermanentTarget.kind}:${confirmPermanentTarget.item.id}`;
    setBusyKey(key);
    try {
      if (confirmPermanentTarget.kind === 'file') {
        await onPermanentlyDeleteFile(confirmPermanentTarget.item.id);
      } else if (confirmPermanentTarget.kind === 'note') {
        await onPermanentlyDeleteNote(confirmPermanentTarget.item.id);
      } else {
        await onPermanentlyDeleteCredential(confirmPermanentTarget.item.id);
      }
      setConfirmPermanentTarget(null);
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmEmpty = async () => {
    setIsEmptying(true);
    try {
      await onEmptyRecycleBin();
      setConfirmEmptyOpen(false);
    } finally {
      setIsEmptying(false);
    }
  };

  const summaryParts: string[] = [];
  if (trashedFiles.length > 0) {
    summaryParts.push(
      `${trashedFiles.length} ${trashedFiles.length === 1 ? 'file' : 'files'}`
    );
  }
  if (trashedNotes.length > 0) {
    summaryParts.push(
      `${trashedNotes.length} ${trashedNotes.length === 1 ? 'note' : 'notes'}`
    );
  }
  if (trashedCredentials.length > 0) {
    summaryParts.push(
      `${trashedCredentials.length} ${
        trashedCredentials.length === 1 ? 'demo entry' : 'demo entries'
      }`
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Back / Empty Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBackToVault}
            className="min-h-[40px] px-3 py-1.5 -ml-1 rounded-xl text-xs font-medium vault-text-accent vault-hover-row inline-flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{backLabel}</span>
          </button>
          <h2 className="font-display text-2xl font-bold vault-text-primary">
            Recycle Bin
          </h2>
          <p className="text-xs vault-text-muted tabular-nums">
            {totalCount === 0
              ? '0 deleted items in IndexedDB'
              : `${summaryParts.join(' · ')}${
                  trashedFiles.length > 0
                    ? ` · ${formatBytes(totalTrashedBytes)} file storage`
                    : ''
                } recoverable in IndexedDB`}
          </p>
        </div>

        {totalCount > 0 && (
          <button
            type="button"
            onClick={() => setConfirmEmptyOpen(true)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-500/15 border border-rose-500/35 hover:bg-rose-500/25 text-sm font-medium text-rose-700 dark:text-rose-300 flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <Trash2 className="w-4 h-4" />
            <span>Empty Recycle Bin</span>
          </button>
        )}
      </div>

      {/* Type Filter Tabs */}
      {totalCount > 0 && (
        <div
          role="tablist"
          aria-label="Filter deleted items by type"
          className="flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          {(
            [
              { id: 'all', label: `All (${totalCount})` },
              { id: 'files', label: `Files (${trashedFiles.length})` },
              { id: 'notes', label: `Notes (${trashedNotes.length})` },
              {
                id: 'credentials',
                label: `Demo Logins (${trashedCredentials.length})`,
              },
            ] as const
          ).map((tab) => {
            const active = filterKind === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilterKind(tab.id)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)] ${
                  active
                    ? 'vault-bg-accent-soft vault-text-primary border vault-border-accent-soft'
                    : 'vault-text-muted hover:text-[var(--vault-text)] vault-hover-row border border-transparent'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Trashed Items List or Empty State */}
      {unifiedEntries.length === 0 ? (
        <div className="vault-glass rounded-2xl p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl vault-surface-subtle border flex items-center justify-center mx-auto">
            <Trash2 className="w-5 h-5 vault-text-muted" />
          </div>
          <p className="text-sm font-medium vault-text-primary">
            {totalCount === 0
              ? 'Recycle Bin is empty'
              : filterKind === 'files'
                ? 'No deleted files in Recycle Bin'
                : filterKind === 'notes'
                  ? 'No deleted notes in Recycle Bin'
                  : 'No deleted demo entries in Recycle Bin'}
          </p>
          <p className="text-xs vault-text-muted max-w-sm mx-auto">
            {totalCount === 0
              ? 'Files, notes, and demo entries you delete from your vault are moved here first so you can restore them or permanently erase them later.'
              : 'Switch tabs above to inspect other deleted items or return to your vault.'}
          </p>
          {totalCount === 0 ? (
            <button
              type="button"
              onClick={onBackToVault}
              className="min-h-[44px] px-4 py-2 rounded-xl vault-bg-accent-soft border vault-border-accent-soft text-xs sm:text-sm font-medium vault-text-accent hover:brightness-110 transition-all inline-flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{backLabel}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setFilterKind('all')}
              className="min-h-[44px] px-4 py-2 rounded-xl border vault-surface-btn text-xs sm:text-sm font-medium transition-colors"
            >
              Show All Deleted Items
            </button>
          )}
        </div>
      ) : (
        <div className="vault-glass rounded-2xl vault-divide">
          {unifiedEntries.map((entry) => {
            const key = `${entry.kind}:${entry.item.id}`;
            const isItemBusy = busyKey === key || isEmptying;

            if (entry.kind === 'file') {
              const file = entry.item;
              const originalFolderMissing =
                file.originalFolderId !== null &&
                !existingFolderIds.has(file.originalFolderId);

              return (
                <div
                  key={key}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 first:rounded-t-2xl last:rounded-b-2xl"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-xl vault-surface-subtle border flex items-center justify-center shrink-0 overflow-hidden">
                      {file.previewImage ? (
                        <img
                          src={file.previewImage}
                          alt={file.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover opacity-75"
                        />
                      ) : (
                        getFileIcon(file.category)
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-sm font-medium vault-text-primary truncate">
                        {file.name}
                      </p>
                      <p className="text-xs vault-text-muted truncate tabular-nums">
                        <span className="vault-text-accent font-medium">
                          File
                        </span>{' '}
                        · {file.extension} · {file.category} ·{' '}
                        {formatBytes(file.sizeBytes)}
                      </p>
                      <p className="text-xs vault-text-faint truncate tabular-nums">
                        Deleted {formatDateTime(file.deletedAt)} · From{' '}
                        {file.originalFolderName}
                        {originalFolderMissing ? ' (folder removed)' : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isItemBusy}
                      onClick={() => void handleRestore(entry)}
                      className="flex-1 sm:flex-none min-h-[44px] px-3.5 py-2 rounded-xl vault-bg-accent-soft border vault-border-accent-soft text-xs sm:text-sm font-medium vault-text-accent hover:brightness-110 disabled:opacity-45 flex items-center justify-center gap-1.5 transition-all"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{isItemBusy ? 'Working...' : 'Restore'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isItemBusy}
                      onClick={() => setConfirmPermanentTarget(entry)}
                      className="flex-1 sm:flex-none min-h-[44px] px-3.5 py-2 rounded-xl bg-rose-500/10 border border-rose-500/35 hover:bg-rose-500/20 disabled:opacity-45 text-xs sm:text-sm font-medium text-rose-700 dark:text-rose-300 flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Permanently</span>
                    </button>
                  </div>
                </div>
              );
            }

            if (entry.kind === 'note') {
              const note = entry.item;
              return (
                <div
                  key={key}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 first:rounded-t-2xl last:rounded-b-2xl"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-xl vault-bg-secondary-soft border vault-border-secondary-soft flex items-center justify-center shrink-0 mt-0.5">
                      <StickyNote className="w-5 h-5 vault-text-secondary-accent" />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <p className="text-sm font-medium vault-text-primary truncate">
                          {note.title}
                        </p>
                        {note.pinned && (
                          <Pin
                            className="w-3.5 h-3.5 vault-text-accent shrink-0"
                            aria-label="Was pinned"
                          />
                        )}
                        {note.favorite && (
                          <Star
                            className="w-3.5 h-3.5 vault-text-secondary-accent fill-current shrink-0"
                            aria-label="Was favourited"
                          />
                        )}
                      </div>
                      <p className="text-xs vault-text-muted truncate tabular-nums">
                        <span className="vault-text-secondary-accent font-medium">
                          Note
                        </span>{' '}
                        · {note.category}
                        {note.tags.length > 0
                          ? ` · ${note.tags.map((t) => `#${t}`).join(' ')}`
                          : ''}
                      </p>
                      {note.content && (
                        <p className="text-xs vault-text-muted line-clamp-2 whitespace-pre-line">
                          {note.content}
                        </p>
                      )}
                      <p className="text-xs vault-text-faint truncate tabular-nums">
                        Deleted {formatDateTime(note.deletedAt)} · Created{' '}
                        {formatDateTime(note.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isItemBusy}
                      onClick={() => void handleRestore(entry)}
                      className="flex-1 sm:flex-none min-h-[44px] px-3.5 py-2 rounded-xl vault-bg-accent-soft border vault-border-accent-soft text-xs sm:text-sm font-medium vault-text-accent hover:brightness-110 disabled:opacity-45 flex items-center justify-center gap-1.5 transition-all"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{isItemBusy ? 'Working...' : 'Restore'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isItemBusy}
                      onClick={() => setConfirmPermanentTarget(entry)}
                      className="flex-1 sm:flex-none min-h-[44px] px-3.5 py-2 rounded-xl bg-rose-500/10 border border-rose-500/35 hover:bg-rose-500/20 disabled:opacity-45 text-xs sm:text-sm font-medium text-rose-700 dark:text-rose-300 flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Permanently</span>
                    </button>
                  </div>
                </div>
              );
            }

            // Trashed Demo Credential entry
            const cred = entry.item;
            return (
              <div
                key={key}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 first:rounded-t-2xl last:rounded-b-2xl"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-xl vault-bg-accent-soft border vault-border-accent-soft flex items-center justify-center shrink-0 mt-0.5">
                    <KeyRound className="w-5 h-5 vault-text-accent" />
                  </div>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-sm font-medium vault-text-primary truncate">
                      {cred.service}
                    </p>
                    <p className="text-xs vault-text-muted truncate tabular-nums">
                      <span className="vault-text-accent font-medium">
                        Demo Entry
                      </span>{' '}
                      · DEMO DATA · {cred.category} · {cred.website}
                    </p>
                    <p className="text-xs font-mono vault-text-muted truncate">
                      User: {cred.username} · Password masked
                    </p>
                    <p className="text-xs vault-text-faint truncate tabular-nums">
                      Deleted {formatDateTime(cred.deletedAt)} · Created{' '}
                      {formatDateTime(cred.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isItemBusy}
                    onClick={() => void handleRestore(entry)}
                    className="flex-1 sm:flex-none min-h-[44px] px-3.5 py-2 rounded-xl vault-bg-accent-soft border vault-border-accent-soft text-xs sm:text-sm font-medium vault-text-accent hover:brightness-110 disabled:opacity-45 flex items-center justify-center gap-1.5 transition-all"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{isItemBusy ? 'Working...' : 'Restore'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isItemBusy}
                    onClick={() => setConfirmPermanentTarget(entry)}
                    className="flex-1 sm:flex-none min-h-[44px] px-3.5 py-2 rounded-xl bg-rose-500/10 border border-rose-500/35 hover:bg-rose-500/20 disabled:opacity-45 text-xs sm:text-sm font-medium text-rose-700 dark:text-rose-300 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Permanently</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Permanent Delete Single Item Confirmation Dialog */}
      <BottomSheetModal
        open={Boolean(confirmPermanentTarget)}
        onClose={() => {
          if (!busyKey) setConfirmPermanentTarget(null);
        }}
        title={
          confirmPermanentTarget?.kind === 'note'
            ? 'Permanently Delete Note?'
            : confirmPermanentTarget?.kind === 'credential'
              ? 'Permanently Delete Demo Entry?'
              : 'Permanently Delete File?'
        }
        subtitle={
          confirmPermanentTarget
            ? confirmPermanentTarget.kind === 'file'
              ? confirmPermanentTarget.item.name
              : confirmPermanentTarget.kind === 'note'
                ? confirmPermanentTarget.item.title
                : confirmPermanentTarget.item.service
            : undefined
        }
      >
        <div className="space-y-4">
          {confirmPermanentTarget?.kind === 'file' ? (
            <p className="text-sm vault-text-secondary leading-relaxed">
              This will permanently erase the file{' '}
              <strong className="vault-text-primary font-medium">
                {confirmPermanentTarget.item.name}
              </strong>{' '}
              ({formatBytes(confirmPermanentTarget.item.sizeBytes)}) from
              IndexedDB. This action cannot be undone.
            </p>
          ) : confirmPermanentTarget?.kind === 'note' ? (
            <p className="text-sm vault-text-secondary leading-relaxed">
              This will permanently erase the note{' '}
              <strong className="vault-text-primary font-medium">
                {confirmPermanentTarget.item.title}
              </strong>{' '}
              from IndexedDB. This action cannot be undone.
            </p>
          ) : (
            <p className="text-sm vault-text-secondary leading-relaxed">
              This will permanently erase the demo entry{' '}
              <strong className="vault-text-primary font-medium">
                {confirmPermanentTarget?.item.service}
              </strong>{' '}
              from IndexedDB. This action cannot be undone.
            </p>
          )}
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={Boolean(busyKey)}
              onClick={() => setConfirmPermanentTarget(null)}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium vault-text-secondary vault-hover-row"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={Boolean(busyKey)}
              onClick={() => void handleConfirmPermanentDelete()}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold disabled:opacity-50 transition-colors"
            >
              {busyKey ? 'Deleting...' : 'Permanently Delete'}
            </button>
          </div>
        </div>
      </BottomSheetModal>

      {/* Empty Recycle Bin Confirmation Dialog */}
      <BottomSheetModal
        open={confirmEmptyOpen}
        onClose={() => {
          if (!isEmptying) setConfirmEmptyOpen(false);
        }}
        title="Empty Recycle Bin?"
        subtitle={summaryParts.join(' · ')}
      >
        <div className="space-y-4">
          <p className="text-sm vault-text-secondary leading-relaxed">
            All {summaryParts.join(' and ')} currently in the Recycle Bin will
            be permanently erased from local IndexedDB storage. This action
            cannot be undone.
          </p>
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={isEmptying}
              onClick={() => setConfirmEmptyOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium vault-text-secondary vault-hover-row"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isEmptying}
              onClick={() => void handleConfirmEmpty()}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold disabled:opacity-50 transition-colors"
            >
              {isEmptying ? 'Emptying...' : 'Empty Recycle Bin'}
            </button>
          </div>
        </div>
      </BottomSheetModal>
    </div>
  );
};
