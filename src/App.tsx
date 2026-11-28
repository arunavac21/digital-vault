import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FileText, FolderInput, Loader2, Shield } from 'lucide-react';
import { ActivityLogView } from './components/ActivityLogView';
import { AppShell } from './components/AppShell';
import { BottomSheetModal } from './components/BottomSheetModal';
import { ChangePinModal } from './components/ChangePinModal';
import { DashboardView } from './components/DashboardView';
import { DemoCredentialEditorModal } from './components/DemoCredentialEditorModal';
import { FilePreviewModal } from './components/FilePreviewModal';
import { FileUploadModal } from './components/FileUploadModal';
import { FileVaultView } from './components/FileVaultView';
import {
  LockScreen,
  type UnlockSuccessPayload,
} from './components/LockScreen';
import { NoteEditorModal } from './components/NoteEditorModal';
import { PasswordManagerView } from './components/PasswordManagerView';
import { RestoreBackupModal } from './components/RestoreBackupModal';
import { SecureNotesView } from './components/SecureNotesView';
import {
  SettingsView,
  type BackupBannerState,
} from './components/SettingsView';
import { ToastBanner, type ToastMessage } from './components/ToastBanner';
import {
  DEFAULT_NOTE_CATEGORIES,
  formatBytes,
  SAMPLE_PROFILE,
} from './data/sampleVaultData';
import {
  applyVaultThemeToDocument,
  DEFAULT_VAULT_THEME,
  getVaultThemeDefinition,
  resolveVaultThemeId,
} from './data/vaultThemes';
import {
  clearVaultActivityHistory,
  type CreateActivityInput,
  initializeActivityDb,
  recordVaultActivity,
} from './services/vaultActivityDb';
import {
  buildSafeBackupStructurePreview,
  executeVaultBackupRestore,
  exportFullVaultBackup,
  parseAndValidateVaultBackup,
  type BackupProgress,
  type ValidatedVaultBackup,
} from './services/vaultBackup';
import {
  createDemoCredential,
  emptyDemoCredentialsRecycleBin,
  initializeCredentialsVaultDb,
  moveDemoCredentialToRecycleBin,
  permanentlyDeleteDemoCredentialsFromRecycleBin,
  restoreDemoCredentialFromRecycleBin,
  updateDemoCredential,
} from './services/vaultCredentialsDb';
import {
  createVaultFolder,
  deleteVaultFolder,
  emptyRecycleBin,
  getBrowserStorageEstimate,
  getFileBlob,
  getVaultUiPreferences,
  initializeFileVaultDb,
  moveFilesToRecycleBin,
  moveVaultFiles,
  permanentlyDeleteFromRecycleBin,
  renameVaultFile,
  renameVaultFolder,
  restoreFileFromRecycleBin,
  saveVaultUiPreferences,
} from './services/vaultFilesDb';
import {
  createNoteCategory,
  createVaultNote,
  deleteNoteCategory,
  emptyNotesRecycleBin,
  initializeNotesVaultDb,
  moveNoteToRecycleBin,
  permanentlyDeleteNotesFromRecycleBin,
  restoreNoteFromRecycleBin,
  updateVaultNote,
} from './services/vaultNotesDb';
import {
  BiometricAuthError,
  type BiometricSupportStatus,
  detectBiometricSupport,
  isBiometricUnlockReady,
  registerPlatformBiometricCredential,
} from './services/vaultBiometrics';
import {
  disableBiometricBinding,
  getSecurityMetadata,
  saveBiometricBinding,
  updateAutoLockSetting,
} from './services/vaultSecurityDb';
import type {
  ActivityItem,
  AutoLockMinutes,
  CredentialCategory,
  DemoCredential,
  NavSection,
  NoteCategoryItem,
  SecureNote,
  SecurityMetadata,
  StorageEstimateInfo,
  TrashedDemoCredential,
  TrashedSecureNote,
  TrashedVaultFile,
  VaultFile,
  VaultFolder,
  VaultProfile,
  VaultThemeId,
} from './types/vault';
import {
  addRecentSearchQuery,
  normalizeRecentSearches,
  removeRecentSearchQuery,
} from './utils/globalSearch';

