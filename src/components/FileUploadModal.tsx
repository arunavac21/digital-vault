import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  File as FileIcon,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatBytes } from '../data/sampleVaultData';
import {
  extractExtension,
  inferFileCategory,
  uploadFilesToVault,
  type UploadProgressSnapshot,
} from '../services/vaultFilesDb';
import type { VaultFile, VaultFolder } from '../types/vault';
import { BottomSheetModal } from './BottomSheetModal';

interface FileUploadModalProps {
  open: boolean;
  initialFolderId: string | null;
  folders: VaultFolder[];
  onClose: () => void;
  onUploadComplete: (uploadedFiles: VaultFile[]) => void;
}

export const FileUploadModal: React.FC<FileUploadModalProps> = ({
  open,
  initialFolderId,
  folders,
  onClose,
  onUploadComplete,
}) => {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [targetFolderId, setTargetFolderId] = useState<string | null>(
    initialFolderId
  );
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState<UploadProgressSnapshot | null>(null);
  const [uploadErrors, setUploadErrors] = useState<
    { name: string; reason: string }[]
  >([]);

  useEffect(() => {
    if (open) {
      setSelectedFiles([]);
      setTargetFolderId(initialFolderId);
      setIsDragging(false);
      setIsUploading(false);
      setProgress(null);
      setUploadErrors([]);
    }
  }, [open, initialFolderId]);

  const appendFiles = (incoming: FileList | null) => {
    if (!incoming || incoming.length === 0) return;
    setUploadErrors([]);
    const list = Array.from(incoming);
    setSelectedFiles((prev) => {
      const existingKeys = new Set(
        prev.map((f) => `${f.name}-${f.size}-${f.lastModified}`)
      );
      const unique = list.filter(
        (f) => !existingKeys.has(`${f.name}-${f.size}-${f.lastModified}`)
      );
      return [...prev, ...unique];
    });
  };

  const removeSelectedAt = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleStartUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedFiles.length === 0 || isUploading) return;

    setIsUploading(true);
    setUploadErrors([]);
    try {
      const result = await uploadFilesToVault(
        selectedFiles,
        targetFolderId,
        (snapshot) => setProgress(snapshot)
      );

      if (result.uploaded.length > 0) {
        onUploadComplete(result.uploaded);
      }

      if (result.failed.length > 0) {
        setUploadErrors(result.failed);
        const failedNames = new Set(result.failed.map((f) => f.name));
        setSelectedFiles((prev) => prev.filter((f) => failedNames.has(f.name)));
      } else {
        onClose();
      }
    } catch (err) {
      setUploadErrors([
        {
          name: 'Upload Error',
          reason:
            err instanceof Error
              ? err.message
              : 'Failed to store selected files in IndexedDB.',
        },
      ]);
    } finally {
      setIsUploading(false);
    }
  };

  const totalSelectedBytes = selectedFiles.reduce((acc, f) => acc + f.size, 0);

  return (
    <BottomSheetModal
      open={open}
      onClose={() => {
        if (!isUploading) onClose();
      }}
      title="Upload Files to Vault"
      subtitle="Stored locally in IndexedDB on this device — never uploaded to any server"
    >
      <form onSubmit={handleStartUpload} className="space-y-4">
        {/* Picker / Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!isUploading) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (!isUploading) appendFiles(e.dataTransfer.files);
          }}
          className={`rounded-2xl border border-dashed p-5 text-center space-y-2.5 transition-colors ${
            isDragging
              ? 'border-[var(--vault-accent)] vault-bg-accent-soft'
              : 'vault-border-strong vault-surface-subtle'
          }`}
        >
          <div className="w-10 h-10 rounded-xl vault-bg-accent-soft border vault-border-accent-soft flex items-center justify-center mx-auto">
            <Upload className="w-5 h-5 vault-text-accent" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium vault-text-primary">
              Select files from your device
            </p>
            <p className="text-xs vault-text-muted">
              Supports PDF, images, text documents, and other local files
            </p>
          </div>
          <label className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl border vault-surface-btn text-xs sm:text-sm font-medium cursor-pointer transition-colors">
            <span>Choose Files</span>
            <input
              type="file"
              multiple
              disabled={isUploading}
              onChange={(e) => {
                appendFiles(e.target.files);
                e.target.value = '';
              }}
              className="sr-only"
            />
          </label>
        </div>

        {/* Destination Folder */}
        <div>
          <label
            htmlFor="upload-destination-folder"
            className="block text-xs vault-text-muted mb-1.5"
          >
            Destination Folder
          </label>
          <select
            id="upload-destination-folder"
            disabled={isUploading}
            value={targetFolderId ?? ''}
            onChange={(e) => setTargetFolderId(e.target.value || null)}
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

        {/* Selected Files Queue */}
        {selectedFiles.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs vault-text-muted">
              <span className="tabular-nums">
                {selectedFiles.length}{' '}
                {selectedFiles.length === 1 ? 'file' : 'files'} selected
              </span>
              <span className="font-mono tabular-nums">
                {formatBytes(totalSelectedBytes)}
              </span>
            </div>

            <div className="max-h-44 overflow-y-auto rounded-xl border vault-border-default vault-divide vault-surface-subtle">
              {selectedFiles.map((file, idx) => (
                <div
                  key={`${file.name}-${file.size}-${file.lastModified}`}
                  className="px-3 py-2.5 flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileIcon className="w-4 h-4 vault-text-accent shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-medium vault-text-primary truncate">
                        {file.name}
                      </p>
                      <p className="text-[11px] vault-text-muted tabular-nums">
                        {extractExtension(file.name)} ·{' '}
                        {inferFileCategory(file.name, file.type)} ·{' '}
                        {formatBytes(file.size)}
                      </p>
                    </div>
                  </div>

                  {!isUploading && (
                    <button
                      type="button"
                      onClick={() => removeSelectedAt(idx)}
                      aria-label={`Remove ${file.name} from queue`}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg vault-text-muted hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Progress Indicator */}
        {isUploading && progress && (
          <div className="rounded-xl vault-surface-subtle border p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="vault-text-secondary truncate flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 vault-text-accent animate-spin shrink-0" />
                <span className="truncate">
                  Saving {progress.currentIndex} of {progress.totalFiles}:{' '}
                  {progress.currentFileName}
                </span>
              </span>
              <span className="font-mono vault-text-accent tabular-nums shrink-0">
                {progress.percent}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                style={{ width: `${progress.percent}%` }}
                className="h-full vault-bg-accent transition-all duration-150"
              />
            </div>
          </div>
        )}

        {/* Error / Quota Display */}
        {uploadErrors.length > 0 && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 space-y-1.5"
          >
            {uploadErrors.map((err, index) => (
              <div
                key={`${err.name}-${index}`}
                className="flex items-start gap-2 text-xs text-rose-800 dark:text-rose-200"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <span>
                  <strong className="font-medium">{err.name}:</strong>{' '}
                  {err.reason}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            disabled={isUploading}
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium vault-text-secondary vault-hover-row disabled:opacity-45 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={selectedFiles.length === 0 || isUploading}
            className="min-h-[44px] px-5 py-2 rounded-xl vault-btn-primary text-sm font-semibold hover:brightness-110 disabled:opacity-45 disabled:pointer-events-none transition-all"
          >
            {isUploading
              ? 'Saving...'
              : `Save ${selectedFiles.length > 0 ? selectedFiles.length : ''} ${
                  selectedFiles.length === 1 ? 'File' : 'Files'
                }`}
          </button>
        </div>
      </form>
    </BottomSheetModal>
  );
};
