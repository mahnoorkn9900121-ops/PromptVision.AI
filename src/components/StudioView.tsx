import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  UploadCloud,
  Sliders,
  Copy,
  Check,
  Download,
  Bookmark,
  RotateCw,
  ZoomIn,
  ZoomOut,
  X,
  RefreshCw,
  SplitSquareVertical,
  ChevronDown,
  CheckCircle2,
  AlertTriangle,
  Layers,
  Wand2,
  Camera,
  Link as LinkIcon,
  Undo,
  Redo,
  Crop,
} from 'lucide-react';
import {
  ImageAnalysisResult,
  AnalysisOptions,
  DetailLevel,
  AnalysisPriority,
  SupportedLanguage,
  TargetModel,
  PromptFormat,
  CreativityLevel,
  ProvidersStatusResponse,
  UserProfile,
} from '../types';
import { SAMPLE_IMAGES } from '../data/sampleImages';
import { PrivateImage } from './PrivateImage';
import { readFileAsDataUrl } from '../lib/api';
import {
  loadUiPrefs,
  saveUiPrefs,
  loadStudioDraft,
  saveStudioDraft,
  clearStudioDraft,
} from '../lib/storage';

interface StudioViewProps {
  currentAnalysis: ImageAnalysisResult | null;
  isDemoSample: boolean;
  user: UserProfile | null;
  providerStatus: ProvidersStatusResponse | null;
  analysisError: string | null;
  onAnalyze: (payload: { imageData?: string; imageUrl?: string; imageName: string; options: AnalysisOptions }) => Promise<void>;
  onRefinePrompt: (currentPrompt: string, instruction: string) => Promise<string | undefined>;
  onSaveToLibrary: (item: ImageAnalysisResult) => Promise<void>;
  onSelectSample: (sampleIndex: number) => void;
  onNavigateToComparison: (analysis: ImageAnalysisResult) => void;
  onOpenAuth: () => void;
  isLoading: boolean;
}