export default function App() {
  // Phase 2 Security & Lock State (in-memory CryptoKey, never persisted raw)
  const [securityChecked, setSecurityChecked] = useState(false);
  const [securityLoadError, setSecurityLoadError] = useState<string | null>(
    null
  );
  const [securityMetadata, setSecurityMetadata] =
    useState<SecurityMetadata | null>(null);
  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);
  const [unlockMethod, setUnlockMethod] = useState<'pin' | 'biometric' | null>(
    null
  );
  const [lockReason, setLockReason] = useState<string | null>(null);
  const [changePinModalOpen, setChangePinModalOpen] = useState(false);
  const [biometricSupport, setBiometricSupport] =
    useState<BiometricSupportStatus>({
      checked: false,
      supported: false,
    });
  const [biometricBusy, setBiometricBusy] = useState(false);
  const [biometricStatus, setBiometricStatus] =
    useState<BackupBannerState | null>(null);

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [theme, setTheme] = useState<VaultThemeId>(DEFAULT_VAULT_THEME);
  const [profile, setProfile] = useState<VaultProfile>(SAMPLE_PROFILE);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [folders, setFolders] = useState<VaultFolder[]>([]);
  const [files, setFiles] = useState<VaultFile[]>([]);
  const [trashedFiles, setTrashedFiles] = useState<TrashedVaultFile[]>([]);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [showFileRecycleBin, setShowFileRecycleBin] = useState(false);
  const [showNotesRecycleBin, setShowNotesRecycleBin] = useState(false);
  const [showCredentialsRecycleBin, setShowCredentialsRecycleBin] =
    useState(false);
  const [storageEstimate, setStorageEstimate] = useState<StorageEstimateInfo>({
    usageBytes: null,
    quotaBytes: null,
  });
  const [filesLoaded, setFilesLoaded] = useState(false);
  const [notes, setNotes] = useState<SecureNote[]>([]);
  const [trashedNotes, setTrashedNotes] = useState<TrashedSecureNote[]>([]);
  const [noteCategories, setNoteCategories] = useState<NoteCategoryItem[]>(
    DEFAULT_NOTE_CATEGORIES
  );
  const [notesLoaded, setNotesLoaded] = useState(false);
  const [credentials, setCredentials] = useState<DemoCredential[]>([]);
  const [trashedCredentials, setTrashedCredentials] = useState<
    TrashedDemoCredential[]
  >([]);
  const [credentialsLoaded, setCredentialsLoaded] = useState(false);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [activityLoaded, setActivityLoaded] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // File & Folder Modal states
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadTargetFolderId, setUploadTargetFolderId] = useState<
    string | null
  >(null);

  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [newFolderParentId, setNewFolderParentId] = useState<string | null>(
    null
  );
  const [newFolderName, setNewFolderName] = useState('');

  const [renameFolderTarget, setRenameFolderTarget] =
    useState<VaultFolder | null>(null);
  const [renameFolderInput, setRenameFolderInput] = useState('');

  const [deleteFolderTarget, setDeleteFolderTarget] =
    useState<VaultFolder | null>(null);

  const [selectedFile, setSelectedFile] = useState<VaultFile | null>(null);

  const [renameFileTarget, setRenameFileTarget] = useState<VaultFile | null>(
    null
  );
  const [renameFileInput, setRenameFileInput] = useState('');

  const [moveFileIds, setMoveFileIds] = useState<string[] | null>(null);
  const [moveTargetFolderId, setMoveTargetFolderId] = useState<string | null>(
    null
  );

  // Notes, Credentials & Backup Modals
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<SecureNote | null>(null);

  const [credentialModalOpen, setCredentialModalOpen] = useState(false);
  const [editingCredential, setEditingCredential] =
    useState<DemoCredential | null>(null);
  const [prefillDemoPassword, setPrefillDemoPassword] = useState<
    string | undefined
  >(undefined);

  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [isExportingBackup, setIsExportingBackup] = useState(false);
  const [isValidatingBackup, setIsValidatingBackup] = useState(false);
  const [isRestoringBackup, setIsRestoringBackup] = useState(false);
  const [backupProgress, setBackupProgress] = useState<BackupProgress | null>(
    null
  );
  const [backupStatus, setBackupStatus] = useState<BackupBannerState | null>(
    null
  );
  const [pendingRestore, setPendingRestore] = useState<{
    filename: string;
    backup: ValidatedVaultBackup;
  } | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const lastActivityRef = useRef<number>(Date.now());
  const isUnlocked = Boolean(
    securityMetadata &&
      ((unlockMethod === 'pin' && vaultKey) ||
        (unlockMethod === 'biometric' && securityMetadata.biometric?.enabled))
  );

  const refreshStorageEstimate = useCallback(() => {
    void getBrowserStorageEstimate().then((est) => setStorageEstimate(est));
  }, []);

  // Detect genuine WebAuthn platform biometric capability once unlocked or when viewing Settings
  const shouldProbeBiometricsOnSettings = isUnlocked && activeSection === 'settings';
  useEffect(() => {
    if (!isUnlocked) return;
    let active = true;
    void detectBiometricSupport().then((status) => {
      if (!active) return;
      setBiometricSupport(status);
    });
    return () => {
      active = false;
    };
  }, [isUnlocked, shouldProbeBiometricsOnSettings]);

  // Load security metadata & saved UI theme from IndexedDB on launch/reload (always starts locked)
  useEffect(() => {
    let active = true;
    Promise.all([
      getSecurityMetadata(),
      getVaultUiPreferences().catch(() => null),
    ])
      .then(([meta, prefs]) => {
        if (!active) return;
        if (prefs) {
          const resolved = resolveVaultThemeId(prefs);
          setTheme(resolved);
          applyVaultThemeToDocument(resolved);
          if (prefs.displayName && prefs.displayName.trim()) {
            setProfile((prev) => ({
              ...prev,
              displayName: prefs.displayName!.trim(),
            }));
          }
        }
        setSecurityMetadata(meta);
        setSecurityChecked(true);
      })
      .catch((err) => {
        if (!active) return;
        setSecurityLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to access IndexedDB security storage.'
        );
        setSecurityChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Load persisted IndexedDB File Vault & UI preferences once unlocked
  useEffect(() => {
    if (!isUnlocked || filesLoaded) return;
    let active = true;
    Promise.all([initializeFileVaultDb(), getVaultUiPreferences()])
      .then(([{ folders: dbFolders, files: dbFiles, trashedFiles: dbTrashed }, prefs]) => {
        if (!active) return;
        setFolders(dbFolders);
        setFiles(dbFiles);
        setTrashedFiles(dbTrashed);
        setTheme(resolveVaultThemeId(prefs));
        if (prefs.displayName && prefs.displayName.trim()) {
          setProfile((prev) => ({
            ...prev,
            displayName: prefs.displayName!.trim(),
          }));
        }
        if (prefs.recentSearches) {
          setRecentSearches(normalizeRecentSearches(prefs.recentSearches));
        }
        setFilesLoaded(true);
        refreshStorageEstimate();
      })
      .catch((err) => {
        if (!active) return;
        setToast({
          id: String(Date.now()),
          text:
            err instanceof Error
              ? err.message
              : 'Could not load files from IndexedDB.',
          tone: 'neutral',
        });
      });

    return () => {
      active = false;
    };
  }, [isUnlocked, filesLoaded, refreshStorageEstimate]);

  // Load persisted IndexedDB Secure Notes once unlocked (never overwrites user data)
  useEffect(() => {
    if (!isUnlocked || notesLoaded) return;
    let active = true;
    initializeNotesVaultDb()
      .then(({ notes: dbNotes, trashedNotes: dbTrash, categories: dbCats }) => {
        if (!active) return;
        setNotes(dbNotes);
        setTrashedNotes(dbTrash);
        setNoteCategories(dbCats);
        setNotesLoaded(true);
      })
      .catch((err) => {
        if (!active) return;
        setToast({
          id: String(Date.now()),
          text:
            err instanceof Error
              ? err.message
              : 'Could not load notes from IndexedDB.',
          tone: 'neutral',
        });
      });

    return () => {
      active = false;
    };
  }, [isUnlocked, notesLoaded]);

  // Load persisted IndexedDB Demo Credentials once unlocked (never overwrites user data)
  useEffect(() => {
    if (!isUnlocked || credentialsLoaded) return;
    let active = true;
    initializeCredentialsVaultDb()
      .then(({ credentials: dbCreds, trashedCredentials: dbTrash }) => {
        if (!active) return;
        setCredentials(dbCreds);
        setTrashedCredentials(dbTrash);
        setCredentialsLoaded(true);
      })
      .catch((err) => {
        if (!active) return;
        setToast({
          id: String(Date.now()),
          text:
            err instanceof Error
              ? err.message
              : 'Could not load demo credentials from IndexedDB.',
          tone: 'neutral',
        });
      });

    return () => {
      active = false;
    };
  }, [isUnlocked, credentialsLoaded]);

  // Load persisted IndexedDB Activity Log once unlocked (no duplicate events on reload)
  useEffect(() => {
    if (!isUnlocked || activityLoaded) return;
    let active = true;
    initializeActivityDb()
      .then((dbActivities) => {
        if (!active) return;
        setActivity(dbActivities);
        setActivityLoaded(true);
      })
      .catch((err) => {
        if (!active) return;
        setToast({
          id: String(Date.now()),
          text:
            err instanceof Error
              ? err.message
              : 'Could not load activity log from IndexedDB.',
          tone: 'neutral',
        });
      });

    return () => {
      active = false;
    };
  }, [isUnlocked, activityLoaded]);

  useEffect(() => {
    applyVaultThemeToDocument(theme);
  }, [theme]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast(null);
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = useCallback(
    (text: string, tone: 'accent' | 'neutral' = 'accent') => {
      setToast({ id: String(Date.now()), text, tone });
    },
    []
  );

  const logActivity = useCallback(
    (input: CreateActivityInput) => {
      void recordVaultActivity(input)
        .then((updatedList) => {
          setActivity(updatedList);
        })
        .catch((err) => {
          showToast(
            err instanceof Error
              ? err.message
              : 'Unable to save activity entry to IndexedDB.',
            'neutral'
          );
        });
    },
    [showToast]
  );

  const handleClearActivityHistory = useCallback(async () => {
    try {
      await clearVaultActivityHistory();
      setActivity([]);
      showToast(
        'Cleared activity history (files, notes & demo entries kept)',
        'neutral'
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Unable to clear activity history.',
        'neutral'
      );
    }
  }, [showToast]);

  const handleLockVault = useCallback((reason?: string) => {
    setVaultKey(null);
    setUnlockMethod(null);
    setLockReason(reason || 'Vault locked. Enter your 6-digit PIN to unlock.');
    setUploadModalOpen(false);
    setFolderModalOpen(false);
    setRenameFolderTarget(null);
    setDeleteFolderTarget(null);
    setSelectedFile(null);
    setRenameFileTarget(null);
    setMoveFileIds(null);
    setNoteModalOpen(false);
    setEditingNote(null);
    setCredentialModalOpen(false);
    setEditingCredential(null);
    setPrefillDemoPassword(undefined);
    setBackupModalOpen(false);
    setPendingRestore(null);
    setRestoreError(null);
    setChangePinModalOpen(false);
  }, []);

  const handleUnlockSuccess = useCallback((payload: UnlockSuccessPayload) => {
    lastActivityRef.current = Date.now();
    setSecurityMetadata(payload.metadata);
    if (payload.method === 'pin') {
      setVaultKey(payload.vaultKey);
      setUnlockMethod('pin');
    } else {
      setVaultKey(null);
      setUnlockMethod('biometric');
    }
    setLockReason(null);
  }, []);

  // Inactivity Auto-Lock Enforcement
  useEffect(() => {
    if (!isUnlocked || !securityMetadata) return;
    const timeoutMinutes = securityMetadata.autoLockMinutes;
    if (timeoutMinutes <= 0) return;

    const timeoutMs = timeoutMinutes * 60 * 1000;
    lastActivityRef.current = Date.now();

    let lastRecorded = Date.now();
    const recordUserActivity = () => {
      const now = Date.now();
      if (now - lastRecorded > 1000) {
        lastRecorded = now;
        lastActivityRef.current = now;
      }
    };

    const checkInactivity = () => {
      if (Date.now() - lastActivityRef.current >= timeoutMs) {
        handleLockVault(
          `Locked automatically after ${timeoutMinutes} ${
            timeoutMinutes === 1 ? 'minute' : 'minutes'
          } of inactivity.`
        );
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkInactivity();
      }
    };

    window.addEventListener('pointerdown', recordUserActivity, {
      passive: true,
    });
    window.addEventListener('keydown', recordUserActivity);
    window.addEventListener('touchstart', recordUserActivity, {
      passive: true,
    });
    window.addEventListener('scroll', recordUserActivity, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);

    const intervalId = window.setInterval(checkInactivity, 5000);

    return () => {
      window.removeEventListener('pointerdown', recordUserActivity);
      window.removeEventListener('keydown', recordUserActivity);
      window.removeEventListener('touchstart', recordUserActivity);
      window.removeEventListener('scroll', recordUserActivity);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(intervalId);
    };
  }, [isUnlocked, securityMetadata, handleLockVault]);

  // Phase 3A File & Folder Handlers
  const openUploadModal = (folderId: string | null = currentFolderId) => {
    setUploadTargetFolderId(folderId);
    setUploadModalOpen(true);
  };

  const handleUploadComplete = (uploadedFiles: VaultFile[]) => {
    setFiles((prev) => [...uploadedFiles, ...prev]);
    refreshStorageEstimate();
    if (uploadedFiles.length === 1) {
      const f = uploadedFiles[0];
      logActivity({
        type: 'file_uploaded',
        category: 'files',
        action: 'Uploaded file',
        description: `Uploaded ${f.category} file to File Vault`,
        itemName: f.name,
        iconKey: 'upload',
        section: 'files',
      });
      showToast(`Saved "${f.name}" to File Vault`);
    } else {
      logActivity({
        type: 'file_uploaded',
        category: 'files',
        action: 'Uploaded files',
        description: `Uploaded ${uploadedFiles.length} files to File Vault`,
        itemName: `${uploadedFiles.length} files`,
        iconKey: 'upload',
        section: 'files',
      });
      showToast(`Saved ${uploadedFiles.length} files to File Vault`);
    }
    setShowFileRecycleBin(false);
    setActiveSection('files');
  };

  const openNewFolderModal = (parentId: string | null = currentFolderId) => {
    setNewFolderParentId(parentId);
    setNewFolderName('');
    setFolderModalOpen(true);
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newFolderName.trim();
    if (!cleaned) return;

    try {
      const created = await createVaultFolder(cleaned, newFolderParentId);
      setFolders((prev) => [created, ...prev]);
      logActivity({
        type: 'folder_created',
        category: 'files',
        action: 'Created folder',
        description: newFolderParentId
          ? 'Created subfolder inside File Vault'
          : 'Created folder in Main Vault',
        itemName: cleaned,
        iconKey: 'folder-plus',
        section: 'files',
      });
      setFolderModalOpen(false);
      setActiveSection('files');
      showToast(`Created folder "${cleaned}"`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to create folder.',
        'neutral'
      );
    }
  };

  const handleRenameFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameFolderTarget) return;
    const previousName = renameFolderTarget.name;
    const cleaned = renameFolderInput.trim();
    if (!cleaned) return;

    try {
      const updated = await renameVaultFolder(renameFolderTarget.id, cleaned);
      setFolders((prev) =>
        prev.map((f) => (f.id === updated.id ? updated : f))
      );
      logActivity({
        type: 'folder_renamed',
        category: 'files',
        action: 'Renamed folder',
        description: `Renamed folder from "${previousName}" to "${updated.name}"`,
        itemName: updated.name,
        iconKey: 'folder-edit',
        section: 'files',
      });
      setRenameFolderTarget(null);
      showToast(`Renamed folder to "${updated.name}"`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to rename folder.',
        'neutral'
      );
    }
  };

  const handleConfirmDeleteFolder = async (
    mode: 'move-to-root' | 'delete-contents'
  ) => {
    if (!deleteFolderTarget) return;
    const targetName = deleteFolderTarget.name;
    try {
      const result = await deleteVaultFolder(deleteFolderTarget.id, mode);
      const deletedFolderSet = new Set(result.deletedFolderIds);
      const trashedFileSet = new Set(result.trashedFiles.map((t) => t.id));
      const movedFileSet = new Set(result.movedFileIds);

      setFolders((prev) => prev.filter((f) => !deletedFolderSet.has(f.id)));
      setFiles((prev) =>
        prev
          .filter((file) => !trashedFileSet.has(file.id))
          .map((file) =>
            movedFileSet.has(file.id) ? { ...file, folderId: null } : file
          )
      );
      if (result.trashedFiles.length > 0) {
        setTrashedFiles((prev) => [...result.trashedFiles, ...prev]);
      }

      if (currentFolderId && deletedFolderSet.has(currentFolderId)) {
        setCurrentFolderId(null);
      }
      if (selectedFile && trashedFileSet.has(selectedFile.id)) {
        setSelectedFile(null);
      }

      refreshStorageEstimate();
      logActivity({
        type: 'folder_deleted',
        category: 'files',
        action: 'Deleted folder',
        description:
          result.trashedFiles.length > 0
            ? `Deleted folder and moved ${result.trashedFiles.length} file(s) to Recycle Bin`
            : 'Deleted folder from File Vault',
        itemName: targetName,
        iconKey: 'folder-trash',
        section: 'files',
      });
      setDeleteFolderTarget(null);
      if (result.trashedFiles.length > 0) {
        showToast(
          `Deleted folder "${targetName}" and moved ${result.trashedFiles.length} ${
            result.trashedFiles.length === 1 ? 'file' : 'files'
          } to Recycle Bin`,
          'neutral'
        );
      } else {
        showToast(`Deleted folder "${targetName}"`, 'neutral');
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to delete folder.',
        'neutral'
      );
    }
  };

  const handleDownloadFile = async (file: VaultFile) => {
    try {
      const blob = await getFileBlob(file.id);
      if (!blob) {
        showToast('File content not found in IndexedDB.', 'neutral');
        return;
      }
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = file.name;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`Downloading "${file.name}"`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to download file.',
        'neutral'
      );
    }
  };

  const handleRenameFileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameFileTarget) return;
    const previousName = renameFileTarget.name;
    const cleaned = renameFileInput.trim();
    if (!cleaned) return;

    try {
      const updated = await renameVaultFile(renameFileTarget.id, cleaned);
      setFiles((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      if (selectedFile?.id === updated.id) {
        setSelectedFile(updated);
      }
      logActivity({
        type: 'file_renamed',
        category: 'files',
        action: 'Renamed file',
        description: `Renamed file from "${previousName}" to "${updated.name}"`,
        itemName: updated.name,
        iconKey: 'file-edit',
        section: 'files',
      });
      setRenameFileTarget(null);
      showToast(`Renamed file to "${updated.name}"`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to rename file.',
        'neutral'
      );
    }
  };

  const moveFilesToFolder = async (
    ids: string[],
    targetFolderId: string | null
  ): Promise<boolean> => {
    if (ids.length === 0) return false;
    try {
      const updatedList = await moveVaultFiles(ids, targetFolderId);
      const updatedMap = new Map(updatedList.map((u) => [u.id, u]));
      setFiles((prev) => prev.map((f) => updatedMap.get(f.id) ?? f));
      if (selectedFile && updatedMap.has(selectedFile.id)) {
        setSelectedFile(updatedMap.get(selectedFile.id) || null);
      }
      const destName =
        folders.find((f) => f.id === targetFolderId)?.name || 'Main Vault';
      const movedLabel =
        ids.length === 1
          ? updatedMap.get(ids[0])?.name || destName
          : `${ids.length} files`;
      logActivity({
        type: 'file_moved',
        category: 'files',
        action: ids.length === 1 ? 'Moved file' : 'Moved files',
        description: `Moved ${ids.length} ${
          ids.length === 1 ? 'file' : 'files'
        } to ${destName}`,
        itemName: movedLabel,
        iconKey: 'file-move',
        section: 'files',
      });
      showToast(
        `Moved ${ids.length} ${ids.length === 1 ? 'file' : 'files'} to ${destName}`
      );
      return true;
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to move files.',
        'neutral'
      );
      return false;
    }
  };

  const handleMoveFilesSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveFileIds || moveFileIds.length === 0) return;
    const ok = await moveFilesToFolder(moveFileIds, moveTargetFolderId);
    if (ok) {
      setMoveFileIds(null);
    }
  };

  const handleDeleteFiles = async (fileIds: string[]) => {
    if (fileIds.length === 0) return;

    try {
      const trashedList = await moveFilesToRecycleBin(fileIds);
      if (trashedList.length === 0) return;

      const trashedSet = new Set(trashedList.map((item) => item.id));
      setFiles((prev) => prev.filter((f) => !trashedSet.has(f.id)));
      setTrashedFiles((prev) => [...trashedList, ...prev]);

      if (selectedFile && trashedSet.has(selectedFile.id)) {
        setSelectedFile(null);
      }
      refreshStorageEstimate();
      const label =
        trashedList.length === 1
          ? trashedList[0].name
          : `${trashedList.length} files`;
      logActivity({
        type: 'file_deleted',
        category: 'files',
        action: trashedList.length === 1 ? 'Deleted file' : 'Deleted files',
        description: `Moved ${label} to Recycle Bin`,
        itemName: label,
        iconKey: 'trash',
        section: 'files',
      });
      showToast(`Moved ${label} to Recycle Bin`, 'neutral');
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Unable to move file(s) to Recycle Bin.',
        'neutral'
      );
    }
  };

  const handleRestoreTrashedFile = async (fileId: string) => {
    try {
      const result = await restoreFileFromRecycleBin(fileId);
      setTrashedFiles((prev) => prev.filter((item) => item.id !== fileId));
      setFiles((prev) => [result.restoredFile, ...prev]);

      const destination = result.restoredToRootBecauseFolderMissing
        ? 'Main Vault (original folder missing)'
        : folders.find((f) => f.id === result.restoredFile.folderId)?.name ||
          'Main Vault';

      logActivity({
        type: 'file_restored',
        category: 'files',
        action: 'Restored file',
        description: `Restored file from Recycle Bin to ${destination}`,
        itemName: result.restoredFile.name,
        iconKey: 'restore',
        section: 'files',
      });

      if (
        result.restoredToRootBecauseFolderMissing &&
        result.renamedDueToDuplicate
      ) {
        showToast(
          `Restored as "${result.restoredFile.name}" in Main Vault (original folder removed; renamed to avoid duplicate)`
        );
      } else if (result.restoredToRootBecauseFolderMissing) {
        showToast(
          `Restored "${result.restoredFile.name}" to Main Vault because its original folder was removed`
        );
      } else if (result.renamedDueToDuplicate) {
        showToast(
          `Restored as "${result.restoredFile.name}" in ${destination} to avoid duplicate filename`
        );
      } else {
        showToast(
          `Restored "${result.restoredFile.name}" to ${destination}`
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to restore file.',
        'neutral'
      );
    }
  };

  const handlePermanentlyDeleteTrashedFile = async (fileId: string) => {
    const target = trashedFiles.find((item) => item.id === fileId);
    try {
      await permanentlyDeleteFromRecycleBin([fileId]);
      setTrashedFiles((prev) => prev.filter((item) => item.id !== fileId));
      refreshStorageEstimate();
      if (target) {
        logActivity({
          type: 'file_permanently_deleted',
          category: 'files',
          action: 'Permanently deleted file',
          description: 'Erased file permanently from Recycle Bin',
          itemName: target.name,
          iconKey: 'delete-forever',
          section: 'files',
        });
        showToast(`Permanently deleted "${target.name}"`, 'neutral');
      }
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Unable to permanently delete file.',
        'neutral'
      );
    }
  };

  const handleEmptyRecycleBin = async () => {
    const fileCount = trashedFiles.length;
    const noteCount = trashedNotes.length;
    const credCount = trashedCredentials.length;
    if (fileCount + noteCount + credCount === 0) return;

    try {
      await Promise.all([
        emptyRecycleBin(),
        emptyNotesRecycleBin(),
        emptyDemoCredentialsRecycleBin(),
      ]);
      setTrashedFiles([]);
      setTrashedNotes([]);
      setTrashedCredentials([]);
      refreshStorageEstimate();
      const parts: string[] = [];
      if (fileCount > 0) {
        parts.push(`${fileCount} ${fileCount === 1 ? 'file' : 'files'}`);
        logActivity({
          type: 'file_permanently_deleted',
          category: 'files',
          action: 'Permanently deleted files',
          description: `Emptied ${fileCount} ${
            fileCount === 1 ? 'file' : 'files'
          } from Recycle Bin`,
          itemName: `${fileCount} ${fileCount === 1 ? 'file' : 'files'}`,
          iconKey: 'delete-forever',
          section: 'files',
        });
      }
      if (noteCount > 0) {
        parts.push(`${noteCount} ${noteCount === 1 ? 'note' : 'notes'}`);
        logActivity({
          type: 'note_permanently_deleted',
          category: 'notes',
          action: 'Permanently deleted notes',
          description: `Emptied ${noteCount} ${
            noteCount === 1 ? 'note' : 'notes'
          } from Recycle Bin`,
          itemName: `${noteCount} ${noteCount === 1 ? 'note' : 'notes'}`,
          iconKey: 'delete-forever',
          section: 'notes',
        });
      }
      if (credCount > 0) {
        parts.push(
          `${credCount} ${credCount === 1 ? 'demo entry' : 'demo entries'}`
        );
        logActivity({
          type: 'credential_permanently_deleted',
          category: 'credentials',
          action: 'Permanently deleted demo entries',
          description: `Emptied ${credCount} fictional demo ${
            credCount === 1 ? 'entry' : 'entries'
          } from Recycle Bin`,
          itemName: `${credCount} ${
            credCount === 1 ? 'demo entry' : 'demo entries'
          }`,
          iconKey: 'delete-forever',
          section: 'passwords',
        });
      }
      const summary = parts.join(', ');
      showToast(`Emptied Recycle Bin (${summary} permanently deleted)`, 'neutral');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to empty Recycle Bin.',
        'neutral'
      );
    }
  };

  const noteSessionActivityLoggedRef = useRef(false);

  // Secure Notes IndexedDB Handlers
  const openNewNoteModal = () => {
    noteSessionActivityLoggedRef.current = false;
    setEditingNote(null);
    setNoteModalOpen(true);
  };

  const openEditNoteModal = (note: SecureNote) => {
    noteSessionActivityLoggedRef.current = false;
    setEditingNote(note);
    setNoteModalOpen(true);
  };

  const handleAutoSaveNote = async (payload: {
    noteId?: string;
    title: string;
    category: string;
    tags: string[];
    content: string;
    pinned: boolean;
    favorite: boolean;
  }): Promise<SecureNote> => {
    if (payload.noteId) {
      const updated = await updateVaultNote(payload.noteId, {
        title: payload.title,
        category: payload.category,
        tags: payload.tags,
        content: payload.content,
        pinned: payload.pinned,
        favorite: payload.favorite,
      });
      setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
      setEditingNote((prev) => (prev?.id === updated.id ? updated : prev));
      if (!noteSessionActivityLoggedRef.current) {
        noteSessionActivityLoggedRef.current = true;
        logActivity({
          type: 'note_edited',
          category: 'notes',
          action: 'Edited note',
          description: `Updated note in ${updated.category}`,
          itemName: updated.title,
          iconKey: 'note-edit',
          section: 'notes',
        });
      }
      return updated;
    }

    const created = await createVaultNote({
      title: payload.title,
      category: payload.category,
      tags: payload.tags,
      content: payload.content,
      pinned: payload.pinned,
      favorite: payload.favorite,
    });
    setNotes((prev) => [created, ...prev]);
    setEditingNote(created);
    setShowNotesRecycleBin(false);
    if (!noteSessionActivityLoggedRef.current) {
      noteSessionActivityLoggedRef.current = true;
      logActivity({
        type: 'note_created',
        category: 'notes',
        action: 'Created note',
        description: `Saved note in ${created.category}`,
        itemName: created.title,
        iconKey: 'note-add',
        section: 'notes',
      });
    }
    return created;
  };

  const handleSaveNote = async (payload: {
    noteId?: string;
    title: string;
    category: string;
    tags: string[];
    content: string;
    pinned: boolean;
    favorite: boolean;
  }) => {
    if (payload.noteId) {
      const updated = await updateVaultNote(payload.noteId, {
        title: payload.title,
        category: payload.category,
        tags: payload.tags,
        content: payload.content,
        pinned: payload.pinned,
        favorite: payload.favorite,
      });
      setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
      if (!noteSessionActivityLoggedRef.current) {
        noteSessionActivityLoggedRef.current = true;
        logActivity({
          type: 'note_edited',
          category: 'notes',
          action: 'Edited note',
          description: `Updated note in ${updated.category}`,
          itemName: updated.title,
          iconKey: 'note-edit',
          section: 'notes',
        });
      }
      showToast(`Updated "${updated.title}"`);
    } else {
      const created = await createVaultNote({
        title: payload.title,
        category: payload.category,
        tags: payload.tags,
        content: payload.content,
        pinned: payload.pinned,
        favorite: payload.favorite,
      });
      setNotes((prev) => [created, ...prev]);
      if (!noteSessionActivityLoggedRef.current) {
        noteSessionActivityLoggedRef.current = true;
        logActivity({
          type: 'note_created',
          category: 'notes',
          action: 'Created note',
          description: `Saved note in ${created.category}`,
          itemName: created.title,
          iconKey: 'note-add',
          section: 'notes',
        });
      }
      setShowNotesRecycleBin(false);
      setActiveSection('notes');
      showToast(`Saved note "${created.title}"`);
    }
    setNoteModalOpen(false);
    setEditingNote(null);
  };

  const handleTogglePinNote = async (noteId: string) => {
    const target = notes.find((n) => n.id === noteId);
    if (!target) return;
    try {
      const updated = await updateVaultNote(
        noteId,
        { pinned: !target.pinned },
        { touchUpdatedAt: false }
      );
      setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
      logActivity({
        type: updated.pinned ? 'note_pinned' : 'note_unpinned',
        category: 'notes',
        action: updated.pinned ? 'Pinned note' : 'Unpinned note',
        description: updated.pinned
          ? 'Pinned note to top of Secure Notes'
          : 'Unpinned note',
        itemName: updated.title,
        iconKey: updated.pinned ? 'pin' : 'unpin',
        section: 'notes',
      });
      showToast(
        updated.pinned
          ? `Pinned "${updated.title}"`
          : `Unpinned "${updated.title}"`,
        'neutral'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to update pin state.',
        'neutral'
      );
    }
  };

  const handleToggleFavoriteNote = async (noteId: string) => {
    const target = notes.find((n) => n.id === noteId);
    if (!target) return;
    try {
      const updated = await updateVaultNote(
        noteId,
        { favorite: !target.favorite },
        { touchUpdatedAt: false }
      );
      setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
      showToast(
        updated.favorite
          ? `Marked "${updated.title}" as favourite`
          : `Removed "${updated.title}" from favourites`,
        'neutral'
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Unable to update favourite state.',
        'neutral'
      );
    }
  };

  const handleMoveNoteToRecycleBin = async (noteId: string) => {
    try {
      const trashed = await moveNoteToRecycleBin(noteId);
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      setTrashedNotes((prev) => [trashed, ...prev]);
      if (editingNote?.id === noteId) {
        setNoteModalOpen(false);
        setEditingNote(null);
      }
      logActivity({
        type: 'note_deleted',
        category: 'notes',
        action: 'Deleted note',
        description: 'Moved note to Recycle Bin',
        itemName: trashed.title,
        iconKey: 'trash',
        section: 'notes',
      });
      showToast(`Moved "${trashed.title}" to Recycle Bin`, 'neutral');
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Unable to move note to Recycle Bin.',
        'neutral'
      );
    }
  };

  const handleRestoreTrashedNote = async (noteId: string) => {
    try {
      const { restoredNote, createdCategory } =
        await restoreNoteFromRecycleBin(noteId);
      setTrashedNotes((prev) => prev.filter((n) => n.id !== noteId));
      setNotes((prev) => [restoredNote, ...prev]);
      if (createdCategory) {
        setNoteCategories((prev) => [...prev, createdCategory]);
      }
      logActivity({
        type: 'note_restored',
        category: 'notes',
        action: 'Restored note',
        description: `Restored note from Recycle Bin to ${restoredNote.category}`,
        itemName: restoredNote.title,
        iconKey: 'restore',
        section: 'notes',
      });
      showToast(`Restored "${restoredNote.title}" to Secure Notes`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to restore note.',
        'neutral'
      );
    }
  };

  const handlePermanentlyDeleteTrashedNote = async (noteId: string) => {
    const target = trashedNotes.find((n) => n.id === noteId);
    try {
      await permanentlyDeleteNotesFromRecycleBin([noteId]);
      setTrashedNotes((prev) => prev.filter((n) => n.id !== noteId));
      if (target) {
        logActivity({
          type: 'note_permanently_deleted',
          category: 'notes',
          action: 'Permanently deleted note',
          description: 'Erased note permanently from Recycle Bin',
          itemName: target.title,
          iconKey: 'delete-forever',
          section: 'notes',
        });
        showToast(`Permanently deleted "${target.title}"`, 'neutral');
      }
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Unable to permanently delete note.',
        'neutral'
      );
    }
  };

  const handleCreateNoteCategory = async (
    name: string
  ): Promise<NoteCategoryItem | null> => {
    try {
      const created = await createNoteCategory(name);
      setNoteCategories((prev) => [...prev, created]);
      showToast(`Created category "${created.name}"`);
      return created;
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to create category.',
        'neutral'
      );
      return null;
    }
  };

  const handleDeleteNoteCategory = async (category: NoteCategoryItem) => {
    try {
      const result = await deleteNoteCategory(category.id);
      const reassignedSet = new Set(result.reassignedNoteIds);
      setNoteCategories((prev) => prev.filter((c) => c.id !== category.id));
      if (reassignedSet.size > 0) {
        setNotes((prev) =>
          prev.map((n) =>
            reassignedSet.has(n.id) ? { ...n, category: 'Personal' } : n
          )
        );
      }
      showToast(
        reassignedSet.size > 0
          ? `Removed "${result.deletedCategoryName}" and moved ${reassignedSet.size} ${
              reassignedSet.size === 1 ? 'note' : 'notes'
            } to Personal`
          : `Removed category "${result.deletedCategoryName}"`,
        'neutral'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to remove category.',
        'neutral'
      );
    }
  };

  // Phase 3C Demo Credentials IndexedDB Handlers
  const openAddCredentialModal = (prefillDemoPwd?: string) => {
    setEditingCredential(null);
    setPrefillDemoPassword(prefillDemoPwd);
    setCredentialModalOpen(true);
  };

  const openEditCredentialModal = (entry: DemoCredential) => {
    setEditingCredential(entry);
    setPrefillDemoPassword(undefined);
    setCredentialModalOpen(true);
  };

  const handleSaveDemoCredential = async (payload: {
    credentialId?: string;
    service: string;
    website: string;
    username: string;
    samplePassword: string;
    category: CredentialCategory;
    description: string;
  }) => {
    if (payload.credentialId) {
      const updated = await updateDemoCredential(payload.credentialId, {
        service: payload.service,
        website: payload.website,
        username: payload.username,
        samplePassword: payload.samplePassword,
        category: payload.category,
        description: payload.description,
      });
      setCredentials((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
      logActivity({
        type: 'credential_edited',
        category: 'credentials',
        action: 'Edited demo entry',
        description: `Updated fictional demo entry in ${updated.category}`,
        itemName: updated.service,
        iconKey: 'key-edit',
        section: 'passwords',
      });
      showToast(`Updated demo entry "${updated.service}"`);
    } else {
      const created = await createDemoCredential({
        service: payload.service,
        website: payload.website,
        username: payload.username,
        samplePassword: payload.samplePassword,
        category: payload.category,
        description: payload.description,
      });
      setCredentials((prev) => [created, ...prev]);
      logActivity({
        type: 'credential_created',
        category: 'credentials',
        action: 'Created demo entry',
        description: `Added fictional demo entry in ${created.category}`,
        itemName: created.service,
        iconKey: 'key-add',
        section: 'passwords',
      });
      setShowCredentialsRecycleBin(false);
      setActiveSection('passwords');
      showToast(`Saved demo entry "${created.service}"`);
    }
    setCredentialModalOpen(false);
    setEditingCredential(null);
    setPrefillDemoPassword(undefined);
  };

  const handleMoveDemoCredentialToRecycleBin = async (credentialId: string) => {
    try {
      const trashed = await moveDemoCredentialToRecycleBin(credentialId);
      setCredentials((prev) => prev.filter((c) => c.id !== credentialId));
      setTrashedCredentials((prev) => [trashed, ...prev]);
      if (editingCredential?.id === credentialId) {
        setCredentialModalOpen(false);
        setEditingCredential(null);
        setPrefillDemoPassword(undefined);
      }
      logActivity({
        type: 'credential_deleted',
        category: 'credentials',
        action: 'Deleted demo entry',
        description: 'Moved fictional demo entry to Recycle Bin',
        itemName: trashed.service,
        iconKey: 'trash',
        section: 'passwords',
      });
      showToast(`Moved "${trashed.service}" to Recycle Bin`, 'neutral');
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Unable to move demo entry to Recycle Bin.',
        'neutral'
      );
    }
  };

  const handleRestoreTrashedCredential = async (credentialId: string) => {
    try {
      const restored = await restoreDemoCredentialFromRecycleBin(credentialId);
      setTrashedCredentials((prev) =>
        prev.filter((item) => item.id !== credentialId)
      );
      setCredentials((prev) => [restored, ...prev]);
      logActivity({
        type: 'credential_restored',
        category: 'credentials',
        action: 'Restored demo entry',
        description: `Restored fictional demo entry to ${restored.category}`,
        itemName: restored.service,
        iconKey: 'restore',
        section: 'passwords',
      });
      showToast(`Restored "${restored.service}" to Password Manager`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to restore demo entry.',
        'neutral'
      );
    }
  };

  const handlePermanentlyDeleteTrashedCredential = async (
    credentialId: string
  ) => {
    const target = trashedCredentials.find((item) => item.id === credentialId);
    try {
      await permanentlyDeleteDemoCredentialsFromRecycleBin([credentialId]);
      setTrashedCredentials((prev) =>
        prev.filter((item) => item.id !== credentialId)
      );
      if (target) {
        logActivity({
          type: 'credential_permanently_deleted',
          category: 'credentials',
          action: 'Permanently deleted demo entry',
          description: 'Erased fictional demo entry permanently from Recycle Bin',
          itemName: target.service,
          iconKey: 'delete-forever',
          section: 'passwords',
        });
        showToast(`Permanently deleted "${target.service}"`, 'neutral');
      }
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Unable to permanently delete demo entry.',
        'neutral'
      );
    }
  };

  // Settings handlers
  const handleUpdateProfileName = (name: string) => {
    setProfile((prev) => ({ ...prev, displayName: name }));
    void saveVaultUiPreferences({ displayName: name });
    showToast('Updated preview display name');
  };

  const handleRecordRecentSearch = useCallback((query: string) => {
    setRecentSearches((prev) => {
      const next = addRecentSearchQuery(prev, query);
      void saveVaultUiPreferences({ recentSearches: next });
      return next;
    });
  }, []);

  const handleRemoveRecentSearch = useCallback((query: string) => {
    setRecentSearches((prev) => {
      const next = removeRecentSearchQuery(prev, query);
      void saveVaultUiPreferences({ recentSearches: next });
      return next;
    });
  }, []);

  const handleClearRecentSearches = useCallback(() => {
    setRecentSearches([]);
    void saveVaultUiPreferences({ recentSearches: [] });
    showToast('Cleared recent searches', 'neutral');
  }, [showToast]);

  const handleChangeTheme = (nextTheme: VaultThemeId) => {
    if (nextTheme === theme) return;
    setTheme(nextTheme);
    void saveVaultUiPreferences({ theme: nextTheme });
    const def = getVaultThemeDefinition(nextTheme);
    logActivity({
      type: 'theme_changed',
      category: 'system',
      action: 'Changed theme',
      description: `Switched application theme to ${def.name}`,
      itemName: def.name,
      iconKey: 'palette',
      section: 'settings',
    });
    showToast(`Theme switched to ${def.name}`);
  };

  const handleChangeAutoLock = async (minutes: AutoLockMinutes) => {
    try {
      const updated = await updateAutoLockSetting(minutes);
      if (updated) {
        setSecurityMetadata(updated);
        lastActivityRef.current = Date.now();
        showToast(
          minutes === 0
            ? 'Auto-lock set to manual & reload only'
            : `Auto-lock updated to ${minutes} ${
                minutes === 1 ? 'minute' : 'minutes'
              }`
        );
      }
    } catch {
      showToast('Could not save auto-lock setting to IndexedDB', 'neutral');
    }
  };

  const handlePinChanged = (
    updatedMeta: SecurityMetadata,
    newKey: CryptoKey
  ) => {
    setSecurityMetadata(updatedMeta);
    setVaultKey(newKey);
    setUnlockMethod('pin');
    lastActivityRef.current = Date.now();
    setChangePinModalOpen(false);
    logActivity({
      type: 'pin_changed',
      category: 'security',
      action: 'Changed vault PIN',
      description: 'Updated 6-digit PIN and re-wrapped AES-GCM key',
      itemName: '6-Digit Vault PIN',
      iconKey: 'shield',
      section: 'settings',
    });
    showToast('Vault PIN updated successfully');
  };

  const handleEnableBiometricUnlock = async () => {
    if (biometricBusy || !securityMetadata) return;
    setBiometricBusy(true);
    setBiometricStatus(null);

    try {
      const support = await detectBiometricSupport();
      setBiometricSupport(support);
      if (!support.supported) {
        const reason =
          support.reason ||
          'Biometric authentication is unsupported on this browser or device.';
        setBiometricStatus({
          tone: 'error',
          message: 'Biometric unlock unsupported',
          detail: reason,
        });
        return;
      }

      const binding = await registerPlatformBiometricCredential();
      const updated = await saveBiometricBinding(binding);
      if (updated) {
        setSecurityMetadata(updated);
      }

      setBiometricStatus({
        tone: 'success',
        message: 'Biometric unlock enabled',
        detail:
          'Verified with your device platform authenticator. Your 6-digit PIN remains available as primary fallback.',
      });
      logActivity({
        type: 'biometric_enabled',
        category: 'security',
        action: 'Enabled biometric unlock',
        description:
          'Verified WebAuthn platform authenticator for optional lock screen unlock',
        itemName: 'Device Biometrics',
        iconKey: 'fingerprint',
        section: 'settings',
      });
      showToast('Biometric unlock enabled');
    } catch (err) {
      const message =
        err instanceof BiometricAuthError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to verify device biometrics.';
      setBiometricStatus({
        tone: 'error',
        message: 'Biometric setup did not complete',
        detail: message,
      });
      showToast(message, 'neutral');
    } finally {
      setBiometricBusy(false);
    }
  };

  const handleDisableBiometricUnlock = async () => {
    if (biometricBusy || !securityMetadata) return;
    setBiometricBusy(true);
    setBiometricStatus(null);

    try {
      const updated = await disableBiometricBinding();
      if (updated) {
        setSecurityMetadata(updated);
      }
      setBiometricStatus({
        tone: 'success',
        message: 'Biometric unlock disabled',
        detail: 'Your 6-digit PIN is required to unlock DIGITAL VAULT.',
      });
      logActivity({
        type: 'biometric_disabled',
        category: 'security',
        action: 'Disabled biometric unlock',
        description: 'Removed optional WebAuthn biometric unlock binding',
        itemName: 'Device Biometrics',
        iconKey: 'fingerprint',
        section: 'settings',
      });
      showToast('Biometric unlock disabled', 'neutral');
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not update biometric setting in IndexedDB.';
      setBiometricStatus({
        tone: 'error',
        message: 'Failed to disable biometric unlock',
        detail: message,
      });
      showToast(message, 'neutral');
    } finally {
      setBiometricBusy(false);
    }
  };

  const handleResetSampleData = () => {
    setProfile(SAMPLE_PROFILE);
    void saveVaultUiPreferences({ displayName: SAMPLE_PROFILE.displayName });
    showToast(
      'Reset profile preview (kept IndexedDB files, notes, demo entries & activity log)',
      'neutral'
    );
  };

  const backupJsonPreview = buildSafeBackupStructurePreview({
    settings: {
      theme,
      accentTheme: 'blue',
      displayName: profile.displayName,
      autoLockMinutes: securityMetadata?.autoLockMinutes ?? 5,
    },
    folders,
    files,
    trashedFiles,
    noteCategories,
    notes,
    trashedNotes,
    credentials,
    trashedCredentials,
  });

  const handleExportBackup = async () => {
    if (isExportingBackup || isValidatingBackup || isRestoringBackup) return;
    setIsExportingBackup(true);
    setBackupStatus(null);
    setBackupProgress({
      operation: 'export',
      stage: 'Preparing local vault backup...',
      current: 0,
      total: 1,
      percent: 2,
    });

    try {
      const result = await exportFullVaultBackup({
        settings: {
          theme,
          accentTheme: 'blue',
          displayName: profile.displayName,
          autoLockMinutes: securityMetadata?.autoLockMinutes ?? 5,
        },
        onProgress: setBackupProgress,
      });

      const url = URL.createObjectURL(result.blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = result.filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);

      const { summary } = result;
      const detail = `${summary.folderCount} folders, ${summary.fileCount} files (${formatBytes(summary.totalFileBytes)}), ${summary.noteCount} notes, ${summary.credentialCount} demo entries · Unencrypted JSON`;

      setBackupStatus({
        tone: 'success',
        message: `Backup exported: ${result.filename}`,
        detail: `${detail}. Store this file safely.`,
      });

      logActivity({
        type: 'backup_exported',
        category: 'system',
        action: 'Exported backup',
        description: `Downloaded full unencrypted backup (${summary.folderCount} folders, ${summary.fileCount} files, ${summary.noteCount} notes, ${summary.credentialCount} demo entries)`,
        itemName: result.filename,
        iconKey: 'backup-export',
        section: 'settings',
      });
      showToast(`Exported backup "${result.filename}"`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to export backup archive.';
      setBackupStatus({
        tone: 'error',
        message: 'Backup export failed',
        detail: message,
      });
      showToast(message, 'neutral');
    } finally {
      setIsExportingBackup(false);
      setBackupProgress(null);
    }
  };

  const handleSelectBackupFile = async (file: File) => {
    if (isExportingBackup || isValidatingBackup || isRestoringBackup) return;
    setIsValidatingBackup(true);
    setBackupStatus(null);
    setRestoreError(null);
    setBackupProgress({
      operation: 'validate',
      stage: `Reading "${file.name}"...`,
      current: 0,
      total: 1,
      percent: 5,
    });

    try {
      const text = await file.text();
      const validated = await parseAndValidateVaultBackup(
        text,
        setBackupProgress
      );
      setPendingRestore({ filename: file.name, backup: validated });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Selected file is not a valid DIGITAL VAULT backup.';
      setBackupStatus({
        tone: 'error',
        message: `Could not open "${file.name}"`,
        detail: `${message} Existing vault data was not modified.`,
      });
      showToast(message, 'neutral');
    } finally {
      setIsValidatingBackup(false);
      setBackupProgress(null);
    }
  };

  const handleConfirmRestoreBackup = async (
    mode: 'merge' | 'replace',
    applySettings: boolean
  ) => {
    if (!pendingRestore || isRestoringBackup) return;
    setIsRestoringBackup(true);
    setRestoreError(null);
    setBackupProgress({
      operation: 'restore',
      stage: 'Applying validated backup to IndexedDB...',
      current: 0,
      total: 4,
      percent: 5,
    });

    const targetFilename = pendingRestore.filename;
    try {
      const result = await executeVaultBackupRestore(pendingRestore.backup, {
        mode,
        applySettings,
        onProgress: setBackupProgress,
      });

      setFolders(result.folders);
      setFiles(result.files);
      setTrashedFiles(result.trashedFiles);
      setNotes(result.notes);
      setTrashedNotes(result.trashedNotes);
      setNoteCategories(result.noteCategories);
      setCredentials(result.credentials);
      setTrashedCredentials(result.trashedCredentials);

      if (
        mode === 'replace' ||
        (currentFolderId &&
          !result.folders.some((folder) => folder.id === currentFolderId))
      ) {
        setCurrentFolderId(null);
      }
      if (
        selectedFile &&
        !result.files.some((f) => f.id === selectedFile.id)
      ) {
        setSelectedFile(null);
      }

      if (applySettings) {
        if (result.appliedSettings.theme || result.appliedSettings.accentTheme) {
          setTheme(
            resolveVaultThemeId({
              theme: result.appliedSettings.theme,
              accentTheme: result.appliedSettings.accentTheme,
            })
          );
        }
        if (result.appliedSettings.displayName) {
          setProfile((prev) => ({
            ...prev,
            displayName: result.appliedSettings.displayName!,
          }));
        }
        if (result.appliedSettings.autoLockMinutes !== undefined) {
          setSecurityMetadata((prev) =>
            prev
              ? {
                  ...prev,
                  autoLockMinutes: result.appliedSettings.autoLockMinutes!,
                  updatedAt: new Date().toISOString(),
                }
              : prev
          );
          lastActivityRef.current = Date.now();
        }
      }

      refreshStorageEstimate();

      const { summary } = result;
      const modeVerb = mode === 'replace' ? 'Replaced vault using' : 'Merged';
      const detail = `${modeVerb} ${targetFilename} (${summary.folderCount} folders, ${summary.fileCount} files, ${summary.noteCount} notes, ${summary.credentialCount} demo entries)`;

      setBackupStatus({
        tone: 'success',
        message:
          mode === 'replace'
            ? 'Vault replaced and restored from backup'
            : 'Backup merged into vault',
        detail,
      });

      logActivity({
        type: 'backup_restored',
        category: 'system',
        action:
          mode === 'replace' ? 'Replaced vault from backup' : 'Restored backup',
        description: detail,
        itemName: targetFilename,
        iconKey: 'backup-restore',
        section: 'settings',
      });

      setPendingRestore(null);
      showToast(
        mode === 'replace'
          ? 'Vault data replaced from backup'
          : 'Backup restored into vault'
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to restore backup into IndexedDB.';
      setRestoreError(message);
      setBackupStatus({
        tone: 'error',
        message: 'Backup restore failed',
        detail: message,
      });
      showToast(message, 'neutral');
    } finally {
      setIsRestoringBackup(false);
      setBackupProgress(null);
    }
  };

  // Loading state while checking IndexedDB security metadata
  if (!securityChecked) {
    return (
      <div className="min-h-screen vault-app-bg vault-grid-backdrop flex flex-col items-center justify-center p-6 gap-4">
        <div className="w-12 h-12 rounded-2xl vault-bg-accent-soft border vault-border-accent-soft flex items-center justify-center">
          <Shield className="w-6 h-6 vault-text-accent" />
        </div>
        <div className="flex items-center gap-2 text-sm vault-text-secondary">
          <Loader2 className="w-4 h-4 vault-text-accent animate-spin" />
          <span>Checking local vault lock state...</span>
        </div>
      </div>
    );
  }

  // IndexedDB unavailable error state
  if (securityLoadError) {
    return (
      <div className="min-h-screen vault-app-bg vault-grid-backdrop flex items-center justify-center p-6">
        <div className="max-w-md w-full vault-glass rounded-3xl p-6 space-y-3 text-center">
          <Shield className="w-8 h-8 text-rose-500 dark:text-rose-400 mx-auto" />
          <h1 className="font-display text-xl font-bold vault-text-primary">
            Local Security Storage Unavailable
          </h1>
          <p className="text-sm vault-text-secondary leading-relaxed">
            {securityLoadError}
          </p>
          <p className="text-xs vault-text-muted">
            DIGITAL VAULT requires IndexedDB and the Web Crypto API in a
            standard browser context.
          </p>
        </div>
      </div>
    );
  }

  // First-Time Setup or Dedicated Unlock Screen
  if (!isUnlocked) {
    return (
      <LockScreen
        mode={securityMetadata ? 'unlock' : 'setup'}
        securityMetadata={securityMetadata}
        lockReason={lockReason}
        onUnlockSuccess={handleUnlockSuccess}
      />
    );
  }

  const deleteFolderStats = (() => {
    if (!deleteFolderTarget) {
      return { subCount: 0, fileCount: 0 };
    }
    const subtreeIds = new Set<string>([deleteFolderTarget.id]);
    const queue = [deleteFolderTarget.id];
    while (queue.length > 0) {
      const currentId = queue.shift()!;
      for (const candidate of folders) {
        if (candidate.parentId === currentId && !subtreeIds.has(candidate.id)) {
          subtreeIds.add(candidate.id);
          queue.push(candidate.id);
        }
      }
    }
    return {
      subCount: subtreeIds.size - 1,
      fileCount: files.filter(
        (f) => f.folderId !== null && subtreeIds.has(f.folderId)
      ).length,
    };
  })();
  const deleteFolderSubCount = deleteFolderStats.subCount;
  const deleteFolderFileCount = deleteFolderStats.fileCount;

  const biometricConfigured = Boolean(
    securityMetadata?.biometric?.enabled &&
      securityMetadata.biometric.credentialIdB64
  );
  const biometricReady = isBiometricUnlockReady({
    binding: securityMetadata?.biometric,
    support: biometricSupport,
  });

  return (
    <>
      <AppShell
        activeSection={activeSection}
        onNavigate={setActiveSection}
        onQuickUpload={() => openUploadModal(currentFolderId)}
        onQuickNewNote={openNewNoteModal}
        onLockVault={() =>
          handleLockVault('Vault locked manually. Enter your PIN to continue.')
        }
        profile={profile}
        files={files}
        folders={folders}
        notes={notes}
        credentials={credentials}
        recentSearches={recentSearches}
        onRecordRecentSearch={handleRecordRecentSearch}
        onRemoveRecentSearch={handleRemoveRecentSearch}
        onClearRecentSearches={handleClearRecentSearches}
        onSelectFile={(file) => setSelectedFile(file)}
        onSelectNote={openEditNoteModal}
        onSelectCredential={openEditCredentialModal}
        biometricReady={biometricReady}
        biometricConfigured={biometricConfigured}
      >
        {activeSection === 'dashboard' && (
          <DashboardView
            profile={profile}
            files={files}
            folders={folders}
            notes={notes}
            credentials={credentials}
            activity={activity}
            onNavigate={setActiveSection}
            onOpenUpload={() => openUploadModal(null)}
            onOpenNewFolder={() => openNewFolderModal(null)}
            onOpenNewNote={openNewNoteModal}
            onSelectFile={(file) => setSelectedFile(file)}
            onSelectNote={openEditNoteModal}
            onSelectCredential={openEditCredentialModal}
          />
        )}

        {activeSection === 'files' && (
          <FileVaultView
            files={files}
            trashedFiles={trashedFiles}
            trashedNotes={trashedNotes}
            trashedCredentials={trashedCredentials}
            folders={folders}
            currentFolderId={currentFolderId}
            showRecycleBin={showFileRecycleBin}
            storageEstimate={storageEstimate}
            onChangeCurrentFolder={setCurrentFolderId}
            onToggleRecycleBin={setShowFileRecycleBin}
            onOpenUpload={(folderId) => openUploadModal(folderId)}
            onOpenNewFolder={(parentId) => openNewFolderModal(parentId)}
            onRequestRenameFolder={(folder) => {
              setRenameFolderTarget(folder);
              setRenameFolderInput(folder.name);
            }}
            onRequestDeleteFolder={(folder) => setDeleteFolderTarget(folder)}
            onSelectFile={(file) => setSelectedFile(file)}
            onDownloadFile={(file) => void handleDownloadFile(file)}
            onRequestRenameFile={(file) => {
              setRenameFileTarget(file);
              setRenameFileInput(file.name);
            }}
            onRequestMoveFiles={(ids) => {
              setMoveFileIds(ids);
              setMoveTargetFolderId(currentFolderId);
            }}
            onMoveFilesToFolder={(ids, targetFolderId) =>
              void moveFilesToFolder(ids, targetFolderId)
            }
            onDeleteFiles={(ids) => void handleDeleteFiles(ids)}
            onRestoreTrashedFile={handleRestoreTrashedFile}
            onPermanentlyDeleteTrashedFile={handlePermanentlyDeleteTrashedFile}
            onRestoreTrashedNote={handleRestoreTrashedNote}
            onPermanentlyDeleteTrashedNote={handlePermanentlyDeleteTrashedNote}
            onRestoreTrashedCredential={handleRestoreTrashedCredential}
            onPermanentlyDeleteTrashedCredential={
              handlePermanentlyDeleteTrashedCredential
            }
            onEmptyRecycleBin={handleEmptyRecycleBin}
          />
        )}

        {activeSection === 'notes' && (
          <SecureNotesView
            notes={notes}
            trashedNotes={trashedNotes}
            trashedFiles={trashedFiles}
            trashedCredentials={trashedCredentials}
            folders={folders}
            categories={noteCategories}
            showRecycleBin={showNotesRecycleBin}
            onToggleRecycleBin={setShowNotesRecycleBin}
            onOpenNewNote={openNewNoteModal}
            onSelectNote={openEditNoteModal}
            onTogglePin={(id) => void handleTogglePinNote(id)}
            onToggleFavorite={(id) => void handleToggleFavoriteNote(id)}
            onDeleteNote={(id) => void handleMoveNoteToRecycleBin(id)}
            onCreateCategory={handleCreateNoteCategory}
            onDeleteCategory={handleDeleteNoteCategory}
            onRestoreTrashedFile={handleRestoreTrashedFile}
            onPermanentlyDeleteTrashedFile={handlePermanentlyDeleteTrashedFile}
            onRestoreTrashedNote={handleRestoreTrashedNote}
            onPermanentlyDeleteTrashedNote={handlePermanentlyDeleteTrashedNote}
            onRestoreTrashedCredential={handleRestoreTrashedCredential}
            onPermanentlyDeleteTrashedCredential={
              handlePermanentlyDeleteTrashedCredential
            }
            onEmptyRecycleBin={handleEmptyRecycleBin}
          />
        )}

        {activeSection === 'passwords' && (
          <PasswordManagerView
            credentials={credentials}
            trashedCredentials={trashedCredentials}
            trashedFiles={trashedFiles}
            trashedNotes={trashedNotes}
            folders={folders}
            showRecycleBin={showCredentialsRecycleBin}
            onToggleRecycleBin={setShowCredentialsRecycleBin}
            onOpenAddCredential={openAddCredentialModal}
            onEditCredential={openEditCredentialModal}
            onDeleteCredential={(id) =>
              void handleMoveDemoCredentialToRecycleBin(id)
            }
            onCopySuccess={(label) => showToast(label)}
            onRestoreTrashedFile={handleRestoreTrashedFile}
            onPermanentlyDeleteTrashedFile={handlePermanentlyDeleteTrashedFile}
            onRestoreTrashedNote={handleRestoreTrashedNote}
            onPermanentlyDeleteTrashedNote={handlePermanentlyDeleteTrashedNote}
            onRestoreTrashedCredential={handleRestoreTrashedCredential}
            onPermanentlyDeleteTrashedCredential={
              handlePermanentlyDeleteTrashedCredential
            }
            onEmptyRecycleBin={handleEmptyRecycleBin}
          />
        )}

        {activeSection === 'activity' && (
          <ActivityLogView
            activities={activity}
            onClearHistory={handleClearActivityHistory}
            onNavigate={setActiveSection}
          />
        )}

        {activeSection === 'settings' && securityMetadata && (
          <SettingsView
            profile={profile}
            theme={theme}
            autoLockMinutes={securityMetadata.autoLockMinutes}
            biometricBinding={securityMetadata.biometric}
            biometricSupport={biometricSupport}
            biometricBusy={biometricBusy}
            biometricStatus={biometricStatus}
            activityCount={activity.length}
            files={files}
            trashedFiles={trashedFiles}
            storageEstimate={storageEstimate}
            isExportingBackup={isExportingBackup}
            isValidatingBackup={isValidatingBackup}
            backupProgress={backupProgress}
            backupStatus={backupStatus}
            onChangeTheme={handleChangeTheme}
            onChangeAutoLock={(minutes) => void handleChangeAutoLock(minutes)}
            onEnableBiometricUnlock={handleEnableBiometricUnlock}
            onDisableBiometricUnlock={handleDisableBiometricUnlock}
            onDismissBiometricStatus={() => setBiometricStatus(null)}
            onOpenChangePin={() => setChangePinModalOpen(true)}
            onLockVaultNow={() =>
              handleLockVault(
                'Vault locked manually. Enter your PIN to continue.'
              )
            }
            onUpdateProfileName={handleUpdateProfileName}
            onOpenBackupPreview={() => setBackupModalOpen(true)}
            onExportBackup={handleExportBackup}
            onSelectBackupFile={handleSelectBackupFile}
            onDismissBackupStatus={() => setBackupStatus(null)}
            onOpenActivityLog={() => setActiveSection('activity')}
            onOpenRecycleBin={() => {
              setShowFileRecycleBin(true);
              setActiveSection('files');
            }}
            onResetSampleData={handleResetSampleData}
          />
        )}
      </AppShell>

      {/* Change PIN Modal */}
      {securityMetadata && (
        <ChangePinModal
          open={changePinModalOpen}
          securityMetadata={securityMetadata}
          onClose={() => setChangePinModalOpen(false)}
          onPinChanged={handlePinChanged}
        />
      )}

      {/* Phase 3A File Upload Modal */}
      <FileUploadModal
        open={uploadModalOpen}
        initialFolderId={uploadTargetFolderId}
        folders={folders}
        onClose={() => setUploadModalOpen(false)}
        onUploadComplete={handleUploadComplete}
      />

      {/* Phase 3A File Preview Modal */}
      <FilePreviewModal
        file={selectedFile}
        folders={folders}
        onClose={() => setSelectedFile(null)}
        onDownload={(file) => void handleDownloadFile(file)}
        onRequestRename={(file) => {
          setRenameFileTarget(file);
          setRenameFileInput(file.name);
        }}
        onRequestMove={(file) => {
          setMoveFileIds([file.id]);
          setMoveTargetFolderId(file.folderId);
        }}
        onDelete={(file) => void handleDeleteFiles([file.id])}
      />

      {/* New Folder Modal */}
      <BottomSheetModal
        open={folderModalOpen}
        onClose={() => setFolderModalOpen(false)}
        title="New Folder"
        subtitle={
          newFolderParentId
            ? `Inside "${folders.find((f) => f.id === newFolderParentId)?.name || 'Folder'}"`
            : 'Inside Main Vault'
        }
      >
        <form onSubmit={handleCreateFolder} className="space-y-4">
          <div>
            <label
              htmlFor="new-folder-name"
              className="block text-xs vault-text-muted mb-1.5"
            >
              Folder Name
            </label>
            <input
              id="new-folder-name"
              type="text"
              required
              maxLength={48}
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="e.g., Medical Records"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border vault-input text-sm"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setFolderModalOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium vault-text-secondary vault-hover-row transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-xl vault-btn-primary text-sm font-semibold hover:brightness-110 transition-all"
            >
              Create Folder
            </button>
          </div>
        </form>
      </BottomSheetModal>

      {/* Rename Folder Modal */}
      <BottomSheetModal
        open={Boolean(renameFolderTarget)}
        onClose={() => setRenameFolderTarget(null)}
        title="Rename Folder"
        subtitle={renameFolderTarget?.name}
      >
        <form onSubmit={handleRenameFolderSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="rename-folder-input"
              className="block text-xs vault-text-muted mb-1.5"
            >
              New Folder Name
            </label>
            <input
              id="rename-folder-input"
              type="text"
              required
              maxLength={48}
              value={renameFolderInput}
              onChange={(e) => setRenameFolderInput(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border vault-input text-sm"
            />
          </div>
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setRenameFolderTarget(null)}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium vault-text-secondary vault-hover-row"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-xl vault-btn-primary text-sm font-semibold hover:brightness-110"
            >
              Save Name
            </button>
          </div>
        </form>
      </BottomSheetModal>

      {/* Delete Folder Confirmation Modal */}
      <BottomSheetModal
        open={Boolean(deleteFolderTarget)}
        onClose={() => setDeleteFolderTarget(null)}
        title={`Delete "${deleteFolderTarget?.name || 'Folder'}"?`}
        subtitle={
          deleteFolderFileCount > 0 || deleteFolderSubCount > 0
            ? `Contains ${deleteFolderFileCount} files and ${deleteFolderSubCount} subfolders`
            : 'This folder is empty'
        }
      >
        <div className="space-y-4">
          <p className="text-sm vault-text-secondary leading-relaxed">
            {deleteFolderFileCount > 0 || deleteFolderSubCount > 0
              ? 'Choose whether to keep files by moving them to Main Vault, or delete the folder and move its files to the Recycle Bin.'
              : 'Remove this empty folder from IndexedDB?'}
          </p>

          <div className="flex flex-col gap-2.5">
            {deleteFolderFileCount > 0 || deleteFolderSubCount > 0 ? (
              <>
                <button
                  type="button"
                  onClick={() => void handleConfirmDeleteFolder('move-to-root')}
                  className="min-h-[44px] w-full px-4 py-2.5 rounded-xl vault-bg-accent-soft border vault-border-accent-soft text-sm font-medium vault-text-accent hover:brightness-110 transition-all"
                >
                  Move Files to Main Vault & Delete Folder
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleConfirmDeleteFolder('delete-contents')
                  }
                  className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-sm font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-500/25 transition-colors"
                >
                  Delete Folder & Move Files to Recycle Bin
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void handleConfirmDeleteFolder('move-to-root')}
                className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-sm font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-500/25 transition-colors"
              >
                Delete Folder
              </button>
            )}
            <button
              type="button"
              onClick={() => setDeleteFolderTarget(null)}
              className="min-h-[44px] w-full px-4 py-2 rounded-xl text-sm font-medium vault-text-secondary vault-hover-row transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      </BottomSheetModal>

      {/* Rename File Modal */}
      <BottomSheetModal
        open={Boolean(renameFileTarget)}
        onClose={() => setRenameFileTarget(null)}
        title="Rename File"
        subtitle={renameFileTarget?.name}
      >
        <form onSubmit={handleRenameFileSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="rename-file-input"
              className="block text-xs vault-text-muted mb-1.5"
            >
              File Name
            </label>
            <input
              id="rename-file-input"
              type="text"
              required
              maxLength={120}
              value={renameFileInput}
              onChange={(e) => setRenameFileInput(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border vault-input text-sm"
            />
          </div>
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setRenameFileTarget(null)}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium vault-text-secondary vault-hover-row"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-xl vault-btn-primary text-sm font-semibold hover:brightness-110"
            >
              Save Name
            </button>
          </div>
        </form>
      </BottomSheetModal>

      {/* Move File(s) Modal */}
      <BottomSheetModal
        open={Boolean(moveFileIds && moveFileIds.length > 0)}
        onClose={() => setMoveFileIds(null)}
        title={`Move ${moveFileIds?.length || 0} ${
          moveFileIds?.length === 1 ? 'File' : 'Files'
        }`}
        subtitle="Select destination folder"
      >
        <form onSubmit={handleMoveFilesSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="move-destination-select"
              className="block text-xs vault-text-muted mb-1.5"
            >
              Destination Folder
            </label>
            <select
              id="move-destination-select"
              value={moveTargetFolderId ?? ''}
              onChange={(e) => setMoveTargetFolderId(e.target.value || null)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border vault-select text-sm"
            >
              <option value="">Main Vault (Root)</option>
              {folders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setMoveFileIds(null)}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium vault-text-secondary vault-hover-row"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-xl vault-btn-primary text-sm font-semibold hover:brightness-110 flex items-center gap-1.5"
            >
              <FolderInput className="w-4 h-4" />
              <span>Move Here</span>
            </button>
          </div>
        </form>
      </BottomSheetModal>

      {/* Create / Edit Note Modal */}
      <NoteEditorModal
        open={noteModalOpen}
        note={editingNote}
        categories={noteCategories}
        onClose={() => {
          setNoteModalOpen(false);
          setEditingNote(null);
        }}
        onSave={handleSaveNote}
        onAutoSave={handleAutoSaveNote}
        onCreateCategory={handleCreateNoteCategory}
        onMoveToRecycleBin={(target) => handleMoveNoteToRecycleBin(target.id)}
      />

      {/* Add / Edit Demo Credential Modal */}
      <DemoCredentialEditorModal
        open={credentialModalOpen}
        entry={editingCredential}
        initialDemoPassword={prefillDemoPassword}
        onClose={() => {
          setCredentialModalOpen(false);
          setEditingCredential(null);
          setPrefillDemoPassword(undefined);
        }}
        onSave={handleSaveDemoCredential}
        onMoveToRecycleBin={(target) =>
          handleMoveDemoCredentialToRecycleBin(target.id)
        }
      />

      {/* Backup Restore Confirmation Modal */}
      <RestoreBackupModal
        open={Boolean(pendingRestore)}
        filename={pendingRestore?.filename || ''}
        backup={pendingRestore?.backup || null}
        isRestoring={isRestoringBackup}
        progress={backupProgress}
        errorMessage={restoreError}
        onClose={() => {
          setPendingRestore(null);
          setRestoreError(null);
        }}
        onConfirmRestore={handleConfirmRestoreBackup}
      />

      {/* Backup JSON Structure Preview Modal */}
      <BottomSheetModal
        open={backupModalOpen}
        onClose={() => setBackupModalOpen(false)}
        title="Vault Backup Structure Preview"
        subtitle="Unencrypted v2 JSON layout (excludes PIN secrets & keys; full export includes file Blobs)"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-xs vault-text-muted">
            <FileText className="w-4 h-4 vault-text-accent shrink-0" />
            <span>
              Actual download encodes every file Blob as base64 and includes
              full note & demo entry payloads while excluding PIN secrets.
            </span>
          </div>
          <pre className="rounded-xl border vault-code-surface p-3.5 text-xs font-mono overflow-x-auto max-h-72">
            {backupJsonPreview}
          </pre>
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={isExportingBackup}
              onClick={() => {
                void handleExportBackup();
                setBackupModalOpen(false);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl vault-btn-primary text-sm font-semibold hover:brightness-110 disabled:opacity-50 transition-all"
            >
              Export Full Backup
            </button>
            <button
              type="button"
              onClick={() => setBackupModalOpen(false)}
              className="min-h-[44px] px-5 py-2 rounded-xl border vault-surface-btn text-sm font-medium transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </BottomSheetModal>

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </>
  );
}
