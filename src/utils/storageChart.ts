import type {
  FileCategory,
  TrashedVaultFile,
  VaultFile,
} from '../types/vault';

export interface FileCategoryStorageItem {
  category: FileCategory;
  bytes: number;
  fileCount: number;
  sharePercent: number;
  color: string;
}

export interface FileVaultStorageSummary {
  categories: FileCategoryStorageItem[];
  nonZeroCategories: FileCategoryStorageItem[];
  totalBytes: number;
  totalFiles: number;
  trashedBytes: number;
  trashedFilesCount: number;
}

export const FILE_CATEGORY_COLORS: Record<FileCategory, string> = {
  Documents: '#0ea5e9',
  Images: '#a855f7',
  PDFs: '#f59e0b',
  Others: '#10b981',
};

const FILE_CATEGORIES_ORDER: FileCategory[] = [
  'Documents',
  'Images',
  'PDFs',
  'Others',
];

export function buildFileVaultStorageSummary(params: {
  files: VaultFile[];
  trashedFiles?: TrashedVaultFile[];
  includeRecycleBin?: boolean;
}): FileVaultStorageSummary {
  const { files, trashedFiles = [], includeRecycleBin = false } = params;

  const activeTotals = new Map<
    FileCategory,
    { bytes: number; fileCount: number }
  >();
  for (const cat of FILE_CATEGORIES_ORDER) {
    activeTotals.set(cat, { bytes: 0, fileCount: 0 });
  }

  let trashedBytes = 0;
  for (const item of trashedFiles) {
    trashedBytes += Math.max(0, Number(item.sizeBytes) || 0);
  }

  const sourceFiles: Pick<VaultFile, 'category' | 'sizeBytes'>[] =
    includeRecycleBin ? [...files, ...trashedFiles] : files;

  let totalBytes = 0;
  for (const file of sourceFiles) {
    const safeBytes = Math.max(0, Number(file.sizeBytes) || 0);
    const bucket = activeTotals.get(file.category) ?? activeTotals.get('Others')!;
    bucket.bytes += safeBytes;
    bucket.fileCount += 1;
    totalBytes += safeBytes;
  }

  const categories: FileCategoryStorageItem[] = FILE_CATEGORIES_ORDER.map(
    (category) => {
      const stats = activeTotals.get(category)!;
      const sharePercent =
        totalBytes > 0
          ? Math.round((stats.bytes / totalBytes) * 1000) / 10
          : 0;
      return {
        category,
        bytes: stats.bytes,
        fileCount: stats.fileCount,
        sharePercent,
        color: FILE_CATEGORY_COLORS[category],
      };
    }
  ).sort((a, b) => {
    if (b.bytes !== a.bytes) return b.bytes - a.bytes;
    return (
      FILE_CATEGORIES_ORDER.indexOf(a.category) -
      FILE_CATEGORIES_ORDER.indexOf(b.category)
    );
  });

  const nonZeroCategories = categories.filter((c) => c.bytes > 0);

  return {
    categories,
    nonZeroCategories,
    totalBytes,
    totalFiles: sourceFiles.length,
    trashedBytes,
    trashedFilesCount: trashedFiles.length,
  };
}

export const STORAGE_QUOTA_WARNING_THRESHOLD_PERCENT = 85;

export interface StorageQuotaStatus {
  hasQuotaEstimate: boolean;
  quotaBytes: number | null;
  browserUsageBytes: number | null;
  vaultCombinedBytes: number;
  effectiveUsageBytes: number;
  usagePercent: number;
  exceedsWarningThreshold: boolean;
}

export function evaluateStorageQuotaStatus(params: {
  files: VaultFile[];
  trashedFiles?: TrashedVaultFile[];
  quotaBytes: number | null;
  browserUsageBytes: number | null;
}): StorageQuotaStatus {
  const { files, trashedFiles = [], quotaBytes, browserUsageBytes } = params;

  let vaultCombinedBytes = 0;
  for (const file of files) {
    vaultCombinedBytes += Math.max(0, Number(file.sizeBytes) || 0);
  }
  for (const trashed of trashedFiles) {
    vaultCombinedBytes += Math.max(0, Number(trashed.sizeBytes) || 0);
  }

  const validQuota =
    typeof quotaBytes === 'number' && Number.isFinite(quotaBytes) && quotaBytes > 0
      ? quotaBytes
      : null;
  const validBrowserUsage =
    typeof browserUsageBytes === 'number' &&
    Number.isFinite(browserUsageBytes) &&
    browserUsageBytes >= 0
      ? browserUsageBytes
      : null;

  if (validQuota === null) {
    return {
      hasQuotaEstimate: false,
      quotaBytes: null,
      browserUsageBytes: validBrowserUsage,
      vaultCombinedBytes,
      effectiveUsageBytes: Math.max(vaultCombinedBytes, validBrowserUsage ?? 0),
      usagePercent: 0,
      exceedsWarningThreshold: false,
    };
  }

  const effectiveUsageBytes = Math.max(
    vaultCombinedBytes,
    validBrowserUsage ?? 0
  );
  const rawPercent = (effectiveUsageBytes / validQuota) * 100;
  const usagePercent = Math.round(rawPercent * 10) / 10;

  return {
    hasQuotaEstimate: true,
    quotaBytes: validQuota,
    browserUsageBytes: validBrowserUsage,
    vaultCombinedBytes,
    effectiveUsageBytes,
    usagePercent,
    exceedsWarningThreshold: rawPercent > STORAGE_QUOTA_WARNING_THRESHOLD_PERCENT,
  };
}
