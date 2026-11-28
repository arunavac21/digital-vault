import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  CheckSquare,
  ChevronRight,
  Download,
  File,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  GripVertical,
  HardDrive,
  Home,
  Image as ImageIcon,
  Pencil,
  Search,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatBytes } from '../data/sampleVaultData';
import type {
  FileCategory,
  FileSortOption,
  StorageEstimateInfo,
  TrashedDemoCredential,
  TrashedSecureNote,
  TrashedVaultFile,
  VaultFile,
  VaultFolder,
} from '../types/vault';
import { HighlightText } from './HighlightText';
import { RecycleBinView } from './RecycleBinView';

interface FileVaultViewProps {
  files: VaultFile[];
  trashedFiles: TrashedVaultFile[];
  trashedNotes: TrashedSecureNote[];
  trashedCredentials: TrashedDemoCredential[];
  folders: VaultFolder[];
  currentFolderId: string | null;
  showRecycleBin: boolean;
  storageEstimate: StorageEstimateInfo;
  onChangeCurrentFolder: (folderId: string | null) => void;
  onToggleRecycleBin: (show: boolean) => void;
  onOpenUpload: (currentFolderId: string | null) => void;
  onOpenNewFolder: (parentId: string | null) => void;
  onRequestRenameFolder: (folder: VaultFolder) => void;
  onRequestDeleteFolder: (folder: VaultFolder) => void;
  onSelectFile: (file: VaultFile) => void;
  onDownloadFile: (file: VaultFile) => void;
  onRequestRenameFile: (file: VaultFile) => void;
  onRequestMoveFiles: (fileIds: string[]) => void;
  onMoveFilesToFolder: (fileIds: string[], targetFolderId: string | null) => void;
  onDeleteFiles: (fileIds: string[]) => void;
  onRestoreTrashedFile: (fileId: string) => Promise<void>;
  onPermanentlyDeleteTrashedFile: (fileId: string) => Promise<void>;
  onRestoreTrashedNote: (noteId: string) => Promise<void>;
  onPermanentlyDeleteTrashedNote: (noteId: string) => Promise<void>;
  onRestoreTrashedCredential: (credentialId: string) => Promise<void>;
  onPermanentlyDeleteTrashedCredential: (credentialId: string) => Promise<void>;
  onEmptyRecycleBin: () => Promise<void>;
}

const CATEGORIES: ('All' | FileCategory)[] = [
  'All',
  'Documents',
  'Images',
  'PDFs',
  'Others',
];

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

