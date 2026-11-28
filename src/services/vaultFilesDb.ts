import { INITIAL_FILES, INITIAL_FOLDERS } from '../data/sampleVaultData';
import type {
  AccentTheme,
  FileCategory,
  RestoreFileResult,
  StorageEstimateInfo,
  TrashedVaultFile,
  VaultFile,
  VaultFolder,
  VaultThemeId,
} from '../types/vault';

const FILES_DB_NAME = 'digital_vault_files_db';
const FILES_DB_VERSION = 2;
const STORE_METADATA = 'file_metadata';
const STORE_BLOBS = 'file_blobs';
const STORE_FOLDERS = 'folders';
const STORE_RECYCLE_BIN = 'recycle_bin';
const STORE_STATE = 'vault_state';
const INIT_STATE_KEY = 'initialized_v1';

export class VaultStorageError extends Error {
  readonly code: 'QUOTA_EXCEEDED' | 'NOT_FOUND' | 'INVALID_INPUT' | 'DB_ERROR';

  constructor(
    message: string,
    code: 'QUOTA_EXCEEDED' | 'NOT_FOUND' | 'INVALID_INPUT' | 'DB_ERROR' = 'DB_ERROR'
  ) {
    super(message);
    this.name = 'VaultStorageError';
    this.code = code;
  }
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const candidate = err as { name?: string; code?: number; message?: string };
  return (
    candidate.name === 'QuotaExceededError' ||
    candidate.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    candidate.code === 22 ||
    candidate.code === 1014 ||
    (typeof candidate.message === 'string' &&
      candidate.message.toLowerCase().includes('quota'))
  );
}

export function inferFileCategory(
  fileName: string,
  mimeType = ''
): FileCategory {
  const lowerName = fileName.toLowerCase();
  const lowerMime = mimeType.toLowerCase();

  if (
    lowerMime.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|svg|bmp|ico|avif|heic)$/.test(lowerName)
  ) {
    return 'Images';
  }
  if (lowerMime === 'application/pdf' || /\.pdf$/.test(lowerName)) {
    return 'PDFs';
  }
  if (
    lowerMime.startsWith('text/') ||
    lowerMime.includes('wordprocessingml') ||
    lowerMime.includes('spreadsheetml') ||
    lowerMime.includes('presentationml') ||
    lowerMime === 'application/json' ||
    lowerMime === 'application/csv' ||
    /\.(txt|md|markdown|csv|json|xml|yaml|yml|log|docx?|xlsx?|pptx?|rtf|odt|ods)$/.test(
      lowerName
    )
  ) {
    return 'Documents';
  }
  return 'Others';
}

export function extractExtension(fileName: string): string {
  const dotIdx = fileName.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === fileName.length - 1) return 'FILE';
  return fileName
    .slice(dotIdx + 1)
    .toUpperCase()
    .slice(0, 8);
}

export function resolveNonDuplicateFileName(
  desiredName: string,
  existingNamesInFolder: string[]
): { fileName: string; renamed: boolean } {
  const existingLower = new Set(
    existingNamesInFolder.map((n) => n.toLowerCase())
  );
  if (!existingLower.has(desiredName.toLowerCase())) {
    return { fileName: desiredName, renamed: false };
  }

  const dotIdx = desiredName.lastIndexOf('.');
  const hasExt = dotIdx > 0 && dotIdx < desiredName.length - 1;
  const stem = hasExt ? desiredName.slice(0, dotIdx) : desiredName;
  const ext = hasExt ? desiredName.slice(dotIdx) : '';

  let counter = 1;
  while (counter < 1000) {
    const suffix = counter === 1 ? ' (restored)' : ` (restored ${counter})`;
    const candidate = `${stem}${suffix}${ext}`;
    if (!existingLower.has(candidate.toLowerCase())) {
      return { fileName: candidate, renamed: true };
    }
    counter += 1;
  }

  return {
    fileName: `${stem} (${Date.now()})${ext}`,
    renamed: true,
  };
}

function inferMimeFromExtension(ext: string): string {
  switch (ext.toUpperCase()) {
    case 'JPG':
    case 'JPEG':
      return 'image/jpeg';
    case 'PNG':
      return 'image/png';
    case 'WEBP':
      return 'image/webp';
    case 'PDF':
      return 'application/pdf';
    case 'JSON':
      return 'application/json';
    case 'TXT':
      return 'text/plain';
    case 'MD':
      return 'text/markdown';
    case 'CSV':
      return 'text/csv';
    case 'XLSX':
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    case 'DOCX':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case 'ZIP':
      return 'application/zip';
    default:
      return 'application/octet-stream';
  }
}

