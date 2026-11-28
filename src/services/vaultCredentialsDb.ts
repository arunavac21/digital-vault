import { DEMO_CREDENTIALS } from '../data/sampleVaultData';
import type {
  CredentialCategory,
  CredentialSortOption,
  DemoCredential,
  TrashedDemoCredential,
} from '../types/vault';
import { isQuotaExceededError, VaultStorageError } from './vaultFilesDb';

const CREDENTIALS_DB_NAME = 'digital_vault_credentials_db';
const CREDENTIALS_DB_VERSION = 1;
const STORE_CREDENTIALS = 'demo_credentials';
const STORE_TRASHED_CREDENTIALS = 'trashed_credentials';
const STORE_CREDENTIALS_STATE = 'credentials_state';
const INIT_STATE_KEY = 'credentials_initialized_v1';

const UPPERCASE_FULL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const UPPERCASE_CLEAR = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWERCASE_FULL = 'abcdefghijklmnopqrstuvwxyz';
const LOWERCASE_CLEAR = 'abcdefghijkmnopqrstuvwxyz';
const NUMBERS_FULL = '0123456789';
const NUMBERS_CLEAR = '23456789';
const SYMBOLS_CHARSET = '!@#$%^&*-_=+?';

export interface DemoPasswordGeneratorOptions {
  length: number;
  includeLetters?: boolean;
  includeUppercase?: boolean;
  includeLowercase?: boolean;
  includeNumbers: boolean;
  includeSymbols: boolean;
  excludeAmbiguous?: boolean;
}

function getRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 0) return 0;
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') {
    throw new VaultStorageError(
      'Web Crypto random generator is unavailable in this environment.',
      'DB_ERROR'
    );
  }
  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  const buf = new Uint32Array(1);
  while (true) {
    cryptoObj.getRandomValues(buf);
    if (buf[0] < limit) {
      return buf[0] % maxExclusive;
    }
  }
}

export function generateDemoPasswordString(
  options: DemoPasswordGeneratorOptions
): string {
  const excludeAmbiguous = options.excludeAmbiguous ?? true;
  const useUpper =
    options.includeUppercase ?? Boolean(options.includeLetters);
  const useLower =
    options.includeLowercase ?? Boolean(options.includeLetters);

  const pools: string[] = [];
  if (useUpper) {
    pools.push(excludeAmbiguous ? UPPERCASE_CLEAR : UPPERCASE_FULL);
  }
  if (useLower) {
    pools.push(excludeAmbiguous ? LOWERCASE_CLEAR : LOWERCASE_FULL);
  }
  if (options.includeNumbers) {
    pools.push(excludeAmbiguous ? NUMBERS_CLEAR : NUMBERS_FULL);
  }
  if (options.includeSymbols) {
    pools.push(SYMBOLS_CHARSET);
  }

  if (pools.length === 0) {
    throw new VaultStorageError(
      'Select at least one character type (uppercase, lowercase, numbers, or symbols).',
      'INVALID_INPUT'
    );
  }

  const length = Math.max(8, Math.min(48, Math.floor(options.length)));
  const combinedPool = pools.join('');
  const chars: string[] = [];

  // Guarantee at least one character from each selected character type
  for (const pool of pools) {
    chars.push(pool[getRandomInt(pool.length)]);
  }

  while (chars.length < length) {
    chars.push(combinedPool[getRandomInt(combinedPool.length)]);
  }

  // Fisher-Yates shuffle using CSPRNG
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = getRandomInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}

export interface DemoCredentialFilterOptions {
  searchQuery: string;
  category: 'All' | CredentialCategory;
  sortBy: CredentialSortOption;
}

