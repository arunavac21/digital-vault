import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Download,
  ExternalLink,
  File as FileIcon,
  Folder,
  FolderInput,
  Loader2,
  Pencil,
  Trash2,
} from 'lucide-react';
import { formatBytes } from '../data/sampleVaultData';
import { getFileBlob } from '../services/vaultFilesDb';
import type { VaultFile, VaultFolder } from '../types/vault';
import { BottomSheetModal } from './BottomSheetModal';

interface FilePreviewModalProps {
  file: VaultFile | null;
  folders: VaultFolder[];
  onClose: () => void;
  onDownload: (file: VaultFile) => void;
  onRequestRename: (file: VaultFile) => void;
  onRequestMove: (file: VaultFile) => void;
  onDelete: (file: VaultFile) => void;
}

const MAX_TEXT_PREVIEW_CHARS = 200_000;

const ACTIVE_WEB_MIME_TYPES = new Set([
  'text/html',
  'application/xhtml+xml',
  'application/javascript',
  'text/javascript',
  'application/x-javascript',
]);

function normalizeMimeType(mime: string | undefined): string {
  return (mime || '').split(';')[0].trim().toLowerCase();
}

function isTextPreviewable(file: VaultFile, blobType: string): boolean {
  const mime = normalizeMimeType(blobType || file.mimeType);
  if (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/xml' ||
    mime === 'application/xhtml+xml' ||
    mime === 'application/javascript'
  ) {
    return true;
  }
  return /\.(txt|md|markdown|json|csv|log|xml|yaml|yml|ini|conf|ts|tsx|js|jsx|css|html|htm|xhtml|svg)$/i.test(
    file.name
  );
}

function isImagePreviewable(file: VaultFile, blobType: string): boolean {
  const mime = normalizeMimeType(blobType || file.mimeType);
  if (ACTIVE_WEB_MIME_TYPES.has(mime)) {
    return false;
  }
  return (
    mime.startsWith('image/') ||
    (!mime && /\.(png|jpe?g|webp|gif|svg|bmp|ico|avif)$/i.test(file.name))
  );
}

function isPdfPreviewable(file: VaultFile, blobType: string): boolean {
  const blobMime = normalizeMimeType(blobType);
  if (blobMime) {
    return blobMime === 'application/pdf';
  }
  return (
    normalizeMimeType(file.mimeType) === 'application/pdf' &&
    /\.pdf$/i.test(file.name)
  );
}

