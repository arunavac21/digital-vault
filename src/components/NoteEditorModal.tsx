import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  FolderPlus,
  Hash,
  Loader2,
  Pin,
  Plus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { NoteCategoryItem, SecureNote } from '../types/vault';
import {
  normalizeTags,
  serializeNoteDraftSnapshot,
} from '../services/vaultNotesDb';
import { BottomSheetModal } from './BottomSheetModal';

interface NoteSavePayload {
  noteId?: string;
  title: string;
  category: string;
  tags: string[];
  content: string;
  pinned: boolean;
  favorite: boolean;
}

interface NoteEditorModalProps {
  open: boolean;
  note: SecureNote | null;
  categories: NoteCategoryItem[];
  onClose: () => void;
  onSave: (payload: NoteSavePayload) => Promise<void>;
  onAutoSave?: (payload: NoteSavePayload) => Promise<SecureNote>;
  onCreateCategory: (name: string) => Promise<NoteCategoryItem | null>;
  onMoveToRecycleBin: (note: SecureNote) => Promise<void>;
}

type AutoSaveState =
  | 'idle'
  | 'pending'
  | 'saving'
  | 'saved'
  | 'needs-title'
  | 'error';

const AUTO_SAVE_DEBOUNCE_MS = 850;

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

function formatAutoSaveTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const NoteEditorModal: React.FC<NoteEditorModalProps> = ({
  open,
  note,
  categories,
  onClose,
  onSave,
  onAutoSave,
  onCreateCategory,
  onMoveToRecycleBin,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Personal');
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [content, setContent] = useState('');
  const [pinned, setPinned] = useState(false);
  const [favorite, setFavorite] = useState(false);

  const [persistedNote, setPersistedNote] = useState<SecureNote | null>(null);
  const [autoSaveState, setAutoSaveState] = useState<AutoSaveState>('idle');
  const [lastAutoSavedAt, setLastAutoSavedAt] = useState<string | null>(null);

  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryDraft, setNewCategoryDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const categoriesRef = useRef(categories);
  categoriesRef.current = categories;

  const persistedNoteRef = useRef<SecureNote | null>(null);
  const sessionOpenRef = useRef(false);
  const sessionInitialNoteIdRef = useRef<string | null>(null);
  const lastSavedSnapshotRef = useRef('');
  const debounceTimerRef = useRef<number | null>(null);
  const inFlightAutoSaveRef = useRef<Promise<SecureNote | null> | null>(null);
  const isClosingOrDeletingRef = useRef(false);
  const latestDraftRef = useRef({
    title: '',
    category: 'Personal',
    tags: [] as string[],
    content: '',
    pinned: false,
    favorite: false,
  });

  latestDraftRef.current = {
    title,
    category,
    tags,
    content,
    pinned,
    favorite,
  };

  const clearPendingDebounce = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!open) {
      clearPendingDebounce();
      sessionOpenRef.current = false;
      sessionInitialNoteIdRef.current = null;
      persistedNoteRef.current = null;
      setPersistedNote(null);
      setAutoSaveState('idle');
      setLastAutoSavedAt(null);
      isClosingOrDeletingRef.current = false;
      return;
    }

    const isSameAutoSavedNote =
      sessionOpenRef.current &&
      note !== null &&
      (note.id === persistedNoteRef.current?.id ||
        note.id === sessionInitialNoteIdRef.current);

    if (isSameAutoSavedNote) {
      persistedNoteRef.current = note;
      setPersistedNote(note);
      return;
    }

    clearPendingDebounce();
    isClosingOrDeletingRef.current = false;
    sessionOpenRef.current = true;
    sessionInitialNoteIdRef.current = note?.id ?? null;
    persistedNoteRef.current = note;
    setPersistedNote(note);

    setFormError(null);
    setAddingCategory(false);
    setNewCategoryDraft('');
    setTagDraft('');
    setAutoSaveState('idle');
    setLastAutoSavedAt(null);

    if (note) {
      setTitle(note.title);
      setCategory(note.category);
      setTags(note.tags || []);
      setContent(note.content);
      setPinned(note.pinned);
      setFavorite(note.favorite);
      lastSavedSnapshotRef.current = serializeNoteDraftSnapshot({
        title: note.title,
        category: note.category,
        tags: note.tags || [],
        content: note.content,
        pinned: note.pinned,
        favorite: note.favorite,
      });
    } else {
      const defaultCategory = categoriesRef.current[0]?.name || 'Personal';
      setTitle('');
      setCategory(defaultCategory);
      setTags([]);
      setContent('');
      setPinned(false);
      setFavorite(false);
      lastSavedSnapshotRef.current = serializeNoteDraftSnapshot({
        title: '',
        category: defaultCategory,
        tags: [],
        content: '',
        pinned: false,
        favorite: false,
      });
    }
  }, [open, note, clearPendingDebounce]);

  const executeAutoSave = useCallback(async (): Promise<SecureNote | null> => {
    if (!onAutoSave) return persistedNoteRef.current;

    if (inFlightAutoSaveRef.current) {
      await inFlightAutoSaveRef.current;
    }

    const draft = latestDraftRef.current;
    const cleanedTitle = draft.title.trim();
    const snapshot = serializeNoteDraftSnapshot(draft);

    if (!cleanedTitle || snapshot === lastSavedSnapshotRef.current) {
      return persistedNoteRef.current;
    }

    let task: Promise<SecureNote | null> | null = null;
    task = (async (): Promise<SecureNote | null> => {
      setAutoSaveState('saving');
      try {
        const savedNote = await onAutoSave({
          noteId: persistedNoteRef.current?.id,
          title: cleanedTitle,
          category: draft.category,
          tags: normalizeTags(draft.tags),
          content: draft.content,
          pinned: draft.pinned,
          favorite: draft.favorite,
        });
        persistedNoteRef.current = savedNote;
        setPersistedNote(savedNote);
        lastSavedSnapshotRef.current = snapshot;
        setLastAutoSavedAt(savedNote.updatedAt);
        setFormError(null);

        const currentSnapshot = serializeNoteDraftSnapshot(latestDraftRef.current);
        if (currentSnapshot === snapshot) {
          setAutoSaveState('saved');
        } else {
          setAutoSaveState('pending');
        }
        return savedNote;
      } catch (err) {
        setAutoSaveState('error');
        setFormError(
          err instanceof Error
            ? err.message
            : 'Unable to auto-save note to IndexedDB.'
        );
        return null;
      } finally {
        if (inFlightAutoSaveRef.current === task) {
          inFlightAutoSaveRef.current = null;
        }
      }
    })();

    inFlightAutoSaveRef.current = task;
    return task;
  }, [onAutoSave]);

  useEffect(() => {
    clearPendingDebounce();

    if (
      !open ||
      !onAutoSave ||
      saving ||
      deleting ||
      isClosingOrDeletingRef.current
    ) {
      return;
    }

    const currentSnapshot = serializeNoteDraftSnapshot({
      title,
      category,
      tags,
      content,
      pinned,
      favorite,
    });

    if (currentSnapshot === lastSavedSnapshotRef.current) {
      setAutoSaveState((prev) =>
        prev === 'pending' || prev === 'needs-title'
          ? lastAutoSavedAt
            ? 'saved'
            : 'idle'
          : prev
      );
      return;
    }

    if (!title.trim()) {
      const hasDraftDetails =
        content.trim().length > 0 ||
        tags.length > 0 ||
        persistedNoteRef.current !== null;
      setAutoSaveState(hasDraftDetails ? 'needs-title' : 'idle');
      return;
    }

    setAutoSaveState('pending');
    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      void executeAutoSave();
    }, AUTO_SAVE_DEBOUNCE_MS);

    return () => {
      clearPendingDebounce();
    };
  }, [
    open,
    title,
    category,
    tags,
    content,
    pinned,
    favorite,
    saving,
    deleting,
    onAutoSave,
    lastAutoSavedAt,
    clearPendingDebounce,
    executeAutoSave,
  ]);

  const commitPendingTag = (currentTags: string[], raw: string): string[] => {
    const pieces = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (pieces.length === 0) return currentTags;
    return normalizeTags([...currentTags, ...pieces]);
  };

  const handleAddTag = () => {
    if (!tagDraft.trim()) return;
    setTags((prev) => commitPendingTag(prev, tagDraft));
    setTagDraft('');
  };

  const handleTagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      handleAddTag();
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  const handleQuickCreateCategory = async () => {
    const trimmed = newCategoryDraft.trim();
    if (!trimmed) return;
    setFormError(null);
    const created = await onCreateCategory(trimmed);
    if (created) {
      setCategory(created.name);
      setNewCategoryDraft('');
      setAddingCategory(false);
    }
  };

  const handleRequestClose = async () => {
    if (saving || deleting) return;
    clearPendingDebounce();
    isClosingOrDeletingRef.current = true;

    if (onAutoSave) {
      if (inFlightAutoSaveRef.current) {
        await inFlightAutoSaveRef.current;
      }
      const draft = latestDraftRef.current;
      const snapshot = serializeNoteDraftSnapshot(draft);
      if (draft.title.trim() && snapshot !== lastSavedSnapshotRef.current) {
        const flushed = await executeAutoSave();
        if (!flushed) {
          isClosingOrDeletingRef.current = false;
          return;
        }
      }
    }

    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearPendingDebounce();

    const cleanedTitle = title.trim();
    if (!cleanedTitle) {
      setFormError('Please enter a note title.');
      return;
    }

    const finalTags = tagDraft.trim()
      ? commitPendingTag(tags, tagDraft)
      : tags;

    setSaving(true);
    setFormError(null);
    isClosingOrDeletingRef.current = true;
    try {
      if (inFlightAutoSaveRef.current) {
        await inFlightAutoSaveRef.current;
      }
      await onSave({
        noteId: persistedNoteRef.current?.id,
        title: cleanedTitle,
        category,
        tags: finalTags,
        content,
        pinned,
        favorite,
      });
    } catch (err) {
      isClosingOrDeletingRef.current = false;
      setFormError(
        err instanceof Error ? err.message : 'Unable to save note to IndexedDB.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClick = async () => {
    const activeNote = persistedNoteRef.current;
    if (!activeNote) return;
    clearPendingDebounce();
    isClosingOrDeletingRef.current = true;
    setDeleting(true);
    setFormError(null);
    try {
      if (inFlightAutoSaveRef.current) {
        await inFlightAutoSaveRef.current;
      }
      await onMoveToRecycleBin(persistedNoteRef.current || activeNote);
    } catch (err) {
      isClosingOrDeletingRef.current = false;
      setFormError(
        err instanceof Error
          ? err.message
          : 'Unable to move note to Recycle Bin.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const effectiveNote = persistedNote ?? note;

  const categoryOptions = categories.some(
    (c) => c.name.toLowerCase() === category.toLowerCase()
  )
    ? categories
    : [
        ...categories,
        {
          id: `temp-${category}`,
          name: category,
          createdAt: new Date().toISOString(),
        },
      ];

  return (
    <BottomSheetModal
      open={open}
      onClose={() => {
        void handleRequestClose();
      }}
      title={effectiveNote ? 'Edit Note' : 'Create Note'}
      subtitle={
        effectiveNote
          ? `Last modified ${formatDateTime(effectiveNote.updatedAt)}`
          : 'Auto-saves locally in IndexedDB'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200"
          >
            {formError}
          </div>
        )}

        {/* Title */}
        <div>
          <label
            htmlFor="note-editor-title"
            className="block text-xs vault-text-muted mb-1.5"
          >
            Title
          </label>
          <input
            id="note-editor-title"
            type="text"
            required
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Enter note title..."
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border vault-input text-sm"
          />
        </div>

        {/* Category + Quick Pin/Favourite Toggles */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="note-editor-category"
                  className="text-xs vault-text-muted"
                >
                  Category
                </label>
                <button
                  type="button"
                  onClick={() => setAddingCategory((v) => !v)}
                  className="text-xs font-medium vault-text-accent hover:underline inline-flex items-center gap-1"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>{addingCategory ? 'Cancel' : 'New Category'}</span>
                </button>
              </div>
              <select
                id="note-editor-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border vault-select text-sm"
              >
                {categoryOptions.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2 items-end">
              <button
                type="button"
                onClick={() => setPinned((p) => !p)}
                aria-pressed={pinned}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors ${
                  pinned
                    ? 'vault-bg-accent-soft vault-border-accent-soft vault-text-accent'
                    : 'vault-surface-btn'
                }`}
              >
                <Pin className="w-4 h-4 shrink-0" />
                <span>{pinned ? 'Pinned' : 'Pin'}</span>
              </button>

              <button
                type="button"
                onClick={() => setFavorite((f) => !f)}
                aria-pressed={favorite}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors ${
                  favorite
                    ? 'vault-bg-secondary-soft vault-border-secondary-soft vault-text-secondary-accent'
                    : 'vault-surface-btn'
                }`}
              >
                <Star
                  className={`w-4 h-4 shrink-0 ${
                    favorite ? 'fill-current vault-text-secondary-accent' : ''
                  }`}
                />
                <span>{favorite ? 'Favourited' : 'Favourite'}</span>
              </button>
            </div>
          </div>

          {addingCategory && (
            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                maxLength={32}
                value={newCategoryDraft}
                onChange={(e) => setNewCategoryDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleQuickCreateCategory();
                  }
                }}
                placeholder="New category name..."
                aria-label="New category name"
                className="flex-1 min-h-[42px] px-3 py-1.5 rounded-xl border vault-input text-sm"
              />
              <button
                type="button"
                onClick={() => void handleQuickCreateCategory()}
                className="min-h-[42px] px-3.5 py-1.5 rounded-xl vault-bg-accent-soft border vault-border-accent-soft text-xs font-medium vault-text-accent hover:brightness-110"
              >
                Add Category
              </button>
            </div>
          )}
        </div>

        {/* Tags */}
        <div className="space-y-2">
          <label
            htmlFor="note-editor-tags"
            className="block text-xs vault-text-muted"
          >
            Tags (press Enter or comma to add)
          </label>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Hash className="w-3.5 h-3.5 vault-text-faint absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="note-editor-tags"
                type="text"
                maxLength={64}
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={handleTagKeyDown}
                placeholder="e.g. travel, recovery, work"
                className="w-full min-h-[42px] pl-8 pr-3 py-1.5 rounded-xl border vault-input text-sm"
              />
            </div>
            <button
              type="button"
              onClick={handleAddTag}
              className="min-h-[42px] px-3.5 py-1.5 rounded-xl border vault-surface-btn text-xs font-medium flex items-center gap-1 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>

          {tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => handleRemoveTag(tag)}
                  aria-label={`Remove tag ${tag}`}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg border vault-surface-btn hover:border-rose-500/50 text-xs flex items-center gap-1.5 transition-colors"
                >
                  <span className="vault-text-accent">#</span>
                  <span>{tag}</span>
                  <X className="w-3 h-3 vault-text-muted" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Multiline Content */}
        <div>
          <label
            htmlFor="note-editor-content"
            className="block text-xs vault-text-muted mb-1.5"
          >
            Content
          </label>
          <textarea
            id="note-editor-content"
            rows={7}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write multiline note content here..."
            className="w-full px-3.5 py-2.5 rounded-xl border vault-input text-sm leading-relaxed resize-y"
          />
        </div>

        {/* Timestamps & Auto-Save Status */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-2 border-t vault-border-default">
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-1.5 min-w-0"
          >
            {autoSaveState === 'saving' ? (
              <>
                <Loader2 className="w-3.5 h-3.5 vault-text-accent animate-spin shrink-0" />
                <span className="vault-text-accent font-medium">
                  Auto-saving to IndexedDB...
                </span>
              </>
            ) : autoSaveState === 'saved' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="text-emerald-700 dark:text-emerald-300 font-medium tabular-nums">
                  Auto-saved
                  {lastAutoSavedAt
                    ? ` at ${formatAutoSaveTime(lastAutoSavedAt)}`
                    : ''}
                </span>
              </>
            ) : autoSaveState === 'pending' ? (
              <>
                <Clock className="w-3.5 h-3.5 vault-text-muted shrink-0" />
                <span className="vault-text-muted">Unsaved changes...</span>
              </>
            ) : autoSaveState === 'needs-title' ? (
              <>
                <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="text-amber-700 dark:text-amber-300">
                  Enter a title to auto-save
                </span>
              </>
            ) : autoSaveState === 'error' ? (
              <>
                <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                <span className="text-rose-700 dark:text-rose-300">
                  Auto-save failed
                </span>
              </>
            ) : (
              <span className="vault-text-muted">
                Auto-save enabled (IndexedDB)
              </span>
            )}
          </div>

          {effectiveNote && (
            <span className="vault-text-muted tabular-nums">
              Created {formatDateTime(effectiveNote.createdAt)}
            </span>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
          {effectiveNote ? (
            <button
              type="button"
              disabled={saving || deleting}
              onClick={() => void handleDeleteClick()}
              className="min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 disabled:opacity-50 flex items-center gap-2 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              <span>{deleting ? 'Moving...' : 'Move to Bin'}</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              disabled={saving || deleting}
              onClick={() => void handleRequestClose()}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium vault-text-secondary vault-hover-row transition-colors"
            >
              {effectiveNote ? 'Close' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving || deleting}
              className="min-h-[44px] px-5 py-2 rounded-xl vault-btn-primary text-sm font-semibold hover:brightness-110 disabled:opacity-50 transition-all"
            >
              {saving
                ? 'Saving...'
                : effectiveNote
                  ? 'Save Changes'
                  : 'Save Note'}
            </button>
          </div>
        </div>
      </form>
    </BottomSheetModal>
  );
};
