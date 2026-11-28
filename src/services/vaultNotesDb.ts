import { DEFAULT_NOTE_CATEGORIES, INITIAL_NOTES } from '../data/sampleVaultData';
import type {
  NoteCategoryItem,
  NoteSortOption,
  SecureNote,
  TrashedSecureNote,
} from '../types/vault';
import { isQuotaExceededError, VaultStorageError } from './vaultFilesDb';

const NOTES_DB_NAME = 'digital_vault_notes_db';
const NOTES_DB_VERSION = 1;
const STORE_NOTES = 'notes';
const STORE_TRASHED_NOTES = 'trashed_notes';
const STORE_NOTE_CATEGORIES = 'note_categories';
const STORE_NOTES_STATE = 'notes_state';
const INIT_STATE_KEY = 'notes_initialized_v1';

export function normalizeTags(rawTags: string[]): string[] {
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const tag of rawTags) {
    const normalized = tag
      .trim()
      .replace(/^#+/, '')
      .replace(/\s+/g, '-')
      .slice(0, 32);
    if (!normalized) continue;
    const key = normalized.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(normalized);
  }

  return cleaned;
}

export function parseTagsInput(raw: string): string[] {
  if (!raw.trim()) return [];
  return normalizeTags(raw.split(','));
}

export interface NoteFilterOptions {
  searchQuery: string;
  category: string;
  onlyPinned: boolean;
  onlyFavorites: boolean;
  tagFilter: string | null;
  sortBy: NoteSortOption;
}

export function filterAndSortNotes(
  notes: SecureNote[],
  options: NoteFilterOptions
): SecureNote[] {
  const q = options.searchQuery.trim().toLowerCase();
  const tagLower = options.tagFilter?.toLowerCase() ?? null;

  return [...notes]
    .filter((note) => {
      if (options.category !== 'All' && note.category !== options.category) {
        return false;
      }
      if (options.onlyPinned && !note.pinned) {
        return false;
      }
      if (options.onlyFavorites && !note.favorite) {
        return false;
      }
      if (
        tagLower &&
        !note.tags.some((t) => t.toLowerCase() === tagLower)
      ) {
        return false;
      }
      if (q) {
        const matchesTitle = note.title.toLowerCase().includes(q);
        const matchesContent = note.content.toLowerCase().includes(q);
        const matchesCategory = note.category.toLowerCase().includes(q);
        const matchesTag = note.tags.some((t) => t.toLowerCase().includes(q));
        if (!matchesTitle && !matchesContent && !matchesCategory && !matchesTag) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => {
      switch (options.sortBy) {
        case 'newest':
          return b.updatedAt.localeCompare(a.updatedAt);
        case 'oldest':
          return a.createdAt.localeCompare(b.createdAt);
        case 'title-asc': {
          const cmp = a.title.localeCompare(b.title, undefined, {
            sensitivity: 'base',
          });
          return cmp !== 0 ? cmp : b.updatedAt.localeCompare(a.updatedAt);
        }
        case 'title-desc': {
          const cmp = b.title.localeCompare(a.title, undefined, {
            sensitivity: 'base',
          });
          return cmp !== 0 ? cmp : b.updatedAt.localeCompare(a.updatedAt);
        }
        case 'pinned-newest':
        default:
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return b.updatedAt.localeCompare(a.updatedAt);
      }
    });
}

function normalizeNoteRecord(note: SecureNote): SecureNote {
  return {
    ...note,
    tags: Array.isArray(note.tags) ? normalizeTags(note.tags) : [],
    favorite: Boolean(note.favorite),
    pinned: Boolean(note.pinned),
    createdAt: note.createdAt || note.updatedAt || new Date().toISOString(),
    updatedAt: note.updatedAt || note.createdAt || new Date().toISOString(),
  };
}

function openNotesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(
        new VaultStorageError(
          'IndexedDB is not supported in this browser.',
          'DB_ERROR'
        )
      );
      return;
    }

    const req = indexedDB.open(NOTES_DB_NAME, NOTES_DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NOTES)) {
        const notesStore = db.createObjectStore(STORE_NOTES, { keyPath: 'id' });
        notesStore.createIndex('by_updated_at', 'updatedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_TRASHED_NOTES)) {
        const trashStore = db.createObjectStore(STORE_TRASHED_NOTES, {
          keyPath: 'id',
        });
        trashStore.createIndex('by_deleted_at', 'deletedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_NOTE_CATEGORIES)) {
        db.createObjectStore(STORE_NOTE_CATEGORIES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_NOTES_STATE)) {
        db.createObjectStore(STORE_NOTES_STATE, { keyPath: 'key' });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(
        new VaultStorageError(
          req.error?.message || 'Failed to open local notes storage database.',
          'DB_ERROR'
        )
      );
  });
}