export const FilePreviewModal: React.FC<FilePreviewModalProps> = ({
  file,
  folders,
  onClose,
  onDownload,
  onRequestRename,
  onRequestMove,
  onDelete,
}) => {
  const [loadingBlob, setLoadingBlob] = useState(false);
  const [blobError, setBlobError] = useState<string | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [blobMimeType, setBlobMimeType] = useState('');
  const [textContent, setTextContent] = useState<string | null>(null);
  const [textTruncated, setTextTruncated] = useState(false);
  const [imageRenderFailed, setImageRenderFailed] = useState(false);

  useEffect(() => {
    if (!file) {
      setObjectUrl(null);
      setTextContent(null);
      setBlobError(null);
      setBlobMimeType('');
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;

    setLoadingBlob(true);
    setBlobError(null);
    setObjectUrl(null);
    setTextContent(null);
    setTextTruncated(false);
    setImageRenderFailed(false);

    getFileBlob(file.id)
      .then(async (blob) => {
        if (cancelled) return;
        if (!blob) {
          setBlobError('File content was not found in local IndexedDB storage.');
          setLoadingBlob(false);
          return;
        }

        const resolvedMime = normalizeMimeType(blob.type || file.mimeType);
        setBlobMimeType(resolvedMime);

        const canEmbedPdf = isPdfPreviewable(file, blob.type);
        const canRenderMedia =
          isImagePreviewable(file, blob.type) ||
          resolvedMime.startsWith('audio/') ||
          resolvedMime.startsWith('video/');

        if (canEmbedPdf || canRenderMedia) {
          createdUrl = URL.createObjectURL(blob);
          setObjectUrl(createdUrl);
        } else if (isTextPreviewable(file, resolvedMime)) {
          const fullText = await blob.text();
          if (cancelled) return;
          if (fullText.length > MAX_TEXT_PREVIEW_CHARS) {
            setTextContent(fullText.slice(0, MAX_TEXT_PREVIEW_CHARS));
            setTextTruncated(true);
          } else {
            setTextContent(fullText);
          }
        }
        setLoadingBlob(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setBlobError(
          err instanceof Error
            ? err.message
            : 'Unable to load file preview from IndexedDB.'
        );
        setLoadingBlob(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [file]);

  const folderName =
    folders.find((f) => f.id === file?.folderId)?.name || 'Main Vault';

  const normalizedMime = normalizeMimeType(blobMimeType);
  const canShowImage =
    file &&
    objectUrl &&
    isImagePreviewable(file, normalizedMime) &&
    !imageRenderFailed;
  const canShowPdf =
    file &&
    objectUrl &&
    normalizedMime === 'application/pdf';
  const canShowAudio =
    file && objectUrl && normalizedMime.startsWith('audio/');
  const canShowVideo =
    file && objectUrl && normalizedMime.startsWith('video/');

  return (
    <BottomSheetModal
      open={Boolean(file)}
      onClose={onClose}
      title={file?.name || 'File Preview'}
      subtitle={
        file
          ? `${file.extension} · ${file.category} · ${formatBytes(file.sizeBytes)} · Uploaded ${file.createdAt}`
          : undefined
      }
    >
      {file && (
        <div className="space-y-4">
          {/* Preview Canvas */}
          {loadingBlob ? (
            <div className="rounded-2xl border vault-surface-subtle p-8 flex flex-col items-center justify-center gap-2.5 text-xs vault-text-secondary">
              <Loader2 className="w-5 h-5 vault-text-accent animate-spin" />
              <span>Loading file from IndexedDB...</span>
            </div>
          ) : blobError ? (
            <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-5 flex items-start gap-3 text-xs text-rose-800 dark:text-rose-200">
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <span>{blobError}</span>
            </div>
          ) : canShowImage ? (
            <div className="rounded-2xl overflow-hidden border vault-code-surface flex items-center justify-center max-h-80">
              <img
                src={objectUrl}
                alt={file.name}
                referrerPolicy="no-referrer"
                onError={() => setImageRenderFailed(true)}
                className="max-h-80 w-full object-contain"
              />
            </div>
          ) : canShowPdf ? (
            <div className="space-y-2.5">
              <div className="rounded-2xl overflow-hidden border vault-code-surface h-72 sm:h-80">
                <iframe
                  src={objectUrl}
                  title={file.name}
                  className="w-full h-full border-0"
                />
              </div>
              <a
                href={objectUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] w-full px-3.5 py-2 rounded-xl border vault-surface-btn hover:border-[var(--vault-accent)]/50 text-xs font-medium flex items-center justify-center gap-2 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5 vault-text-accent" />
                <span>Open PDF in Browser Viewer</span>
              </a>
            </div>
          ) : canShowAudio ? (
            <div className="rounded-2xl border vault-surface-subtle p-5 space-y-3">
              <p className="text-xs vault-text-secondary">Audio Preview</p>
              <audio controls src={objectUrl} className="w-full" />
            </div>
          ) : canShowVideo ? (
            <div className="rounded-2xl overflow-hidden border vault-border-default bg-black">
              <video
                controls
                src={objectUrl}
                className="w-full max-h-72 object-contain"
              />
            </div>
          ) : textContent !== null ? (
            <div className="space-y-2">
              <pre className="rounded-2xl border vault-code-surface p-4 text-xs font-mono overflow-auto max-h-72 whitespace-pre-wrap break-words">
                {textContent}
              </pre>
              {textTruncated && (
                <p className="text-[11px] vault-text-muted">
                  Preview truncated to 200,000 characters. Download the file to
                  view everything.
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border vault-surface-subtle p-6 flex flex-col items-center justify-center text-center gap-2.5">
              <div className="w-11 h-11 rounded-xl border vault-surface-btn flex items-center justify-center">
                <FileIcon className="w-5 h-5 vault-text-accent" />
              </div>
              <p className="text-sm font-medium vault-text-primary">
                Preview not supported for {file.extension} files
              </p>
              <p className="text-xs vault-text-muted max-w-xs">
                Use the Download button below to open this file with a
                compatible app on your device.
              </p>
            </div>
          )}

          {/* File Metadata */}
          <dl className="grid grid-cols-2 gap-3 text-xs pt-2 border-t vault-border-default">
            <div>
              <dt className="vault-text-muted">Folder</dt>
              <dd className="vault-text-primary font-medium mt-0.5 flex items-center gap-1.5">
                <Folder className="w-3.5 h-3.5 vault-text-secondary-accent shrink-0" />
                <span className="truncate">{folderName}</span>
              </dd>
            </div>
            <div>
              <dt className="vault-text-muted">Size & Format</dt>
              <dd className="font-mono vault-text-primary mt-0.5 tabular-nums truncate">
                {formatBytes(file.sizeBytes)} · {file.extension}
              </dd>
            </div>
            <div>
              <dt className="vault-text-muted">Uploaded</dt>
              <dd className="font-mono vault-text-secondary mt-0.5 tabular-nums">
                {file.createdAt}
              </dd>
            </div>
            <div>
              <dt className="vault-text-muted">Updated</dt>
              <dd className="font-mono vault-text-secondary mt-0.5 tabular-nums">
                {file.updatedAt}
              </dd>
            </div>
          </dl>

          {/* Action Controls */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 pt-2 border-t vault-border-default">
            <button
              type="button"
              onClick={() => onDownload(file)}
              className="min-h-[44px] px-4 py-2 rounded-xl vault-btn-primary text-xs sm:text-sm font-semibold hover:brightness-110 flex items-center justify-center gap-1.5 transition-all"
            >
              <Download className="w-4 h-4" />
              <span>Download</span>
            </button>

            <button
              type="button"
              onClick={() => onRequestRename(file)}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border vault-surface-btn hover:border-[var(--vault-accent)]/50 text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Rename</span>
            </button>

            <button
              type="button"
              onClick={() => onRequestMove(file)}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border vault-surface-btn hover:border-[var(--vault-accent)]/50 text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors"
            >
              <FolderInput className="w-3.5 h-3.5" />
              <span>Move</span>
            </button>

            <button
              type="button"
              onClick={() => onDelete(file)}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-rose-500/10 border border-rose-500/35 hover:bg-rose-500/20 text-xs sm:text-sm font-medium text-rose-700 dark:text-rose-300 flex items-center justify-center gap-1.5 transition-colors sm:ml-auto"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>
        </div>
      )}
    </BottomSheetModal>
  );
};
