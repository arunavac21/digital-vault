import type {
  AutoLockMinutes,
  BiometricCredentialBinding,
  SecurityMetadata,
} from '../types/vault';

const DB_NAME = 'digital_vault_security_db';
const DB_VERSION = 1;
const STORE_NAME = 'security_meta';
const PRIMARY_RECORD_KEY = 'primary_lock';

function openSecurityDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(
        request.error || new Error('Failed to open security metadata database.')
      );
    };
  });
}

export async function getSecurityMetadata(): Promise<SecurityMetadata | null> {
  const db = await openSecurityDb();
  try {
    return await new Promise<SecurityMetadata | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(PRIMARY_RECORD_KEY);

      req.onsuccess = () => {
        resolve((req.result as SecurityMetadata | undefined) ?? null);
      };
      req.onerror = () => {
        reject(req.error || new Error('Failed to read security metadata.'));
      };
    });
  } finally {
    db.close();
  }
}

export async function saveSecurityMetadata(
  metadata: SecurityMetadata
): Promise<void> {
  const db = await openSecurityDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(metadata);

      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error || new Error('Failed to save security metadata.'));
      tx.onabort = () =>
        reject(tx.error || new Error('Security metadata write was aborted.'));
    });
  } finally {
    db.close();
  }
}

export async function updateAutoLockSetting(
  autoLockMinutes: AutoLockMinutes
): Promise<SecurityMetadata | null> {
  const existing = await getSecurityMetadata();
  if (!existing) return null;

  const updated: SecurityMetadata = {
    ...existing,
    autoLockMinutes,
    updatedAt: new Date().toISOString(),
  };
  await saveSecurityMetadata(updated);
  return updated;
}

export async function saveBiometricBinding(
  biometric: BiometricCredentialBinding
): Promise<SecurityMetadata | null> {
  const existing = await getSecurityMetadata();
  if (!existing) return null;

  const updated: SecurityMetadata = {
    ...existing,
    biometric,
    updatedAt: new Date().toISOString(),
  };
  await saveSecurityMetadata(updated);
  return updated;
}

export async function disableBiometricBinding(): Promise<SecurityMetadata | null> {
  const existing = await getSecurityMetadata();
  if (!existing) return null;

  const { biometric: _removed, ...rest } = existing;
  const updated: SecurityMetadata = {
    ...rest,
    updatedAt: new Date().toISOString(),
  };
  await saveSecurityMetadata(updated);
  return updated;
}

export async function clearSecurityMetadata(): Promise<void> {
  const db = await openSecurityDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(PRIMARY_RECORD_KEY);

      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error || new Error('Failed to clear security metadata.'));
    });
  } finally {
    db.close();
  }
}
