import type { VaultThemeDefinition, VaultThemeId } from '../types/vault';

export const DEFAULT_VAULT_THEME: VaultThemeId = 'cyberpunk-dark';

export const VAULT_THEMES: VaultThemeDefinition[] = [
  {
    id: 'cyberpunk-dark',
    name: 'Cyberpunk Dark',
    description: 'Obsidian dark canvas with neon cyan & purple accents',
    isDark: true,
    metaThemeColor: '#07090F',
    preview: {
      canvas: '#07090F',
      sidebar: '#0A0D16',
      card: '#141B2A',
      border: 'rgba(0, 212, 255, 0.32)',
      text: '#F1F5F9',
      muted: '#94A3B8',
      accent: '#00D4FF',
      secondary: '#A855F7',
    },
  },
  {
    id: 'midnight-blue',
    name: 'Midnight Blue',
    description: 'Deep navy surfaces with crisp sky-blue highlights',
    isDark: true,
    metaThemeColor: '#060E1F',
    preview: {
      canvas: '#060E1F',
      sidebar: '#09152E',
      card: '#102042',
      border: 'rgba(56, 189, 248, 0.34)',
      text: '#EFF6FF',
      muted: '#93C5FD',
      accent: '#38BDF8',
      secondary: '#818CF8',
    },
  },
  {
    id: 'emerald-dark',
    name: 'Emerald Dark',
    description: 'Deep slate-forest dark theme with emerald highlights',
    isDark: true,
    metaThemeColor: '#050F0C',
    preview: {
      canvas: '#050F0C',
      sidebar: '#081813',
      card: '#0F261E',
      border: 'rgba(16, 185, 129, 0.34)',
      text: '#ECFDF5',
      muted: '#6EE7B7',
      accent: '#10B981',
      secondary: '#2DD4BF',
    },
  },
  {
    id: 'light',
    name: 'Light Mode',
    description: 'Clean light surfaces with crisp dark ink & blue accents',
    isDark: false,
    metaThemeColor: '#F4F7FB',
    preview: {
      canvas: '#F4F7FB',
      sidebar: '#FFFFFF',
      card: '#FFFFFF',
      border: 'rgba(2, 132, 199, 0.28)',
      text: '#0F172A',
      muted: '#64748B',
      accent: '#0369A1',
      secondary: '#6D28D9',
    },
  },
  {
    id: 'amoled-black',
    name: 'AMOLED Black',
    description: 'Pure pitch-black canvas with subtle neon highlights',
    isDark: true,
    metaThemeColor: '#000000',
    preview: {
      canvas: '#000000',
      sidebar: '#050507',
      card: '#0B0B10',
      border: 'rgba(34, 211, 238, 0.28)',
      text: '#F8FAFC',
      muted: '#94A3B8',
      accent: '#22D3EE',
      secondary: '#C084FC',
    },
  },
];

const THEME_MAP = new Map<VaultThemeId, VaultThemeDefinition>(
  VAULT_THEMES.map((theme) => [theme.id, theme])
);

export function isValidVaultThemeId(value: unknown): value is VaultThemeId {
  return typeof value === 'string' && THEME_MAP.has(value as VaultThemeId);
}

export function getVaultThemeDefinition(
  themeId: VaultThemeId
): VaultThemeDefinition {
  return THEME_MAP.get(themeId) ?? VAULT_THEMES[0];
}

export function resolveVaultThemeId(input?: {
  theme?: unknown;
  accentTheme?: unknown;
}): VaultThemeId {
  if (isValidVaultThemeId(input?.theme)) {
    return input.theme;
  }
  return DEFAULT_VAULT_THEME;
}

export function applyVaultThemeToDocument(themeId: VaultThemeId): void {
  if (typeof document === 'undefined') return;
  const def = getVaultThemeDefinition(themeId);
  const root = document.documentElement;
  root.setAttribute('data-theme', def.id);
  if (def.isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', def.metaThemeColor);
  }
}