function openFilesDb(): Promise<IDBDatabase> {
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

    const req = indexedDB.open(FILES_DB_NAME, FILES_DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_METADATA)) {
        const metaStore = db.createObjectStore(STORE_METADATA, {
          keyPath: 'id',
        });
        metaStore.createIndex('by_folder', 'folderId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_FOLDERS)) {
        const folderStore = db.createObjectStore(STORE_FOLDERS, {
          keyPath: 'id',
        });
        folderStore.createIndex('by_parent', 'parentId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_RECYCLE_BIN)) {
        const recycleStore = db.createObjectStore(STORE_RECYCLE_BIN, {
          keyPath: 'id',
        });
        recycleStore.createIndex('by_deleted_at', 'deletedAt', {
          unique: false,
        });
      }
      if (!db.objectStoreNames.contains(STORE_STATE)) {
        db.createObjectStore(STORE_STATE, { keyPath: 'key' });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(
        new VaultStorageError(
          req.error?.message || 'Failed to open local file storage database.',
          'DB_ERROR'
        )
      );
  });
}

function readAllFromStore<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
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

function readStateFlag(db: IDBDatabase, key: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_STATE, 'readonly');
    const req = tx.objectStore(STORE_STATE).get(key);
    req.onsuccess = () => resolve(Boolean(req.result?.value));
    req.onerror = () =>
      reject(
        new VaultStorageError(
          req.error?.message || 'Failed reading vault initialization state.',
          'DB_ERROR'
        )
      );
  });
}

async function buildSampleBlobForFile(
  file: VaultFile
): Promise<{ blob: Blob; sizeBytes: number; mimeType: string }> {
  const mimeType = inferMimeFromExtension(file.extension);

  if (file.previewImage && typeof fetch === 'function') {
    try {
      const response = await fetch(file.previewImage);
      if (response.ok) {
        const fetchedBlob = await response.blob();
        return {
          blob: fetchedBlob,
          sizeBytes: fetchedBlob.size,
          mimeType: fetchedBlob.type || mimeType,
        };
      }
    } catch {
      // Fall back to lightweight local placeholder blob below
    }
  }

  if (file.extension === 'JSON') {
    const sampleJson = JSON.stringify(
      {
        vault: 'DIGITAL VAULT',
        templateVersion: 1,
        note: 'Sample local archive manifest created on first launch.',
      },
      null,
      2
    );
    const blob = new Blob([sampleJson], { type: 'application/json' });
    return { blob, sizeBytes: blob.size, mimeType: 'application/json' };
  }

  const contentText = [
    `DIGITAL VAULT — Sample Preview Artifact`,
    `File: ${file.name}`,
    `Category: ${file.category}`,
    `Description: ${file.description || 'Sample placeholder item.'}`,
    ``,
    `Note: Upload real files from your device using the Upload Files button.`,
  ].join('\n');

  const blob = new Blob([contentText], {
    type: file.extension === 'PDF' ? 'text/plain' : mimeType,
  });
  return {
    blob,
    sizeBytes: blob.size,
    mimeType: file.extension === 'PDF' ? 'text/plain' : mimeType,
  };
}

export async function initializeFileVaultDb(): Promise<{
  folders: VaultFolder[];
  files: VaultFile[];
  trashedFiles: TrashedVaultFile[];
}> {
  const db = await openFilesDb();
  try {
    const alreadyInitialized = await readStateFlag(db, INIT_STATE_KEY);
    const existingFolders = await readAllFromStore<VaultFolder>(
      db,
      STORE_FOLDERS
    );
    const existingFiles = await readAllFromStore<VaultFile>(db, STORE_METADATA);
    const existingTrashedFiles = await readAllFromStore<TrashedVaultFile>(
      db,
      STORE_RECYCLE_BIN
    );

    // Never overwrite existing user data or re-seed after initialization
    if (
      alreadyInitialized ||
      existingFolders.length > 0 ||
      existingFiles.length > 0 ||
      existingTrashedFiles.length > 0
    ) {
      if (!alreadyInitialized) {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_STATE, 'readwrite');
          tx.objectStore(STORE_STATE).put({
            key: INIT_STATE_KEY,
            value: true,
          });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      }
      return {
        folders: existingFolders,
        files: existingFiles,
        trashedFiles: existingTrashedFiles,
      };
    }

    // First-run seed of sample folders and sample blobs
    const seededFiles: VaultFile[] = [];
    const seededBlobs: { id: string; blob: Blob }[] = [];

    for (const rawFile of INITIAL_FILES) {
      const built = await buildSampleBlobForFile(rawFile);
      seededFiles.push({
        ...rawFile,
        mimeType: built.mimeType,
        sizeBytes: built.sizeBytes,
        createdAt: rawFile.updatedAt,
        isSample: true,
      });
      seededBlobs.push({ id: rawFile.id, blob: built.blob });
    }

    const seededFolders: VaultFolder[] = INITIAL_FOLDERS.map((folder) => ({
      ...folder,
      updatedAt: folder.createdAt,
    }));

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        [STORE_FOLDERS, STORE_METADATA, STORE_BLOBS, STORE_STATE],
        'readwrite'
      );

      const folderStore = tx.objectStore(STORE_FOLDERS);
      seededFolders.forEach((f) => folderStore.put(f));

      const metaStore = tx.objectStore(STORE_METADATA);
      seededFiles.forEach((f) => metaStore.put(f));

      const blobStore = tx.objectStore(STORE_BLOBS);
      seededBlobs.forEach((b) => blobStore.put(b));

      tx.objectStore(STORE_STATE).put({ key: INIT_STATE_KEY, value: true });

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });

    return { folders: seededFolders, files: seededFiles, trashedFiles: [] };
  } catch (err) {
    if (isQuotaExceededError(err)) {
      throw new VaultStorageError(
        'Browser storage quota was exceeded while initializing the File Vault.',
        'QUOTA_EXCEEDED'
      );
    }
    throw err instanceof VaultStorageError
      ? err
      : new VaultStorageError(
          err instanceof Error
            ? err.message
            : 'Unable to initialize IndexedDB File Vault.',
          'DB_ERROR'
        );
  } finally {
    db.close();
  }
}