function readAllFromStore<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () =>
      reject(
        new VaultStorageError(
          req.error?.message || `Failed reading ${storeName}.`,
          'DB_ERROR'
        )
      );
  });
}

function readNotesInitFlag(db: IDBDatabase): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NOTES_STATE, 'readonly');
    const req = tx.objectStore(STORE_NOTES_STATE).get(INIT_STATE_KEY);
    req.onsuccess = () => resolve(Boolean(req.result?.value));
    req.onerror = () =>
      reject(
        new VaultStorageError(
          req.error?.message || 'Failed reading notes initialization state.',
          'DB_ERROR'
        )
      );
  });
}

export async function initializeNotesVaultDb(): Promise<{
  notes: SecureNote[];
  trashedNotes: TrashedSecureNote[];
  categories: NoteCategoryItem[];
}> {
  const db = await openNotesDb();
  try {
    const alreadyInitialized = await readNotesInitFlag(db);
    const existingNotes = await readAllFromStore<SecureNote>(db, STORE_NOTES);
    const existingTrash = await readAllFromStore<TrashedSecureNote>(
      db,
      STORE_TRASHED_NOTES
    );
    const existingCategories = await readAllFromStore<NoteCategoryItem>(
      db,
      STORE_NOTE_CATEGORIES
    );

    if (
      alreadyInitialized ||
      existingNotes.length > 0 ||
      existingTrash.length > 0 ||
      existingCategories.length > 0
    ) {
      const categoriesToEnsure =
        existingCategories.length > 0 ? existingCategories : DEFAULT_NOTE_CATEGORIES;

      if (!alreadyInitialized || existingCategories.length === 0) {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(
            [STORE_NOTES_STATE, STORE_NOTE_CATEGORIES],
            'readwrite'
          );
          if (existingCategories.length === 0) {
            const catStore = tx.objectStore(STORE_NOTE_CATEGORIES);
            DEFAULT_NOTE_CATEGORIES.forEach((c) => catStore.put(c));
          }
          tx.objectStore(STORE_NOTES_STATE).put({
            key: INIT_STATE_KEY,
            value: true,
          });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      }

      return {
        notes: existingNotes.map(normalizeNoteRecord),
        trashedNotes: existingTrash.map((n) => ({
          ...normalizeNoteRecord(n),
          deletedAt: n.deletedAt,
        })),
        categories: categoriesToEnsure,
      };
    }

    // First-run seed of default categories and initial sample notes
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        [STORE_NOTES, STORE_NOTE_CATEGORIES, STORE_NOTES_STATE],
        'readwrite'
      );

      const catStore = tx.objectStore(STORE_NOTE_CATEGORIES);
      DEFAULT_NOTE_CATEGORIES.forEach((cat) => catStore.put(cat));

      const notesStore = tx.objectStore(STORE_NOTES);
      INITIAL_NOTES.forEach((note) => notesStore.put(note));

      tx.objectStore(STORE_NOTES_STATE).put({
        key: INIT_STATE_KEY,
        value: true,
      });

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });

    return {
      notes: INITIAL_NOTES.map(normalizeNoteRecord),
      trashedNotes: [],
      categories: [...DEFAULT_NOTE_CATEGORIES],
    };
  } catch (err) {
    if (isQuotaExceededError(err)) {
      throw new VaultStorageError(
        'Browser storage quota was exceeded while initializing Secure Notes.',
        'QUOTA_EXCEEDED'
      );
    }
    throw err instanceof VaultStorageError
      ? err
      : new VaultStorageError(
          err instanceof Error
            ? err.message
            : 'Unable to initialize IndexedDB Secure Notes.',
          'DB_ERROR'
        );
  } finally {
    db.close();
  }
}

