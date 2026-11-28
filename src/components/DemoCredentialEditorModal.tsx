import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Dices,
  Eye,
  EyeOff,
  Trash2,
} from 'lucide-react';
import { generateDemoPasswordString } from '../services/vaultCredentialsDb';
import type { CredentialCategory, DemoCredential } from '../types/vault';
import { BottomSheetModal } from './BottomSheetModal';

interface DemoCredentialEditorModalProps {
  open: boolean;
  entry: DemoCredential | null;
  initialDemoPassword?: string;
  onClose: () => void;
  onSave: (payload: {
    credentialId?: string;
    service: string;
    website: string;
    username: string;
    samplePassword: string;
    category: CredentialCategory;
    description: string;
  }) => Promise<void>;
  onMoveToRecycleBin: (entry: DemoCredential) => Promise<void>;
}

const CATEGORIES: CredentialCategory[] = [
  'Banking',
  'Work',
  'Social',
  'Developer',
];

function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const DemoCredentialEditorModal: React.FC<
  DemoCredentialEditorModalProps
> = ({
  open,
  entry,
  initialDemoPassword,
  onClose,
  onSave,
  onMoveToRecycleBin,
}) => {
  const [service, setService] = useState('');
  const [website, setWebsite] = useState('');
  const [username, setUsername] = useState('');
  const [samplePassword, setSamplePassword] = useState('');
  const [category, setCategory] = useState<CredentialCategory>('Work');
  const [description, setDescription] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setShowPassword(false);
    if (entry) {
      setService(entry.service);
      setWebsite(entry.website);
      setUsername(entry.username);
      setSamplePassword(entry.samplePassword);
      setCategory(entry.category);
      setDescription(entry.description || '');
    } else {
      setService('');
      setWebsite('');
      setUsername('');
      setSamplePassword(initialDemoPassword || '');
      setCategory('Work');
      setDescription('');
    }
  }, [open, entry, initialDemoPassword]);

  const handleQuickGenerateDemoPassword = () => {
    const generated = generateDemoPasswordString({
      length: 16,
      includeLetters: true,
      includeNumbers: true,
      includeSymbols: true,
    });
    setSamplePassword(generated);
    setShowPassword(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedService = service.trim();
    const cleanedUsername = username.trim();

    if (!cleanedService) {
      setFormError('Website or application name is required.');
      return;
    }
    if (!cleanedUsername) {
      setFormError('Demo username is required.');
      return;
    }
    if (!samplePassword) {
      setFormError('Fictional demo password is required.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      await onSave({
        credentialId: entry?.id,
        service: cleanedService,
        website: website.trim(),
        username: cleanedUsername,
        samplePassword,
        category,
        description: description.trim(),
      });
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Unable to save demo entry to IndexedDB.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClick = async () => {
    if (!entry) return;
    setDeleting(true);
    setFormError(null);
    try {
      await onMoveToRecycleBin(entry);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Unable to move demo entry to Recycle Bin.'
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <BottomSheetModal
      open={open}
      onClose={() => {
        if (!saving && !deleting) onClose();
      }}
      title={entry ? 'Edit Demo Entry' : 'Add Demo Credential'}
      subtitle="DEMO DATA ONLY — Fictional educational placeholder"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="rounded-xl border vault-border-secondary-soft vault-bg-secondary-soft px-3.5 py-2.5 flex items-start gap-2.5 text-xs vault-text-secondary">
          <AlertTriangle className="w-4 h-4 vault-text-secondary-accent shrink-0 mt-0.5" />
          <span>
            Educational demo only. Enter fictional credentials—never enter or
            store real passwords here.
          </span>
        </div>

        {formError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200"
          >
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="demo-cred-service"
              className="block text-xs vault-text-muted mb-1.5"
            >
              Website or App Name *
            </label>
            <input
              id="demo-cred-service"
              type="text"
              required
              maxLength={80}
              value={service}
              onChange={(e) => setService(e.target.value)}
              placeholder="e.g. Atlas Demo Portal"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border vault-input text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="demo-cred-category"
              className="block text-xs vault-text-muted mb-1.5"
            >
              Category *
            </label>
            <select
              id="demo-cred-category"
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as CredentialCategory)
              }
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border vault-select text-sm"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="demo-cred-website"
            className="block text-xs vault-text-muted mb-1.5"
          >
            Demo Website / Domain (optional)
          </label>
          <input
            id="demo-cred-website"
            type="text"
            maxLength={120}
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            placeholder="e.g. portal.atlas-demo.example"
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border vault-input text-sm font-mono"
          />
        </div>

        <div>
          <label
            htmlFor="demo-cred-username"
            className="block text-xs vault-text-muted mb-1.5"
          >
            Demo Username *
          </label>
          <input
            id="demo-cred-username"
            type="text"
            required
            maxLength={100}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="e.g. demo.user@example.test"
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border vault-input text-sm font-mono"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="demo-cred-password"
              className="text-xs vault-text-muted"
            >
              Fictional Demo Password *
            </label>
            <button
              type="button"
              onClick={handleQuickGenerateDemoPassword}
              className="text-xs font-medium vault-text-accent hover:underline inline-flex items-center gap-1"
            >
              <Dices className="w-3.5 h-3.5" />
              <span>Generate Demo String</span>
            </button>
          </div>
          <div className="flex items-center gap-2">
            <input
              id="demo-cred-password"
              type={showPassword ? 'text' : 'password'}
              required
              maxLength={80}
              value={samplePassword}
              onChange={(e) => setSamplePassword(e.target.value)}
              placeholder="Enter fictional example password..."
              className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border vault-input text-sm font-mono"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={
                showPassword
                  ? 'Hide fictional demo password'
                  : 'Reveal fictional demo password'
              }
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border vault-surface-btn"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="demo-cred-description"
            className="block text-xs vault-text-muted mb-1.5"
          >
            Description (optional)
          </label>
          <textarea
            id="demo-cred-description"
            rows={2}
            maxLength={240}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional fictional note about this demo entry..."
            className="w-full px-3.5 py-2 rounded-xl border vault-input text-sm resize-y"
          />
        </div>

        {entry && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs vault-text-muted pt-1 border-t vault-border-default tabular-nums">
            <span>Created {formatDateTime(entry.createdAt)}</span>
            <span>Updated {formatDateTime(entry.updatedAt)}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
          {entry ? (
            <button
              type="button"
              disabled={saving || deleting}
              onClick={() => void handleDeleteClick()}
              className="min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 disabled:opacity-50 flex items-center gap-2 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              <span>{deleting ? 'Moving...' : 'Move to Bin'}</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              disabled={saving || deleting}
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium vault-text-secondary vault-hover-row transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || deleting}
              className="min-h-[44px] px-5 py-2 rounded-xl vault-btn-primary text-sm font-semibold hover:brightness-110 disabled:opacity-50 transition-all"
            >
              {saving
                ? 'Saving...'
                : entry
                  ? 'Save Changes'
                  : 'Save Demo Entry'}
            </button>
          </div>
        </div>
      </form>
    </BottomSheetModal>
  );
};
