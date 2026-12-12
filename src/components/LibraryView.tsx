import React, { useState, useEffect, useMemo } from 'react';
import {
  Bookmark,
  Search,
  Star,
  Trash2,
  Copy,
  Check,
  ArrowRight,
  X,
  History,
  Edit3,
  AlertTriangle,
} from 'lucide-react';
import { LibraryItem, ImageAnalysisResult, UserProfile } from '../types';
import { apiFetch } from '../lib/api';
import {
  loadGuestLibrary,
  updateGuestLibraryItem,
  deleteGuestLibraryItem,
  loadGuestHistory,
} from '../lib/storage';
import { PrivateImage } from './PrivateImage';

interface LibraryViewProps {
  user: UserProfile | null;
  initialTab?: 'library' | 'favorites' | 'history';
  onOpenAuth: () => void;
  onInspectInStudio: (item: ImageAnalysisResult) => void;
}

const DEFAULT_CATEGORIES = [
  'Portrait Photography',
  'Product Photography',
  'Cinematic Scenes',
  'Architecture',
  'General',
];

export const LibraryView: React.FC<LibraryViewProps> = ({
  user,
  initialTab = 'library',
  onOpenAuth,
  onInspectInStudio,
}) => {
  const [activeTab, setActiveTab] = useState<'library' | 'favorites' | 'history'>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [inspectModalItem, setInspectModalItem] = useState<LibraryItem | null>(null);
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState<string>('');

  const [libraryItems, setLibraryItems] = useState<LibraryItem[]>([]);
  const [historyItems, setHistoryItems] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
    setPage(1);
  }, [initialTab]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && inspectModalItem) {
        setInspectModalItem(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectModalItem]);

  const loadData = async () => {
    setErrorMsg(null);
    if (!user) {
      // Safe LocalStorage fallback for browser-local prompts and recent sample/guest history
      if (activeTab === 'history') {
        const guestHist = loadGuestHistory().map((g) => ({
          id: g.id,
          category: g.category,
          modelUsed: 'Local Session',
          durationMs: 0,
          overallScore: g.overallScore,
          analysis: g.analysis,
        }));
        setHistoryItems(guestHist);
        setTotalItems(guestHist.length);
      } else {
        const allGuest = loadGuestLibrary();
        const q = searchQuery.trim().toLowerCase();
        const filtered = allGuest.filter((item) => {
          if (activeTab === 'favorites' && !item.favorite) return false;
          if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
          if (q) {
            const hay = `${item.title} ${item.category} ${(item.tags || []).join(' ')}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });
        setLibraryItems(filtered);
        setTotalItems(filtered.length);
      }
      return;
    }

    setLoading(true);
    try {
      if (activeTab === 'history') {
        const res = await apiFetch<{ items: any[]; pagination: { total: number } }>(
          `/api/history?page=${page}&limit=12`
        );
        setHistoryItems(res.items || []);
        setTotalItems(res.pagination?.total || 0);
      } else {
        const params = new URLSearchParams({
          page: String(page),
          limit: '12',
          category: selectedCategory,
          favorites: activeTab === 'favorites' ? 'true' : 'false',
          search: searchQuery,
        });
        const res = await apiFetch<{ items: LibraryItem[]; pagination: { total: number } }>(
          `/api/library?${params.toString()}`
        );
        setLibraryItems(res.items || []);
        setTotalItems(res.pagination?.total || 0);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load your prompt collection.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [user, activeTab, page, selectedCategory, searchQuery]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(DEFAULT_CATEGORIES);
    libraryItems.forEach((item) => {
      if (item.category) set.add(item.category);
    });
    return Array.from(set);
  }, [libraryItems]);

  const handleToggleFavorite = async (item: LibraryItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setErrorMsg(null);
    if (!user) {
      updateGuestLibraryItem(item.id, { favorite: !item.favorite });
      loadData();
      return;
    }
    try {
      await apiFetch(`/api/library/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ favorite: !item.favorite }),
      });
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update favorite status.');
    }
  };

  const handleDeleteItem = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setErrorMsg(null);
    if (!user) {
      deleteGuestLibraryItem(id);
      if (inspectModalItem?.id === id) setInspectModalItem(null);
      loadData();
      return;
    }
    try {
      await apiFetch(`/api/library/${id}`, { method: 'DELETE' });
      if (inspectModalItem?.id === id) setInspectModalItem(null);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to delete prompt.');
    }
  };

  const handleSaveRename = async (id: string) => {
    if (!renameValue.trim()) return;
    setErrorMsg(null);
    if (!user) {
      updateGuestLibraryItem(id, { title: renameValue.trim() });
      setRenameId(null);
      loadData();
      return;
    }
    try {
      await apiFetch(`/api/library/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ title: renameValue.trim() }),
      });
      setRenameId(null);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to rename prompt.');
    }
  };

  const handleCopyPrompt = async (prompt: string, id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setErrorMsg('Clipboard access is restricted in this browser context.');
    }
  };

  const handleInspectModalInStudio = (item: LibraryItem) => {
    const score = item.qualityScore || 90;
    const synthesizedAnalysis: ImageAnalysisResult = {
      id: item.id,
      timestamp: item.createdAt,
      imageName: item.title,
      imageUrl: item.imageUrl,
      subject: {
        mainSubject: item.title,
        subjectCount: '1',
        category: item.category || 'General',
        position: 'Center frame',
        pose: 'Preserved from library item',
        visibleExpression: 'N/A',
        clothing: 'Saved in prompt specification',
        accessories: 'Saved in prompt specification',
        hairstyle: 'N/A',
        orientation: 'Front',
        relativeSize: 'Balanced',
      },
      background: {
        environment: 'Saved prompt scene',
        settingType: 'studio',
        foregroundObjects: 'Included in prompt',
        midgroundObjects: 'Included in prompt',
        backgroundObjects: 'Included in prompt',
        depthDescription: 'Structured depth preserved',
        naturalElements: 'Included in prompt',
        architecturalDetails: 'Included in prompt',
        atmosphere: 'Preserved',
      },
      composition: {
        framing: 'As generated',
        ruleOfThirds: 'As generated',
        symmetry: 'Balanced',
        negativeSpace: 'Balanced',
        visualBalance: 'Preserved',
        perspective: 'Standard',
        spatialRelationships: 'Preserved',
      },
      color: {
        dominantColors: [],
        secondaryColors: [],
        accentColors: [],
        colorHarmony: 'Preserved',
        toneBalance: 'neutral',
        saturationLevel: 'Balanced',
        contrastGrade: 'Balanced',
        colorGrading: 'Preserved',
        swatches: [],
      },
      lighting: {
        direction: 'Preserved',
        sourceType: 'Preserved',
        lightingQuality: 'soft',
        keyLight: 'Preserved',
        fillLight: 'Preserved',
        rimLighting: 'Preserved',
        shadowCharacteristics: 'Preserved',
        highlightIntensity: 'Preserved',
        reflections: 'Preserved',
        exposureQuality: 'Balanced',
      },
      camera: {
        cameraAngle: 'Eye level',
        shotType: 'medium-shot',
        depthOfField: 'Preserved',
        bokehQuality: 'Preserved',
        focalPerspective: 'Preserved',
        focusPoint: 'Primary subject',
        aspectRatioDetected: '16:9',
      },
      textures: {
        primarySurfaces: [],
        fabricTextures: 'Preserved',
        materialFinishes: 'Preserved',
        fineDetails: 'Preserved',
      },
      style: {
        artisticStyle: item.tags?.[1] || 'Preserved',
        visualGenre: item.category || 'General',
        moodAndTone: 'Preserved',
        visualInfluences: item.tags || [],
      },
      ocr: {
        hasText: false,
        detectedText: '',
        placement: '',
        typographyStyle: '',
        textColor: '',
        confidenceScore: 0,
      },
      smallDetails: item.tags || [],
      quality: {
        overallScore: score,
        subjectAccuracy: { score, explanation: 'Saved library prompt score.' },
        compositionAccuracy: { score, explanation: 'Saved library prompt score.' },
        backgroundAccuracy: { score, explanation: 'Saved library prompt score.' },
        lightingAccuracy: { score, explanation: 'Saved library prompt score.' },
        colorAccuracy: { score, explanation: 'Saved library prompt score.' },
        textureAccuracy: { score, explanation: 'Saved library prompt score.' },
        styleAccuracy: { score, explanation: 'Saved library prompt score.' },
        strengths: ['Saved prompt metadata preserved'],
        missingDetails: [],
        potentialInaccuracies: [],
        suggestedImprovements: [],
        uncertainObservations: [],
      },
      prompts: item.prompts,
      promptVersions: [
        {
          version: item.versionCount || 1,
          timestamp: item.createdAt,
          label: 'Saved Library Snapshot',
          prompt: item.prompts.detailedPrompt,
        },
      ],
    };
    setInspectModalItem(null);
    onInspectInStudio(synthesizedAnalysis);
  };

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 pb-20 overflow-x-hidden">
      <div className="border-b border-slate-800 bg-[#090e1a]/90 px-4 sm:px-6 lg:px-8 py-4">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-600/20 text-amber-400 shrink-0">
              {activeTab === 'history' ? <History className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
            </div>
            <div>
              <h1 className="text-sm font-bold text-white">
                {activeTab === 'history'
                  ? 'Analysis & Prompt History'
                  : activeTab === 'favorites'
                  ? 'Favorite Prompts'
                  : 'Saved Prompt Library'}
              </h1>
              <p className="text-xs text-slate-400">
                {user
                  ? 'Private encrypted collections and analysis audit trail'
                  : 'Browser-local prompt collection (sign in to sync privately across devices)'}
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-xs overflow-x-auto max-w-full">
            {[
              { id: 'library', label: 'Saved Library' },
              { id: 'favorites', label: 'Favorites' },
              { id: 'history', label: 'Analysis History' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setActiveTab(t.id as any);
                  setPage(1);
                }}
                className={`px-3 py-2 rounded-md font-medium whitespace-nowrap min-h-[38px] ${
                  activeTab === t.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {!user && (
          <div className="rounded-xl border border-blue-800/50 bg-blue-950/25 p-3.5 text-xs text-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>
              Viewing prompts saved locally in this browser. Sign in to store private high-resolution references and sync across devices.
            </span>
            <button
              onClick={onOpenAuth}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white shrink-0 min-h-[38px]"
            >
              Sign In for Cloud Sync
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-rose-700/60 bg-rose-950/40 p-3.5 text-xs text-rose-200 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {activeTab !== 'history' && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search title, tags, category..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-800 bg-[#090e1a] pl-9 pr-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:border-blue-500 focus:outline-none min-h-[40px]"
              />
            </div>

            <select
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-800 bg-[#090e1a] px-3 py-2 text-xs text-slate-200 min-h-[40px]"
            >
              <option value="all">All Categories</option>
              {categoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-64 rounded-2xl border border-slate-800 bg-slate-900/40 animate-pulse" />
            ))}
          </div>
        ) : activeTab === 'history' ? (
          historyItems.length === 0 ? (
            <div className="py-16 text-center rounded-2xl border border-slate-800 bg-[#090e1a] px-4">
              <History className="h-8 w-8 text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-300">No reverse-engineering history recorded yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Inspect a demonstration sample or analyze an image in the Studio to populate your history.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {historyItems.map((h) => (
                <div
                  key={h.id}
                  className="rounded-xl border border-slate-800 bg-[#090e1a] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-14 w-14 rounded-lg overflow-hidden bg-slate-950 shrink-0 border border-slate-800 flex items-center justify-center text-[10px] text-slate-500">
                      {h.analysis.imageUrl ? (
                        <PrivateImage src={h.analysis.imageUrl} alt={h.analysis.imageName} className="h-full w-full object-cover" />
                      ) : (
                        <span>Local</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{h.analysis.imageName}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {h.category} · {h.modelUsed} {h.durationMs ? `· ${h.durationMs}ms ` : ''}·{' '}
                        <span className="text-emerald-400 font-mono">{h.overallScore}%</span>
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono truncate max-w-md mt-1">
                        {h.analysis.prompts?.detailedPrompt}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => onInspectInStudio(h.analysis)}
                    className="px-3.5 py-2 rounded-lg bg-blue-600/20 border border-blue-500/40 text-xs font-medium text-blue-300 hover:text-white inline-flex items-center justify-center gap-1.5 shrink-0 min-h-[40px]"
                  >
                    <span>Open in Studio</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )
        ) : libraryItems.length === 0 ? (
          <div className="py-16 text-center rounded-2xl border border-slate-800 bg-[#090e1a] px-4">
            <Bookmark className="h-8 w-8 text-slate-600 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-300">No saved prompts found</p>
            <p className="text-xs text-slate-500 mt-1">Click Save inside the Studio after analyzing or selecting an image to build your library.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {libraryItems.map((item) => {
              const displayPrompt =
                (item.prompts[item.selectedModel as keyof typeof item.prompts] as string) ||
                item.prompts.detailedPrompt;

              return (
                <div
                  key={item.id}
                  onClick={() => setInspectModalItem(item)}
                  className="rounded-2xl border border-slate-800 bg-[#090e1a] p-4 flex flex-col justify-between hover:border-slate-700 transition-colors cursor-pointer"
                >
                  <div>
                    <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-slate-950 mb-3 flex items-center justify-center">
                      {item.imageUrl ? (
                        <PrivateImage src={item.imageUrl} alt={item.title} className="h-full w-full object-cover" />
                      ) : (
                        <span className="text-[11px] text-slate-500">Prompt saved without thumbnail</span>
                      )}
                      <button
                        onClick={(e) => handleToggleFavorite(item, e)}
                        className="absolute top-2.5 right-2.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full bg-black/70 text-slate-300 hover:text-amber-400"
                        aria-label="Toggle favorite"
                      >
                        <Star className={`h-4 w-4 ${item.favorite ? 'fill-amber-400 text-amber-400' : ''}`} />
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                      <span className="truncate">{item.category}</span>
                      <span className="font-mono text-emerald-400 shrink-0 ml-2">{item.qualityScore}%</span>
                    </div>

                    {renameId === item.id ? (
                      <div className="flex gap-1.5 my-1" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="text"
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveRename(item.id);
                            if (e.key === 'Escape') setRenameId(null);
                          }}
                          className="flex-1 rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white min-h-[36px]"
                        />
                        <button
                          onClick={() => handleSaveRename(item.id)}
                          className="px-3 py-1.5 rounded bg-blue-600 text-white text-xs min-h-[36px]"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <h3 className="text-sm font-semibold text-white line-clamp-1">{item.title}</h3>
                    )}

                    <p className="mt-2 text-xs font-mono text-slate-400 line-clamp-3 bg-slate-950/60 p-2.5 rounded-lg border border-slate-800/80">
                      {displayPrompt}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
                    <button
                      onClick={(e) => handleCopyPrompt(displayPrompt, item.id, e)}
                      className="inline-flex items-center gap-1.5 text-slate-400 hover:text-white min-h-[38px] px-2"
                    >
                      {copiedId === item.id ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setRenameId(item.id);
                          setRenameValue(item.title);
                        }}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center text-slate-400 hover:text-white rounded-lg"
                        title="Rename"
                        aria-label={`Rename ${item.title}`}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={(e) => handleDeleteItem(item.id, e)}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center text-slate-500 hover:text-rose-400 rounded-lg"
                        title="Delete"
                        aria-label={`Delete ${item.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {user && totalItems > 12 && (
          <div className="flex items-center justify-center gap-3 pt-4 text-xs">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 disabled:opacity-40 min-h-[38px]"
            >
              Previous
            </button>
            <span className="font-mono text-slate-400">
              Page {page} of {Math.ceil(totalItems / 12)}
            </span>
            <button
              onClick={() => setPage((p) => p + 1)}
              disabled={page * 12 >= totalItems}
              className="px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 disabled:opacity-40 min-h-[38px]"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {inspectModalItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          onClick={() => setInspectModalItem(null)}
        >
          <div
            className="relative w-full max-w-2xl rounded-2xl border border-slate-800 bg-[#0d1424] p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div className="min-w-0 pr-3">
                <h3 className="text-base font-bold text-white truncate">{inspectModalItem.title}</h3>
                <p className="text-xs text-slate-400 mt-0.5">{inspectModalItem.category} · {inspectModalItem.qualityScore}%</p>
              </div>
              <button
                onClick={() => setInspectModalItem(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="py-4 space-y-4">
              {inspectModalItem.imageUrl && (
                <div className="aspect-video w-full rounded-xl overflow-hidden bg-slate-950">
                  <PrivateImage src={inspectModalItem.imageUrl} alt={inspectModalItem.title} className="h-full w-full object-contain" />
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-blue-400">Detailed Prompt</span>
                  <button
                    onClick={() => handleCopyPrompt(inspectModalItem.prompts.detailedPrompt, 'modal_detailed')}
                    className="text-[11px] text-slate-400 hover:text-white inline-flex items-center gap-1"
                  >
                    {copiedId === 'modal_detailed' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedId === 'modal_detailed' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p className="text-xs font-mono text-slate-200 bg-slate-950 p-3 rounded-xl border border-slate-800">
                  {inspectModalItem.prompts.detailedPrompt}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-violet-400">Midjourney Prompt</span>
                  <button
                    onClick={() => handleCopyPrompt(inspectModalItem.prompts.midjourney, 'modal_mj')}
                    className="text-[11px] text-slate-400 hover:text-white inline-flex items-center gap-1"
                  >
                    {copiedId === 'modal_mj' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedId === 'modal_mj' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p className="text-xs font-mono text-slate-200 bg-slate-950 p-3 rounded-xl border border-slate-800">
                  {inspectModalItem.prompts.midjourney}
                </p>
              </div>

              <div>
                <span className="text-xs font-semibold text-rose-400 block mb-1">Negative Prompt</span>
                <p className="text-xs font-mono text-slate-200 bg-slate-950 p-3 rounded-xl border border-slate-800">
                  {inspectModalItem.prompts.negativePrompt}
                </p>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  onClick={() => handleInspectModalInStudio(inspectModalItem)}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 min-h-[40px]"
                >
                  <span>Load into Studio</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