export interface UploadProgressSnapshot {
  currentIndex: number;
  totalFiles: number;
  currentFileName: string;
  percent: number;
}

function readFileWithProgress(
  file: File,
  onByteProgress: (loadedBytes: number) => void
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onprogress = (ev) => {
      if (ev.lengthComputable) {
        onByteProgress(ev.loaded);
      }
    };

    reader.onload = () => {
      const result = reader.result;
      if (result instanceof ArrayBuffer) {
        const mimeType =
          file.type || inferMimeFromExtension(extractExtension(file.name));
        resolve(new Blob([result], { type: mimeType }));
      } else {
        reject(new Error('Unexpected file read format.'));
      }
    };

    reader.onerror = () => {
      reject(
        new Error(
          reader.error?.message || `Could not read "${file.name}" from device.`
        )
      );
    };

    reader.readAsArrayBuffer(file);
  });
}

export async function uploadFilesToVault(
  pickedFiles: File[],
  folderId: string | null,
  onProgress?: (snapshot: UploadProgressSnapshot) => void
): Promise<{
  uploaded: VaultFile[];
  failed: { name: string; reason: string }[];
}> {
  if (pickedFiles.length === 0) {
    return { uploaded: [], failed: [] };
  }

  const totalBytes = Math.max(
    1,
    pickedFiles.reduce((sum, f) => sum + Math.max(1, f.size), 0)
  );
  let completedBytesBeforeCurrent = 0;

  const uploaded: VaultFile[] = [];
  const failed: { name: string; reason: string }[] = [];

  const db = await openFilesDb();
  try {
    for (let i = 0; i < pickedFiles.length; i += 1) {
      const file = pickedFiles[i];
      const safeFileWeight = Math.max(1, file.size);

      onProgress?.({
        currentIndex: i + 1,
        totalFiles: pickedFiles.length,
        currentFileName: file.name,
        percent: Math.min(
          99,
          Math.round((completedBytesBeforeCurrent / totalBytes) * 100)
        ),
      });

      try {
        const blob = await readFileWithProgress(file, (loadedBytes) => {
          const overall =
            completedBytesBeforeCurrent + Math.min(loadedBytes, safeFileWeight);
          onProgress?.({
            currentIndex: i + 1,
            totalFiles: pickedFiles.length,
            currentFileName: file.name,
            percent: Math.min(99, Math.round((overall / totalBytes) * 100)),
          });
        });

        const today = new Date().toISOString().slice(0, 10);
        const id = `file-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const mimeType =
          blob.type ||
          file.type ||
          inferMimeFromExtension(extractExtension(file.name));

        const metadata: VaultFile = {
          id,
          name: file.name,
          category: inferFileCategory(file.name, mimeType),
          folderId,
          sizeBytes: blob.size,
          mimeType,
          createdAt: today,
          updatedAt: today,
          extension: extractExtension(file.name),
          isSample: false,
        };

        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction([STORE_METADATA, STORE_BLOBS], 'readwrite');
          tx.objectStore(STORE_METADATA).put(metadata);
          tx.objectStore(STORE_BLOBS).put({ id, blob });

          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
        });

        uploaded.push(metadata);
      } catch (err) {
        if (isQuotaExceededError(err)) {
          failed.push({
            name: file.name,
            reason:
              'Browser storage limit reached. Free up space or choose a smaller file.',
          });
          // Stop further writes if storage quota is full
          for (let j = i + 1; j < pickedFiles.length; j += 1) {
            failed.push({
              name: pickedFiles[j].name,
              reason: 'Skipped because browser storage quota was exceeded.',
            });
          }
          break;
        }
        failed.push({
          name: file.name,
          reason:
            err instanceof Error
              ? err.message
              : 'Failed saving file into IndexedDB.',
        });
      }

      completedBytesBeforeCurrent += safeFileWeight;
    }

    onProgress?.({
      currentIndex: pickedFiles.length,
      totalFiles: pickedFiles.length,
      currentFileName: pickedFiles[pickedFiles.length - 1].name,
      percent: 100,
    });

    return { uploaded, failed };
  } finally {
    db.close();
  }
}

export async function getFileBlob(fileId: string): Promise<Blob | null> {
  const db = await openFilesDb();
  try {
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, 'readonly');
      const req = tx.objectStore(STORE_BLOBS).get(fileId);
      req.onsuccess = () => resolve((req.result?.blob as Blob) ?? null);
      req.onerror = () =>
        reject(
          new VaultStorageError(
            req.error?.message || 'Unable to load file content from IndexedDB.',
            'DB_ERROR'
          )
        );
    });
  } finally {
    db.close();
  }
}

export async function renameVaultFile(
  fileId: string,
  newName: string
): Promise<VaultFile> {
  const trimmed = newName.trim();
  if (!trimmed) {
    throw new VaultStorageError('File name cannot be empty.', 'INVALID_INPUT');
  }

  const db = await openFilesDb();
  try {
    return await new Promise<VaultFile>((resolve, reject) => {
      const tx = db.transaction(STORE_METADATA, 'readwrite');
      const store = tx.objectStore(STORE_METADATA);
      const getReq = store.get(fileId);

      let updatedRecord: VaultFile | null = null;

      getReq.onsuccess = () => {
        const existing = getReq.result as VaultFile | undefined;
        if (!existing) {
          reject(new VaultStorageError('File not found.', 'NOT_FOUND'));
          return;
        }
        updatedRecord = {
          ...existing,
          name: trimmed,
          extension: extractExtension(trimmed),
          category: inferFileCategory(trimmed, existing.mimeType),
          updatedAt: new Date().toISOString().slice(0, 10),
        };
        store.put(updatedRecord);
      };

      getReq.onerror = () =>
        reject(
          new VaultStorageError(
            getReq.error?.message || 'Failed reading file metadata.',
            'DB_ERROR'
          )
        );

      tx.oncomplete = () => {
        if (updatedRecord) resolve(updatedRecord);
      };
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed renaming file.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
    });
  } finally {
    db.close();
  }
}

export async function moveVaultFiles(
  fileIds: string[],
  targetFolderId: string | null
): Promise<VaultFile[]> {
  if (fileIds.length === 0) return [];
  const db = await openFilesDb();
  try {
    return await new Promise<VaultFile[]>((resolve, reject) => {
      const tx = db.transaction(STORE_METADATA, 'readwrite');
      const store = tx.objectStore(STORE_METADATA);
      const updatedList: VaultFile[] = [];
      const today = new Date().toISOString().slice(0, 10);

      fileIds.forEach((id) => {
        const req = store.get(id);
        req.onsuccess = () => {
          const existing = req.result as VaultFile | undefined;
          if (!existing) return;
          const next: VaultFile = {
            ...existing,
            folderId: targetFolderId,
            updatedAt: today,
          };
          updatedList.push(next);
          store.put(next);
        };
      });

      tx.oncomplete = () => resolve(updatedList);
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed moving files.',
            'DB_ERROR'
          )
        );
    });
  } finally {
    db.close();
  }
}

export async function moveFilesToRecycleBin(
  fileIds: string[]
): Promise<TrashedVaultFile[]> {
  if (fileIds.length === 0) return [];
  const db = await openFilesDb();
  try {
    const allFolders = await readAllFromStore<VaultFolder>(db, STORE_FOLDERS);
    const folderMap = new Map(allFolders.map((f) => [f.id, f]));
    const deletedAt = new Date().toISOString();

    return await new Promise<TrashedVaultFile[]>((resolve, reject) => {
      const tx = db.transaction(
        [STORE_METADATA, STORE_RECYCLE_BIN],
        'readwrite'
      );
      const metaStore = tx.objectStore(STORE_METADATA);
      const recycleStore = tx.objectStore(STORE_RECYCLE_BIN);
      const trashedList: TrashedVaultFile[] = [];

      fileIds.forEach((id) => {
        const req = metaStore.get(id);
        req.onsuccess = () => {
          const existing = req.result as VaultFile | undefined;
          if (!existing) return;
          const originalFolderName = existing.folderId
            ? folderMap.get(existing.folderId)?.name || 'Deleted Folder'
            : 'Main Vault';
          const trashed: TrashedVaultFile = {
            ...existing,
            deletedAt,
            originalFolderId: existing.folderId,
            originalFolderName,
          };
          trashedList.push(trashed);
          recycleStore.put(trashed);
          metaStore.delete(id);
        };
      });

      tx.oncomplete = () => resolve(trashedList);
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed moving files to Recycle Bin.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
      tx.onabort = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Recycle Bin transaction was aborted.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
    });
  } finally {
    db.close();
  }
}

export async function restoreFileFromRecycleBin(
  fileId: string
): Promise<RestoreFileResult> {
  const db = await openFilesDb();
  try {
    const allFolders = await readAllFromStore<VaultFolder>(db, STORE_FOLDERS);
    const allActiveFiles = await readAllFromStore<VaultFile>(
      db,
      STORE_METADATA
    );
    const folderIdSet = new Set(allFolders.map((f) => f.id));

    return await new Promise<RestoreFileResult>((resolve, reject) => {
      const tx = db.transaction(
        [STORE_RECYCLE_BIN, STORE_METADATA, STORE_BLOBS],
        'readwrite'
      );
      const recycleStore = tx.objectStore(STORE_RECYCLE_BIN);
      const metaStore = tx.objectStore(STORE_METADATA);
      const blobStore = tx.objectStore(STORE_BLOBS);

      const getTrashReq = recycleStore.get(fileId);
      let result: RestoreFileResult | null = null;

      getTrashReq.onsuccess = () => {
        const trashed = getTrashReq.result as TrashedVaultFile | undefined;
        if (!trashed) {
          reject(
            new VaultStorageError(
              'Deleted file was not found in the Recycle Bin.',
              'NOT_FOUND'
            )
          );
          return;
        }

        const getBlobReq = blobStore.get(fileId);
        getBlobReq.onsuccess = () => {
          if (!getBlobReq.result?.blob) {
            reject(
              new VaultStorageError(
                'File content is missing from local storage and cannot be restored.',
                'NOT_FOUND'
              )
            );
            return;
          }

          const hasOriginalFolder =
            trashed.originalFolderId !== null &&
            folderIdSet.has(trashed.originalFolderId);
          const targetFolderId = hasOriginalFolder
            ? trashed.originalFolderId
            : null;
          const restoredToRootBecauseFolderMissing =
            trashed.originalFolderId !== null && !hasOriginalFolder;

          const namesInTarget = allActiveFiles
            .filter((f) => f.folderId === targetFolderId)
            .map((f) => f.name);

          const { fileName, renamed } = resolveNonDuplicateFileName(
            trashed.name,
            namesInTarget
          );

          const {
            deletedAt: _deletedAt,
            originalFolderId: _origId,
            originalFolderName: _origName,
            ...baseFields
          } = trashed;

          const restoredFile: VaultFile = {
            ...baseFields,
            name: fileName,
            folderId: targetFolderId,
            updatedAt: new Date().toISOString().slice(0, 10),
          };

          metaStore.put(restoredFile);
          recycleStore.delete(fileId);

          result = {
            restoredFile,
            restoredToRootBecauseFolderMissing,
            renamedDueToDuplicate: renamed,
          };
        };

        getBlobReq.onerror = () =>
          reject(
            new VaultStorageError(
              getBlobReq.error?.message || 'Failed verifying file content.',
              'DB_ERROR'
            )
          );
      };

      getTrashReq.onerror = () =>
        reject(
          new VaultStorageError(
            getTrashReq.error?.message || 'Failed reading Recycle Bin record.',
            'DB_ERROR'
          )
        );

      tx.oncomplete = () => {
        if (result) resolve(result);
      };
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed restoring file from Recycle Bin.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
      tx.onabort = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Restore operation was aborted.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
    });
  } finally {
    db.close();
  }
}

export async function permanentlyDeleteFromRecycleBin(
  fileIds: string[]
): Promise<void> {
  if (fileIds.length === 0) return;
  const db = await openFilesDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_RECYCLE_BIN, STORE_BLOBS], 'readwrite');
      const recycleStore = tx.objectStore(STORE_RECYCLE_BIN);
      const blobStore = tx.objectStore(STORE_BLOBS);

      fileIds.forEach((id) => {
        recycleStore.delete(id);
        blobStore.delete(id);
      });

      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed permanently deleting file(s).',
            'DB_ERROR'
          )
        );
    });
  } finally {
    db.close();
  }
}

export async function emptyRecycleBin(): Promise<string[]> {
  const db = await openFilesDb();
  try {
    const trashed = await readAllFromStore<TrashedVaultFile>(
      db,
      STORE_RECYCLE_BIN
    );
    const ids = trashed.map((item) => item.id);
    if (ids.length === 0) return [];

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_RECYCLE_BIN, STORE_BLOBS], 'readwrite');
      const recycleStore = tx.objectStore(STORE_RECYCLE_BIN);
      const blobStore = tx.objectStore(STORE_BLOBS);

      ids.forEach((id) => {
        recycleStore.delete(id);
        blobStore.delete(id);
      });

      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed emptying Recycle Bin.',
            'DB_ERROR'
          )
        );
    });

    return ids;
  } finally {
    db.close();
  }
}

export async function createVaultFolder(
  name: string,
  parentId: string | null
): Promise<VaultFolder> {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new VaultStorageError('Folder name cannot be empty.', 'INVALID_INPUT');
  }

  const today = new Date().toISOString().slice(0, 10);
  const folder: VaultFolder = {
    id: `fld-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: trimmed,
    parentId,
    createdAt: today,
    updatedAt: today,
  };

  const db = await openFilesDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_FOLDERS, 'readwrite');
      tx.objectStore(STORE_FOLDERS).put(folder);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed creating folder.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
    });
    return folder;
  } finally {
    db.close();
  }
}