export const FileVaultView: React.FC<FileVaultViewProps> = ({
  files,
  trashedFiles,
  trashedNotes,
  trashedCredentials,
  folders,
  currentFolderId,
  showRecycleBin,
  storageEstimate,
  onChangeCurrentFolder,
  onToggleRecycleBin,
  onOpenUpload,
  onOpenNewFolder,
  onRequestRenameFolder,
  onRequestDeleteFolder,
  onSelectFile,
  onDownloadFile,
  onRequestRenameFile,
  onRequestMoveFiles,
  onMoveFilesToFolder,
  onDeleteFiles,
  onRestoreTrashedFile,
  onPermanentlyDeleteTrashedFile,
  onRestoreTrashedNote,
  onPermanentlyDeleteTrashedNote,
  onRestoreTrashedCredential,
  onPermanentlyDeleteTrashedCredential,
  onEmptyRecycleBin,
}) => {
  const [activeCategory, setActiveCategory] = useState<'All' | FileCategory>(
    'All'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<FileSortOption>('newest');
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [draggedFileIds, setDraggedFileIds] = useState<string[]>([]);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);

  const folderMap = useMemo(() => {
    const map = new Map<string, VaultFolder>();
    folders.forEach((f) => map.set(f.id, f));
    return map;
  }, [folders]);

  const breadcrumbPath = useMemo(() => {
    const path: VaultFolder[] = [];
    let cursor = currentFolderId ? folderMap.get(currentFolderId) : undefined;
    const seen = new Set<string>();
    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      path.unshift(cursor);
      cursor = cursor.parentId ? folderMap.get(cursor.parentId) : undefined;
    }
    return path;
  }, [currentFolderId, folderMap]);

  const currentFolder =
    currentFolderId !== null ? folderMap.get(currentFolderId) || null : null;

  const isSearchingOrFiltering =
    searchQuery.trim().length > 0 || activeCategory !== 'All';

  const visibleFolders = useMemo(() => {
    if (isSearchingOrFiltering) return [];
    return folders
      .filter((f) => f.parentId === currentFolderId)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [folders, currentFolderId, isSearchingOrFiltering]);

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return files
      .filter((file) => {
        if (!q && activeCategory === 'All') {
          if (file.folderId !== currentFolderId) return false;
        } else if (!q && currentFolderId !== null) {
          if (file.folderId !== currentFolderId) return false;
        }
        if (activeCategory !== 'All' && file.category !== activeCategory) {
          return false;
        }
        if (q && !file.name.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case 'oldest':
            return a.createdAt.localeCompare(b.createdAt);
          case 'name-asc':
            return a.name.localeCompare(b.name);
          case 'name-desc':
            return b.name.localeCompare(a.name);
          case 'size-desc':
            return b.sizeBytes - a.sizeBytes;
          case 'size-asc':
            return a.sizeBytes - b.sizeBytes;
          case 'newest':
          default:
            return b.updatedAt.localeCompare(a.updatedAt);
        }
      });
  }, [files, currentFolderId, activeCategory, searchQuery, sortBy]);

  const folderItemCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    folders.forEach((folder) => {
      const childFolders = folders.filter(
        (sub) => sub.parentId === folder.id
      ).length;
      const childFiles = files.filter((f) => f.folderId === folder.id).length;
      counts[folder.id] = childFolders + childFiles;
    });
    return counts;
  }, [folders, files]);

  const totalVaultBytes = useMemo(
    () => files.reduce((sum, f) => sum + f.sizeBytes, 0),
    [files]
  );

  const toggleSelectFile = (fileId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(fileId)) next.delete(fileId);
      else next.add(fileId);
      return next;
    });
  };

  const exitSelectionMode = () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  };

  const handleSelectAllVisible = () => {
    if (
      filteredFiles.length > 0 &&
      filteredFiles.every((f) => selectedIds.has(f.id))
    ) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredFiles.map((f) => f.id)));
    }
  };

  const activeSelectedIds = Array.from(selectedIds).filter((id) =>
    files.some((f) => f.id === id)
  );

  const isValidDropTarget = (targetFolderId: string | null): boolean => {
    if (draggedFileIds.length === 0) return false;
    return draggedFileIds.some((id) => {
      const match = files.find((f) => f.id === id);
      return match && match.folderId !== targetFolderId;
    });
  };

  const handleFileDragStart = (
    e: React.DragEvent<HTMLDivElement>,
    file: VaultFile
  ) => {
    const ids =
      selectionMode && selectedIds.has(file.id) && activeSelectedIds.length > 0
        ? activeSelectedIds
        : [file.id];

    setDraggedFileIds(ids);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('application/x-vault-file-ids', JSON.stringify(ids));
    e.dataTransfer.setData(
      'text/plain',
      ids.length === 1 ? file.name : `${ids.length} files`
    );
  };

  const handleFileDragEnd = () => {
    setDraggedFileIds([]);
    setDropTargetKey(null);
  };

  const handleTargetDragOver = (
    e: React.DragEvent<HTMLElement>,
    targetFolderId: string | null,
    zoneKey: string
  ) => {
    if (!isValidDropTarget(targetFolderId)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropTargetKey !== zoneKey) {
      setDropTargetKey(zoneKey);
    }
  };

  const handleTargetDragLeave = (
    e: React.DragEvent<HTMLElement>,
    zoneKey: string
  ) => {
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) return;
    if (dropTargetKey === zoneKey) {
      setDropTargetKey(null);
    }
  };

  const handleTargetDrop = (
    e: React.DragEvent<HTMLElement>,
    targetFolderId: string | null
  ) => {
    e.preventDefault();
    let incomingIds = draggedFileIds;
    const raw = e.dataTransfer.getData('application/x-vault-file-ids');
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          incomingIds = parsed.filter(
            (item): item is string => typeof item === 'string'
          );
        }
      } catch {
        // Fall back to React draggedFileIds state
      }
    }

    const idsToMove = incomingIds.filter((id) => {
      const match = files.find((f) => f.id === id);
      return match && match.folderId !== targetFolderId;
    });

    setDraggedFileIds([]);
    setDropTargetKey(null);

    if (idsToMove.length > 0) {
      onMoveFilesToFolder(idsToMove, targetFolderId);
      if (selectionMode) {
        exitSelectionMode();
      }
    }
  };

  const parseDraggedIds = (e: React.DragEvent<HTMLElement>): string[] => {
    let incomingIds = draggedFileIds;
    const raw = e.dataTransfer.getData('application/x-vault-file-ids');
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          incomingIds = parsed.filter(
            (item): item is string => typeof item === 'string'
          );
        }
      } catch {
        // Fall back to React draggedFileIds state
      }
    }
    return incomingIds.filter((id) => files.some((f) => f.id === id));
  };

  const handleRecycleBinDragOver = (e: React.DragEvent<HTMLElement>) => {
    if (draggedFileIds.length === 0) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropTargetKey !== 'recycle-bin') {
      setDropTargetKey('recycle-bin');
    }
  };

  const handleRecycleBinDrop = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    const idsToTrash = parseDraggedIds(e);
    setDraggedFileIds([]);
    setDropTargetKey(null);

    if (idsToTrash.length > 0) {
      onDeleteFiles(idsToTrash);
      if (selectionMode) {
        exitSelectionMode();
      }
    }
  };

  const totalRecycleBinCount =
    trashedFiles.length + trashedNotes.length + trashedCredentials.length;

  if (showRecycleBin) {
    return (
      <RecycleBinView
        trashedFiles={trashedFiles}
        trashedNotes={trashedNotes}
        trashedCredentials={trashedCredentials}
        folders={folders}
        backLabel="Back to File Vault"
        initialFilter="all"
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

  return (
    <div className="space-y-5">
      {/* Section Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold vault-text-primary">
            File Vault
          </h2>
          <p className="text-xs vault-text-muted mt-0.5 tabular-nums">
            Local IndexedDB storage · {files.length}{' '}
            {files.length === 1 ? 'file' : 'files'} ·{' '}
            {formatBytes(totalVaultBytes)} used
            {storageEstimate.quotaBytes
              ? ` · Browser quota ${formatBytes(storageEstimate.quotaBytes)}`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleRecycleBin(true)}
            onDragOver={handleRecycleBinDragOver}
            onDragLeave={(e) => handleTargetDragLeave(e, 'recycle-bin')}
            onDrop={handleRecycleBinDrop}
            aria-label={`Open Recycle Bin (${totalRecycleBinCount} items)`}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-medium flex items-center gap-2 transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)] ${
              dropTargetKey === 'recycle-bin'
                ? 'bg-rose-500/20 border border-rose-500 text-rose-700 dark:text-rose-200 scale-[1.02]'
                : 'vault-glass vault-text-secondary hover:border-rose-500/50 hover:text-rose-600 dark:hover:text-rose-200'
            }`}
          >
            <Trash2 className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            <span>
              {dropTargetKey === 'recycle-bin' ? 'Drop to Bin' : 'Recycle Bin'}
            </span>
            {totalRecycleBinCount > 0 && (
              <span className="text-xs font-mono tabular-nums text-rose-700 dark:text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-md px-1.5 py-0.5">
                {totalRecycleBinCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenNewFolder(currentFolderId)}
            className="min-h-[44px] px-3.5 py-2 rounded-xl vault-glass text-sm font-medium vault-text-primary hover:border-[var(--vault-accent)]/40 flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)]"
          >
            <FolderPlus className="w-4 h-4 vault-text-accent" />
            <span>New Folder</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenUpload(currentFolderId)}
            className="min-h-[44px] px-4 py-2 rounded-xl vault-btn-primary text-sm font-semibold hover:brightness-110 flex items-center gap-2 transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)]"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Files</span>
          </button>
        </div>
      </div>

      {/* Honest Local Storage Notice */}
      <div className="rounded-xl vault-surface-subtle border px-3.5 py-2.5 flex items-center gap-2.5 text-xs vault-text-muted">
        <HardDrive className="w-4 h-4 vault-text-accent shrink-0" />
        <span>
          Files stay strictly on this device in IndexedDB Blobs (no external
          server upload). File-level encryption is not active in Phase 3A.
        </span>
      </div>

      {/* Folder Breadcrumb Navigation (also acts as drop targets when inside folders) */}
      {currentFolder && (
        <nav
          aria-label="Folder breadcrumbs"
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            onClick={() => onChangeCurrentFolder(null)}
            onDragOver={(e) => handleTargetDragOver(e, null, 'crumb-root')}
            onDragLeave={(e) => handleTargetDragLeave(e, 'crumb-root')}
            onDrop={(e) => handleTargetDrop(e, null)}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-all ${
              dropTargetKey === 'crumb-root'
                ? 'vault-bg-accent-soft border vault-accent-border vault-text-primary scale-[1.02]'
                : 'vault-glass vault-text-secondary hover:border-[var(--vault-accent)]/40'
            }`}
          >
            <Home className="w-3.5 h-3.5 vault-text-accent" />
            <span>
              {dropTargetKey === 'crumb-root'
                ? 'Drop to Main Vault'
                : 'Main Vault'}
            </span>
          </button>

          {breadcrumbPath.map((folder, index) => {
            const isLast = index === breadcrumbPath.length - 1;
            const zoneKey = `crumb-${folder.id}`;
            return (
              <React.Fragment key={folder.id}>
                <ChevronRight className="w-4 h-4 vault-text-faint shrink-0" />
                {isLast ? (
                  <span className="text-xs sm:text-sm font-semibold vault-text-primary px-1 truncate max-w-[180px]">
                    {folder.name}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onChangeCurrentFolder(folder.id)}
                    onDragOver={(e) =>
                      handleTargetDragOver(e, folder.id, zoneKey)
                    }
                    onDragLeave={(e) => handleTargetDragLeave(e, zoneKey)}
                    onDrop={(e) => handleTargetDrop(e, folder.id)}
                    className={`min-h-[40px] px-2.5 py-1.5 rounded-xl text-xs font-medium transition-all truncate max-w-[160px] ${
                      dropTargetKey === zoneKey
                        ? 'vault-bg-accent-soft border vault-accent-border vault-text-primary'
                        : 'vault-text-secondary hover:text-[var(--vault-text)] vault-hover-row'
                    }`}
                  >
                    {folder.name}
                  </button>
                )}
              </React.Fragment>
            );
          })}

          {currentFolder.parentId && (
            <button
              type="button"
              onClick={() => onChangeCurrentFolder(currentFolder.parentId)}
              onDragOver={(e) =>
                handleTargetDragOver(e, currentFolder.parentId, 'crumb-up')
              }
              onDragLeave={(e) => handleTargetDragLeave(e, 'crumb-up')}
              onDrop={(e) => handleTargetDrop(e, currentFolder.parentId)}
              className={`ml-auto min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-all ${
                dropTargetKey === 'crumb-up'
                  ? 'vault-bg-accent-soft border vault-accent-border vault-text-primary'
                  : 'vault-text-secondary hover:text-[var(--vault-text)] vault-hover-row'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Up one level</span>
            </button>
          )}
        </nav>
      )}

      {/* Search + Sort Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 vault-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search files by filename..."
            aria-label="Search files by filename"
            className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl vault-glass text-sm vault-text-primary placeholder:text-[var(--vault-placeholder)] focus:outline-none focus:border-[var(--vault-accent)] transition-colors"
          />
        </div>

        <div className="flex items-center gap-2">
          <ArrowUpDown className="w-4 h-4 vault-text-muted shrink-0" />
          <label htmlFor="file-sort-select" className="sr-only">
            Sort files
          </label>
          <select
            id="file-sort-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as FileSortOption)}
            className="min-h-[44px] flex-1 sm:flex-none px-3.5 py-2 rounded-xl border vault-select text-sm"
          >
            <option value="newest">Date: Newest first</option>
            <option value="oldest">Date: Oldest first</option>
            <option value="name-asc">Name: A to Z</option>
            <option value="name-desc">Name: Z to A</option>
            <option value="size-desc">Size: Largest first</option>
            <option value="size-asc">Size: Smallest first</option>
          </select>
        </div>
      </div>

      {/* Category Filter Tabs + Multi-Select Toggle */}
      <div className="flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="File categories"
          className="flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          {CATEGORIES.map((category) => {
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

        {filteredFiles.length > 0 && (
          <button
            type="button"
            onClick={() =>
              selectionMode ? exitSelectionMode() : setSelectionMode(true)
            }
            className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              selectionMode
                ? 'vault-bg-accent-soft border vault-border-accent-soft vault-text-accent'
                : 'vault-glass vault-text-secondary hover:text-[var(--vault-text)]'
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span>{selectionMode ? 'Cancel' : 'Select'}</span>
          </button>
        )}
      </div>

      {/* Multi-Select Bulk Action Bar */}
      {selectionMode && (
        <div className="vault-glass vault-accent-border rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleSelectAllVisible}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border vault-surface-btn text-xs font-medium"
            >
              {filteredFiles.length > 0 &&
              filteredFiles.every((f) => selectedIds.has(f.id))
                ? 'Deselect All'
                : 'Select All'}
            </button>
            <span className="text-xs vault-text-secondary tabular-nums">
              {activeSelectedIds.length} selected
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={activeSelectedIds.length === 0}
              onClick={() => {
                onRequestMoveFiles(activeSelectedIds);
                exitSelectionMode();
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border vault-surface-btn disabled:opacity-40 text-xs font-medium flex items-center gap-1.5"
            >
              <FolderInput className="w-3.5 h-3.5 vault-text-accent" />
              <span>Move</span>
            </button>
            <button
              type="button"
              disabled={activeSelectedIds.length === 0}
              onClick={() => {
                onDeleteFiles(activeSelectedIds);
                exitSelectionMode();
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/35 hover:bg-rose-500/25 disabled:opacity-40 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>
        </div>
      )}

      {/* Folders Grid (Drop Targets) */}
      {visibleFolders.length > 0 && (
        <section aria-labelledby="folders-heading" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3
              id="folders-heading"
              className="text-xs font-medium vault-text-muted"
            >
              Folders
            </h3>
            {draggedFileIds.length > 0 && (
              <span className="text-xs vault-text-accent">
                Drop onto a folder to move{' '}
                {draggedFileIds.length === 1
                  ? 'file'
                  : `${draggedFileIds.length} files`}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {visibleFolders.map((folder) => {
              const zoneKey = `folder-${folder.id}`;
              const isDropActive = dropTargetKey === zoneKey;
              return (
                <div
                  key={folder.id}
                  onDragOver={(e) =>
                    handleTargetDragOver(e, folder.id, zoneKey)
                  }
                  onDragLeave={(e) => handleTargetDragLeave(e, zoneKey)}
                  onDrop={(e) => handleTargetDrop(e, folder.id)}
                  className={`rounded-2xl p-3.5 flex items-center justify-between gap-2 transition-all ${
                    isDropActive
                      ? 'vault-glass vault-accent-border vault-bg-accent-soft scale-[1.01]'
                      : 'vault-glass hover:border-[var(--vault-accent)]/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onChangeCurrentFolder(folder.id)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left min-h-[44px] rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)]"
                  >
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                        isDropActive
                          ? 'vault-bg-accent-soft vault-border-accent-soft'
                          : 'vault-bg-secondary-soft vault-border-secondary-soft'
                      }`}
                    >
                      <Folder
                        className={`w-5 h-5 ${
                          isDropActive
                            ? 'vault-text-accent'
                            : 'vault-text-secondary-accent'
                        }`}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium vault-text-primary truncate">
                        {folder.name}
                      </p>
                      <p
                        className={`text-xs tabular-nums mt-0.5 ${
                          isDropActive ? 'vault-text-accent' : 'vault-text-muted'
                        }`}
                      >
                        {isDropActive
                          ? `Drop here to move ${
                              draggedFileIds.length === 1
                                ? 'file'
                                : `${draggedFileIds.length} files`
                            }`
                          : `${folderItemCounts[folder.id] || 0} ${
                              folderItemCounts[folder.id] === 1
                                ? 'item'
                                : 'items'
                            } · ${folder.createdAt}`}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRequestRenameFolder(folder)}
                      aria-label={`Rename folder ${folder.name}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl vault-text-muted hover:text-[var(--vault-text)] vault-hover-row transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestDeleteFolder(folder)}
                      aria-label={`Delete folder ${folder.name}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl vault-text-muted hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Files Section */}
      <section aria-labelledby="files-heading" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 id="files-heading" className="text-xs font-medium vault-text-muted">
            {searchQuery.trim()
              ? 'Matching files across vault'
              : activeCategory !== 'All' && !currentFolder
                ? `${activeCategory} across vault`
                : currentFolder
                  ? `Files in ${currentFolder.name}`
                  : 'Files in Main Vault'}
          </h3>
          <span className="text-xs vault-text-muted tabular-nums">
            {filteredFiles.length}{' '}
            {filteredFiles.length === 1 ? 'file' : 'files'}
          </span>
        </div>

        {filteredFiles.length === 0 ? (
          <div className="vault-glass rounded-2xl p-8 text-center space-y-3">
            <p className="text-sm font-medium vault-text-secondary">
              {isSearchingOrFiltering
                ? 'No files match the current search or category filter'
                : currentFolder
                  ? `No files inside "${currentFolder.name}" yet`
                  : 'No files in your Main Vault yet'}
            </p>
            <p className="text-xs vault-text-muted max-w-sm mx-auto">
              {isSearchingOrFiltering
                ? 'Clear your search query or switch back to All categories.'
                : 'Select PDFs, images, text documents, or other files from your device to store them locally.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              {isSearchingOrFiltering && (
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
                onClick={() => onOpenUpload(currentFolderId)}
                className="min-h-[44px] px-4 py-2 rounded-xl vault-bg-accent-soft border vault-border-accent-soft text-xs sm:text-sm font-medium vault-text-accent hover:brightness-110 transition-all inline-flex items-center gap-2"
              >
                <Upload className="w-4 h-4" />
                <span>Upload Files</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="vault-glass rounded-2xl vault-divide">
            {filteredFiles.map((file) => {
              const isSelected = selectedIds.has(file.id);
              const isDraggingThis = draggedFileIds.includes(file.id);
              const folderLabel = file.folderId
                ? folderMap.get(file.folderId)?.name
                : null;

              return (
                <div
                  key={file.id}
                  draggable
                  onDragStart={(e) => handleFileDragStart(e, file)}
                  onDragEnd={handleFileDragEnd}
                  className={`flex items-center justify-between gap-2 px-3.5 sm:px-4 py-3 transition-all first:rounded-t-2xl last:rounded-b-2xl cursor-grab active:cursor-grabbing ${
                    isDraggingThis
                      ? 'opacity-45 vault-surface-subtle'
                      : isSelected
                        ? 'vault-bg-accent-soft'
                        : 'vault-hover-row'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      selectionMode
                        ? toggleSelectFile(file.id)
                        : onSelectFile(file)
                    }
                    className="flex items-center gap-3 min-w-0 flex-1 text-left min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)] rounded-lg"
                  >
                    <span
                      aria-hidden="true"
                      className="hidden sm:flex vault-text-faint hover:text-[var(--vault-text-muted)] shrink-0"
                    >
                      <GripVertical className="w-4 h-4" />
                    </span>

                    {selectionMode && (
                      <span className="shrink-0 vault-text-accent">
                        {isSelected ? (
                          <CheckSquare className="w-5 h-5" />
                        ) : (
                          <Square className="w-5 h-5 vault-text-faint" />
                        )}
                      </span>
                    )}

                    <div className="w-10 h-10 rounded-xl vault-surface-subtle border flex items-center justify-center shrink-0 overflow-hidden">
                      {file.previewImage ? (
                        <img
                          src={file.previewImage}
                          alt={file.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        getFileIcon(file.category)
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium vault-text-primary truncate">
                        <HighlightText text={file.name} query={searchQuery} />
                      </p>
                      <p className="text-xs vault-text-muted truncate mt-0.5 tabular-nums">
                        {file.extension} · {formatBytes(file.sizeBytes)} ·{' '}
                        {file.createdAt}
                        {(searchQuery.trim() ||
                          (activeCategory !== 'All' && !currentFolder)) &&
                        folderLabel
                          ? ` · in ${folderLabel}`
                          : ''}
                      </p>
                    </div>
                  </button>

                  {!selectionMode && (
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onDownloadFile(file)}
                        aria-label={`Download ${file.name}`}
                        className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl vault-text-muted hover:text-[var(--vault-accent)] vault-hover-row transition-colors"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestRenameFile(file)}
                        aria-label={`Rename ${file.name}`}
                        className="hidden sm:flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl vault-text-muted hover:text-[var(--vault-text)] vault-hover-row transition-colors"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestMoveFiles([file.id])}
                        aria-label={`Move ${file.name}`}
                        className="hidden sm:flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl vault-text-muted hover:text-[var(--vault-text)] vault-hover-row transition-colors"
                      >
                        <FolderInput className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteFiles([file.id])}
                        aria-label={`Delete ${file.name}`}
                        className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl vault-text-muted hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
