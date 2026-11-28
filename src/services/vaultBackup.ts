import type {
  AccentTheme,
  AutoLockMinutes,
  CredentialCategory,
  DemoCredential,
  FileCategory,
  NoteCategoryItem,
  SecureNote,
  TrashedDemoCredential,
  TrashedSecureNote,
  TrashedVaultFile,
  VaultFile,
  VaultFolder,
  VaultThemeId,
} from '../types/vault';
import {
  isValidVaultThemeId,
  resolveVaultThemeId,
} from '../data/vaultThemes';
import {
  applyCredentialsBackupToDb,
  readAllCredentialsForBackup,
} from './vaultCredentialsDb';
import {
  applyFilesBackupToDb,
  extractExtension,
  inferFileCategory,
  readAllFilesWithBlobsForBackup,
  saveVaultUiPreferences,
  VaultStorageError,
} from './vaultFilesDb';
import { applyNotesBackupToDb, readAllNotesForBackup } from './vaultNotesDb';
import { updateAutoLockSetting } from './vaultSecurityDb';

export interface BackupProgress {
  operation: 'export' | 'validate' | 'restore';
  stage: string;
  current: number;
  total: number;
  percent: number;
}

export interface VaultBackupSettings {
  theme?: VaultThemeId;
  accentTheme?: AccentTheme;
  displayName: string;
  autoLockMinutes: AutoLockMinutes;
}

export interface BackupFileRecord {
  metadata: VaultFile;
  contentBase64: string | null;
}

export interface BackupTrashedFileRecord {
  metadata: TrashedVaultFile;
  contentBase64: string | null;
}

export interface VaultBackupArchive {
  app: 'DIGITAL VAULT';
  formatVersion: 2;
  encrypted: false;
  warning: string;
  exportedAt: string;
  settings: VaultBackupSettings;
  folders: VaultFolder[];
  files: BackupFileRecord[];
  trashedFiles: BackupTrashedFileRecord[];
  noteCategories: NoteCategoryItem[];
  notes: SecureNote[];
  trashedNotes: TrashedSecureNote[];
  demoCredentials: DemoCredential[];
  trashedCredentials: TrashedDemoCredential[];
}

export interface BackupSummaryCounts {
  folderCount: number;
  fileCount: number;
  fileBlobCount: number;
  trashedFileCount: number;
  noteCount: number;
  trashedNoteCount: number;
  noteCategoryCount: number;
  credentialCount: number;
  trashedCredentialCount: number;
  totalFileBytes: number;
}

export interface ValidatedVaultBackup {
  formatVersion: 1 | 2;
  encrypted: false;
  exportedAt: string;
  settings: Partial<VaultBackupSettings>;
  folders: VaultFolder[];
  activeFiles: { metadata: VaultFile; blob: Blob | null }[];
  trashedFiles: { metadata: TrashedVaultFile; blob: Blob | null }[];
  noteCategories: NoteCategoryItem[];
  notes: SecureNote[];
  trashedNotes: TrashedSecureNote[];
  credentials: DemoCredential[];
  trashedCredentials: TrashedDemoCredential[];
  summary: BackupSummaryCounts;
  warnings: string[];
}

export interface ExportBackupResult {
  blob: Blob;
  filename: string;
  summary: BackupSummaryCounts;
  exportedAt: string;
}

export interface RestoreBackupResult {
  folders: VaultFolder[];
  files: VaultFile[];
  trashedFiles: TrashedVaultFile[];
  notes: SecureNote[];
  trashedNotes: TrashedSecureNote[];
  noteCategories: NoteCategoryItem[];
  credentials: DemoCredential[];
  trashedCredentials: TrashedDemoCredential[];
  appliedSettings: Partial<VaultBackupSettings>;
  summary: BackupSummaryCounts;
}

const VALID_FILE_CATEGORIES = new Set<FileCategory>([
  'Documents',
  'Images',
  'PDFs',
  'Others',
]);

const VALID_CREDENTIAL_CATEGORIES = new Set<CredentialCategory>([
  'Banking',
  'Work',
  'Social',
  'Developer',
]);

const VALID_AUTO_LOCK_MINUTES = new Set<AutoLockMinutes>([0, 1, 5, 15, 30]);