export async function renameVaultFolder(
  folderId: string,
  newName: string
): Promise<VaultFolder> {
  const trimmed = newName.trim();
  if (!trimmed) {
    throw new VaultStorageError('Folder name cannot be empty.', 'INVALID_INPUT');
  }

  const db = await openFilesDb();
  try {
    return await new Promise<VaultFolder>((resolve, reject) => {
      const tx = db.transaction(STORE_FOLDERS, 'readwrite');
      const store = tx.objectStore(STORE_FOLDERS);
      const req = store.get(folderId);
      let updated: VaultFolder | null = null;

      req.onsuccess = () => {
        const existing = req.result as VaultFolder | undefined;
        if (!existing) {
          reject(new VaultStorageError('Folder not found.', 'NOT_FOUND'));
          return;
        }
        updated = {
          ...existing,
          name: trimmed,
          updatedAt: new Date().toISOString().slice(0, 10),
        };
        store.put(updated);
      };

      tx.oncomplete = () => {
        if (updated) resolve(updated);
      };
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed renaming folder.',
            'DB_ERROR'
          )
        );
    });
  } finally {
    db.close();
  }
}

export async function deleteVaultFolder(
  folderId: string,
  mode: 'move-to-root' | 'delete-contents'
): Promise<{
  deletedFolderIds: string[];
  trashedFiles: TrashedVaultFile[];
  movedFileIds: string[];
}> {
  const db = await openFilesDb();
  try {
    const allFolders = await readAllFromStore<VaultFolder>(db, STORE_FOLDERS);
    const allFiles = await readAllFromStore<VaultFile>(db, STORE_METADATA);
    const folderMap = new Map(allFolders.map((f) => [f.id, f]));

    // Collect folder and all nested child folders
    const toDeleteSet = new Set<string>([folderId]);
    let added = true;
    while (added) {
      added = false;
      for (const f of allFolders) {
        if (
          f.parentId &&
          toDeleteSet.has(f.parentId) &&
          !toDeleteSet.has(f.id)
        ) {
          toDeleteSet.add(f.id);
          added = true;
        }
      }
    }

    const deletedFolderIds = Array.from(toDeleteSet);
    const affectedFiles = allFiles.filter(
      (file) => file.folderId && toDeleteSet.has(file.folderId)
    );

    const trashedFiles: TrashedVaultFile[] = [];
    const movedFileIds: string[] = [];
    const today = new Date().toISOString().slice(0, 10);
    const deletedAt = new Date().toISOString();

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        [STORE_FOLDERS, STORE_METADATA, STORE_RECYCLE_BIN],
        'readwrite'
      );
      const folderStore = tx.objectStore(STORE_FOLDERS);
      const metaStore = tx.objectStore(STORE_METADATA);
      const recycleStore = tx.objectStore(STORE_RECYCLE_BIN);

      deletedFolderIds.forEach((id) => folderStore.delete(id));

      affectedFiles.forEach((file) => {
        if (mode === 'delete-contents') {
          const trashed: TrashedVaultFile = {
            ...file,
            deletedAt,
            originalFolderId: file.folderId,
            originalFolderName: file.folderId
              ? folderMap.get(file.folderId)?.name || 'Deleted Folder'
              : 'Main Vault',
          };
          recycleStore.put(trashed);
          metaStore.delete(file.id);
          trashedFiles.push(trashed);
        } else {
          metaStore.put({ ...file, folderId: null, updatedAt: today });
          movedFileIds.push(file.id);
        }
      });

      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed deleting folder.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
    });

    return { deletedFolderIds, trashedFiles, movedFileIds };
  } finally {
    db.close();
  }
}