export interface CreateNoteInput {
  title: string;
  content: string;
  category: string;
  tags: string[];
  pinned?: boolean;
  favorite?: boolean;
}

export async function createVaultNote(
  input: CreateNoteInput
): Promise<SecureNote> {
  const title = input.title.trim();
  if (!title) {
    throw new VaultStorageError('Note title cannot be empty.', 'INVALID_INPUT');
  }

  const now = new Date().toISOString();
  const note: SecureNote = {
    id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    category: input.category.trim() || 'Personal',
    tags: normalizeTags(input.tags),
    content: input.content,
    createdAt: now,
    updatedAt: now,
    pinned: Boolean(input.pinned),
    favorite: Boolean(input.favorite),
    isSample: false,
  };

  const db = await openNotesDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NOTES, 'readwrite');
      tx.objectStore(STORE_NOTES).put(note);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed saving note to IndexedDB.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
      tx.onabort = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Saving note was aborted.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
    });
    return note;
  } finally {
    db.close();
  }
}

export interface UpdateNoteInput {
  title?: string;
  content?: string;
  category?: string;
  tags?: string[];
  pinned?: boolean;
  favorite?: boolean;
}

export async function updateVaultNote(
  noteId: string,
  updates: UpdateNoteInput,
  options: { touchUpdatedAt?: boolean } = { touchUpdatedAt: true }
): Promise<SecureNote> {
  if (updates.title !== undefined && !updates.title.trim()) {
    throw new VaultStorageError('Note title cannot be empty.', 'INVALID_INPUT');
  }

  const db = await openNotesDb();
  try {
    return await new Promise<SecureNote>((resolve, reject) => {
      const tx = db.transaction(STORE_NOTES, 'readwrite');
      const store = tx.objectStore(STORE_NOTES);
      const req = store.get(noteId);
      let updatedRecord: SecureNote | null = null;

      req.onsuccess = () => {
        const raw = req.result as SecureNote | undefined;
        if (!raw) {
          reject(new VaultStorageError('Note not found in IndexedDB.', 'NOT_FOUND'));
          return;
        }
        const existing = normalizeNoteRecord(raw);
        updatedRecord = {
          ...existing,
          title:
            updates.title !== undefined ? updates.title.trim() : existing.title,
          content:
            updates.content !== undefined ? updates.content : existing.content,
          category:
            updates.category !== undefined
              ? updates.category.trim() || existing.category
              : existing.category,
          tags:
            updates.tags !== undefined
              ? normalizeTags(updates.tags)
              : existing.tags,
          pinned:
            updates.pinned !== undefined ? updates.pinned : existing.pinned,
          favorite:
            updates.favorite !== undefined
              ? updates.favorite
              : existing.favorite,
          createdAt: existing.createdAt,
          updatedAt:
            options.touchUpdatedAt === false
              ? existing.updatedAt
              : new Date().toISOString(),
        };
        store.put(updatedRecord);
      };

      req.onerror = () =>
        reject(
          new VaultStorageError(
            req.error?.message || 'Failed reading note from IndexedDB.',
            'DB_ERROR'
          )
        );

      tx.oncomplete = () => {
        if (updatedRecord) resolve(updatedRecord);
      };
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed updating note in IndexedDB.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
      tx.onabort = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Updating note was aborted.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
    });
  } finally {
    db.close();
  }
}

