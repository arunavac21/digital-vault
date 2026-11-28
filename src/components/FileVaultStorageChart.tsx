import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  HardDrive,
  PieChart as PieChartIcon,
  Trash2,
} from 'lucide-react';
import { formatBytes } from '../data/sampleVaultData';
import type {
  StorageEstimateInfo,
  TrashedVaultFile,
  VaultFile,
} from '../types/vault';
import {
  buildFileVaultStorageSummary,
  evaluateStorageQuotaStatus,
  type FileCategoryStorageItem,
} from '../utils/storageChart';

interface FileVaultStorageChartProps {
  files: VaultFile[];
  trashedFiles: TrashedVaultFile[];
  storageEstimate: StorageEstimateInfo;
  onOpenRecycleBin: () => void;
}

type ChartMode = 'donut' | 'bar';

interface ChartTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: FileCategoryStorageItem;
  }>;
}

const StorageChartTooltip: React.FC<ChartTooltipProps> = ({
  active,
  payload,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-xl border vault-border-strong bg-[var(--vault-surface-solid)] px-3 py-2 shadow-xl text-xs space-y-1">
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          style={{ backgroundColor: item.color }}
          className="w-2.5 h-2.5 rounded-full shrink-0"
        />
        <span className="font-semibold vault-text-primary">{item.category}</span>
      </div>
      <p className="font-mono vault-text-accent tabular-nums">
        {formatBytes(item.bytes)} ({item.sharePercent.toFixed(1)}%)
      </p>
      <p className="vault-text-muted tabular-nums">
        {item.fileCount} {item.fileCount === 1 ? 'file' : 'files'}
      </p>
    </div>
  );
};

