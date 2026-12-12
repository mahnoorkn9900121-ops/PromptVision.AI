import React, { useState, useRef, useEffect } from 'react';
import {
  SplitSquareVertical,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Copy,
  Check,
  UploadCloud,
  RefreshCw,
  ArrowRight,
  History,
} from 'lucide-react';
import { ImageAnalysisResult, ComparisonDiff, UserProfile } from '../types';
import { apiFetch, readFileAsDataUrl } from '../lib/api';
import { loadUiPrefs, saveUiPrefs } from '../lib/storage';
import { PrivateImage } from './PrivateImage';

interface ComparisonWorkspaceProps {
  currentAnalysis: ImageAnalysisResult | null;
  user: UserProfile | null;
  onOpenAuth: () => void;
  onNavigateToStudio: () => void;
  onApplyPromptCorrection: (correction: string) => void;
}

export const ComparisonWorkspace: React.FC<ComparisonWorkspaceProps> = ({
  currentAnalysis,
  user,
  onOpenAuth,
  onNavigateToStudio,
  onApplyPromptCorrection,
}) => {
  const [referenceImage, setReferenceImage] = useState<string>(currentAnalysis?.imageUrl || '');
  const [recreatedImage, setRecreatedImage] = useState<string>('');
  const [viewMode, setViewMode] = useState<'slider' | 'stacked'>(() => loadUiPrefs().comparisonViewMode);
  const [sliderPosition, setSliderPosition] = useState<number>(50);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isComparing, setIsComparing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [diffResult, setDiffResult] = useState<ComparisonDiff | null>(null);
  const [historyItems, setHistoryItems] = useState<any[]>([]);

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (currentAnalysis?.imageUrl) {
      setReferenceImage(currentAnalysis.imageUrl);
    }
  }, [currentAnalysis]);

  useEffect(() => {
    if (user) {
      apiFetch<{ items: any[] }>('/api/comparisons')
        .then((res) => setHistoryItems(res.items || []))
        .catch(() => {});
    }
  }, [user]);

  const handleSliderMove = (clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    setSliderPosition(Math.max(0, Math.min(100, (x / rect.width) * 100)));
  };

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (isDragging) handleSliderMove(e.clientX);
    };
    const onUp = () => setIsDragging(false);
    if (isDragging) {
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    }
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isDragging]);

  const handleRunComparison = async (overrideRecreated?: string) => {
    const targetRec = overrideRecreated || recreatedImage;
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!referenceImage || !targetRec) {
      setErrorMsg('Upload both an original reference image and an AI-recreated image to run comparison.');
      return;
    }

    setIsComparing(true);
    setErrorMsg(null);
    try {
      const payload: Record<string, any> = {
        recreatedImage: targetRec,
        currentPrompt: currentAnalysis?.prompts.detailedPrompt,
        title: currentAnalysis?.imageName ? `Compare: ${currentAnalysis.imageName}` : 'Recreation Comparison',
      };
      if (referenceImage.startsWith('/api/images/')) {
        payload.referenceImageId = referenceImage.replace('/api/images/', '');
      } else {
        payload.referenceImage = referenceImage;
      }

      const data = await apiFetch<{ diff: ComparisonDiff; recreatedImageUrl?: string }>('/api/compare-images', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setDiffResult(data.diff);
      const listRes = await apiFetch<{ items: any[] }>('/api/comparisons');
      setHistoryItems(listRes.items || []);
    } catch (err: any) {
      setErrorMsg(err.message || 'Image comparison failed.');
    } finally {
      setIsComparing(false);
    }
  };

  const validateImageFile = (file: File): string | null => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      return `Unsupported file type (${file.type || 'unknown'}). Please use JPG, PNG, or WEBP.`;
    }
    if (file.size > 25 * 1024 * 1024) {
      return 'File exceeds maximum 25 MB upload limit.';
    }
    return null;
  };

  const handleReferenceUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validateImageFile(file);
    if (err) {
      setErrorMsg(err);
      return;
    }
    try {
      setErrorMsg(null);
      const dataUrl = await readFileAsDataUrl(file);
      setReferenceImage(dataUrl);
    } catch {
      setErrorMsg('Unable to read the reference image file.');
    }
  };

  const handleRecreationUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validateImageFile(file);
    if (err) {
      setErrorMsg(err);
      return;
    }
    try {
      setErrorMsg(null);
      const dataUrl = await readFileAsDataUrl(file);
      setRecreatedImage(dataUrl);
    } catch {
      setErrorMsg('Unable to read the recreated image file.');
    }
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setErrorMsg('Clipboard permission is restricted in this browser context.');
    }
  };

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 pb-20 overflow-x-hidden">
      <div className="border-b border-slate-800 bg-[#090e1a]/90 px-4 sm:px-6 lg:px-8 py-4">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600/20 text-indigo-400 shrink-0">
              <SplitSquareVertical className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-white">Recreation & Visual Comparison</h1>
              <p className="text-xs text-slate-400">Inspect reference vs generated output and close visual deltas</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-xs">
              <button
                onClick={() => {
                  setViewMode('slider');
                  saveUiPrefs({ comparisonViewMode: 'slider' });
                }}
                className={`px-3 py-2 rounded-md font-medium min-h-[38px] ${
                  viewMode === 'slider' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Split Slider
              </button>
              <button
                onClick={() => {
                  setViewMode('stacked');
                  saveUiPrefs({ comparisonViewMode: 'stacked' });
                }}
                className={`px-3 py-2 rounded-md font-medium min-h-[38px] ${
                  viewMode === 'stacked' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Side-by-Side / Stacked
              </button>
            </div>

            <button
              onClick={() => handleRunComparison()}
              disabled={isComparing || !referenceImage || !recreatedImage}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 min-h-[40px]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isComparing ? 'animate-spin' : ''}`} />
              <span>{isComparing ? 'Analyzing Delta...' : 'Compare Images'}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {errorMsg && (
          <div className="rounded-xl border border-rose-700/60 bg-rose-950/40 p-3.5 text-xs text-rose-200 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* STAGE (8 cols) */}
          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-4 space-y-4">
              {/* Upload Pickers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-3 border-b border-slate-800">
                <label
                  htmlFor="cmp-ref-upload"
                  className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-blue-500/50 text-xs font-medium text-blue-300 cursor-pointer min-h-[42px]"
                >
                  <UploadCloud className="h-4 w-4" />
                  <span>{referenceImage ? 'Change Reference Image' : 'Upload Reference Image'}</span>
                  <input id="cmp-ref-upload" type="file" accept="image/*" className="sr-only" onChange={handleReferenceUpload} />
                </label>

                <label
                  htmlFor="cmp-rec-upload"
                  className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-emerald-500/50 text-xs font-medium text-emerald-300 cursor-pointer min-h-[42px]"
                >
                  <UploadCloud className="h-4 w-4" />
                  <span>{recreatedImage ? 'Change Recreated Image' : 'Upload Recreated Image'}</span>
                  <input id="cmp-rec-upload" type="file" accept="image/*" className="sr-only" onChange={handleRecreationUpload} />
                </label>
              </div>

              {viewMode === 'slider' && referenceImage && recreatedImage ? (
                <div
                  ref={containerRef}
                  role="slider"
                  tabIndex={0}
                  aria-label="Original vs Recreated split comparison slider"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(sliderPosition)}
                  onMouseDown={(e) => {
                    setIsDragging(true);
                    handleSliderMove(e.clientX);
                  }}
                  onTouchStart={(e) => handleSliderMove(e.touches[0].clientX)}
                  onTouchMove={(e) => handleSliderMove(e.touches[0].clientX)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowLeft') {
                      e.preventDefault();
                      setSliderPosition((p) => Math.max(0, p - 4));
                    } else if (e.key === 'ArrowRight') {
                      e.preventDefault();
                      setSliderPosition((p) => Math.min(100, p + 4));
                    }
                  }}
                  className="relative aspect-square sm:aspect-[16/10] w-full rounded-xl overflow-hidden select-none touch-none cursor-ew-resize bg-slate-950 border border-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                >
                  <PrivateImage src={recreatedImage} alt="AI Recreated Output" className="absolute inset-0 h-full w-full object-contain" />
                  <div className="absolute bottom-3 right-3 px-2 py-1 rounded bg-black/80 text-[11px] font-mono text-emerald-400">
                    Recreated
                  </div>

                  <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `polygon(0 0, ${sliderPosition}% 0, ${sliderPosition}% 100%, 0 100%)` }}>
                    <PrivateImage src={referenceImage} alt="Original Reference" className="absolute inset-0 h-full w-full object-contain" />
                    <div className="absolute bottom-3 left-3 px-2 py-1 rounded bg-black/80 text-[11px] font-mono text-blue-400">
                      Original
                    </div>
                  </div>

                  <div className="absolute top-0 bottom-0 w-0.5 bg-white" style={{ left: `${sliderPosition}%` }}>
                    <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-9 w-9 rounded-full bg-slate-900 border-2 border-white flex items-center justify-center text-white">
                      <SplitSquareVertical className="h-4 w-4" />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-blue-400 block">Original Reference</span>
                    <div className="aspect-square rounded-xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center">
                      {referenceImage ? (
                        <PrivateImage src={referenceImage} alt="Original Reference" className="h-full w-full object-contain" />
                      ) : (
                        <span className="text-xs text-slate-500">No reference image selected</span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-emerald-400 block">Recreated Output</span>
                    <div className="aspect-square rounded-xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center">
                      {recreatedImage ? (
                        <PrivateImage src={recreatedImage} alt="AI Recreation" className="h-full w-full object-contain" />
                      ) : (
                        <span className="text-xs text-slate-500 p-4 text-center">Upload your generated output to compare</span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {diffResult && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-400 uppercase tracking-wider">
                    <AlertTriangle className="h-4 w-4" />
                    <span>Observed Differences</span>
                  </div>
                  <ul className="space-y-2 text-xs text-slate-300">
                    {diffResult.keyDifferences.map((diff, idx) => (
                      <li key={idx} className="bg-slate-950/60 p-2.5 rounded-lg border border-slate-800/60">
                        {diff}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-400 uppercase tracking-wider">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Matched Strengths</span>
                  </div>
                  <ul className="space-y-2 text-xs text-slate-300">
                    {diffResult.recreationStrengths.map((str, idx) => (
                      <li key={idx} className="bg-slate-950/60 p-2.5 rounded-lg border border-slate-800/60">
                        {str}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT PANEL: Diff Scores, Corrections, History (4 cols) */}
          <div className="lg:col-span-4 space-y-4">
            {diffResult ? (
              <>
                <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">Visual Similarity</span>
                      <span className="text-2xl font-extrabold text-white font-mono tabular-nums">{diffResult.overallSimilarity}%</span>
                    </div>
                  </div>
                  <div className="space-y-2.5 text-xs pt-2 border-t border-slate-800">
                    {[
                      { label: 'Subject Similarity', score: diffResult.subjectSimilarity },
                      { label: 'Composition Match', score: diffResult.compositionMatch },
                      { label: 'Lighting Consistency', score: diffResult.lightingConsistency },
                      { label: 'Color Fidelity', score: diffResult.colorFidelity },
                      { label: 'Style Conformity', score: diffResult.styleConformity },
                    ].map((dim, idx) => (
                      <div key={idx} className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-slate-400">{dim.label}</span>
                          <span className="font-mono tabular-nums text-slate-200">{dim.score}%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                          <div className="h-full bg-gradient-to-r from-blue-500 to-emerald-500 rounded-full" style={{ width: `${dim.score}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-5 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-200">
                    <Sparkles className="h-4 w-4 text-blue-400" />
                    <span>Suggested Prompt Corrections</span>
                  </div>
                  {diffResult.promptCorrections.map((corr, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-xs space-y-2">
                      <p className="font-mono text-slate-300 text-[11px]">{corr}</p>
                      <div className="flex items-center justify-between">
                        <button
                          onClick={() => handleCopy(corr, `corr_${idx}`)}
                          className="text-[11px] text-slate-400 hover:text-white inline-flex items-center gap-1"
                        >
                          {copiedKey === `corr_${idx}` ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                          <span>{copiedKey === `corr_${idx}` ? 'Copied' : 'Copy'}</span>
                        </button>
                        <button
                          onClick={() => {
                            onApplyPromptCorrection(corr);
                            onNavigateToStudio();
                          }}
                          className="text-[11px] text-blue-400 hover:text-blue-300 font-semibold inline-flex items-center gap-1"
                        >
                          <span>Apply to Studio</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-5 text-xs text-slate-400 space-y-2">
                <p className="font-semibold text-white">Ready to Compare</p>
                <p>
                  Upload both the original reference image and the recreated output from Midjourney, FLUX, or SDXL, then click{' '}
                  <strong className="text-slate-200">Compare Images</strong> for a calibrated visual diff and prompt adjustments.
                </p>
              </div>
            )}

            {historyItems.length > 0 && (
              <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                  <History className="h-3.5 w-3.5 text-blue-400" />
                  <span>Saved Comparisons</span>
                </div>
                <div className="space-y-2">
                  {historyItems.slice(0, 5).map((item) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        setDiffResult(item.diff);
                        if (item.reference_image_url) setReferenceImage(item.reference_image_url);
                        if (item.recreated_image_url) setRecreatedImage(item.recreated_image_url);
                      }}
                      className="w-full text-left p-2.5 rounded-lg bg-slate-950 hover:bg-slate-900 border border-slate-800 text-xs flex items-center justify-between"
                    >
                      <span className="truncate text-slate-200">{item.title}</span>
                      <span className="font-mono text-emerald-400 shrink-0 ml-2">{item.overall_similarity}%</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