export async function moveNoteToRecycleBin(
  noteId: string
): Promise<TrashedSecureNote> {
  const db = await openNotesDb();
  try {
    return await new Promise<TrashedSecureNote>((resolve, reject) => {
      const tx = db.transaction(
        [STORE_NOTES, STORE_TRASHED_NOTES],
        'readwrite'
      );
      const notesStore = tx.objectStore(STORE_NOTES);
      const trashStore = tx.objectStore(STORE_TRASHED_NOTES);
      const req = notesStore.get(noteId);
      let trashedNote: TrashedSecureNote | null = null;

      req.onsuccess = () => {
        const raw = req.result as SecureNote | undefined;
        if (!raw) {
          reject(new VaultStorageError('Note not found.', 'NOT_FOUND'));
          return;
        }
        trashedNote = {
          ...normalizeNoteRecord(raw),
          deletedAt: new Date().toISOString(),
        };
        trashStore.put(trashedNote);
        notesStore.delete(noteId);
      };

      req.onerror = () =>
        reject(
          new VaultStorageError(
            req.error?.message || 'Failed reading note for deletion.',
            'DB_ERROR'
          )
        );

      tx.oncomplete = () => {
        if (trashedNote) resolve(trashedNote);
      };
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed moving note to Recycle Bin.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
      tx.onabort = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Move note to Recycle Bin aborted.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
    });
  } finally {
    db.close();
  }
}