export async function getBrowserStorageEstimate(): Promise<StorageEstimateInfo> {
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.storage &&
      typeof navigator.storage.estimate === 'function'
    ) {
      const est = await navigator.storage.estimate();
      return {
        usageBytes: typeof est.usage === 'number' ? est.usage : null,
        quotaBytes: typeof est.quota === 'number' ? est.quota : null,
      };
    }
  } catch {
    // Ignore storage estimate API errors on restricted browsers
  }
  return { usageBytes: null, quotaBytes: null };
}

export async function restoreFoldersFromBackup(
  candidates: VaultFolder[]
): Promise<VaultFolder[]> {
  if (!Array.isArray(candidates) || candidates.length === 0) return [];
  const db = await openFilesDb();
  try {
    const existing = await readAllFromStore<VaultFolder>(db, STORE_FOLDERS);
    const existingIds = new Set(existing.map((f) => f.id));
    const toInsert = candidates.filter(
      (f) =>
        f &&
        typeof f.id === 'string' &&
        typeof f.name === 'string' &&
        f.name.trim().length > 0 &&
        !existingIds.has(f.id)
    );
    if (toInsert.length === 0) return [];

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_FOLDERS, 'readwrite');
      const store = tx.objectStore(STORE_FOLDERS);
      toInsert.forEach((f) => {
        store.put({
          id: f.id,
          name: f.name.trim(),
          parentId: f.parentId ?? null,
          createdAt: f.createdAt || new Date().toISOString().slice(0, 10),
          updatedAt: f.updatedAt,
        });
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed restoring folders from backup.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
    });

    return toInsert;
  } finally {
    db.close();
  }
}

