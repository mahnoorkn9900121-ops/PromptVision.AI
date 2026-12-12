import { AnalysisOptions, ImageAnalysisResult, LibraryItem } from '../types';

const STORAGE_KEYS = {
  UI_PREFS: 'pv_ui_prefs_v1',
  STUDIO_DRAFT: 'pv_studio_draft_v1',
  RECENT_ACTIVITIES: 'pv_recent_activities_v1',
  GUEST_LIBRARY: 'pv_guest_library_v1',
  GUEST_HISTORY: 'pv_guest_history_v1',
} as const;

export const DEFAULT_STUDIO_OPTIONS: AnalysisOptions = {
  detailLevel: 'high',
  promptLength: 'medium',
  analysisPriority: 'overall',
  language: 'English',
  targetModel: 'midjourney',
  promptFormat: 'paragraph',
  creativity: 'low',
  toggles: {
    includeCamera: true,
    includeLighting: true,
    includeNegative: true,
    includeOcr: true,
    preserveComposition: true,
    preserveColorPalette: true,
    includeBackground: true,
    includeSmallObjects: true,
    includeAspectRatio: true,
    includeConfidence: true,
  },
};

export interface UiPreferences {
  sidebarCollapsed: boolean;
  billingCycle: 'monthly' | 'yearly';
  comparisonViewMode: 'slider' | 'stacked';
  activePromptTab: string;
  studioOptions: AnalysisOptions;
}

export const DEFAULT_UI_PREFS: UiPreferences = {
  sidebarCollapsed: false,
  billingCycle: 'monthly',
  comparisonViewMode: 'slider',
  activePromptTab: 'midjourney',
  studioOptions: DEFAULT_STUDIO_OPTIONS,
};

export interface StudioDraft {
  promptText: string;
  targetTab: string;
  imageName: string;
  updatedAt: number;
}

export interface RecentActivityItem {
  id: string;
  action: string;
  title: string;
  view: string;
  timestamp: number;
}

export interface GuestHistoryItem {
  id: string;
  imageName: string;
  category: string;
  overallScore: number;
  timestamp: number;
  analysis: ImageAnalysisResult;
}

function isBrowserStorageAvailable(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function safeReadJson<T>(key: string, fallback: T): T {
  if (!isBrowserStorageAvailable()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    // Corrupted JSON or blocked storage: reset safely and return fallback
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): boolean {
  if (!isBrowserStorageAvailable()) return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    // QuotaExceededError or private browsing restriction
    return false;
  }
}

export function loadUiPrefs(): UiPreferences {
  const raw = safeReadJson<Partial<UiPreferences>>(STORAGE_KEYS.UI_PREFS, {});
  if (!raw || typeof raw !== 'object') return DEFAULT_UI_PREFS;

  const opts = raw.studioOptions && typeof raw.studioOptions === 'object' ? raw.studioOptions : DEFAULT_STUDIO_OPTIONS;
  const toggles =
    opts.toggles && typeof opts.toggles === 'object'
      ? { ...DEFAULT_STUDIO_OPTIONS.toggles, ...opts.toggles }
      : DEFAULT_STUDIO_OPTIONS.toggles;

  return {
    sidebarCollapsed: typeof raw.sidebarCollapsed === 'boolean' ? raw.sidebarCollapsed : DEFAULT_UI_PREFS.sidebarCollapsed,
    billingCycle: raw.billingCycle === 'yearly' ? 'yearly' : 'monthly',
    comparisonViewMode: raw.comparisonViewMode === 'stacked' ? 'stacked' : 'slider',
    activePromptTab: typeof raw.activePromptTab === 'string' ? raw.activePromptTab : 'midjourney',
    studioOptions: {
      ...DEFAULT_STUDIO_OPTIONS,
      ...opts,
      toggles,
    },
  };
}

export function saveUiPrefs(patch: Partial<UiPreferences>): UiPreferences {
  const current = loadUiPrefs();
  const next: UiPreferences = {
    ...current,
    ...patch,
    studioOptions: patch.studioOptions
      ? {
          ...current.studioOptions,
          ...patch.studioOptions,
          toggles: {
            ...current.studioOptions.toggles,
            ...(patch.studioOptions.toggles || {}),
          },
        }
      : current.studioOptions,
  };
  safeWriteJson(STORAGE_KEYS.UI_PREFS, next);
  return next;
}

export function loadStudioDraft(): StudioDraft | null {
  const raw = safeReadJson<Partial<StudioDraft> | null>(STORAGE_KEYS.STUDIO_DRAFT, null);
  if (!raw || typeof raw !== 'object' || typeof raw.promptText !== 'string' || !raw.promptText.trim()) {
    return null;
  }
  return {
    promptText: raw.promptText,
    targetTab: typeof raw.targetTab === 'string' ? raw.targetTab : 'midjourney',
    imageName: typeof raw.imageName === 'string' ? raw.imageName : 'Draft Prompt',
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };
}

export function saveStudioDraft(draft: StudioDraft): void {
  if (!draft.promptText.trim()) {
    clearStudioDraft();
    return;
  }
  safeWriteJson(STORAGE_KEYS.STUDIO_DRAFT, draft);
}

export function clearStudioDraft(): void {
  if (!isBrowserStorageAvailable()) return;
  try {
    window.localStorage.removeItem(STORAGE_KEYS.STUDIO_DRAFT);
  } catch {
    // ignore
  }
}

export function loadRecentActivities(): RecentActivityItem[] {
  const raw = safeReadJson<unknown>(STORAGE_KEYS.RECENT_ACTIVITIES, []);
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is RecentActivityItem =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof item.id === 'string' &&
      typeof item.title === 'string' &&
      typeof item.action === 'string'
  );
}