export function filterAndSortDemoCredentials(
  entries: DemoCredential[],
  options: DemoCredentialFilterOptions
): DemoCredential[] {
  const q = options.searchQuery.trim().toLowerCase();

  return [...entries]
    .filter((entry) => {
      if (options.category !== 'All' && entry.category !== options.category) {
        return false;
      }
      if (q) {
        const matchesService = entry.service.toLowerCase().includes(q);
        const matchesWebsite = entry.website.toLowerCase().includes(q);
        const matchesUsername = entry.username.toLowerCase().includes(q);
        const matchesDesc = (entry.description || '').toLowerCase().includes(q);
        if (
          !matchesService &&
          !matchesWebsite &&
          !matchesUsername &&
          !matchesDesc
        ) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => {
      switch (options.sortBy) {
        case 'oldest':
          return a.createdAt.localeCompare(b.createdAt);
        case 'alpha-asc': {
          const cmp = a.service.localeCompare(b.service, undefined, {
            sensitivity: 'base',
          });
          return cmp !== 0 ? cmp : b.updatedAt.localeCompare(a.updatedAt);
        }
        case 'alpha-desc': {
          const cmp = b.service.localeCompare(a.service, undefined, {
            sensitivity: 'base',
          });
          return cmp !== 0 ? cmp : b.updatedAt.localeCompare(a.updatedAt);
        }
        case 'newest':
        default:
          return b.updatedAt.localeCompare(a.updatedAt);
      }
    });
}

function normalizeCredentialRecord(entry: DemoCredential): DemoCredential {
  return {
    ...entry,
    service: entry.service.trim(),
    website: entry.website.trim(),
    username: entry.username.trim(),
    samplePassword: entry.samplePassword,
    description: entry.description?.trim() || undefined,
    createdAt: entry.createdAt || entry.updatedAt || new Date().toISOString(),
    updatedAt: entry.updatedAt || entry.createdAt || new Date().toISOString(),
  };
}

function openCredentialsDb(): Promise<IDBDatabase> {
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

    const req = indexedDB.open(CREDENTIALS_DB_NAME, CREDENTIALS_DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CREDENTIALS)) {
        const store = db.createObjectStore(STORE_CREDENTIALS, {
          keyPath: 'id',
        });
        store.createIndex('by_updated_at', 'updatedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_TRASHED_CREDENTIALS)) {
        const trashStore = db.createObjectStore(STORE_TRASHED_CREDENTIALS, {
          keyPath: 'id',
        });
        trashStore.createIndex('by_deleted_at', 'deletedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_CREDENTIALS_STATE)) {
        db.createObjectStore(STORE_CREDENTIALS_STATE, { keyPath: 'key' });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(
        new VaultStorageError(
          req.error?.message ||
            'Failed to open local demo credentials database.',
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

function readInitFlag(db: IDBDatabase): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CREDENTIALS_STATE, 'readonly');
    const req = tx.objectStore(STORE_CREDENTIALS_STATE).get(INIT_STATE_KEY);
    req.onsuccess = () => resolve(Boolean(req.result?.value));
    req.onerror = () =>
      reject(
        new VaultStorageError(
          req.error?.message ||
            'Failed reading demo credentials initialization state.',
          'DB_ERROR'
        )
      );
  });
}

export async function initializeCredentialsVaultDb(): Promise<{
  credentials: DemoCredential[];
  trashedCredentials: TrashedDemoCredential[];
}> {
  const db = await openCredentialsDb();
  try {
    const alreadyInitialized = await readInitFlag(db);
    const existingCredentials = await readAllFromStore<DemoCredential>(
      db,
      STORE_CREDENTIALS
    );
    const existingTrash = await readAllFromStore<TrashedDemoCredential>(
      db,
      STORE_TRASHED_CREDENTIALS
    );

    if (
      alreadyInitialized ||
      existingCredentials.length > 0 ||
      existingTrash.length > 0
    ) {
      if (!alreadyInitialized) {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_CREDENTIALS_STATE, 'readwrite');
          tx.objectStore(STORE_CREDENTIALS_STATE).put({
            key: INIT_STATE_KEY,
            value: true,
          });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      }

      return {
        credentials: existingCredentials.map(normalizeCredentialRecord),
        trashedCredentials: existingTrash.map((item) => ({
          ...normalizeCredentialRecord(item),
          deletedAt: item.deletedAt,
        })),
      };
    }

    // First-run seed of fictional demo entries
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        [STORE_CREDENTIALS, STORE_CREDENTIALS_STATE],
        'readwrite'
      );
      const store = tx.objectStore(STORE_CREDENTIALS);
      DEMO_CREDENTIALS.forEach((entry) => store.put(entry));
      tx.objectStore(STORE_CREDENTIALS_STATE).put({
        key: INIT_STATE_KEY,
        value: true,
      });

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });

    return {
      credentials: DEMO_CREDENTIALS.map(normalizeCredentialRecord),
      trashedCredentials: [],
    };
  } catch (err) {
    if (isQuotaExceededError(err)) {
      throw new VaultStorageError(
        'Browser storage quota was exceeded while initializing Demo Credentials.',
        'QUOTA_EXCEEDED'
      );
    }
    throw err instanceof VaultStorageError
      ? err
      : new VaultStorageError(
          err instanceof Error
            ? err.message
            : 'Unable to initialize IndexedDB Demo Credentials.',
          'DB_ERROR'
        );
  } finally {
    db.close();
  }
}

