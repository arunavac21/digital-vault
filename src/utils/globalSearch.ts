import type {
  DemoCredential,
  SecureNote,
  VaultFile,
} from '../types/vault';

export type GlobalSearchScope = 'all' | 'files' | 'notes' | 'credentials';

export interface GlobalSearchResults {
  files: VaultFile[];
  notes: SecureNote[];
  credentials: DemoCredential[];
  totalMatches: number;
}

export interface CategorySuggestion {
  category: string;
  fileCount: number;
  noteCount: number;
  totalCount: number;
  matchingCount: number;
  matchType: 'name' | 'items';
}

export function filterVaultItemsGlobally(params: {
  query: string;
  files: VaultFile[];
  notes: SecureNote[];
  credentials: DemoCredential[];
  categoryFilter?: string | null;
}): GlobalSearchResults {
  const q = params.query.trim().toLowerCase();
  const catFilter = params.categoryFilter?.trim().toLowerCase() || null;

  if (!q) {
    return {
      files: [],
      notes: [],
      credentials: [],
      totalMatches: 0,
    };
  }

  const matchedFiles = params.files.filter((file) => {
    const matchesQuery =
      file.name.toLowerCase().includes(q) ||
      file.category.toLowerCase().includes(q);
    if (!matchesQuery) return false;
    if (catFilter && file.category.toLowerCase() !== catFilter) return false;
    return true;
  });

  const matchedNotes = params.notes.filter((note) => {
    const matchesQuery =
      note.title.toLowerCase().includes(q) ||
      note.category.toLowerCase().includes(q);
    if (!matchesQuery) return false;
    if (catFilter && note.category.toLowerCase() !== catFilter) return false;
    return true;
  });

  const matchedCredentials = params.credentials.filter((cred) => {
    const matchesQuery =
      cred.service.toLowerCase().includes(q) ||
      cred.category.toLowerCase().includes(q) ||
      cred.website.toLowerCase().includes(q);
    if (!matchesQuery) return false;
    if (catFilter && cred.category.toLowerCase() !== catFilter) return false;
    return true;
  });

  return {
    files: matchedFiles,
    notes: matchedNotes,
    credentials: matchedCredentials,
    totalMatches:
      matchedFiles.length + matchedNotes.length + matchedCredentials.length,
  };
}

export function getCategorySuggestions(params: {
  query: string;
  files: VaultFile[];
  notes: SecureNote[];
  scope?: GlobalSearchScope;
  maxSuggestions?: number;
}): CategorySuggestion[] {
  const q = params.query.trim().toLowerCase();
  const scope = params.scope ?? 'all';
  const maxSuggestions = params.maxSuggestions ?? 8;

  if (!q || scope === 'credentials') {
    return [];
  }

  const includeFiles = scope !== 'notes';
  const includeNotes = scope !== 'files';

  const bucketMap = new Map<
    string,
    {
      category: string;
      fileCount: number;
      noteCount: number;
      matchingCount: number;
    }
  >();

  const ensureBucket = (rawCategory: string) => {
    const trimmed = rawCategory.trim();
    const key = trimmed.toLowerCase();
    let existing = bucketMap.get(key);
    if (!existing) {
      existing = {
        category: trimmed,
        fileCount: 0,
        noteCount: 0,
        matchingCount: 0,
      };
      bucketMap.set(key, existing);
    }
    return existing;
  };

  if (includeFiles) {
    for (const file of params.files) {
      if (!file.category?.trim()) continue;
      const bucket = ensureBucket(file.category);
      bucket.fileCount += 1;
      if (
        file.name.toLowerCase().includes(q) ||
        file.category.toLowerCase().includes(q)
      ) {
        bucket.matchingCount += 1;
      }
    }
  }

  if (includeNotes) {
    for (const note of params.notes) {
      if (!note.category?.trim()) continue;
      const bucket = ensureBucket(note.category);
      bucket.noteCount += 1;
      if (
        note.title.toLowerCase().includes(q) ||
        note.category.toLowerCase().includes(q)
      ) {
        bucket.matchingCount += 1;
      }
    }
  }

  const ranked: {
    suggestion: CategorySuggestion;
    tier: number;
  }[] = [];

  for (const entry of bucketMap.values()) {
    const catLower = entry.category.toLowerCase();
    const isPrefix = catLower.startsWith(q);
    const isSubstring = !isPrefix && catLower.includes(q);
    const hasMatchingItems = entry.matchingCount > 0;

    if (!isPrefix && !isSubstring && !hasMatchingItems) {
      continue;
    }

    const tier = isPrefix ? 0 : isSubstring ? 1 : 2;
    const totalCount = entry.fileCount + entry.noteCount;

    ranked.push({
      tier,
      suggestion: {
        category: entry.category,
        fileCount: entry.fileCount,
        noteCount: entry.noteCount,
        totalCount,
        matchingCount: entry.matchingCount,
        matchType: isPrefix || isSubstring ? 'name' : 'items',
      },
    });
  }

  ranked.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    if (a.suggestion.matchingCount !== b.suggestion.matchingCount) {
      return b.suggestion.matchingCount - a.suggestion.matchingCount;
    }
    if (a.suggestion.totalCount !== b.suggestion.totalCount) {
      return b.suggestion.totalCount - a.suggestion.totalCount;
    }
    return a.suggestion.category.localeCompare(b.suggestion.category);
  });

  return ranked.slice(0, maxSuggestions).map((item) => item.suggestion);
}

export const MAX_RECENT_SEARCHES = 5;

export function normalizeRecentSearches(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push(trimmed);
    if (normalized.length >= MAX_RECENT_SEARCHES) break;
  }

  return normalized;
}

export function addRecentSearchQuery(
  existing: string[],
  rawQuery: string
): string[] {
  const trimmed = rawQuery.trim();
  if (!trimmed) return normalizeRecentSearches(existing);

  const lower = trimmed.toLowerCase();
  const filtered = normalizeRecentSearches(existing).filter(
    (entry) => entry.toLowerCase() !== lower
  );

  return [trimmed, ...filtered].slice(0, MAX_RECENT_SEARCHES);
}

export function removeRecentSearchQuery(
  existing: string[],
  targetQuery: string
): string[] {
  const lower = targetQuery.trim().toLowerCase();
  return normalizeRecentSearches(existing).filter(
    (entry) => entry.toLowerCase() !== lower
  );
}