export function recordRecentActivity(entry: Omit<RecentActivityItem, 'id' | 'timestamp'>): RecentActivityItem[] {
  const existing = loadRecentActivities();
  const nextItem: RecentActivityItem = {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
    ...entry,
  };
  const updated = [nextItem, ...existing].slice(0, 20);
  safeWriteJson(STORAGE_KEYS.RECENT_ACTIVITIES, updated);
  return updated;
}

export function clearRecentActivities(): void {
  safeWriteJson(STORAGE_KEYS.RECENT_ACTIVITIES, []);
}

export function loadGuestLibrary(): LibraryItem[] {
  const raw = safeReadJson<unknown>(STORAGE_KEYS.GUEST_LIBRARY, []);
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is LibraryItem =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof item.id === 'string' &&
      typeof item.title === 'string' &&
      Boolean(item.prompts)
  );
}

export function saveGuestLibraryItem(item: LibraryItem): LibraryItem[] {
  const current = loadGuestLibrary();
  // Avoid storing oversized base64 payloads inside localStorage
  const sanitizedImageUrl =
    item.imageUrl && item.imageUrl.startsWith('data:') && item.imageUrl.length > 180_000
      ? ''
      : item.imageUrl;
  const sanitized: LibraryItem = { ...item, imageUrl: sanitizedImageUrl };
  const updated = [sanitized, ...current.filter((x) => x.id !== sanitized.id)].slice(0, 40);
  safeWriteJson(STORAGE_KEYS.GUEST_LIBRARY, updated);
  return updated;
}

export function updateGuestLibraryItem(
  id: string,
  patch: Partial<Pick<LibraryItem, 'title' | 'favorite' | 'tags'>>
): LibraryItem[] {
  const current = loadGuestLibrary();
  const updated = current.map((item) => (item.id === id ? { ...item, ...patch } : item));
  safeWriteJson(STORAGE_KEYS.GUEST_LIBRARY, updated);
  return updated;
}

export function deleteGuestLibraryItem(id: string): LibraryItem[] {
  const current = loadGuestLibrary();
  const updated = current.filter((item) => item.id !== id);
  safeWriteJson(STORAGE_KEYS.GUEST_LIBRARY, updated);
  return updated;
}

export function loadGuestHistory(): GuestHistoryItem[] {
  const raw = safeReadJson<unknown>(STORAGE_KEYS.GUEST_HISTORY, []);
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is GuestHistoryItem =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof item.id === 'string' &&
      typeof item.imageName === 'string' &&
      Boolean(item.analysis)
  );
}

export function recordGuestHistory(analysis: ImageAnalysisResult): GuestHistoryItem[] {
  const current = loadGuestHistory();
  const safeImageUrl =
    analysis.imageUrl && analysis.imageUrl.startsWith('data:') && analysis.imageUrl.length > 180_000
      ? ''
      : analysis.imageUrl;
  const entry: GuestHistoryItem = {
    id: `gh-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    imageName: analysis.imageName,
    category: analysis.subject?.category || 'General',
    overallScore: analysis.quality?.overallScore || 0,
    timestamp: Date.now(),
    analysis: { ...analysis, imageUrl: safeImageUrl },
  };
  const updated = [entry, ...current.filter((h) => h.imageName !== entry.imageName)].slice(0, 15);
  safeWriteJson(STORAGE_KEYS.GUEST_HISTORY, updated);
  return updated;
}