const PREFS_STATE_KEY = 'ui_preferences_v1';

export interface VaultUiPreferences {
  theme?: VaultThemeId;
  accentTheme?: AccentTheme;
  displayName?: string;
  recentSearches?: string[];
}

export async function getVaultUiPreferences(): Promise<VaultUiPreferences> {
  const db = await openFilesDb();
  try {
    return await new Promise<VaultUiPreferences>((resolve, reject) => {
      const tx = db.transaction(STORE_STATE, 'readonly');
      const req = tx.objectStore(STORE_STATE).get(PREFS_STATE_KEY);
      req.onsuccess = () => {
        const raw = req.result?.value as VaultUiPreferences | undefined;
        resolve(raw && typeof raw === 'object' ? raw : {});
      };
      req.onerror = () =>
        reject(
          new VaultStorageError(
            req.error?.message || 'Failed reading UI preferences.',
            'DB_ERROR'
          )
        );
    });
  } finally {
    db.close();
  }
}

export async function saveVaultUiPreferences(
  prefs: VaultUiPreferences
): Promise<void> {
  const db = await openFilesDb();
  try {
    const existing = await new Promise<VaultUiPreferences>((resolve) => {
      const tx = db.transaction(STORE_STATE, 'readonly');
      const req = tx.objectStore(STORE_STATE).get(PREFS_STATE_KEY);
      req.onsuccess = () => {
        const raw = req.result?.value as VaultUiPreferences | undefined;
        resolve(raw && typeof raw === 'object' ? raw : {});
      };
      req.onerror = () => resolve({});
    });

    const merged: VaultUiPreferences = {
      ...existing,
      ...prefs,
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_STATE, 'readwrite');
      tx.objectStore(STORE_STATE).put({
        key: PREFS_STATE_KEY,
        value: merged,
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            tx.error?.message || 'Failed saving UI preferences.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
    });
  } finally {
    db.close();
  }
}