function formatAxisBytes(value: number): string {
  if (value <= 0) return '0 B';
  if (value < 1024) return `${value} B`;
  const kb = value / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb >= 10 ? mb.toFixed(0) : mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(1)} GB`;
}

export const FileVaultStorageChart: React.FC<FileVaultStorageChartProps> = ({
  files,
  trashedFiles,
  storageEstimate,
  onOpenRecycleBin,
}) => {
  const [chartMode, setChartMode] = useState<ChartMode>('donut');
  const [includeRecycleBin, setIncludeRecycleBin] = useState(false);

  const summary = useMemo(
    () =>
      buildFileVaultStorageSummary({
        files,
        trashedFiles,
        includeRecycleBin,
      }),
    [files, trashedFiles, includeRecycleBin]
  );

  const quotaStatus = useMemo(
    () =>
      evaluateStorageQuotaStatus({
        files,
        trashedFiles,
        quotaBytes: storageEstimate.quotaBytes,
        browserUsageBytes: storageEstimate.usageBytes,
      }),
    [files, trashedFiles, storageEstimate.quotaBytes, storageEstimate.usageBytes]
  );

  return (
    <section
      aria-labelledby="settings-storage-chart-heading"
      className={`vault-glass rounded-2xl p-5 space-y-4 ${
        quotaStatus.exceedsWarningThreshold
          ? 'border-amber-500/55 shadow-[0_0_24px_rgba(245,158,11,0.14)]'
          : ''
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <HardDrive
              className={`w-4 h-4 ${
                quotaStatus.exceedsWarningThreshold
                  ? 'text-amber-500 dark:text-amber-400'
                  : 'vault-text-accent'
              }`}
            />
            <h3
              id="settings-storage-chart-heading"
              className="font-display text-base font-semibold vault-text-primary"
            >
              File Vault Storage Breakdown
            </h3>
            {quotaStatus.exceedsWarningThreshold && (
              <span
                role="status"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-500/45 bg-amber-500/15 text-[11px] font-semibold text-amber-800 dark:text-amber-300 tabular-nums"
              >
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span>{quotaStatus.usagePercent.toFixed(1)}% of Quota</span>
              </span>
            )}
          </div>
          <p className="text-xs vault-text-muted tabular-nums">
            {formatBytes(summary.totalBytes)} across {summary.totalFiles}{' '}
            {summary.totalFiles === 1 ? 'file' : 'files'}
            {quotaStatus.hasQuotaEstimate && quotaStatus.quotaBytes !== null && (
              <span>
                {' '}
                · {formatBytes(quotaStatus.effectiveUsageBytes)} /{' '}
                {formatBytes(quotaStatus.quotaBytes)} estimated browser quota (
                {quotaStatus.usagePercent.toFixed(1)}%)
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {summary.trashedFilesCount > 0 && (
            <button
              type="button"
              aria-pressed={includeRecycleBin}
              onClick={() => setIncludeRecycleBin((prev) => !prev)}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors ${
                includeRecycleBin
                  ? 'vault-bg-accent-soft vault-border-accent-soft vault-text-accent'
                  : 'vault-surface-btn vault-text-muted hover:text-[var(--vault-text)]'
              }`}
            >
              {includeRecycleBin
                ? 'Including Recycle Bin'
                : `+ Recycle Bin (${formatBytes(summary.trashedBytes)})`}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenRecycleBin}
            className="min-h-[34px] px-2.5 py-1 rounded-lg border vault-surface-btn hover:border-[var(--vault-accent)]/50 text-xs font-medium vault-text-secondary inline-flex items-center gap-1.5 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5 vault-text-accent" />
            <span>Recycle Bin</span>
            {summary.trashedFilesCount > 0 && (
              <span className="font-mono text-[11px] vault-text-muted tabular-nums">
                ({summary.trashedFilesCount})
              </span>
            )}
          </button>

          <div
            role="group"
            aria-label="Storage chart type"
            className="inline-flex items-center rounded-xl border vault-border-default p-0.5 vault-surface-subtle"
          >
            <button
              type="button"
              aria-pressed={chartMode === 'donut'}
              onClick={() => setChartMode('donut')}
              className={`min-h-[30px] px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                chartMode === 'donut'
                  ? 'vault-bg-accent-soft vault-text-accent'
                  : 'vault-text-muted hover:text-[var(--vault-text)]'
              }`}
            >
              <PieChartIcon className="w-3.5 h-3.5" />
              <span>Donut</span>
            </button>
            <button
              type="button"
              aria-pressed={chartMode === 'bar'}
              onClick={() => setChartMode('bar')}
              className={`min-h-[30px] px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                chartMode === 'bar'
                  ? 'vault-bg-accent-soft vault-text-accent'
                  : 'vault-text-muted hover:text-[var(--vault-text)]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Bar</span>
            </button>
          </div>
        </div>
      </div>

      {/* High Storage Quota Warning Indicator (> 85% of estimated browser quota) */}
      {quotaStatus.exceedsWarningThreshold && quotaStatus.quotaBytes !== null && (
        <div
          role="alert"
          className="rounded-xl border border-amber-500/45 bg-amber-500/12 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950 dark:text-amber-100"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5 min-w-0">
              <p className="font-semibold">
                Storage usage exceeds 85% of estimated browser quota (
                {quotaStatus.usagePercent.toFixed(1)}%)
              </p>
              <p className="opacity-90 leading-relaxed tabular-nums">
                Currently using {formatBytes(quotaStatus.effectiveUsageBytes)} of{' '}
                {formatBytes(quotaStatus.quotaBytes)}.
                {summary.trashedFilesCount > 0
                  ? ` You have ${summary.trashedFilesCount} deleted ${
                      summary.trashedFilesCount === 1 ? 'file' : 'files'
                    } (${formatBytes(summary.trashedBytes)}) in the Recycle Bin that can be permanently cleared.`
                  : ' Review deleted items in the Recycle Bin or export a backup to free local browser space.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenRecycleBin}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-amber-500/50 bg-amber-500/20 hover:bg-amber-500/30 text-amber-950 dark:text-amber-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Open Recycle Bin</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {summary.totalBytes === 0 ? (
        <div className="rounded-xl vault-surface-subtle border p-6 text-center space-y-1.5">
          <HardDrive className="w-6 h-6 vault-text-muted mx-auto opacity-75" />
          <p className="text-sm font-medium vault-text-primary">
            No file storage consumed yet
          </p>
          <p className="text-xs vault-text-muted">
            Upload files to File Vault to visualize storage consumption across
            Documents, Images, PDFs, and Others.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          {/* Recharts Visualization */}
          <div className="md:col-span-6 w-full h-[220px] min-w-0 relative">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              {chartMode === 'donut' ? (
                <PieChart>
                  <Pie
                    data={summary.nonZeroCategories}
                    dataKey="bytes"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={84}
                    paddingAngle={summary.nonZeroCategories.length > 1 ? 3 : 0}
                    stroke="none"
                    isAnimationActive={false}
                  >
                    {summary.nonZeroCategories.map((entry) => (
                      <Cell key={entry.category} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip content={<StorageChartTooltip />} />
                </PieChart>
              ) : (
                <BarChart
                  data={summary.categories}
                  margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
                >
                  <CartesianGrid
                    stroke="var(--vault-border)"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="category"
                    tick={{ fill: 'var(--vault-text-muted)', fontSize: 11 }}
                    axisLine={{ stroke: 'var(--vault-border)' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={formatAxisBytes}
                    tick={{ fill: 'var(--vault-text-muted)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={54}
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--vault-surface-hover)', opacity: 0.45 }}
                    content={<StorageChartTooltip />}
                  />
                  <Bar
                    dataKey="bytes"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={44}
                    isAnimationActive={false}
                  >
                    {summary.categories.map((entry) => (
                      <Cell key={entry.category} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              )}
            </ResponsiveContainer>

            {chartMode === 'donut' && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center"
              >
                <span className="text-[10px] uppercase tracking-wider vault-text-muted">
                  Total
                </span>
                <span className="font-mono text-sm font-bold vault-text-primary tabular-nums">
                  {formatBytes(summary.totalBytes)}
                </span>
              </div>
            )}
          </div>

          {/* Per-Category Numeric Breakdown */}
          <div className="md:col-span-6 space-y-2.5">
            {summary.categories.map((item) => (
              <div
                key={item.category}
                className="rounded-xl vault-surface-subtle border px-3.5 py-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: item.color }}
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                    />
                    <span className="font-medium vault-text-primary truncate">
                      {item.category}
                    </span>
                    <span className="vault-text-muted tabular-nums">
                      ({item.fileCount}{' '}
                      {item.fileCount === 1 ? 'file' : 'files'})
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 tabular-nums">
                    <span className="font-mono font-semibold vault-text-primary">
                      {formatBytes(item.bytes)}
                    </span>
                    <span className="text-[11px] vault-text-muted w-11 text-right">
                      {item.sharePercent.toFixed(1)}%
                    </span>
                  </div>
                </div>

                <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800/90 overflow-hidden">
                  <div
                    style={{
                      width: `${Math.min(100, Math.max(0, item.sharePercent))}%`,
                      backgroundColor: item.color,
                    }}
                    className="h-full rounded-full transition-all duration-300"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