const UNENCRYPTED_WARNING =
  'UNENCRYPTED LOCAL BACKUP: Store this file safely. It contains your exported files, notes, and demo entries in readable JSON, and excludes PIN hashes and encryption keys.';

// 24 KB (divisible by 3) avoids mid-stream base64 '=' padding and call-stack spread limits
const ENCODE_CHUNK_BYTES = 24 * 1024;
// 32 KB (divisible by 4) aligns cleanly to 4-char base64 blocks
const DECODE_CHUNK_CHARS = 32 * 1024;

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function blobToBase64(blob: Blob): Promise<string> {
  if (blob.size === 0) return '';
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const encodedChunks: string[] = [];

  for (let offset = 0; offset < bytes.length; offset += ENCODE_CHUNK_BYTES) {
    const end = Math.min(offset + ENCODE_CHUNK_BYTES, bytes.length);
    let binary = '';
    for (let i = offset; i < end; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    encodedChunks.push(btoa(binary));
    if (offset > 0 && offset % (ENCODE_CHUNK_BYTES * 8) === 0) {
      await yieldToMainThread();
    }
  }

  return encodedChunks.join('');
}

function sanitizeRestoredBlobMimeType(mimeType: string): string {
  const normalized = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (!normalized) return 'application/octet-stream';
  if (
    normalized === 'text/html' ||
    normalized === 'application/xhtml+xml' ||
    normalized === 'application/javascript' ||
    normalized === 'text/javascript' ||
    normalized === 'application/x-javascript' ||
    normalized === 'image/svg+xml'
  ) {
    return 'text/plain';
  }
  return normalized;
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const safeMimeType = sanitizeRestoredBlobMimeType(mimeType);
  const cleaned = base64.replace(/\s+/g, '');
  if (cleaned.length === 0) {
    return new Blob([], { type: safeMimeType });
  }

  if (
    cleaned.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(cleaned)
  ) {
    throw new VaultStorageError(
      'Backup contains corrupted or malformed base64 file data.',
      'INVALID_INPUT'
    );
  }

  const buffers: ArrayBuffer[] = [];

  try {
    for (let offset = 0; offset < cleaned.length; offset += DECODE_CHUNK_CHARS) {
      const slice = cleaned.slice(offset, offset + DECODE_CHUNK_CHARS);
      const binary = atob(slice);
      const ab = new ArrayBuffer(binary.length);
      const view = new Uint8Array(ab);
      for (let i = 0; i < binary.length; i += 1) {
        view[i] = binary.charCodeAt(i);
      }
      buffers.push(ab);
    }
  } catch {
    throw new VaultStorageError(
      'Failed decoding embedded file content from backup.',
      'INVALID_INPUT'
    );
  }

  return new Blob(buffers, { type: safeMimeType });
}

export async function exportFullVaultBackup(options: {
  settings: VaultBackupSettings;
  onProgress?: (progress: BackupProgress) => void;
}): Promise<ExportBackupResult> {
  const { settings, onProgress } = options;

  onProgress?.({
    operation: 'export',
    stage: 'Reading folders, files, notes, and demo entries from IndexedDB...',
    current: 0,
    total: 1,
    percent: 5,
  });

  const [filesSnapshot, notesSnapshot, credsSnapshot] = await Promise.all([
    readAllFilesWithBlobsForBackup(),
    readAllNotesForBackup(),
    readAllCredentialsForBackup(),
  ]);

  const exportedAt = new Date().toISOString();
  const totalFileItems =
    filesSnapshot.activeFiles.length + filesSnapshot.trashedFiles.length;
  const progressTotal = Math.max(1, totalFileItems);

  // Build JSON via BlobPart[] chunks so large file sets avoid huge single-string concatenations
  const headerPayload = {
    app: 'DIGITAL VAULT' as const,
    formatVersion: 2 as const,
    encrypted: false as const,
    warning: UNENCRYPTED_WARNING,
    exportedAt,
    settings: {
      theme: settings.theme ?? resolveVaultThemeId({ accentTheme: settings.accentTheme }),
      accentTheme: settings.accentTheme ?? 'blue',
      displayName: settings.displayName.trim() || 'Alex Mercer',
      autoLockMinutes: settings.autoLockMinutes,
    },
    folders: filesSnapshot.folders,
    noteCategories: notesSnapshot.categories,
    notes: notesSnapshot.notes,
    trashedNotes: notesSnapshot.trashedNotes,
    demoCredentials: credsSnapshot.credentials,
    trashedCredentials: credsSnapshot.trashedCredentials,
  };

  // Strip closing brace so we can stream "files" and "trashedFiles" arrays cleanly
  const headerJson = JSON.stringify(headerPayload, null, 2);
  const parts: BlobPart[] = [headerJson.slice(0, -2), ',\n  "files": ['];

  let processedFiles = 0;
  let fileBlobCount = 0;
  let totalFileBytes = 0;

  for (let i = 0; i < filesSnapshot.activeFiles.length; i += 1) {
    const { metadata, blob } = filesSnapshot.activeFiles[i];
    onProgress?.({
      operation: 'export',
      stage: `Encoding file ${i + 1} of ${filesSnapshot.activeFiles.length}: ${metadata.name}`,
      current: processedFiles,
      total: progressTotal,
      percent: Math.min(
        92,
        10 + Math.round((processedFiles / progressTotal) * 80)
      ),
    });

    const contentBase64 = blob ? await blobToBase64(blob) : null;
    if (blob) {
      fileBlobCount += 1;
      totalFileBytes += blob.size;
    }

    const record: BackupFileRecord = {
      metadata: {
        ...metadata,
        sizeBytes: blob ? blob.size : metadata.sizeBytes,
      },
      contentBase64,
    };

    parts.push(i === 0 ? '\n' : ',\n', JSON.stringify(record));
    processedFiles += 1;
    await yieldToMainThread();
  }

  parts.push('\n  ],\n  "trashedFiles": [');

  for (let i = 0; i < filesSnapshot.trashedFiles.length; i += 1) {
    const { metadata, blob } = filesSnapshot.trashedFiles[i];
    onProgress?.({
      operation: 'export',
      stage: `Encoding Recycle Bin file: ${metadata.name}`,
      current: processedFiles,
      total: progressTotal,
      percent: Math.min(
        96,
        10 + Math.round((processedFiles / progressTotal) * 80)
      ),
    });

    const contentBase64 = blob ? await blobToBase64(blob) : null;
    if (blob) {
      fileBlobCount += 1;
      totalFileBytes += blob.size;
    }

    const record: BackupTrashedFileRecord = {
      metadata: {
        ...metadata,
        sizeBytes: blob ? blob.size : metadata.sizeBytes,
      },
      contentBase64,
    };

    parts.push(i === 0 ? '\n' : ',\n', JSON.stringify(record));
    processedFiles += 1;
    await yieldToMainThread();
  }

  parts.push('\n  ]\n}\n');

  onProgress?.({
    operation: 'export',
    stage: 'Finalizing downloadable backup archive...',
    current: progressTotal,
    total: progressTotal,
    percent: 98,
  });

  const archiveBlob = new Blob(parts, { type: 'application/json' });
  const dateStamp = exportedAt.slice(0, 10);
  const filename = `digital-vault-backup-${dateStamp}.json`;

  onProgress?.({
    operation: 'export',
    stage: 'Backup archive ready for download',
    current: progressTotal,
    total: progressTotal,
    percent: 100,
  });

  return {
    blob: archiveBlob,
    filename,
    exportedAt,
    summary: {
      folderCount: filesSnapshot.folders.length,
      fileCount: filesSnapshot.activeFiles.length,
      fileBlobCount,
      trashedFileCount: filesSnapshot.trashedFiles.length,
      noteCount: notesSnapshot.notes.length,
      trashedNoteCount: notesSnapshot.trashedNotes.length,
      noteCategoryCount: notesSnapshot.categories.length,
      credentialCount: credsSnapshot.credentials.length,
      trashedCredentialCount: credsSnapshot.trashedCredentials.length,
      totalFileBytes,
    },
  };
}

function validateAndNormalizeFolders(rawFolders: unknown): VaultFolder[] {
  if (!Array.isArray(rawFolders)) {
    throw new VaultStorageError(
      'Invalid backup format: "folders" must be an array.',
      'INVALID_INPUT'
    );
  }
  const seen = new Set<string>();
  const folders: VaultFolder[] = [];

  for (let i = 0; i < rawFolders.length; i += 1) {
    const item = rawFolders[i];
    if (
      !isPlainRecord(item) ||
      typeof item.id !== 'string' ||
      !item.id.trim() ||
      typeof item.name !== 'string' ||
      !item.name.trim()
    ) {
      throw new VaultStorageError(
        `Invalid folder entry at index ${i} in backup.`,
        'INVALID_INPUT'
      );
    }
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    folders.push({
      id: item.id,
      name: item.name.trim(),
      parentId: typeof item.parentId === 'string' ? item.parentId : null,
      createdAt:
        typeof item.createdAt === 'string' && item.createdAt
          ? item.createdAt
          : new Date().toISOString().slice(0, 10),
      updatedAt:
        typeof item.updatedAt === 'string' ? item.updatedAt : undefined,
    });
  }

  return folders;
}

function validateFileMetadataRecord(
  rawMeta: unknown,
  label: string
): VaultFile {
  if (
    !isPlainRecord(rawMeta) ||
    typeof rawMeta.id !== 'string' ||
    !rawMeta.id.trim() ||
    typeof rawMeta.name !== 'string' ||
    !rawMeta.name.trim()
  ) {
    throw new VaultStorageError(
      `Invalid ${label} metadata in backup.`,
      'INVALID_INPUT'
    );
  }

  const mimeType =
    typeof rawMeta.mimeType === 'string' && rawMeta.mimeType
      ? rawMeta.mimeType
      : 'application/octet-stream';
  const category = VALID_FILE_CATEGORIES.has(rawMeta.category as FileCategory)
    ? (rawMeta.category as FileCategory)
    : inferFileCategory(rawMeta.name, mimeType);
  const sizeBytes =
    typeof rawMeta.sizeBytes === 'number' &&
    Number.isFinite(rawMeta.sizeBytes) &&
    rawMeta.sizeBytes >= 0
      ? rawMeta.sizeBytes
      : 0;
  const fallbackDate = new Date().toISOString().slice(0, 10);

  return {
    id: rawMeta.id,
    name: rawMeta.name.trim(),
    category,
    folderId: typeof rawMeta.folderId === 'string' ? rawMeta.folderId : null,
    sizeBytes,
    mimeType,
    createdAt:
      typeof rawMeta.createdAt === 'string' && rawMeta.createdAt
        ? rawMeta.createdAt
        : fallbackDate,
    updatedAt:
      typeof rawMeta.updatedAt === 'string' && rawMeta.updatedAt
        ? rawMeta.updatedAt
        : fallbackDate,
    extension:
      typeof rawMeta.extension === 'string' && rawMeta.extension
        ? rawMeta.extension
        : extractExtension(rawMeta.name),
    previewImage:
      typeof rawMeta.previewImage === 'string'
        ? rawMeta.previewImage
        : undefined,
    description:
      typeof rawMeta.description === 'string' ? rawMeta.description : undefined,
    isSample: Boolean(rawMeta.isSample),
  };
}

function validateNoteCategories(rawCats: unknown): NoteCategoryItem[] {
  if (rawCats === undefined) return [];
  if (!Array.isArray(rawCats)) {
    throw new VaultStorageError(
      'Invalid backup format: "noteCategories" must be an array.',
      'INVALID_INPUT'
    );
  }
  const categories: NoteCategoryItem[] = [];
  for (let i = 0; i < rawCats.length; i += 1) {
    const c = rawCats[i];
    if (
      !isPlainRecord(c) ||
      typeof c.id !== 'string' ||
      !c.id.trim() ||
      typeof c.name !== 'string' ||
      !c.name.trim()
    ) {
      throw new VaultStorageError(
        `Invalid note category at index ${i} in backup.`,
        'INVALID_INPUT'
      );
    }
    categories.push({
      id: c.id,
      name: c.name.trim(),
      isDefault: Boolean(c.isDefault),
      createdAt:
        typeof c.createdAt === 'string' && c.createdAt
          ? c.createdAt
          : new Date().toISOString(),
    });
  }
  return categories;
}

function validateNoteRecord(raw: unknown, index: number): SecureNote {
  if (
    !isPlainRecord(raw) ||
    typeof raw.id !== 'string' ||
    !raw.id.trim() ||
    typeof raw.title !== 'string' ||
    typeof raw.content !== 'string'
  ) {
    throw new VaultStorageError(
      `Invalid secure note entry at index ${index} in backup.`,
      'INVALID_INPUT'
    );
  }
  const tags = Array.isArray(raw.tags)
    ? raw.tags.filter((t): t is string => typeof t === 'string')
    : [];
  const now = new Date().toISOString();

  return {
    id: raw.id,
    title: raw.title.trim() || 'Untitled Note',
    category:
      typeof raw.category === 'string' && raw.category.trim()
        ? raw.category.trim()
        : 'Personal',
    tags,
    content: raw.content,
    createdAt:
      typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : now,
    updatedAt:
      typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : now,
    pinned: Boolean(raw.pinned),
    favorite: Boolean(raw.favorite),
    isSample: Boolean(raw.isSample),
  };
}

function validateCredentialRecord(
  raw: unknown,
  index: number
): DemoCredential {
  if (
    !isPlainRecord(raw) ||
    typeof raw.id !== 'string' ||
    !raw.id.trim() ||
    typeof raw.service !== 'string' ||
    !raw.service.trim() ||
    typeof raw.username !== 'string' ||
    typeof raw.samplePassword !== 'string'
  ) {
    throw new VaultStorageError(
      `Invalid demo credential entry at index ${index} in backup.`,
      'INVALID_INPUT'
    );
  }
  const category = VALID_CREDENTIAL_CATEGORIES.has(
    raw.category as CredentialCategory
  )
    ? (raw.category as CredentialCategory)
    : 'Developer';
  const now = new Date().toISOString();

  return {
    id: raw.id,
    service: raw.service.trim(),
    website: typeof raw.website === 'string' ? raw.website.trim() : '',
    username: raw.username.trim(),
    samplePassword: raw.samplePassword,
    category,
    description:
      typeof raw.description === 'string' ? raw.description : undefined,
    createdAt:
      typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : now,
    updatedAt:
      typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : now,
    isSample: Boolean(raw.isSample),
  };
}

export async function parseAndValidateVaultBackup(
  jsonText: string,
  onProgress?: (progress: BackupProgress) => void
): Promise<ValidatedVaultBackup> {
  if (!jsonText.trim()) {
    throw new VaultStorageError('Selected backup file is empty.', 'INVALID_INPUT');
  }

  onProgress?.({
    operation: 'validate',
    stage: 'Parsing backup JSON structure...',
    current: 0,
    total: 1,
    percent: 10,
  });

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new VaultStorageError(
      'Invalid JSON syntax. Please select an unmodified DIGITAL VAULT backup file.',
      'INVALID_INPUT'
    );
  }

  if (!isPlainRecord(parsed) || parsed.app !== 'DIGITAL VAULT') {
    throw new VaultStorageError(
      'Unrecognized backup file. Expected a DIGITAL VAULT backup archive.',
      'INVALID_INPUT'
    );
  }

  const version = parsed.formatVersion;
  if (version !== 1 && version !== 2) {
    throw new VaultStorageError(
      `Unsupported backup format version (${String(version ?? 'unknown')}).`,
      'INVALID_INPUT'
    );
  }

  const warnings: string[] = [];
  if (version === 1) {
    warnings.push(
      'This is a legacy v1 backup: binary file contents and Recycle Bin items were not included in v1 exports.'
    );
  }

  const folders = validateAndNormalizeFolders(parsed.folders);
  const noteCategories = validateNoteCategories(parsed.noteCategories);

  if (!Array.isArray(parsed.notes)) {
    throw new VaultStorageError(
      'Invalid backup format: "notes" must be an array.',
      'INVALID_INPUT'
    );
  }
  const notes = parsed.notes.map((n, idx) => validateNoteRecord(n, idx));

  const trashedNotes: TrashedSecureNote[] = [];
  if (parsed.trashedNotes !== undefined) {
    if (!Array.isArray(parsed.trashedNotes)) {
      throw new VaultStorageError(
        'Invalid backup format: "trashedNotes" must be an array.',
        'INVALID_INPUT'
      );
    }
    for (let i = 0; i < parsed.trashedNotes.length; i += 1) {
      const item = parsed.trashedNotes[i];
      const base = validateNoteRecord(item, i);
      const deletedAt =
        isPlainRecord(item) && typeof item.deletedAt === 'string' && item.deletedAt
          ? item.deletedAt
          : base.updatedAt;
      trashedNotes.push({ ...base, deletedAt });
    }
  }

  if (!Array.isArray(parsed.demoCredentials)) {
    throw new VaultStorageError(
      'Invalid backup format: "demoCredentials" must be an array.',
      'INVALID_INPUT'
    );
  }
  const credentials = parsed.demoCredentials.map((c, idx) =>
    validateCredentialRecord(c, idx)
  );

  const trashedCredentials: TrashedDemoCredential[] = [];
  if (parsed.trashedCredentials !== undefined) {
    if (!Array.isArray(parsed.trashedCredentials)) {
      throw new VaultStorageError(
        'Invalid backup format: "trashedCredentials" must be an array.',
        'INVALID_INPUT'
      );
    }
    for (let i = 0; i < parsed.trashedCredentials.length; i += 1) {
      const item = parsed.trashedCredentials[i];
      const base = validateCredentialRecord(item, i);
      const deletedAt =
        isPlainRecord(item) && typeof item.deletedAt === 'string' && item.deletedAt
          ? item.deletedAt
          : base.updatedAt;
      trashedCredentials.push({ ...base, deletedAt });
    }
  }

  const activeFiles: { metadata: VaultFile; blob: Blob | null }[] = [];
  const trashedFiles: { metadata: TrashedVaultFile; blob: Blob | null }[] = [];
  let fileBlobCount = 0;
  let totalFileBytes = 0;

  if (version === 2) {
    if (!Array.isArray(parsed.files)) {
      throw new VaultStorageError(
        'Invalid backup format: "files" must be an array.',
        'INVALID_INPUT'
      );
    }
    if (
      parsed.trashedFiles !== undefined &&
      !Array.isArray(parsed.trashedFiles)
    ) {
      throw new VaultStorageError(
        'Invalid backup format: "trashedFiles" must be an array.',
        'INVALID_INPUT'
      );
    }
    const rawTrashedFiles = Array.isArray(parsed.trashedFiles)
      ? parsed.trashedFiles
      : [];
    const totalToDecode = Math.max(
      1,
      parsed.files.length + rawTrashedFiles.length
    );
    let decodedCount = 0;

    for (let i = 0; i < parsed.files.length; i += 1) {
      const entry = parsed.files[i];
      if (!isPlainRecord(entry) || !isPlainRecord(entry.metadata)) {
        throw new VaultStorageError(
          `Invalid file record at index ${i} in backup.`,
          'INVALID_INPUT'
        );
      }
      const metadata = validateFileMetadataRecord(
        entry.metadata,
        `file #${i + 1}`
      );
      if (
        entry.contentBase64 !== null &&
        typeof entry.contentBase64 !== 'string'
      ) {
        throw new VaultStorageError(
          `Invalid file payload encoding for "${metadata.name}".`,
          'INVALID_INPUT'
        );
      }

      onProgress?.({
        operation: 'validate',
        stage: `Verifying file ${i + 1} of ${parsed.files.length}: ${metadata.name}`,
        current: decodedCount,
        total: totalToDecode,
        percent: Math.min(
          90,
          15 + Math.round((decodedCount / totalToDecode) * 75)
        ),
      });

      const blob =
        typeof entry.contentBase64 === 'string'
          ? base64ToBlob(entry.contentBase64, metadata.mimeType)
          : null;
      if (blob) {
        fileBlobCount += 1;
        totalFileBytes += blob.size;
      } else {
        warnings.push(
          `File "${metadata.name}" in backup has metadata only without binary content.`
        );
      }

      activeFiles.push({
        metadata: {
          ...metadata,
          sizeBytes: blob ? blob.size : metadata.sizeBytes,
        },
        blob,
      });

      decodedCount += 1;
      await yieldToMainThread();
    }

    for (let i = 0; i < rawTrashedFiles.length; i += 1) {
      const entry = rawTrashedFiles[i];
      if (!isPlainRecord(entry) || !isPlainRecord(entry.metadata)) {
        throw new VaultStorageError(
          `Invalid Recycle Bin file record at index ${i} in backup.`,
          'INVALID_INPUT'
        );
      }
      const baseMeta = validateFileMetadataRecord(
        entry.metadata,
        `trashed file #${i + 1}`
      );
      const rawMeta = entry.metadata;
      const trashedMeta: TrashedVaultFile = {
        ...baseMeta,
        deletedAt:
          typeof rawMeta.deletedAt === 'string' && rawMeta.deletedAt
            ? rawMeta.deletedAt
            : new Date().toISOString(),
        originalFolderId:
          typeof rawMeta.originalFolderId === 'string'
            ? rawMeta.originalFolderId
            : baseMeta.folderId,
        originalFolderName:
          typeof rawMeta.originalFolderName === 'string' &&
          rawMeta.originalFolderName
            ? rawMeta.originalFolderName
            : 'Main Vault',
      };

      if (
        entry.contentBase64 !== null &&
        typeof entry.contentBase64 !== 'string'
      ) {
        throw new VaultStorageError(
          `Invalid Recycle Bin file encoding for "${trashedMeta.name}".`,
          'INVALID_INPUT'
        );
      }

      const blob =
        typeof entry.contentBase64 === 'string'
          ? base64ToBlob(entry.contentBase64, trashedMeta.mimeType)
          : null;
      if (blob) {
        fileBlobCount += 1;
        totalFileBytes += blob.size;
      }

      trashedFiles.push({
        metadata: {
          ...trashedMeta,
          sizeBytes: blob ? blob.size : trashedMeta.sizeBytes,
        },
        blob,
      });

      decodedCount += 1;
      await yieldToMainThread();
    }
  }

  // Settings (safely extracted; zero auth secrets touched)
  const settings: Partial<VaultBackupSettings> = {};
  if (version === 2 && isPlainRecord(parsed.settings)) {
    if (isValidVaultThemeId(parsed.settings.theme)) {
      settings.theme = parsed.settings.theme;
    } else if (
      parsed.settings.accentTheme === 'blue' ||
      parsed.settings.accentTheme === 'purple'
    ) {
      settings.accentTheme = parsed.settings.accentTheme;
      settings.theme = resolveVaultThemeId({
        accentTheme: parsed.settings.accentTheme,
      });
    }
    if (
      typeof parsed.settings.displayName === 'string' &&
      parsed.settings.displayName.trim()
    ) {
      settings.displayName = parsed.settings.displayName.trim().slice(0, 40);
    }
    if (
      VALID_AUTO_LOCK_MINUTES.has(
        parsed.settings.autoLockMinutes as AutoLockMinutes
      )
    ) {
      settings.autoLockMinutes = parsed.settings
        .autoLockMinutes as AutoLockMinutes;
    }
  } else if (
    parsed.accentTheme === 'blue' ||
    parsed.accentTheme === 'purple'
  ) {
    settings.accentTheme = parsed.accentTheme;
    settings.theme = resolveVaultThemeId({ accentTheme: parsed.accentTheme });
  }

  onProgress?.({
    operation: 'validate',
    stage: 'Backup verified and ready for confirmation',
    current: 1,
    total: 1,
    percent: 100,
  });

  return {
    formatVersion: version,
    encrypted: false,
    exportedAt:
      typeof parsed.exportedAt === 'string' && parsed.exportedAt
        ? parsed.exportedAt
        : 'Unknown timestamp',
    settings,
    folders,
    activeFiles,
    trashedFiles,
    noteCategories,
    notes,
    trashedNotes,
    credentials,
    trashedCredentials,
    warnings,
    summary: {
      folderCount: folders.length,
      fileCount: activeFiles.length,
      fileBlobCount,
      trashedFileCount: trashedFiles.length,
      noteCount: notes.length,
      trashedNoteCount: trashedNotes.length,
      noteCategoryCount: noteCategories.length,
      credentialCount: credentials.length,
      trashedCredentialCount: trashedCredentials.length,
      totalFileBytes,
    },
  };
}