export async function restoreNoteFromRecycleBin(noteId: string): Promise<{
  restoredNote: SecureNote;
  createdCategory: NoteCategoryItem | null;
}> {
  const db = await openNotesDb();
  try {
    const existingCategories = await readAllFromStore<NoteCategoryItem>(
      db,
      STORE_NOTE_CATEGORIES
    );

    return await new Promise<{
      restoredNote: SecureNote;
      createdCategory: NoteCategoryItem | null;
    }>((resolve, reject) => {
      const tx = db.transaction(
        [STORE_TRASHED_NOTES, STORE_NOTES, STORE_NOTE_CATEGORIES],
        'readwrite'
      );
      const trashStore = tx.objectStore(STORE_TRASHED_NOTES);
      const notesStore = tx.objectStore(STORE_NOTES);
      const catStore = tx.objectStore(STORE_NOTE_CATEGORIES);

      const req = trashStore.get(noteId);
      let restoredNote: SecureNote | null = null;
      let createdCategory: NoteCategoryItem | null = null;

      req.onsuccess = () => {
        const trashed = req.result as TrashedSecureNote | undefined;
        if (!trashed) {
          reject(
            new VaultStorageError(
              'Deleted note was not found in the Recycle Bin.',
              'NOT_FOUND'
            )
          );
          return;
        }

        const { deletedAt: _deletedAt, ...originalFields } = trashed;
        restoredNote = normalizeNoteRecord(originalFields);

        const categoryExists = existingCategories.some(
          (c) => c.name.toLowerCase() === restoredNote!.category.toLowerCase()
        );
        if (!categoryExists && restoredNote.category) {
          createdCategory = {
            id: `ncat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: restoredNote.category,
            isDefault: false,
            createdAt: new Date().toISOString(),
          };
          catStore.put(createdCategory);
        }

        notesStore.put(restoredNote);
        trashStore.delete(noteId);
      };

      req.onerror = () =>
        reject(
          new VaultStorageError(
            req.error?.message || 'Failed reading deleted note.',
            'DB_ERROR'
          )
        );

      tx.oncomplete = () => {
        if (restoredNote) {
          resolve({ restoredNote, createdCategory });
        }
      };
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed restoring note from Recycle Bin.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
    });
  } finally {
    db.close();
  }
}

export async function permanentlyDeleteNotesFromRecycleBin(
  noteIds: string[]
): Promise<void> {
  if (noteIds.length === 0) return;
  const db = await openNotesDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_TRASHED_NOTES, 'readwrite');
      const store = tx.objectStore(STORE_TRASHED_NOTES);
      noteIds.forEach((id) => store.delete(id));
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed permanently deleting note(s).',
            'DB_ERROR'
          )
        );
    });
  } finally {
    db.close();
  }
}

export async function emptyNotesRecycleBin(): Promise<string[]> {
  const db = await openNotesDb();
  try {
    const trashed = await readAllFromStore<TrashedSecureNote>(
      db,
      STORE_TRASHED_NOTES
    );
    const ids = trashed.map((n) => n.id);
    if (ids.length === 0) return [];

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_TRASHED_NOTES, 'readwrite');
      const store = tx.objectStore(STORE_TRASHED_NOTES);
      ids.forEach((id) => store.delete(id));
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed emptying trashed notes.',
            'DB_ERROR'
          )
        );
    });
    return ids;
  } finally {
    db.close();
  }
}

export async function createNoteCategory(
  rawName: string
): Promise<NoteCategoryItem> {
  const name = rawName.trim().slice(0, 32);
  if (!name) {
    throw new VaultStorageError(
      'Category name cannot be empty.',
      'INVALID_INPUT'
    );
  }
  if (name.toLowerCase() === 'all') {
    throw new VaultStorageError(
      '"All" is reserved for filtering all categories.',
      'INVALID_INPUT'
    );
  }

  const db = await openNotesDb();
  try {
    const existing = await readAllFromStore<NoteCategoryItem>(
      db,
      STORE_NOTE_CATEGORIES
    );
    const duplicate = existing.find(
      (c) => c.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      throw new VaultStorageError(
        `Category "${duplicate.name}" already exists.`,
        'INVALID_INPUT'
      );
    }

    const category: NoteCategoryItem = {
      id: `ncat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      isDefault: false,
      createdAt: new Date().toISOString(),
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NOTE_CATEGORIES, 'readwrite');
      tx.objectStore(STORE_NOTE_CATEGORIES).put(category);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed saving note category.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
    });

    return category;
  } finally {
    db.close();
  }
}

export async function deleteNoteCategory(categoryId: string): Promise<{
  deletedCategoryName: string;
  reassignedNoteIds: string[];
}> {
  const db = await openNotesDb();
  try {
    const existingCats = await readAllFromStore<NoteCategoryItem>(
      db,
      STORE_NOTE_CATEGORIES
    );
    const target = existingCats.find((c) => c.id === categoryId);
    if (!target) {
      throw new VaultStorageError('Category not found.', 'NOT_FOUND');
    }
    if (target.isDefault) {
      throw new VaultStorageError(
        'Default note categories cannot be removed.',
        'INVALID_INPUT'
      );
    }

    const allNotes = await readAllFromStore<SecureNote>(db, STORE_NOTES);
    const affected = allNotes.filter(
      (n) => n.category.toLowerCase() === target.name.toLowerCase()
    );
    const reassignedNoteIds = affected.map((n) => n.id);

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        [STORE_NOTE_CATEGORIES, STORE_NOTES],
        'readwrite'
      );
      tx.objectStore(STORE_NOTE_CATEGORIES).delete(categoryId);
      const notesStore = tx.objectStore(STORE_NOTES);
      affected.forEach((n) => {
        notesStore.put({ ...normalizeNoteRecord(n), category: 'Personal' });
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed removing note category.',
            'DB_ERROR'
          )
        );
    });

    return {
      deletedCategoryName: target.name,
      reassignedNoteIds,
    };
  } finally {
    db.close();
  }
}

