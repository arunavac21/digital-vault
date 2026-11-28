import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Dices,
  Eye,
  EyeOff,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { generateDemoPasswordString } from '../services/vaultCredentialsDb';

interface PasswordGeneratorViewProps {
  onBack?: () => void;
  onUseInNewEntry?: (demoPassword: string) => void;
  onCopySuccess?: (label: string) => void;
}

const LENGTH_PRESETS = [12, 16, 24, 32] as const;

interface GeneratorConfig {
  length: number;
  includeUppercase: boolean;
  includeLowercase: boolean;
  includeNumbers: boolean;
  includeSymbols: boolean;
  excludeAmbiguous: boolean;
}

function estimatePoolSize(config: GeneratorConfig): number {
  let pool = 0;
  if (config.includeUppercase) pool += config.excludeAmbiguous ? 24 : 26;
  if (config.includeLowercase) pool += config.excludeAmbiguous ? 25 : 26;
  if (config.includeNumbers) pool += config.excludeAmbiguous ? 8 : 10;
  if (config.includeSymbols) pool += 13;
  return pool;
}

export const PasswordGeneratorView: React.FC<PasswordGeneratorViewProps> = ({
  onBack,
  onUseInNewEntry,
  onCopySuccess,
}) => {
  const [config, setConfig] = useState<GeneratorConfig>({
    length: 16,
    includeUppercase: true,
    includeLowercase: true,
    includeNumbers: true,
    includeSymbols: true,
    excludeAmbiguous: true,
  });

  const [generatedString, setGeneratedString] = useState<string>(() =>
    generateDemoPasswordString({
      length: 16,
      includeUppercase: true,
      includeLowercase: true,
      includeNumbers: true,
      includeSymbols: true,
      excludeAmbiguous: true,
    })
  );
  const [recentDemoStrings, setRecentDemoStrings] = useState<string[]>([]);
  const [maskedOutput, setMaskedOutput] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const poolStats = useMemo(() => {
    const poolSize = estimatePoolSize(config);
    const activeTypes = [
      config.includeUppercase,
      config.includeLowercase,
      config.includeNumbers,
      config.includeSymbols,
    ].filter(Boolean).length;
    const entropyBits =
      poolSize > 1 ? Math.round(config.length * Math.log2(poolSize)) : 0;
    return { poolSize, activeTypes, entropyBits };
  }, [config]);

  const regenerateWithConfig = (nextConfig: GeneratorConfig) => {
    const hasAnyType =
      nextConfig.includeUppercase ||
      nextConfig.includeLowercase ||
      nextConfig.includeNumbers ||
      nextConfig.includeSymbols;

    if (!hasAnyType) {
      setValidationError(
        'Select at least one character type (uppercase, lowercase, numbers, or symbols).'
      );
      return;
    }

    setValidationError(null);
    const nextValue = generateDemoPasswordString(nextConfig);
    setConfig(nextConfig);
    setRecentDemoStrings((prev) => {
      if (!generatedString) return prev;
      return [generatedString, ...prev.filter((item) => item !== generatedString)].slice(0, 5);
    });
    setGeneratedString(nextValue);
  };

  const handleToggleCharacterType = (
    key:
      | 'includeUppercase'
      | 'includeLowercase'
      | 'includeNumbers'
      | 'includeSymbols'
  ) => {
    const nextConfig: GeneratorConfig = {
      ...config,
      [key]: !config[key],
    };
    regenerateWithConfig(nextConfig);
  };

  const handleCopy = async (key: string, value: string, label: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(value);
      }
    } catch {
      // Clipboard API may be restricted in sandboxed contexts; visual feedback still confirms action
    }
    setCopiedKey(key);
    onCopySuccess?.(label);
    window.setTimeout(() => {
      setCopiedKey((current) => (current === key ? null : current));
    }, 1800);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to Password Manager"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl vault-glass vault-text-secondary hover:border-[var(--vault-accent)]/50 transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-2xl font-bold vault-text-primary">
                Password Generator
              </h2>
              <span className="font-mono text-xs font-bold tracking-wider text-amber-800 dark:text-amber-300 border border-amber-500/45 bg-amber-500/15 rounded-md px-2 py-0.5">
                DEMO ONLY
              </span>
            </div>
            <p className="text-xs vault-text-muted mt-0.5">
              Generate random fictional demo strings locally via Web Crypto CSPRNG
            </p>
          </div>
        </div>

        {onUseInNewEntry && (
          <button
            type="button"
            onClick={() => onUseInNewEntry(generatedString)}
            className="min-h-[44px] px-4 py-2 rounded-xl vault-btn-primary text-sm font-semibold hover:brightness-110 flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vault-accent)]"
          >
            <Plus className="w-4 h-4" />
            <span>Use in New Demo Entry</span>
          </button>
        )}
      </div>

      {/* Clear DEMO ONLY Visual Warning */}
      <div
        role="note"
        className="vault-glass border border-amber-500/45 bg-amber-500/10 rounded-2xl p-4 flex items-start gap-3"
      >
        <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0 mt-0.5">
          <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-300" />
        </div>
        <div className="space-y-1 min-w-0">
          <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
            DEMO ONLY — Fictional Strings for Educational Testing
          </p>
          <p className="text-xs vault-text-secondary leading-relaxed">
            This generator creates random sample strings inside your browser for
            demonstration purposes only. Do not use these generated strings for
            real banking, email, work, or personal accounts, and do not store real
            credentials in DIGITAL VAULT.
          </p>
        </div>
      </div>

      {/* Generated Output Card */}
      <section
        aria-labelledby="generated-demo-output-heading"
        className="vault-glass vault-accent-border rounded-2xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Dices className="w-4 h-4 vault-text-accent" />
            <h3
              id="generated-demo-output-heading"
              className="text-xs font-semibold uppercase tracking-wider vault-text-secondary"
            >
              Generated Fictional Output
            </h3>
          </div>
          <span className="font-mono text-xs vault-text-muted tabular-nums">
            {config.length} chars · {poolStats.activeTypes} types · ~
            {poolStats.entropyBits} bits (demo pool)
          </span>
        </div>

        <div className="rounded-xl border vault-code-surface px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <code className="font-mono text-base sm:text-lg vault-text-primary break-all select-all tracking-wide">
            {maskedOutput
              ? '•'.repeat(generatedString.length)
              : generatedString}
          </code>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMaskedOutput((prev) => !prev)}
              aria-pressed={maskedOutput}
              aria-label={
                maskedOutput
                  ? 'Show generated demo string'
                  : 'Mask generated demo string'
              }
              className="min-h-[42px] min-w-[42px] px-3 py-1.5 rounded-xl border vault-surface-btn text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
            >
              {maskedOutput ? (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Show</span>
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Mask</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => regenerateWithConfig(config)}
              aria-label="Regenerate random fictional string"
              className="min-h-[42px] px-3.5 py-1.5 rounded-xl vault-bg-accent-soft border vault-border-accent-soft text-xs font-medium vault-text-accent hover:brightness-110 flex items-center gap-1.5 transition-all"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Regenerate</span>
            </button>

            <button
              type="button"
              onClick={() =>
                void handleCopy(
                  'primary-output',
                  generatedString,
                  'Copied DEMO ONLY string'
                )
              }
              className="min-h-[42px] px-3.5 py-1.5 rounded-xl border vault-surface-btn text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              {copiedKey === 'primary-output' ? (
                <>
                  <Check className="w-3.5 h-3.5 vault-text-accent" />
                  <span className="vault-text-accent">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Demo String</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Configuration Controls */}
      <section
        aria-labelledby="generator-options-heading"
        className="vault-glass rounded-2xl p-5 space-y-5"
      >
        <h3
          id="generator-options-heading"
          className="font-display text-base font-semibold vault-text-primary"
        >
          Length & Character Types
        </h3>

        {/* Length Control */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="pgv-length-slider"
              className="text-xs font-medium vault-text-secondary"
            >
              String Length
            </label>
            <span className="font-mono text-sm font-semibold vault-text-accent tabular-nums">
              {config.length} characters
            </span>
          </div>

          <input
            id="pgv-length-slider"
            type="range"
            min={8}
            max={48}
            value={config.length}
            onChange={(e) =>
              regenerateWithConfig({
                ...config,
                length: Number(e.target.value),
              })
            }
            className="w-full accent-[var(--vault-accent)] cursor-pointer"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="vault-text-faint tabular-nums">Range: 8 – 48</span>
            <div className="flex items-center gap-1.5">
              {LENGTH_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    regenerateWithConfig({ ...config, length: preset })
                  }
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg border font-mono text-xs tabular-nums transition-colors ${
                    config.length === preset
                      ? 'vault-bg-accent-soft vault-border-accent-soft vault-text-accent'
                      : 'vault-surface-subtle vault-text-muted hover:text-[var(--vault-text)]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Character Types Grid */}
        <div className="space-y-2.5 pt-2 border-t vault-border-default">
          <p className="text-xs font-medium vault-text-secondary">
            Character Types Included
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              aria-pressed={config.includeUppercase}
              onClick={() => handleToggleCharacterType('includeUppercase')}
              className={`min-h-[52px] px-4 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors ${
                config.includeUppercase
                  ? 'vault-bg-accent-soft vault-border-accent-soft vault-text-primary'
                  : 'vault-surface-subtle vault-text-muted hover:text-[var(--vault-text)]'
              }`}
            >
              <div>
                <p className="text-sm font-medium">Uppercase Letters</p>
                <p className="font-mono text-xs opacity-80">A – Z</p>
              </div>
              <span className="font-mono text-xs font-semibold">
                {config.includeUppercase ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              aria-pressed={config.includeLowercase}
              onClick={() => handleToggleCharacterType('includeLowercase')}
              className={`min-h-[52px] px-4 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors ${
                config.includeLowercase
                  ? 'vault-bg-accent-soft vault-border-accent-soft vault-text-primary'
                  : 'vault-surface-subtle vault-text-muted hover:text-[var(--vault-text)]'
              }`}
            >
              <div>
                <p className="text-sm font-medium">Lowercase Letters</p>
                <p className="font-mono text-xs opacity-80">a – z</p>
              </div>
              <span className="font-mono text-xs font-semibold">
                {config.includeLowercase ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              aria-pressed={config.includeNumbers}
              onClick={() => handleToggleCharacterType('includeNumbers')}
              className={`min-h-[52px] px-4 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors ${
                config.includeNumbers
                  ? 'vault-bg-accent-soft vault-border-accent-soft vault-text-primary'
                  : 'vault-surface-subtle vault-text-muted hover:text-[var(--vault-text)]'
              }`}
            >
              <div>
                <p className="text-sm font-medium">Numbers</p>
                <p className="font-mono text-xs opacity-80">
                  {config.excludeAmbiguous ? '2 – 9' : '0 – 9'}
                </p>
              </div>
              <span className="font-mono text-xs font-semibold">
                {config.includeNumbers ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              aria-pressed={config.includeSymbols}
              onClick={() => handleToggleCharacterType('includeSymbols')}
              className={`min-h-[52px] px-4 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors ${
                config.includeSymbols
                  ? 'vault-bg-secondary-soft vault-border-secondary-soft vault-text-primary'
                  : 'vault-surface-subtle vault-text-muted hover:text-[var(--vault-text)]'
              }`}
            >
              <div>
                <p className="text-sm font-medium">Symbols</p>
                <p className="font-mono text-xs opacity-80">!@#$%^&amp;*-_=+?</p>
              </div>
              <span className="font-mono text-xs font-semibold">
                {config.includeSymbols ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>

          <button
            type="button"
            aria-pressed={config.excludeAmbiguous}
            onClick={() =>
              regenerateWithConfig({
                ...config,
                excludeAmbiguous: !config.excludeAmbiguous,
              })
            }
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl vault-surface-subtle border hover:border-[var(--vault-border-strong)] text-left flex items-center justify-between gap-3 text-xs vault-text-secondary transition-colors"
          >
            <span>Avoid visually ambiguous characters (0, O, 1, l, I)</span>
            <span className="font-mono font-semibold vault-text-accent">
              {config.excludeAmbiguous ? 'ACTIVE' : 'OFF'}
            </span>
          </button>

          {validationError && (
            <p
              role="alert"
              className="text-xs text-rose-700 dark:text-rose-300 flex items-center gap-1.5 pt-1"
            >
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>{validationError}</span>
            </p>
          )}
        </div>
      </section>

      {/* Session-only Recent Demo Strings */}
      {recentDemoStrings.length > 0 && (
        <section
          aria-labelledby="recent-demo-strings-heading"
          className="vault-glass rounded-2xl p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3
                id="recent-demo-strings-heading"
                className="text-sm font-semibold vault-text-secondary"
              >
                Recent Session Strings (DEMO ONLY)
              </h3>
              <p className="text-xs vault-text-muted">
                Kept in memory for this session only; never saved to disk
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRecentDemoStrings([])}
              className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium vault-text-muted hover:text-rose-600 dark:hover:text-rose-300 hover:bg-rose-500/10 flex items-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>

          <div className="vault-divide">
            {recentDemoStrings.map((item, idx) => {
              const key = `recent-${idx}`;
              const isCopied = copiedKey === key;
              return (
                <div
                  key={`${item}-${idx}`}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <code className="font-mono text-xs sm:text-sm vault-text-secondary truncate">
                    {maskedOutput ? '•'.repeat(item.length) : item}
                  </code>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy(
                        key,
                        item,
                        'Copied recent DEMO ONLY string'
                      )
                    }
                    aria-label="Copy recent demo string"
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border vault-surface-btn text-xs flex items-center gap-1.5 shrink-0 transition-colors"
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 vault-text-accent" />
                        <span className="vault-text-accent">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