export async function executeVaultBackupRestore(
  validated: ValidatedVaultBackup,
  options: {
    mode: 'merge' | 'replace';
    applySettings: boolean;
    onProgress?: (progress: BackupProgress) => void;
  }
): Promise<RestoreBackupResult> {
  const { mode, applySettings, onProgress } = options;

  onProgress?.({
    operation: 'restore',
    stage: 'Writing files and folders to IndexedDB...',
    current: 1,
    total: 4,
    percent: 20,
  });

  const filesResult = await applyFilesBackupToDb(mode, {
    folders: validated.folders,
    activeFiles: validated.activeFiles,
    trashedFiles: validated.trashedFiles,
  });

  onProgress?.({
    operation: 'restore',
    stage: 'Restoring Secure Notes and categories...',
    current: 2,
    total: 4,
    percent: 55,
  });

  const notesResult = await applyNotesBackupToDb(mode, {
    notes: validated.notes,
    trashedNotes: validated.trashedNotes,
    categories: validated.noteCategories,
  });

  onProgress?.({
    operation: 'restore',
    stage: 'Restoring Demo Password Manager entries...',
    current: 3,
    total: 4,
    percent: 80,
  });

  const credsResult = await applyCredentialsBackupToDb(mode, {
    credentials: validated.credentials,
    trashedCredentials: validated.trashedCredentials,
  });

  const appliedSettings: Partial<VaultBackupSettings> = {};
  if (applySettings) {
    onProgress?.({
      operation: 'restore',
      stage: 'Applying saved app preferences...',
      current: 4,
      total: 4,
      percent: 92,
    });

    if (
      validated.settings.theme ||
      validated.settings.accentTheme ||
      validated.settings.displayName
    ) {
      await saveVaultUiPreferences({
        theme: validated.settings.theme,
        accentTheme: validated.settings.accentTheme,
        displayName: validated.settings.displayName,
      });
      if (validated.settings.theme) {
        appliedSettings.theme = validated.settings.theme;
      }
      if (validated.settings.accentTheme) {
        appliedSettings.accentTheme = validated.settings.accentTheme;
      }
      if (validated.settings.displayName) {
        appliedSettings.displayName = validated.settings.displayName;
      }
    }

    if (validated.settings.autoLockMinutes !== undefined) {
      await updateAutoLockSetting(validated.settings.autoLockMinutes);
      appliedSettings.autoLockMinutes = validated.settings.autoLockMinutes;
    }
  }

  onProgress?.({
    operation: 'restore',
    stage: 'Backup restore complete',
    current: 4,
    total: 4,
    percent: 100,
  });

  return {
    folders: filesResult.folders,
    files: filesResult.files,
    trashedFiles: filesResult.trashedFiles,
    notes: notesResult.notes,
    trashedNotes: notesResult.trashedNotes,
    noteCategories: notesResult.categories,
    credentials: credsResult.credentials,
    trashedCredentials: credsResult.trashedCredentials,
    appliedSettings,
    summary: validated.summary,
  };
}