export async function restoreNotesFromBackup(
  noteCandidates: SecureNote[],
  categoryCandidates: NoteCategoryItem[] = []
): Promise<{
  restoredNotes: SecureNote[];
  restoredCategories: NoteCategoryItem[];
}> {
  const db = await openNotesDb();
  try {
    const existingNotes = await readAllFromStore<SecureNote>(db, STORE_NOTES);
    const existingCats = await readAllFromStore<NoteCategoryItem>(
      db,
      STORE_NOTE_CATEGORIES
    );
    const existingNoteIds = new Set(existingNotes.map((n) => n.id));
    const existingCatNames = new Set(
      existingCats.map((c) => c.name.toLowerCase())
    );

    const restoredNotes = (Array.isArray(noteCandidates) ? noteCandidates : [])
      .filter(
        (n) =>
          n &&
          typeof n.id === 'string' &&
          typeof n.title === 'string' &&
          typeof n.content === 'string' &&
          !existingNoteIds.has(n.id)
      )
      .map(normalizeNoteRecord);

    const restoredCategories: NoteCategoryItem[] = [];
    (Array.isArray(categoryCandidates) ? categoryCandidates : []).forEach(
      (c) => {
        if (
          c &&
          typeof c.id === 'string' &&
          typeof c.name === 'string' &&
          c.name.trim() &&
          !existingCatNames.has(c.name.trim().toLowerCase())
        ) {
          const cleaned: NoteCategoryItem = {
            id: c.id,
            name: c.name.trim(),
            isDefault: Boolean(c.isDefault),
            createdAt: c.createdAt || new Date().toISOString(),
          };
          existingCatNames.add(cleaned.name.toLowerCase());
          restoredCategories.push(cleaned);
        }
      }
    );

    if (restoredNotes.length === 0 && restoredCategories.length === 0) {
      return { restoredNotes: [], restoredCategories: [] };
    }

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        [STORE_NOTES, STORE_NOTE_CATEGORIES],
        'readwrite'
      );
      const notesStore = tx.objectStore(STORE_NOTES);
      const catStore = tx.objectStore(STORE_NOTE_CATEGORIES);

      restoredNotes.forEach((n) => notesStore.put(n));
      restoredCategories.forEach((c) => catStore.put(c));

      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed restoring notes from backup.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
    });

    return { restoredNotes, restoredCategories };
  } finally {
    db.close();
  }
}

export async function readAllNotesForBackup(): Promise<{
  notes: SecureNote[];
  trashedNotes: TrashedSecureNote[];
  categories: NoteCategoryItem[];
}> {
  const db = await openNotesDb();
  try {
    const [notes, trashedNotes, categories] = await Promise.all([
      readAllFromStore<SecureNote>(db, STORE_NOTES),
      readAllFromStore<TrashedSecureNote>(db, STORE_TRASHED_NOTES),
      readAllFromStore<NoteCategoryItem>(db, STORE_NOTE_CATEGORIES),
    ]);
    return {
      notes: notes.map(normalizeNoteRecord),
      trashedNotes: trashedNotes.map((t) => ({
        ...normalizeNoteRecord(t),
        deletedAt: t.deletedAt,
      })),
      categories:
        categories.length > 0 ? categories : [...DEFAULT_NOTE_CATEGORIES],
    };
  } finally {
    db.close();
  }
}