export interface FileVaultBackupSnapshot {
  folders: VaultFolder[];
  activeFiles: { metadata: VaultFile; blob: Blob | null }[];
  trashedFiles: { metadata: TrashedVaultFile; blob: Blob | null }[];
}

function readBlobInsideTx(
  blobStore: IDBObjectStore,
  id: string
): Promise<Blob | null> {
  return new Promise((resolve, reject) => {
    const req = blobStore.get(id);
    req.onsuccess = () => {
      const record = req.result as { id: string; blob?: Blob } | undefined;
      resolve(record?.blob ?? null);
    };
    req.onerror = () =>
      reject(
        new VaultStorageError(
          req.error?.message || `Failed reading blob for "${id}".`,
          'DB_ERROR'
        )
      );
  });
}

export async function readAllFilesWithBlobsForBackup(): Promise<FileVaultBackupSnapshot> {
  const db = await openFilesDb();
  try {
    const [folders, files, trashed] = await Promise.all([
      readAllFromStore<VaultFolder>(db, STORE_FOLDERS),
      readAllFromStore<VaultFile>(db, STORE_METADATA),
      readAllFromStore<TrashedVaultFile>(db, STORE_RECYCLE_BIN),
    ]);

    const activeFiles: { metadata: VaultFile; blob: Blob | null }[] = [];
    const trashedFiles: { metadata: TrashedVaultFile; blob: Blob | null }[] =
      [];

    for (const file of files) {
      const blob = await new Promise<Blob | null>((resolve, reject) => {
        const tx = db.transaction(STORE_BLOBS, 'readonly');
        void readBlobInsideTx(tx.objectStore(STORE_BLOBS), file.id)
          .then(resolve)
          .catch(reject);
      });
      activeFiles.push({ metadata: file, blob });
    }

    for (const item of trashed) {
      const blob = await new Promise<Blob | null>((resolve, reject) => {
        const tx = db.transaction(STORE_BLOBS, 'readonly');
        void readBlobInsideTx(tx.objectStore(STORE_BLOBS), item.id)
          .then(resolve)
          .catch(reject);
      });
      trashedFiles.push({ metadata: item, blob });
    }

    return { folders, activeFiles, trashedFiles };
  } finally {
    db.close();
  }
}

