export type NavSection =
  | 'dashboard'
  | 'files'
  | 'notes'
  | 'passwords'
  | 'activity'
  | 'settings';

export type FileCategory = 'Documents' | 'Images' | 'PDFs' | 'Others';

export type FileSortOption =
  | 'newest'
  | 'oldest'
  | 'name-asc'
  | 'name-desc'
  | 'size-desc'
  | 'size-asc';

export type NoteCategory = string;

export type NoteSortOption =
  | 'pinned-newest'
  | 'newest'
  | 'oldest'
  | 'title-asc'
  | 'title-desc';

export type CredentialCategory = 'Banking' | 'Work' | 'Social' | 'Developer';

export type AccentTheme = 'blue' | 'purple';

export type VaultThemeId =
  | 'cyberpunk-dark'
  | 'midnight-blue'
  | 'emerald-dark'
  | 'light'
  | 'amoled-black';

export interface VaultThemeDefinition {
  id: VaultThemeId;
  name: string;
  description: string;
  isDark: boolean;
  metaThemeColor: string;
  preview: {
    canvas: string;
    sidebar: string;
    card: string;
    border: string;
    text: string;
    muted: string;
    accent: string;
    secondary: string;
  };
}

export interface VaultFolder {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface VaultFile {
  id: string;
  name: string;
  category: FileCategory;
  folderId: string | null;
  sizeBytes: number;
  mimeType: string;
  createdAt: string;
  updatedAt: string;
  extension: string;
  previewImage?: string;
  description?: string;
  isSample?: boolean;
}

export interface TrashedVaultFile extends VaultFile {
  deletedAt: string;
  originalFolderId: string | null;
  originalFolderName: string;
}

export interface RestoreFileResult {
  restoredFile: VaultFile;
  restoredToRootBecauseFolderMissing: boolean;
  renamedDueToDuplicate: boolean;
}

export interface StorageEstimateInfo {
  usageBytes: number | null;
  quotaBytes: number | null;
}

export interface NoteCategoryItem {
  id: string;
  name: string;
  isDefault?: boolean;
  createdAt: string;
}

export interface SecureNote {
  id: string;
  title: string;
  category: string;
  tags: string[];
  content: string;
  createdAt: string;
  updatedAt: string;
  pinned: boolean;
  favorite: boolean;
  isSample?: boolean;
}

export interface TrashedSecureNote extends SecureNote {
  deletedAt: string;
}

export type CredentialSortOption =
  | 'newest'
  | 'oldest'
  | 'alpha-asc'
  | 'alpha-desc';

export interface DemoCredential {
  id: string;
  service: string;
  website: string;
  username: string;
  samplePassword: string;
  category: CredentialCategory;
  description?: string;
  createdAt: string;
  updatedAt: string;
  isSample?: boolean;
}

export interface TrashedDemoCredential extends DemoCredential {
  deletedAt: string;
}

export type ActivityEventType =
  | 'file_uploaded'
  | 'folder_created'
  | 'folder_renamed'
  | 'folder_deleted'
  | 'file_renamed'
  | 'file_moved'
  | 'file_deleted'
  | 'file_restored'
  | 'file_permanently_deleted'
  | 'note_created'
  | 'note_edited'
  | 'note_pinned'
  | 'note_unpinned'
  | 'note_deleted'
  | 'note_restored'
  | 'note_permanently_deleted'
  | 'credential_created'
  | 'credential_edited'
  | 'credential_deleted'
  | 'credential_restored'
  | 'credential_permanently_deleted'
  | 'theme_changed'
  | 'backup_exported'
  | 'backup_restored'
  | 'pin_changed'
  | 'biometric_enabled'
  | 'biometric_disabled';

export type ActivityCategory =
  | 'files'
  | 'notes'
  | 'credentials'
  | 'security'
  | 'system';

export type ActivityDateGroup = 'Today' | 'Yesterday' | 'Earlier';

export type ActivityIconKey =
  | 'upload'
  | 'folder-plus'
  | 'folder-edit'
  | 'folder-trash'
  | 'file-edit'
  | 'file-move'
  | 'trash'
  | 'restore'
  | 'delete-forever'
  | 'note-add'
  | 'note-edit'
  | 'pin'
  | 'unpin'
  | 'key-add'
  | 'key-edit'
  | 'palette'
  | 'backup-export'
  | 'backup-restore'
  | 'shield'
  | 'fingerprint';

export interface ActivityItem {
  id: string;
  type: ActivityEventType;
  category: ActivityCategory;
  action: string;
  description: string;
  itemName?: string;
  iconKey: ActivityIconKey;
  section: NavSection;
  createdAt: string;
}

export interface VaultProfile {
  displayName: string;
  handle: string;
  vaultLabel: string;
  avatarUrl: string;
}

export type AutoLockMinutes = 1 | 5 | 15 | 30 | 0;

export interface BiometricCredentialBinding {
  enabled: boolean;
  credentialIdB64: string;
  rpId: string;
  publicKeySpkiB64?: string;
  publicKeyAlg?: number;
  transports?: string[];
  enabledAt: string;
}

export interface SecurityMetadata {
  id: 'primary_lock';
  version: 1;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  saltB64: string;
  ivB64: string;
  encryptedKeyBlobB64: string;
  autoLockMinutes: AutoLockMinutes;
  biometric?: BiometricCredentialBinding;
  createdAt: string;
  updatedAt: string;
}

