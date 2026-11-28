import React from 'react';
import {
  Download,
  FilePenLine,
  FilePlus2,
  FileX2,
  Fingerprint,
  FolderInput,
  FolderPen,
  FolderPlus,
  FolderX,
  KeyRound,
  Palette,
  Pin,
  PinOff,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  UploadCloud,
} from 'lucide-react';
import type { ActivityIconKey } from '../types/vault';

interface ActivityEventIconProps {
  iconKey: ActivityIconKey;
  className?: string;
}

export const ActivityEventIcon: React.FC<ActivityEventIconProps> = ({
  iconKey,
  className = 'w-4 h-4',
}) => {
  switch (iconKey) {
    case 'upload':
      return <Upload className={`${className} vault-text-accent`} />;
    case 'folder-plus':
      return <FolderPlus className={`${className} vault-text-accent`} />;
    case 'folder-edit':
      return <FolderPen className={`${className} vault-text-accent`} />;
    case 'folder-trash':
      return <FolderX className={`${className} text-rose-600 dark:text-rose-400`} />;
    case 'file-edit':
      return <FilePenLine className={`${className} vault-text-accent`} />;
    case 'file-move':
      return <FolderInput className={`${className} vault-text-accent`} />;
    case 'trash':
      return <Trash2 className={`${className} text-rose-600 dark:text-rose-400`} />;
    case 'restore':
      return <RotateCcw className={`${className} text-emerald-600 dark:text-emerald-400`} />;
    case 'delete-forever':
      return <FileX2 className={`${className} text-rose-600 dark:text-rose-400`} />;
    case 'note-add':
      return <FilePlus2 className={`${className} vault-text-secondary-accent`} />;
    case 'note-edit':
      return <FilePenLine className={`${className} vault-text-secondary-accent`} />;
    case 'pin':
      return <Pin className={`${className} vault-text-secondary-accent`} />;
    case 'unpin':
      return <PinOff className={`${className} vault-text-muted`} />;
    case 'key-add':
      return <KeyRound className={`${className} vault-text-secondary-accent`} />;
    case 'key-edit':
      return <KeyRound className={`${className} vault-text-accent`} />;
    case 'palette':
      return <Palette className={`${className} vault-text-secondary-accent`} />;
    case 'backup-export':
      return <Download className={`${className} vault-text-accent`} />;
    case 'backup-restore':
      return <UploadCloud className={`${className} text-emerald-600 dark:text-emerald-400`} />;
    case 'fingerprint':
      return <Fingerprint className={`${className} vault-text-accent`} />;
    case 'shield':
    default:
      return <ShieldCheck className={`${className} vault-text-accent`} />;
  }
};