export async function applyNotesBackupToDb(
  mode: 'merge' | 'replace',
  payload: {
    notes: SecureNote[];
    trashedNotes: TrashedSecureNote[];
    categories: NoteCategoryItem[];
  }
): Promise<{
  notes: SecureNote[];
  trashedNotes: TrashedSecureNote[];
  categories: NoteCategoryItem[];
}> {
  const db = await openNotesDb();
  try {
    const [existingNotes, existingTrash, existingCats] = await Promise.all([
      readAllFromStore<SecureNote>(db, STORE_NOTES),
      readAllFromStore<TrashedSecureNote>(db, STORE_TRASHED_NOTES),
      readAllFromStore<NoteCategoryItem>(db, STORE_NOTE_CATEGORIES),
    ]);

    const existingNoteIds = new Set([
      ...existingNotes.map((n) => n.id),
      ...existingTrash.map((t) => t.id),
    ]);

    const categoryMap = new Map<string, NoteCategoryItem>();
    if (mode === 'merge') {
      existingCats.forEach((c) => categoryMap.set(c.name.toLowerCase(), c));
    }
    const seedCats =
      payload.categories.length > 0
        ? payload.categories
        : DEFAULT_NOTE_CATEGORIES;
    seedCats.forEach((c) => {
      const cleanedName = c.name.trim();
      if (!cleanedName) return;
      const key = cleanedName.toLowerCase();
      if (!categoryMap.has(key)) {
        categoryMap.set(key, {
          id: c.id,
          name: cleanedName,
          isDefault: Boolean(c.isDefault),
          createdAt: c.createdAt || new Date().toISOString(),
        });
      }
    });

    const notesToPut: SecureNote[] = [];
    const trashedToPut: TrashedSecureNote[] = [];

    for (const raw of payload.notes) {
      if (mode === 'merge' && existingNoteIds.has(raw.id)) continue;
      const normalized = normalizeNoteRecord(raw);
      notesToPut.push(normalized);
      if (normalized.category && !categoryMap.has(normalized.category.toLowerCase())) {
        categoryMap.set(normalized.category.toLowerCase(), {
          id: `ncat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: normalized.category,
          isDefault: false,
          createdAt: new Date().toISOString(),
        });
      }
    }

    const queuedActiveIds = new Set(notesToPut.map((n) => n.id));
    for (const raw of payload.trashedNotes) {
      if (
        mode === 'merge' &&
        (existingNoteIds.has(raw.id) || queuedActiveIds.has(raw.id))
      ) {
        continue;
      }
      const normalized = normalizeNoteRecord(raw);
      trashedToPut.push({
        ...normalized,
        deletedAt: raw.deletedAt || new Date().toISOString(),
      });
    }

    const categoriesToPut = Array.from(categoryMap.values());

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        [
          STORE_NOTES,
          STORE_TRASHED_NOTES,
          STORE_NOTE_CATEGORIES,
          STORE_NOTES_STATE,
        ],
        'readwrite'
      );

      const notesStore = tx.objectStore(STORE_NOTES);
      const trashStore = tx.objectStore(STORE_TRASHED_NOTES);
      const catStore = tx.objectStore(STORE_NOTE_CATEGORIES);
      const stateStore = tx.objectStore(STORE_NOTES_STATE);

      if (mode === 'replace') {
        notesStore.clear();
        trashStore.clear();
        catStore.clear();
      }

      stateStore.put({ key: INIT_STATE_KEY, value: true });
      categoriesToPut.forEach((c) => catStore.put(c));
      notesToPut.forEach((n) => notesStore.put(n));
      trashedToPut.forEach((t) => trashStore.put(t));

      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed applying notes backup to IndexedDB.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
      tx.onabort = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Notes backup restore transaction aborted.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
    });

    const [finalNotes, finalTrash, finalCats] = await Promise.all([
      readAllFromStore<SecureNote>(db, STORE_NOTES),
      readAllFromStore<TrashedSecureNote>(db, STORE_TRASHED_NOTES),
      readAllFromStore<NoteCategoryItem>(db, STORE_NOTE_CATEGORIES),
    ]);

    return {
      notes: finalNotes.map(normalizeNoteRecord),
      trashedNotes: finalTrash.map((t) => ({
        ...normalizeNoteRecord(t),
        deletedAt: t.deletedAt,
      })),
      categories: finalCats,
    };
  } finally {
    db.close();
  }
}

export interface NoteDraftSnapshotInput {
  title: string;
  category: string;
  tags: string[];
  content: string;
  pinned: boolean;
  favorite: boolean;
}

export function serializeNoteDraftSnapshot(
  draft: NoteDraftSnapshotInput
): string {
  return JSON.stringify({
    title: draft.title.trim(),
    category: draft.category.trim() || 'Personal',
    tags: normalizeTags(draft.tags),
    content: draft.content,
    pinned: Boolean(draft.pinned),
    favorite: Boolean(draft.favorite),
  });
}
