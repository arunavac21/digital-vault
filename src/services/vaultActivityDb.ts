import type {
  ActivityCategory,
  ActivityDateGroup,
  ActivityEventType,
  ActivityIconKey,
  ActivityItem,
  NavSection,
} from '../types/vault';
import { isQuotaExceededError, VaultStorageError } from './vaultFilesDb';

const ACTIVITY_DB_NAME = 'digital_vault_activity_db';
const ACTIVITY_DB_VERSION = 1;
const STORE_ACTIVITY_LOGS = 'activity_logs';
const STORE_ACTIVITY_STATE = 'activity_state';
const INIT_STATE_KEY = 'activity_initialized_v1';

export const MAX_ACTIVITY_ENTRIES = 250;

export interface CreateActivityInput {
  type: ActivityEventType;
  category: ActivityCategory;
  action: string;
  description: string;
  itemName?: string;
  iconKey: ActivityIconKey;
  section: NavSection;
  createdAt?: string;
}

export interface ActivityFilterOptions {
  searchQuery: string;
  category: 'all' | ActivityCategory;
  eventType: 'all' | ActivityEventType;
}

function sortActivityDesc(items: ActivityItem[]): ActivityItem[] {
  return [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getActivityDateGroup(
  isoString: string,
  now: Date = new Date()
): ActivityDateGroup {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Earlier';

  const todayStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const yesterdayStart = todayStart - 24 * 60 * 60 * 1000;
  const targetDayStart = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  ).getTime();

  if (targetDayStart >= todayStart) return 'Today';
  if (targetDayStart >= yesterdayStart) return 'Yesterday';
  return 'Earlier';
}

export function groupActivitiesByDate(
  items: ActivityItem[],
  now: Date = new Date()
): { group: ActivityDateGroup; items: ActivityItem[] }[] {
  const sorted = sortActivityDesc(items);
  const buckets: Record<ActivityDateGroup, ActivityItem[]> = {
    Today: [],
    Yesterday: [],
    Earlier: [],
  };

  sorted.forEach((item) => {
    const group = getActivityDateGroup(item.createdAt, now);
    buckets[group].push(item);
  });

  const order: ActivityDateGroup[] = ['Today', 'Yesterday', 'Earlier'];
  return order
    .filter((group) => buckets[group].length > 0)
    .map((group) => ({ group, items: buckets[group] }));
}

export function filterActivities(
  items: ActivityItem[],
  options: ActivityFilterOptions
): ActivityItem[] {
  const q = options.searchQuery.trim().toLowerCase();

  return sortActivityDesc(items).filter((item) => {
    if (options.category !== 'all' && item.category !== options.category) {
      return false;
    }
    if (options.eventType !== 'all' && item.type !== options.eventType) {
      return false;
    }
    if (q) {
      const matchAction = item.action.toLowerCase().includes(q);
      const matchDesc = item.description.toLowerCase().includes(q);
      const matchItem = (item.itemName || '').toLowerCase().includes(q);
      const matchCategory = item.category.toLowerCase().includes(q);
      if (!matchAction && !matchDesc && !matchItem && !matchCategory) {
        return false;
      }
    }
    return true;
  });
}

export function formatActivityTimestamp(isoString: string): string {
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

function openActivityDb(): Promise<IDBDatabase> {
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

    const req = indexedDB.open(ACTIVITY_DB_NAME, ACTIVITY_DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ACTIVITY_LOGS)) {
        const store = db.createObjectStore(STORE_ACTIVITY_LOGS, {
          keyPath: 'id',
        });
        store.createIndex('by_created_at', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_ACTIVITY_STATE)) {
        db.createObjectStore(STORE_ACTIVITY_STATE, { keyPath: 'key' });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(
        new VaultStorageError(
          req.error?.message || 'Failed to open local activity log database.',
          'DB_ERROR'
        )
      );
  });
}

function readAllActivityLogs(db: IDBDatabase): Promise<ActivityItem[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ACTIVITY_LOGS, 'readonly');
    const req = tx.objectStore(STORE_ACTIVITY_LOGS).getAll();
    req.onsuccess = () => resolve((req.result as ActivityItem[]) || []);
    req.onerror = () =>
      reject(
        new VaultStorageError(
          req.error?.message || 'Failed reading activity logs from IndexedDB.',
          'DB_ERROR'
        )
      );
  });
}

function readInitFlag(db: IDBDatabase): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ACTIVITY_STATE, 'readonly');
    const req = tx.objectStore(STORE_ACTIVITY_STATE).get(INIT_STATE_KEY);
    req.onsuccess = () => resolve(Boolean(req.result?.value));
    req.onerror = () =>
      reject(
        new VaultStorageError(
          req.error?.message || 'Failed reading activity initialization state.',
          'DB_ERROR'
        )
      );
  });
}

export async function initializeActivityDb(): Promise<ActivityItem[]> {
  const db = await openActivityDb();
  try {
    const initialized = await readInitFlag(db);
    if (!initialized) {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_ACTIVITY_STATE, 'readwrite');
        tx.objectStore(STORE_ACTIVITY_STATE).put({
          key: INIT_STATE_KEY,
          value: true,
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }

    const existing = await readAllActivityLogs(db);
    return sortActivityDesc(existing).slice(0, MAX_ACTIVITY_ENTRIES);
  } catch (err) {
    if (isQuotaExceededError(err)) {
      throw new VaultStorageError(
        'Browser storage quota was exceeded while initializing Activity Log.',
        'QUOTA_EXCEEDED'
      );
    }
    throw err instanceof VaultStorageError
      ? err
      : new VaultStorageError(
          err instanceof Error
            ? err.message
            : 'Unable to load Activity Log from IndexedDB.',
          'DB_ERROR'
        );
  } finally {
    db.close();
  }
}

export async function recordVaultActivity(
  input: CreateActivityInput
): Promise<ActivityItem[]> {
  const entry: ActivityItem = {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type: input.type,
    category: input.category,
    action: input.action.trim(),
    description: input.description.trim(),
    itemName: input.itemName?.trim() || undefined,
    iconKey: input.iconKey,
    section: input.section,
    createdAt: input.createdAt || new Date().toISOString(),
  };

  const db = await openActivityDb();
  try {
    return await new Promise<ActivityItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_ACTIVITY_LOGS, 'readwrite');
      const store = tx.objectStore(STORE_ACTIVITY_LOGS);
      const getAllReq = store.getAll();
      let resultList: ActivityItem[] = [];

      getAllReq.onsuccess = () => {
        const existing = (getAllReq.result as ActivityItem[]) || [];
        store.put(entry);

        const combined = sortActivityDesc([entry, ...existing]);
        const overflow = combined.slice(MAX_ACTIVITY_ENTRIES);
        overflow.forEach((oldItem) => {
          store.delete(oldItem.id);
        });
        resultList = combined.slice(0, MAX_ACTIVITY_ENTRIES);
      };

      getAllReq.onerror = () =>
        reject(
          new VaultStorageError(
            getAllReq.error?.message || 'Failed reading activity logs.',
            'DB_ERROR'
          )
        );

      tx.oncomplete = () => resolve(resultList);
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed saving activity log entry.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
      tx.onabort = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Saving activity log entry was aborted.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
    });
  } finally {
    db.close();
  }
}

export async function clearVaultActivityHistory(): Promise<void> {
  const db = await openActivityDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ACTIVITY_LOGS, 'readwrite');
      tx.objectStore(STORE_ACTIVITY_LOGS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed clearing activity log history.',
            'DB_ERROR'
          )
        );
    });
  } finally {
    db.close();
  }
}