export const StudioView: React.FC<StudioViewProps> = ({
  currentAnalysis,
  isDemoSample,
  user,
  providerStatus,
  analysisError,
  onAnalyze,
  onRefinePrompt,
  onSaveToLibrary,
  onSelectSample,
  onNavigateToComparison,
  onOpenAuth,
  isLoading,
}) => {
  const [selectedImage, setSelectedImage] = useState<string | null>(currentAnalysis?.imageUrl || null);
  const [selectedImageUrlInput, setSelectedImageUrlInput] = useState<string>('');
  const [pendingExternalUrl, setPendingExternalUrl] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string>(currentAnalysis?.imageName || 'reference_image.jpg');
  const [imageRotation, setImageRotation] = useState<number>(0);
  const [imageZoom, setImageZoom] = useState<number>(1);
  const [cropAspect, setCropAspect] = useState<'natural' | '1:1' | '16:9' | '4:3'>('natural');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [options, setOptions] = useState<AnalysisOptions>(() => loadUiPrefs().studioOptions);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeAnalysisTab, setActiveAnalysisTab] = useState<
    'subject' | 'background' | 'composition' | 'color' | 'lighting' | 'camera' | 'textures' | 'style' | 'ocr' | 'details'
  >('subject');
  const [activePromptTab, setActivePromptTab] = useState<string>(() => loadUiPrefs().activePromptTab || 'midjourney');

  // Prompt Editor + Undo/Redo History + Draft Persistence
  const [editablePrompt, setEditablePrompt] = useState<string>('');
  const [editHistory, setEditHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [refinementInstruction, setRefinementInstruction] = useState<string>('');
  const [isRefining, setIsRefining] = useState<boolean>(false);
  const [savedToLibrarySuccess, setSavedToLibrarySuccess] = useState(false);
  const [draftStatus, setDraftStatus] = useState<'none' | 'restored' | 'saved'>('none');

  const getPromptForTab = (analysis: ImageAnalysisResult, tab: string): string => {
    switch (tab) {
      case 'quick':
        return analysis.prompts.quickPrompt;
      case 'detailed':
        return analysis.prompts.detailedPrompt;
      case 'ultra':
        return analysis.prompts.ultraPrompt;
      case 'photorealistic':
        return analysis.prompts.photorealisticPrompt;
      case 'cinematic':
        return analysis.prompts.cinematicPrompt;
      case 'artistic':
        return analysis.prompts.artisticPrompt;
      case 'json':
        return analysis.prompts.jsonPrompt;
      case 'negative':
        return analysis.prompts.negativePrompt;
      case 'midjourney':
        return analysis.prompts.midjourney;
      case 'flux':
        return analysis.prompts.flux;
      case 'sd':
        return analysis.prompts.stableDiffusion.positive;
      default:
        return analysis.prompts.universal;
    }
  };

  const updateOptions = (next: AnalysisOptions) => {
    setOptions(next);
    saveUiPrefs({ studioOptions: next });
  };

  useEffect(() => {
    if (currentAnalysis) {
      setSelectedImage(currentAnalysis.imageUrl);
      setPendingExternalUrl(null);
      setImageName(currentAnalysis.imageName);

      const savedDraft = loadStudioDraft();
      const canonical = getPromptForTab(currentAnalysis, activePromptTab);

      if (savedDraft && savedDraft.imageName === currentAnalysis.imageName && savedDraft.promptText !== canonical) {
        setActivePromptTab(savedDraft.targetTab);
        setEditablePrompt(savedDraft.promptText);
        setEditHistory([canonical, savedDraft.promptText]);
        setHistoryIndex(1);
        setDraftStatus('restored');
      } else {
        setEditablePrompt(canonical);
        setEditHistory([canonical]);
        setHistoryIndex(0);
        setDraftStatus('none');
      }
    }
  }, [currentAnalysis]);

  const pushPromptEdit = (nextText: string, tabOverride?: string) => {
    setEditablePrompt(nextText);
    const sliced = editHistory.slice(0, historyIndex + 1);
    const updated = [...sliced, nextText];
    setEditHistory(updated);
    setHistoryIndex(updated.length - 1);

    const effectiveTab = tabOverride || activePromptTab;
    const canonical = currentAnalysis ? getPromptForTab(currentAnalysis, effectiveTab) : '';
    if (nextText.trim() && nextText !== canonical) {
      saveStudioDraft({
        promptText: nextText,
        targetTab: effectiveTab,
        imageName,
        updatedAt: Date.now(),
      });
      setDraftStatus('saved');
    } else {
      clearStudioDraft();
      setDraftStatus('none');
    }
  };

  const handleResetDraft = () => {
    if (!currentAnalysis) return;
    const canonical = getPromptForTab(currentAnalysis, activePromptTab);
    clearStudioDraft();
    setDraftStatus('none');
    setEditablePrompt(canonical);
    setEditHistory([canonical]);
    setHistoryIndex(0);
  };

  const handleUndo = () => {
    if (historyIndex > 0) {
      const nextIdx = historyIndex - 1;
      const nextText = editHistory[nextIdx];
      setHistoryIndex(nextIdx);
      setEditablePrompt(nextText);
      const canonical = currentAnalysis ? getPromptForTab(currentAnalysis, activePromptTab) : '';
      if (nextText !== canonical) {
        saveStudioDraft({ promptText: nextText, targetTab: activePromptTab, imageName, updatedAt: Date.now() });
        setDraftStatus('saved');
      } else {
        clearStudioDraft();
        setDraftStatus('none');
      }
    }
  };

  const handleRedo = () => {
    if (historyIndex < editHistory.length - 1) {
      const nextIdx = historyIndex + 1;
      const nextText = editHistory[nextIdx];
      setHistoryIndex(nextIdx);
      setEditablePrompt(nextText);
      saveStudioDraft({ promptText: nextText, targetTab: activePromptTab, imageName, updatedAt: Date.now() });
      setDraftStatus('saved');
    }
  };

  const handleSelectPromptTab = (tab: string) => {
    setActivePromptTab(tab);
    saveUiPrefs({ activePromptTab: tab });
    if (!currentAnalysis) return;
    const next = getPromptForTab(currentAnalysis, tab);
    clearStudioDraft();
    setDraftStatus('none');
    setEditablePrompt(next);
    const sliced = editHistory.slice(0, historyIndex + 1);
    const updated = [...sliced, next];
    setEditHistory(updated);
    setHistoryIndex(updated.length - 1);
  };

  const validateClientFile = (file: File): string | null => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      return `Unsupported file type (${file.type || 'unknown'}). Please use JPG, PNG, or WEBP.`;
    }
    if (file.size > 25 * 1024 * 1024) {
      return 'File exceeds maximum 25 MB upload limit.';
    }
    return null;
  };

  useEffect(() => {
    const handlePaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          const file = items[i].getAsFile();
          if (file) {
            const err = validateClientFile(file);
            if (err) {
              setUploadError(err);
              return;
            }
            setUploadError(null);
            const dataUrl = await readFileAsDataUrl(file);
            setSelectedImage(dataUrl);
            setPendingExternalUrl(null);
            setImageName('Pasted_Image.png');
            if (user) {
              onAnalyze({ imageData: dataUrl, imageName: 'Pasted_Image.png', options });
            }
          }
          break;
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [options, user]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validateClientFile(file);
    if (err) {
      setUploadError(err);
      return;
    }
    try {
      setUploadError(null);
      const dataUrl = await readFileAsDataUrl(file);
      setSelectedImage(dataUrl);
      setPendingExternalUrl(null);
      setImageName(file.name);
      setImageRotation(0);
      setImageZoom(1);
      if (user) {
        await onAnalyze({ imageData: dataUrl, imageName: file.name, options });
      }
    } catch {
      setUploadError('Unable to read the selected image file. Please try another JPG, PNG, or WEBP file.');
    }
  };

  const handleUrlImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = selectedImageUrlInput.trim();
    if (!raw) return;
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setUploadError('Only http:// and https:// URLs are supported.');
        return;
      }
      setUploadError(null);
      setSelectedImage(raw);
      setPendingExternalUrl(raw);
      setImageName(parsed.pathname.split('/').pop() || 'imported_url_image.jpg');
      if (user) {
        await onAnalyze({ imageUrl: raw, imageName: 'imported_url_image.jpg', options });
      }
    } catch {
      setUploadError('Please enter a valid image URL.');
    }
  };

  const handleRunAnalysis = () => {
    if (!user) {
      onOpenAuth();
      return;
    }
    if (pendingExternalUrl) {
      onAnalyze({ imageUrl: pendingExternalUrl, imageName, options });
    } else if (selectedImage) {
      onAnalyze({ imageData: selectedImage, imageName, options });
    }
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setUploadError('Clipboard permission is restricted in this browser context. Please copy manually from the editor.');
    }
  };

  const handleDownloadTxt = () => {
    if (!editablePrompt) return;
    const blob = new Blob([editablePrompt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `PromptVision_${imageName.replace(/\.[^/.]+$/, '')}_prompt.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleRefineSubmit = async (instructionText?: string) => {
    const instr = instructionText || refinementInstruction;
    if (!instr.trim() || !editablePrompt) return;
    if (!user) {
      onOpenAuth();
      return;
    }
    setIsRefining(true);
    try {
      const refined = await onRefinePrompt(editablePrompt, instr);
      if (refined) {
        pushPromptEdit(refined);
        setRefinementInstruction('');
      }
    } finally {
      setIsRefining(false);
    }
  };

  const handleSaveToLibraryClick = async () => {
    if (!currentAnalysis) return;
    try {
      await onSaveToLibrary(currentAnalysis);
      setSavedToLibrarySuccess(true);
      setTimeout(() => setSavedToLibrarySuccess(false), 2500);
    } catch {
      // toast handles feedback
    }
  };

  const geminiConfigured = providerStatus?.providers.gemini.configured ?? true;

  const quickRefinementChips = [
    'Deepen rim lighting & shadow contrast',
    'Preserve original color palette strictly',
    'Describe macro surface textures in high detail',
    'Enhance cinematic volumetric fog & depth',
    'Remove text references from prompt',
  ];

  const aspectClass =
    cropAspect === '1:1'
      ? 'aspect-square'
      : cropAspect === '16:9'
      ? 'aspect-video'
      : cropAspect === '4:3'
      ? 'aspect-[4/3]'
      : 'aspect-square sm:aspect-[4/3]';

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 pb-20 overflow-x-hidden">
      {/* Studio Action Header */}
      <div className="border-b border-slate-800 bg-[#090e1a]/90 backdrop-blur-md px-4 sm:px-6 lg:px-8 py-3.5">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600/20 text-blue-400 shrink-0">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-white tracking-tight">Image Reverse-Engineering Studio</h1>
              <p className="text-xs text-slate-400">
                10-dimensional visual decomposition & multi-model prompt synthesis
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setSettingsOpen(!settingsOpen)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors min-h-[40px] ${
                settingsOpen
                  ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <Sliders className="h-3.5 w-3.5 text-blue-400" />
              <span>Parameters</span>
              <ChevronDown className={`h-3 w-3 transition-transform ${settingsOpen ? 'rotate-180' : ''}`} />
            </button>

            {currentAnalysis && (
              <button
                onClick={() => onNavigateToComparison(currentAnalysis)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-900 border border-slate-800 text-slate-300 hover:text-white transition-colors min-h-[40px]"
              >
                <SplitSquareVertical className="h-3.5 w-3.5 text-indigo-400" />
                <span>Compare</span>
              </button>
            )}

            <button
              onClick={handleRunAnalysis}
              disabled={(!selectedImage && !pendingExternalUrl) || isLoading}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 transition-colors min-h-[40px]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>{isLoading ? 'Analyzing...' : user ? 'Reverse Engineer' : 'Sign In & Analyze'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Honest Provider / Error Banners */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 space-y-3">
        {!geminiConfigured && (
          <div className="rounded-xl border border-amber-700/60 bg-amber-950/30 p-3.5 text-xs text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">AI Vision Provider Unconfigured:</span>{' '}
                <span>{providerStatus?.providers.gemini.message} Sample showcase items below are labeled demonstration data.</span>
              </div>
            </div>
          </div>
        )}

        {(analysisError || uploadError) && (
          <div className="rounded-xl border border-rose-700/60 bg-rose-950/40 p-3.5 text-xs text-rose-200 flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Error: </span>
              <span>{analysisError || uploadError}</span>
            </div>
          </div>
        )}

        {isDemoSample && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5 text-xs text-slate-300 flex items-center justify-between gap-2">
            <span>
              Viewing <strong className="text-white">Demonstration Sample</strong>. Upload your own image or paste a URL to run live analysis.
            </span>
          </div>
        )}
      </div>

      {/* Advanced Parameters Panel */}
      {settingsOpen && (
        <div className="mt-4 border-y border-slate-800 bg-[#0a101f] px-4 sm:px-6 lg:px-8 py-5">
          <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-300 mb-1.5 block">Detail Level</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['low', 'medium', 'high', 'extreme'] as DetailLevel[]).map((level) => (
                    <button
                      key={level}
                      onClick={() => updateOptions({ ...options, detailLevel: level })}
                      className={`px-2.5 py-2 rounded-md text-xs font-medium capitalize transition-colors min-h-[38px] ${
                        options.detailLevel === level
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-900 text-slate-400 hover:text-white'
                      }`}
                    >
                      {level}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 mb-1.5 block">Analysis Priority</label>
                <select
                  value={options.analysisPriority}
                  onChange={(e) => updateOptions({ ...options, analysisPriority: e.target.value as AnalysisPriority })}
                  className="w-full rounded-md border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500 min-h-[40px]"
                >
                  <option value="overall">Overall Balance</option>
                  <option value="subject">Subject Anatomy & Pose</option>
                  <option value="lighting">Lighting & Caustics</option>
                  <option value="colors">Color Harmony & Grading</option>
                  <option value="composition">Composition & Perspective</option>
                  <option value="textures">Textures & Micro-details</option>
                </select>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-300 mb-1.5 block">Primary Target Model</label>
                <select
                  value={options.targetModel}
                  onChange={(e) => {
                    const nextModel = e.target.value as TargetModel;
                    updateOptions({ ...options, targetModel: nextModel });
                    const tabMap: Record<TargetModel, string> = {
                      midjourney: 'midjourney',
                      flux: 'flux',
                      stablediffusion: 'sd',
                      dalle: 'detailed',
                      gemini: 'detailed',
                      universal: 'detailed',
                    };
                    handleSelectPromptTab(tabMap[nextModel] || 'detailed');
                  }}
                  className="w-full rounded-md border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500 min-h-[40px]"
                >
                  <option value="midjourney">Midjourney v6.1 (--ar, --v, --s)</option>
                  <option value="flux">Black Forest Labs FLUX.1</option>
                  <option value="stablediffusion">Stable Diffusion 3.5 / SDXL</option>
                  <option value="dalle">OpenAI DALL-E 3</option>
                  <option value="gemini">Gemini Imagen</option>
                  <option value="universal">Universal Master Prompt</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 mb-1.5 block">Language Output</label>
                <select
                  value={options.language}
                  onChange={(e) => updateOptions({ ...options, language: e.target.value as SupportedLanguage })}
                  className="w-full rounded-md border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500 min-h-[40px]"
                >
                  <option value="English">English</option>
                  <option value="Urdu">Urdu (اردو)</option>
                  <option value="Roman Urdu">Roman Urdu</option>
                  <option value="French">French (Français)</option>
                  <option value="Spanish">Spanish (Español)</option>
                  <option value="German">German (Deutsch)</option>
                  <option value="Japanese">Japanese (日本語)</option>
                </select>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-300 mb-1.5 block">Creativity / Strictness</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['low', 'medium', 'high'] as CreativityLevel[]).map((c) => (
                    <button
                      key={c}
                      onClick={() => updateOptions({ ...options, creativity: c })}
                      className={`px-2 py-2 rounded-md text-xs font-medium capitalize transition-colors min-h-[38px] ${
                        options.creativity === c
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-900 text-slate-400 hover:text-white'
                      }`}
                    >
                      {c === 'low' ? 'Strict' : c}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 mb-1.5 block">Prompt Format</label>
                <select
                  value={options.promptFormat}
                  onChange={(e) => updateOptions({ ...options, promptFormat: e.target.value as PromptFormat })}
                  className="w-full rounded-md border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500 min-h-[40px]"
                >
                  <option value="paragraph">Fluid Paragraph</option>
                  <option value="structured">Structured Token Sections</option>
                  <option value="json">Machine JSON Schema</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-300 mb-2 block">Descriptor Inclusions</label>
              <div className="grid grid-cols-1 gap-2 text-xs">
                {[
                  { key: 'includeCamera', label: 'Camera Lenses & Sensors' },
                  { key: 'includeLighting', label: 'Lighting Angles & Key Light' },
                  { key: 'includeNegative', label: 'Negative Prompt Generator' },
                  { key: 'includeOcr', label: 'OCR Text Recognition' },
                  { key: 'preserveComposition', label: 'Preserve Original Composition' },
                  { key: 'includeAspectRatio', label: 'Include Aspect Ratio Flags' },
                ].map((item) => (
                  <label key={item.key} className="flex items-center gap-2 text-slate-300 cursor-pointer min-h-[28px]">
                    <input
                      type="checkbox"
                      checked={(options.toggles as any)[item.key]}
                      onChange={(e) =>
                        updateOptions({
                          ...options,
                          toggles: { ...options.toggles, [item.key]: e.target.checked },
                        })
                      }
                      className="rounded border-slate-700 text-blue-600 focus:ring-0"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Responsive Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: Upload, Preview, & Quality Rubric */}
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-4 space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-800 text-xs text-slate-400">
                <span className="font-medium truncate max-w-[160px] sm:max-w-[200px] text-slate-200">{imageName}</span>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setCropAspect((c) => (c === 'natural' ? '1:1' : c === '1:1' ? '16:9' : c === '16:9' ? '4:3' : 'natural'))}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                    title={`Crop Preview: ${cropAspect}`}
                    aria-label="Cycle preview aspect ratio"
                  >
                    <Crop className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => setImageRotation((prev) => (prev + 90) % 360)}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                    title="Rotate 90°"
                    aria-label="Rotate image 90 degrees"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => setImageZoom((prev) => Math.max(0.5, prev - 0.2))}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                    title="Zoom Out"
                    aria-label="Zoom out preview"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => setImageZoom((prev) => Math.min(2.5, prev + 0.2))}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                    title="Zoom In"
                    aria-label="Zoom in preview"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                  {selectedImage && (
                    <button
                      onClick={() => {
                        setSelectedImage(null);
                        setPendingExternalUrl(null);
                        setImageRotation(0);
                        setImageZoom(1);
                      }}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800"
                      title="Remove Image"
                      aria-label="Remove image preview"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className={`relative w-full ${aspectClass} rounded-xl overflow-hidden bg-slate-950 flex items-center justify-center border border-slate-800/80`}>
                {selectedImage ? (
                  <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
                    <PrivateImage
                      src={selectedImage}
                      alt={imageName}
                      style={{
                        transform: `rotate(${imageRotation}deg) scale(${imageZoom})`,
                        transition: 'transform 0.2s ease-out',
                      }}
                      className={`max-h-full max-w-full ${cropAspect === 'natural' ? 'object-contain' : 'object-cover h-full w-full'}`}
                    />
                    {isLoading && (
                      <div className="absolute inset-0 bg-[#070b14]/80 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-4 text-center">
                        <div className="h-10 w-10 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
                        <p className="text-xs font-semibold text-blue-300">Analyzing visual dimensions...</p>
                        <p className="text-[11px] text-slate-400">Extracting lighting, lens optics, palette & composition</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <label
                    htmlFor="studio-upload-input"
                    className="flex flex-col items-center justify-center p-8 text-center cursor-pointer hover:bg-slate-900/50 w-full h-full transition-colors"
                  >
                    <input
                      id="studio-upload-input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={handleFileUpload}
                    />
                    <div className="h-14 w-14 rounded-xl bg-blue-600/10 text-blue-400 flex items-center justify-center mb-3">
                      <UploadCloud className="h-7 w-7" />
                    </div>
                    <p className="text-sm font-semibold text-white mb-1">Tap or Drop Reference Image</p>
                    <p className="text-xs text-slate-400">JPG, PNG, WEBP up to 25 MB · Paste anywhere</p>
                  </label>
                )}
              </div>

              {/* Upload Controls Row (Device, Camera on Mobile, URL Import) */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <label
                  htmlFor="studio-replace-input"
                  className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 cursor-pointer min-h-[42px]"
                >
                  <UploadCloud className="h-4 w-4 text-blue-400" />
                  <span>{selectedImage ? 'Replace File' : 'Browse Files'}</span>
                  <input
                    id="studio-replace-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={handleFileUpload}
                  />
                </label>

                <label
                  htmlFor="studio-camera-input"
                  className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 cursor-pointer min-h-[42px]"
                >
                  <Camera className="h-4 w-4 text-indigo-400" />
                  <span>Use Camera</span>
                  <input
                    id="studio-camera-input"
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="sr-only"
                    onChange={handleFileUpload}
                  />
                </label>
              </div>

              <form onSubmit={handleUrlImport} className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <LinkIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
                  <input
                    type="url"
                    placeholder="Import image from https:// URL..."
                    value={selectedImageUrlInput}
                    onChange={(e) => setSelectedImageUrlInput(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 pl-9 pr-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:border-blue-500 focus:outline-none min-h-[42px]"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white min-h-[42px]"
                >
                  Load
                </button>
              </form>

              {currentAnalysis?.imageDimensions && (
                <div className="flex items-center justify-between text-xs text-slate-400 font-mono tabular-nums pt-1">
                  <span>Ratio: {currentAnalysis.imageDimensions.aspectRatio}</span>
                  <span>
                    {currentAnalysis.imageDimensions.width} × {currentAnalysis.imageDimensions.height}
                  </span>
                  <span className="text-emerald-400">Completeness: {currentAnalysis.quality.overallScore}%</span>
                </div>
              )}

              {/* Sample Showcase Switcher */}
              <div className="pt-3 border-t border-slate-800">
                <div className="text-xs font-medium text-slate-400 mb-2">Demonstration Samples:</div>
                <div className="grid grid-cols-4 gap-2">
                  {SAMPLE_IMAGES.map((sample, idx) => (
                    <button
                      key={sample.id}
                      onClick={() => onSelectSample(idx)}
                      className={`relative aspect-square rounded-lg overflow-hidden border transition-all ${
                        selectedImage === sample.thumbnailUrl
                          ? 'border-blue-500 ring-2 ring-blue-500/20'
                          : 'border-slate-800 hover:border-slate-600 opacity-75 hover:opacity-100'
                      }`}
                      title={`Demo Sample: ${sample.title}`}
                    >
                      <img
                        src={sample.thumbnailUrl}
                        alt={sample.title}
                        className="h-full w-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Quality Rubric Card */}
            {currentAnalysis && (
              <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                      Prompt Completeness Rubric
                    </h3>
                  </div>
                  <span className="font-mono tabular-nums text-xs font-bold text-emerald-400">
                    {currentAnalysis.quality.overallScore}%
                  </span>
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Measures structural coverage across extracted visual dimensions. Higher completeness supports stronger prompt guidance, though generative models remain probabilistic.
                </p>

                <div className="space-y-2.5 text-xs">
                  {[
                    { label: 'Subject Accuracy', dim: currentAnalysis.quality.subjectAccuracy },
                    { label: 'Composition', dim: currentAnalysis.quality.compositionAccuracy },
                    { label: 'Lighting Vectors', dim: currentAnalysis.quality.lightingAccuracy },
                    { label: 'Color Palette', dim: currentAnalysis.quality.colorAccuracy },
                    { label: 'Textures & Surfaces', dim: currentAnalysis.quality.textureAccuracy },
                    { label: 'Style & Atmosphere', dim: currentAnalysis.quality.styleAccuracy },
                  ].map((item, idx) => (
                    <div key={idx} className="space-y-1" title={item.dim.explanation}>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-300">{item.label}</span>
                        <span className="font-mono tabular-nums text-slate-200">{item.dim.score}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full"
                          style={{ width: `${item.dim.score}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {currentAnalysis.quality.uncertainObservations?.length > 0 && (
                  <div className="pt-2 border-t border-slate-800/80 text-[11px] text-slate-400">
                    <span className="font-semibold text-amber-400">Observations & Caveats: </span>
                    {currentAnalysis.quality.uncertainObservations[0]}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* RIGHT: Prompt Editor & 10-Dimension Breakdown */}
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <Wand2 className="h-4 w-4 text-blue-400" />
                  <h2 className="text-sm font-bold text-white">Generated Prompts</h2>
                  {draftStatus !== 'none' && (
                    <span className="text-[11px] font-medium text-blue-300">
                      · {draftStatus === 'restored' ? 'Draft restored' : 'Draft saved locally'}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {draftStatus !== 'none' && (
                    <button
                      onClick={handleResetDraft}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-300 hover:text-white bg-slate-900 border border-slate-800 min-h-[38px]"
                      title="Discard local draft edits"
                    >
                      Reset Draft
                    </button>
                  )}
                  <button
                    onClick={handleUndo}
                    disabled={historyIndex <= 0}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30"
                    title="Undo edit"
                    aria-label="Undo prompt edit"
                  >
                    <Undo className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={handleRedo}
                    disabled={historyIndex >= editHistory.length - 1}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30"
                    title="Redo edit"
                    aria-label="Redo prompt edit"
                  >
                    <Redo className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => handleCopy(editablePrompt, 'main_prompt')}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 min-h-[38px]"
                  >
                    {copiedKey === 'main_prompt' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="text-emerald-400">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                  <button
                    onClick={handleDownloadTxt}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                    title="Download TXT"
                    aria-label="Download prompt text file"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={handleSaveToLibraryClick}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium min-h-[38px] ${
                      savedToLibrarySuccess
                        ? 'bg-emerald-950 border border-emerald-600 text-emerald-200'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                    }`}
                  >
                    <Bookmark className="h-3.5 w-3.5 text-amber-400" />
                    <span>{savedToLibrarySuccess ? 'Saved' : 'Save'}</span>
                  </button>
                </div>
              </div>

              {/* Model & Format Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                {[
                  { id: 'midjourney', label: 'Midjourney' },
                  { id: 'flux', label: 'FLUX.1' },
                  { id: 'sd', label: 'Stable Diffusion' },
                  { id: 'ultra', label: 'Ultra' },
                  { id: 'detailed', label: 'Detailed' },
                  { id: 'quick', label: 'Quick' },
                  { id: 'photorealistic', label: 'Photorealistic' },
                  { id: 'cinematic', label: 'Cinematic' },
                  { id: 'artistic', label: 'Artistic' },
                  { id: 'json', label: 'JSON' },
                  { id: 'negative', label: 'Negative' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => handleSelectPromptTab(tab.id)}
                    className={`px-3 py-2 rounded-lg font-medium whitespace-nowrap shrink-0 transition-colors ${
                      activePromptTab === tab.id
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <textarea
                value={editablePrompt}
                onChange={(e) => pushPromptEdit(e.target.value)}
                rows={6}
                placeholder={isLoading ? 'Analyzing image...' : 'Generated prompt appears here...'}
                className="w-full rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 text-xs sm:text-sm font-mono text-slate-200 leading-relaxed placeholder-slate-600 focus:border-blue-500 focus:outline-none"
              />

              {/* Stable Diffusion Extra Params */}
              {activePromptTab === 'sd' && currentAnalysis?.prompts.stableDiffusion && (
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs space-y-2">
                  <div className="flex flex-wrap gap-4 font-mono text-slate-300">
                    <span>CFG: {currentAnalysis.prompts.stableDiffusion.params.cfg}</span>
                    <span>Steps: {currentAnalysis.prompts.stableDiffusion.params.steps}</span>
                    <span>Sampler: {currentAnalysis.prompts.stableDiffusion.params.sampler}</span>
                  </div>
                  <div className="text-[11px] text-rose-300 font-mono">
                    Negative: {currentAnalysis.prompts.stableDiffusion.negative}
                  </div>
                </div>
              )}

              {/* Prompt Refinement */}
              <div className="rounded-xl border border-slate-800/80 bg-slate-950/40 p-3.5 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="font-semibold text-slate-200">Iterative Prompt Refinement</span>
                  <span>Preserves edit history</span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {quickRefinementChips.map((chip, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleRefineSubmit(chip)}
                      disabled={isRefining || !editablePrompt}
                      className="px-2.5 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] text-slate-300 hover:text-white disabled:opacity-50"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={refinementInstruction}
                    onChange={(e) => setRefinementInstruction(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleRefineSubmit();
                    }}
                    placeholder="E.g., Emphasize rim lighting, preserve background details..."
                    className="flex-1 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:border-indigo-500 focus:outline-none min-h-[40px]"
                  />
                  <button
                    onClick={() => handleRefineSubmit()}
                    disabled={isRefining || !refinementInstruction.trim()}
                    className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 min-h-[40px]"
                  >
                    {isRefining ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                    <span>Refine</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 10-DIMENSIONAL ANALYSIS EXPLORER */}
            {currentAnalysis && (
              <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-violet-400" />
                    <h3 className="text-sm font-bold text-white">Visual Intelligence Breakdown</h3>
                  </div>
                  <span className="text-[11px] text-slate-400">10 Core Dimensions</span>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                  {[
                    { id: 'subject', label: '1. Subject' },
                    { id: 'background', label: '2. Background' },
                    { id: 'composition', label: '3. Composition' },
                    { id: 'color', label: '4. Colors' },
                    { id: 'lighting', label: '5. Lighting' },
                    { id: 'camera', label: '6. Camera' },
                    { id: 'textures', label: '7. Textures' },
                    { id: 'style', label: '8. Style' },
                    { id: 'ocr', label: '9. OCR' },
                    { id: 'details', label: '10. Details' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveAnalysisTab(tab.id as any)}
                      className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap shrink-0 transition-colors ${
                        activeAnalysisTab === tab.id
                          ? 'bg-slate-800 text-blue-400 border border-slate-700'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-4 text-xs space-y-3">
                  {activeAnalysisTab === 'subject' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <span className="text-slate-500 font-semibold block text-[11px]">Main Subject</span>
                        <p className="text-slate-200 mt-0.5">{currentAnalysis.subject.mainSubject}</p>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block text-[11px]">Count & Category</span>
                        <p className="text-slate-200 mt-0.5">{currentAnalysis.subject.subjectCount} · {currentAnalysis.subject.category}</p>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block text-[11px]">Pose & Position</span>
                        <p className="text-slate-200 mt-0.5">{currentAnalysis.subject.pose} ({currentAnalysis.subject.position})</p>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block text-[11px]">Clothing & Accessories</span>
                        <p className="text-slate-200 mt-0.5">{currentAnalysis.subject.clothing} · {currentAnalysis.subject.accessories}</p>
                      </div>
                    </div>
                  )}

                  {activeAnalysisTab === 'background' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <span className="text-slate-500 font-semibold block text-[11px]">Environment</span>
                        <p className="text-slate-200 mt-0.5">{currentAnalysis.background.environment} ({currentAnalysis.background.settingType})</p>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block text-[11px]">Depth & Atmosphere</span>
                        <p className="text-slate-200 mt-0.5">{currentAnalysis.background.depthDescription} · {currentAnalysis.background.atmosphere}</p>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block text-[11px]">Foreground / Midground</span>
                        <p className="text-slate-200 mt-0.5">{currentAnalysis.background.foregroundObjects} · {currentAnalysis.background.midgroundObjects}</p>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block text-[11px]">Background Elements</span>
                        <p className="text-slate-200 mt-0.5">{currentAnalysis.background.backgroundObjects}</p>
                      </div>
                    </div>
                  )}

                  {activeAnalysisTab === 'composition' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <span className="text-slate-500 font-semibold block text-[11px]">Framing</span>
                        <p className="text-slate-200 mt-0.5">{currentAnalysis.composition.framing}</p>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block text-[11px]">Rule of Thirds</span>
                        <p className="text-slate-200 mt-0.5">{currentAnalysis.composition.ruleOfThirds}</p>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block text-[11px]">Symmetry & Balance</span>
                        <p className="text-slate-200 mt-0.5">{currentAnalysis.composition.symmetry} · {currentAnalysis.composition.visualBalance}</p>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block text-[11px]">Spatial Relationships</span>
                        <p className="text-slate-200 mt-0.5">{currentAnalysis.composition.spatialRelationships}</p>
                      </div>
                    </div>
                  )}

                  {activeAnalysisTab === 'color' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {currentAnalysis.color.swatches.map((swatch, idx) => (
                          <button
                            key={idx}
                            onClick={() => handleCopy(swatch.hex, `hex_${idx}`)}
                            className="flex items-center gap-2 p-2 rounded-lg bg-slate-900 border border-slate-800 text-left hover:border-slate-700"
                          >
                            <div className="h-6 w-6 rounded-md border border-black/30 shrink-0" style={{ backgroundColor: swatch.hex }} />
                            <div className="truncate">
                              <div className="text-[10px] text-slate-400 truncate">{swatch.name}</div>
                              <div className="font-mono text-[11px] text-slate-200">
                                {copiedKey === `hex_${idx}` ? 'Copied' : swatch.hex}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-800/60">
                        <div>
                          <span className="text-slate-500 font-semibold block text-[11px]">Harmony</span>
                          <p className="text-slate-200 mt-0.5">{currentAnalysis.color.colorHarmony}</p>
                        </div>
                        <div>
                          <span className="text-slate-500 font-semibold block text-[11px]">Grading & Balance</span>
                          <p className="text-slate-200 mt-0.5">{currentAnalysis.color.toneBalance} · {currentAnalysis.color.colorGrading}</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeAnalysisTab === 'lighting' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <span className="text-slate-500 font-semibold block text-[11px]">Direction & Quality</span>
                        <p className="text-slate-200 mt-0.5">{currentAnalysis.lighting.direction} ({currentAnalysis.lighting.lightingQuality})</p>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block text-[11px]">Key & Fill Lights</span>
                        <p className="text-slate-200 mt-0.5">{currentAnalysis.lighting.keyLight} · {currentAnalysis.lighting.fillLight}</p>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block text-[11px]">Rim Lighting</span>
                        <p className="text-slate-200 mt-0.5">{currentAnalysis.lighting.rimLighting}</p>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block text-[11px]">Shadows & Highlights</span>
                        <p className="text-slate-200 mt-0.5">{currentAnalysis.lighting.shadowCharacteristics} · {currentAnalysis.lighting.highlightIntensity}</p>
                      </div>
                    </div>
                  )}

                  {activeAnalysisTab === 'camera' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <span className="text-slate-500 font-semibold block text-[11px]">Shot Type & Angle</span>
                        <p className="text-slate-200 mt-0.5">{currentAnalysis.camera.shotType} · {currentAnalysis.camera.cameraAngle}</p>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block text-[11px]">Focal Perspective</span>
                        <p className="text-slate-200 mt-0.5">{currentAnalysis.camera.focalPerspective}</p>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block text-[11px]">Depth of Field</span>
                        <p className="text-slate-200 mt-0.5">{currentAnalysis.camera.depthOfField} · {currentAnalysis.camera.bokehQuality}</p>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block text-[11px]">Focus Point</span>
                        <p className="text-slate-200 mt-0.5">{currentAnalysis.camera.focusPoint}</p>
                      </div>
                    </div>
                  )}

                  {activeAnalysisTab === 'textures' && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap gap-1.5">
                        {currentAnalysis.textures.primarySurfaces.map((s, idx) => (
                          <span key={idx} className="px-2.5 py-1 rounded bg-slate-900 border border-slate-800 text-[11px] text-slate-300">
                            {s}
                          </span>
                        ))}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-800/60">
                        <div>
                          <span className="text-slate-500 font-semibold block text-[11px]">Material Finishes</span>
                          <p className="text-slate-200 mt-0.5">{currentAnalysis.textures.materialFinishes}</p>
                        </div>
                        <div>
                          <span className="text-slate-500 font-semibold block text-[11px]">Fine Details</span>
                          <p className="text-slate-200 mt-0.5">{currentAnalysis.textures.fineDetails}</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeAnalysisTab === 'style' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <span className="text-slate-500 font-semibold block text-[11px]">Artistic Style</span>
                        <p className="text-slate-200 mt-0.5">{currentAnalysis.style.artisticStyle}</p>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block text-[11px]">Genre & Mood</span>
                        <p className="text-slate-200 mt-0.5">{currentAnalysis.style.visualGenre} · {currentAnalysis.style.moodAndTone}</p>
                      </div>
                    </div>
                  )}

                  {activeAnalysisTab === 'ocr' && (
                    <div>
                      {currentAnalysis.ocr.hasText ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <span className="text-slate-500 font-semibold block text-[11px]">Detected Text</span>
                            <p className="text-slate-200 font-mono text-sm mt-0.5 font-bold">{currentAnalysis.ocr.detectedText}</p>
                          </div>
                          <div>
                            <span className="text-slate-500 font-semibold block text-[11px]">Confidence & Placement</span>
                            <p className="text-slate-200 mt-0.5">
                              {Math.round(currentAnalysis.ocr.confidenceScore * 100)}% · {currentAnalysis.ocr.placement}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <p className="text-slate-500 text-center py-3">No visible typography detected.</p>
                      )}
                    </div>
                  )}

                  {activeAnalysisTab === 'details' && (
                    <ul className="space-y-1.5">
                      {currentAnalysis.smallDetails.map((det, idx) => (
                        <li key={idx} className="flex items-start gap-2 text-slate-300">
                          <span className="text-blue-400 font-bold">·</span>
                          <span>{det}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