export interface CreateDemoCredentialInput {
  service: string;
  website?: string;
  username: string;
  samplePassword: string;
  category: CredentialCategory;
  description?: string;
}

export async function createDemoCredential(
  input: CreateDemoCredentialInput
): Promise<DemoCredential> {
  const service = input.service.trim();
  const username = input.username.trim();
  const samplePassword = input.samplePassword;
  const website = (input.website ?? '').trim();
  const description = input.description?.trim() || undefined;

  if (!service) {
    throw new VaultStorageError(
      'Website or application name is required.',
      'INVALID_INPUT'
    );
  }
  if (!username) {
    throw new VaultStorageError('Demo username is required.', 'INVALID_INPUT');
  }
  if (!samplePassword) {
    throw new VaultStorageError(
      'Fictional demo password is required.',
      'INVALID_INPUT'
    );
  }

  const now = new Date().toISOString();
  const entry: DemoCredential = {
    id: `cred-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    service,
    website: website || `${service.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.demo.example`,
    username,
    samplePassword,
    category: input.category,
    description,
    createdAt: now,
    updatedAt: now,
    isSample: false,
  };

  const db = await openCredentialsDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CREDENTIALS, 'readwrite');
      tx.objectStore(STORE_CREDENTIALS).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed saving demo entry to IndexedDB.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
      tx.onabort = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Saving demo entry was aborted.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
    });
    return entry;
  } finally {
    db.close();
  }
}

export interface UpdateDemoCredentialInput {
  service: string;
  website?: string;
  username: string;
  samplePassword: string;
  category: CredentialCategory;
  description?: string;
}

export async function updateDemoCredential(
  credentialId: string,
  updates: UpdateDemoCredentialInput
): Promise<DemoCredential> {
  const service = updates.service.trim();
  const username = updates.username.trim();
  const samplePassword = updates.samplePassword;

  if (!service) {
    throw new VaultStorageError(
      'Website or application name is required.',
      'INVALID_INPUT'
    );
  }
  if (!username) {
    throw new VaultStorageError('Demo username is required.', 'INVALID_INPUT');
  }
  if (!samplePassword) {
    throw new VaultStorageError(
      'Fictional demo password is required.',
      'INVALID_INPUT'
    );
  }

  const db = await openCredentialsDb();
  try {
    return await new Promise<DemoCredential>((resolve, reject) => {
      const tx = db.transaction(STORE_CREDENTIALS, 'readwrite');
      const store = tx.objectStore(STORE_CREDENTIALS);
      const req = store.get(credentialId);
      let updatedRecord: DemoCredential | null = null;

      req.onsuccess = () => {
        const raw = req.result as DemoCredential | undefined;
        if (!raw) {
          reject(
            new VaultStorageError(
              'Demo entry not found in IndexedDB.',
              'NOT_FOUND'
            )
          );
          return;
        }
        const existing = normalizeCredentialRecord(raw);
        const website = (updates.website ?? '').trim();
        updatedRecord = {
          ...existing,
          service,
          website: website || existing.website,
          username,
          samplePassword,
          category: updates.category,
          description: updates.description?.trim() || undefined,
          createdAt: existing.createdAt,
          updatedAt: new Date().toISOString(),
        };
        store.put(updatedRecord);
      };

      req.onerror = () =>
        reject(
          new VaultStorageError(
            req.error?.message || 'Failed reading demo entry.',
            'DB_ERROR'
          )
        );

      tx.oncomplete = () => {
        if (updatedRecord) resolve(updatedRecord);
      };
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed updating demo entry.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
      tx.onabort = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Updating demo entry was aborted.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
    });
  } finally {
    db.close();
  }
}

export async function moveDemoCredentialToRecycleBin(
  credentialId: string
): Promise<TrashedDemoCredential> {
  const db = await openCredentialsDb();
  try {
    return await new Promise<TrashedDemoCredential>((resolve, reject) => {
      const tx = db.transaction(
        [STORE_CREDENTIALS, STORE_TRASHED_CREDENTIALS],
        'readwrite'
      );
      const credStore = tx.objectStore(STORE_CREDENTIALS);
      const trashStore = tx.objectStore(STORE_TRASHED_CREDENTIALS);
      const req = credStore.get(credentialId);
      let trashed: TrashedDemoCredential | null = null;

      req.onsuccess = () => {
        const raw = req.result as DemoCredential | undefined;
        if (!raw) {
          reject(new VaultStorageError('Demo entry not found.', 'NOT_FOUND'));
          return;
        }
        trashed = {
          ...normalizeCredentialRecord(raw),
          deletedAt: new Date().toISOString(),
        };
        trashStore.put(trashed);
        credStore.delete(credentialId);
      };

      req.onerror = () =>
        reject(
          new VaultStorageError(
            req.error?.message || 'Failed reading demo entry for deletion.',
            'DB_ERROR'
          )
        );

      tx.oncomplete = () => {
        if (trashed) resolve(trashed);
      };
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed moving demo entry to Recycle Bin.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
      tx.onabort = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Move demo entry to Recycle Bin aborted.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
    });
  } finally {
    db.close();
  }
}

export async function restoreDemoCredentialFromRecycleBin(
  credentialId: string
): Promise<DemoCredential> {
  const db = await openCredentialsDb();
  try {
    return await new Promise<DemoCredential>((resolve, reject) => {
      const tx = db.transaction(
        [STORE_TRASHED_CREDENTIALS, STORE_CREDENTIALS],
        'readwrite'
      );
      const trashStore = tx.objectStore(STORE_TRASHED_CREDENTIALS);
      const credStore = tx.objectStore(STORE_CREDENTIALS);
      const req = trashStore.get(credentialId);
      let restored: DemoCredential | null = null;

      req.onsuccess = () => {
        const trashed = req.result as TrashedDemoCredential | undefined;
        if (!trashed) {
          reject(
            new VaultStorageError(
              'Deleted demo entry was not found in the Recycle Bin.',
              'NOT_FOUND'
            )
          );
          return;
        }
        const { deletedAt: _deletedAt, ...originalFields } = trashed;
        restored = normalizeCredentialRecord(originalFields);
        credStore.put(restored);
        trashStore.delete(credentialId);
      };

      req.onerror = () =>
        reject(
          new VaultStorageError(
            req.error?.message || 'Failed reading deleted demo entry.',
            'DB_ERROR'
          )
        );

      tx.oncomplete = () => {
        if (restored) resolve(restored);
      };
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed restoring demo entry.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
    });
  } finally {
    db.close();
  }
}

export async function permanentlyDeleteDemoCredentialsFromRecycleBin(
  credentialIds: string[]
): Promise<void> {
  if (credentialIds.length === 0) return;
  const db = await openCredentialsDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_TRASHED_CREDENTIALS, 'readwrite');
      const store = tx.objectStore(STORE_TRASHED_CREDENTIALS);
      credentialIds.forEach((id) => store.delete(id));
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed permanently deleting demo entry.',
            'DB_ERROR'
          )
        );
    });
  } finally {
    db.close();
  }
}

export async function emptyDemoCredentialsRecycleBin(): Promise<string[]> {
  const db = await openCredentialsDb();
  try {
    const trashed = await readAllFromStore<TrashedDemoCredential>(
      db,
      STORE_TRASHED_CREDENTIALS
    );
    const ids = trashed.map((item) => item.id);
    if (ids.length === 0) return [];

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_TRASHED_CREDENTIALS, 'readwrite');
      const store = tx.objectStore(STORE_TRASHED_CREDENTIALS);
      ids.forEach((id) => store.delete(id));
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed emptying deleted demo entries.',
            'DB_ERROR'
          )
        );
    });
    return ids;
  } finally {
    db.close();
  }
}

export async function restoreDemoCredentialsFromBackup(
  candidates: DemoCredential[]
): Promise<DemoCredential[]> {
  if (!Array.isArray(candidates) || candidates.length === 0) return [];
  const db = await openCredentialsDb();
  try {
    const existing = await readAllFromStore<DemoCredential>(
      db,
      STORE_CREDENTIALS
    );
    const existingIds = new Set(existing.map((c) => c.id));
    const toInsert = candidates
      .filter(
        (c) =>
          c &&
          typeof c.id === 'string' &&
          typeof c.service === 'string' &&
          typeof c.username === 'string' &&
          typeof c.samplePassword === 'string' &&
          !existingIds.has(c.id)
      )
      .map(normalizeCredentialRecord);

    if (toInsert.length === 0) return [];

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CREDENTIALS, 'readwrite');
      const store = tx.objectStore(STORE_CREDENTIALS);
      toInsert.forEach((entry) => store.put(entry));
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed restoring demo entries from backup.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
    });

    return toInsert;
  } finally {
    db.close();
  }
}

export async function readAllCredentialsForBackup(): Promise<{
  credentials: DemoCredential[];
  trashedCredentials: TrashedDemoCredential[];
}> {
  const db = await openCredentialsDb();
  try {
    const [credentials, trashedCredentials] = await Promise.all([
      readAllFromStore<DemoCredential>(db, STORE_CREDENTIALS),
      readAllFromStore<TrashedDemoCredential>(db, STORE_TRASHED_CREDENTIALS),
    ]);
    return {
      credentials: credentials.map(normalizeCredentialRecord),
      trashedCredentials: trashedCredentials.map((t) => ({
        ...normalizeCredentialRecord(t),
        deletedAt: t.deletedAt,
      })),
    };
  } finally {
    db.close();
  }
}

export async function applyCredentialsBackupToDb(
  mode: 'merge' | 'replace',
  payload: {
    credentials: DemoCredential[];
    trashedCredentials: TrashedDemoCredential[];
  }
): Promise<{
  credentials: DemoCredential[];
  trashedCredentials: TrashedDemoCredential[];
}> {
  const db = await openCredentialsDb();
  try {
    const [existingCreds, existingTrash] = await Promise.all([
      readAllFromStore<DemoCredential>(db, STORE_CREDENTIALS),
      readAllFromStore<TrashedDemoCredential>(db, STORE_TRASHED_CREDENTIALS),
    ]);

    const existingIds = new Set([
      ...existingCreds.map((c) => c.id),
      ...existingTrash.map((t) => t.id),
    ]);

    const credsToPut: DemoCredential[] = [];
    for (const raw of payload.credentials) {
      if (mode === 'merge' && existingIds.has(raw.id)) continue;
      credsToPut.push(normalizeCredentialRecord(raw));
    }

    const queuedActiveIds = new Set(credsToPut.map((c) => c.id));
    const trashedToPut: TrashedDemoCredential[] = [];
    for (const raw of payload.trashedCredentials) {
      if (
        mode === 'merge' &&
        (existingIds.has(raw.id) || queuedActiveIds.has(raw.id))
      ) {
        continue;
      }
      trashedToPut.push({
        ...normalizeCredentialRecord(raw),
        deletedAt: raw.deletedAt || new Date().toISOString(),
      });
    }

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        [
          STORE_CREDENTIALS,
          STORE_TRASHED_CREDENTIALS,
          STORE_CREDENTIALS_STATE,
        ],
        'readwrite'
      );

      const credStore = tx.objectStore(STORE_CREDENTIALS);
      const trashStore = tx.objectStore(STORE_TRASHED_CREDENTIALS);
      const stateStore = tx.objectStore(STORE_CREDENTIALS_STATE);

      if (mode === 'replace') {
        credStore.clear();
        trashStore.clear();
      }

      stateStore.put({ key: INIT_STATE_KEY, value: true });
      credsToPut.forEach((c) => credStore.put(c));
      trashedToPut.forEach((t) => trashStore.put(t));

      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message ||
              'Failed applying demo credentials backup to IndexedDB.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
      tx.onabort = () =>
        reject(
          new VaultStorageError(
            tx.error?.message ||
              'Demo credentials backup restore transaction aborted.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
    });

    const [finalCreds, finalTrash] = await Promise.all([
      readAllFromStore<DemoCredential>(db, STORE_CREDENTIALS),
      readAllFromStore<TrashedDemoCredential>(db, STORE_TRASHED_CREDENTIALS),
    ]);

    return {
      credentials: finalCreds.map(normalizeCredentialRecord),
      trashedCredentials: finalTrash.map((t) => ({
        ...normalizeCredentialRecord(t),
        deletedAt: t.deletedAt,
      })),
    };
  } finally {
    db.close();
  }
}