export async function applyFilesBackupToDb(
  mode: 'merge' | 'replace',
  payload: FileVaultBackupSnapshot
): Promise<{
  folders: VaultFolder[];
  files: VaultFile[];
  trashedFiles: TrashedVaultFile[];
}> {
  const db = await openFilesDb();
  try {
    const existingFolders = await readAllFromStore<VaultFolder>(
      db,
      STORE_FOLDERS
    );
    const existingFiles = await readAllFromStore<VaultFile>(db, STORE_METADATA);
    const existingTrashed = await readAllFromStore<TrashedVaultFile>(
      db,
      STORE_RECYCLE_BIN
    );

    const existingFolderIds = new Set(existingFolders.map((f) => f.id));
    const existingFileIds = new Set(existingFiles.map((f) => f.id));
    const existingTrashedIds = new Set(existingTrashed.map((f) => f.id));

    const incomingFolderIds = new Set(payload.folders.map((f) => f.id));
    const mergedFolderIds =
      mode === 'replace'
        ? incomingFolderIds
        : new Set([...existingFolderIds, ...incomingFolderIds]);

    const foldersToPut: VaultFolder[] = [];
    for (const folder of payload.folders) {
      if (mode === 'merge' && existingFolderIds.has(folder.id)) continue;
      const safeParent =
        folder.parentId &&
        folder.parentId !== folder.id &&
        mergedFolderIds.has(folder.parentId)
          ? folder.parentId
          : null;
      foldersToPut.push({
        id: folder.id,
        name: folder.name.trim(),
        parentId: safeParent,
        createdAt: folder.createdAt || new Date().toISOString().slice(0, 10),
        updatedAt: folder.updatedAt,
      });
    }

    const activeNamesByFolder = new Map<string, string[]>();
    const getFolderKey = (folderId: string | null) => folderId ?? '__ROOT__';
    if (mode === 'merge') {
      for (const f of existingFiles) {
        const key = getFolderKey(f.folderId);
        const list = activeNamesByFolder.get(key) ?? [];
        list.push(f.name);
        activeNamesByFolder.set(key, list);
      }
    }

    const activeToPut: { metadata: VaultFile; blob: Blob | null }[] = [];
    for (const item of payload.activeFiles) {
      const m = item.metadata;
      if (
        mode === 'merge' &&
        (existingFileIds.has(m.id) || existingTrashedIds.has(m.id))
      ) {
        continue;
      }
      const targetFolderId =
        m.folderId && mergedFolderIds.has(m.folderId) ? m.folderId : null;
      const folderKey = getFolderKey(targetFolderId);
      const namesInFolder = activeNamesByFolder.get(folderKey) ?? [];
      const { fileName } = resolveNonDuplicateFileName(m.name, namesInFolder);
      namesInFolder.push(fileName);
      activeNamesByFolder.set(folderKey, namesInFolder);

      const safeSize = item.blob ? item.blob.size : m.sizeBytes;
      activeToPut.push({
        metadata: {
          ...m,
          name: fileName,
          folderId: targetFolderId,
          sizeBytes: safeSize,
          mimeType:
            item.blob?.type ||
            m.mimeType ||
            inferMimeFromExtension(m.extension || extractExtension(fileName)),
        },
        blob: item.blob,
      });
    }

    const trashedToPut: { metadata: TrashedVaultFile; blob: Blob | null }[] =
      [];
    const queuedActiveIds = new Set(activeToPut.map((a) => a.metadata.id));
    for (const item of payload.trashedFiles) {
      const m = item.metadata;
      if (
        mode === 'merge' &&
        (existingFileIds.has(m.id) ||
          existingTrashedIds.has(m.id) ||
          queuedActiveIds.has(m.id))
      ) {
        continue;
      }
      const safeSize = item.blob ? item.blob.size : m.sizeBytes;
      trashedToPut.push({
        metadata: {
          ...m,
          sizeBytes: safeSize,
          mimeType:
            item.blob?.type ||
            m.mimeType ||
            inferMimeFromExtension(m.extension || extractExtension(m.name)),
        },
        blob: item.blob,
      });
    }

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        [
          STORE_FOLDERS,
          STORE_METADATA,
          STORE_RECYCLE_BIN,
          STORE_BLOBS,
          STORE_STATE,
        ],
        'readwrite'
      );

      const folderStore = tx.objectStore(STORE_FOLDERS);
      const metaStore = tx.objectStore(STORE_METADATA);
      const recycleStore = tx.objectStore(STORE_RECYCLE_BIN);
      const blobStore = tx.objectStore(STORE_BLOBS);
      const stateStore = tx.objectStore(STORE_STATE);

      if (mode === 'replace') {
        folderStore.clear();
        metaStore.clear();
        recycleStore.clear();
        blobStore.clear();
      }

      stateStore.put({ key: INIT_STATE_KEY, value: true });
      foldersToPut.forEach((f) => folderStore.put(f));
      activeToPut.forEach(({ metadata, blob }) => {
        metaStore.put(metadata);
        if (blob) {
          blobStore.put({ id: metadata.id, blob });
        }
      });
      trashedToPut.forEach(({ metadata, blob }) => {
        recycleStore.put(metadata);
        if (blob) {
          blobStore.put({ id: metadata.id, blob });
        }
      });

      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new VaultStorageError(
            isQuotaExceededError(tx.error)
              ? 'Browser storage quota exceeded while restoring files from backup.'
              : tx.error?.message || 'Failed applying file backup to IndexedDB.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
      tx.onabort = () =>
        reject(
          new VaultStorageError(
            isQuotaExceededError(tx.error)
              ? 'Browser storage quota exceeded while restoring files from backup.'
              : tx.error?.message || 'File backup restore transaction aborted.',
            isQuotaExceededError(tx.error) ? 'QUOTA_EXCEEDED' : 'DB_ERROR'
          )
        );
    });

    const [finalFolders, finalFiles, finalTrashed] = await Promise.all([
      readAllFromStore<VaultFolder>(db, STORE_FOLDERS),
      readAllFromStore<VaultFile>(db, STORE_METADATA),
      readAllFromStore<TrashedVaultFile>(db, STORE_RECYCLE_BIN),
    ]);

    return {
      folders: finalFolders,
      files: finalFiles,
      trashedFiles: finalTrashed,
    };
  } finally {
    db.close();
  }
}