export function buildSafeBackupStructurePreview(input: {
  settings: VaultBackupSettings;
  folders: VaultFolder[];
  files: VaultFile[];
  trashedFiles: TrashedVaultFile[];
  noteCategories: NoteCategoryItem[];
  notes: SecureNote[];
  trashedNotes: TrashedSecureNote[];
  credentials: DemoCredential[];
  trashedCredentials: TrashedDemoCredential[];
}): string {
  return JSON.stringify(
    {
      app: 'DIGITAL VAULT',
      formatVersion: 2,
      encrypted: false,
      warning: UNENCRYPTED_WARNING,
      exportedAt: new Date().toISOString(),
      settings: input.settings,
      counts: {
        folders: input.folders.length,
        files: input.files.length,
        trashedFiles: input.trashedFiles.length,
        noteCategories: input.noteCategories.length,
        notes: input.notes.length,
        trashedNotes: input.trashedNotes.length,
        demoCredentials: input.credentials.length,
        trashedCredentials: input.trashedCredentials.length,
      },
      folders: input.folders,
      files: input.files.map((f) => ({
        metadata: f,
        contentBase64: '<binary Blob encoded in base64 during export>',
      })),
      noteCategories: input.noteCategories,
      notes: input.notes.map(({ id, title, category, tags, pinned, favorite, updatedAt }) => ({
        id,
        title,
        category,
        tags,
        pinned,
        favorite,
        updatedAt,
        content: '<included in exported file>',
      })),
      demoCredentials: input.credentials.map(({ id, service, website, username, category, updatedAt }) => ({
        id,
        service,
        website,
        username,
        category,
        updatedAt,
        samplePassword: '<demo string included in exported file>',
      })),
    },
    null,
    2
  );
}
