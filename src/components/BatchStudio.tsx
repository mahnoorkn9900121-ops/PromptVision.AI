import React, { useState, useEffect } from 'react';
import {
  Layers,
  UploadCloud,
  Play,
  Trash2,
  RotateCcw,
  CheckCircle2,
  Clock,
  AlertCircle,
  Check,
  Copy,
  ArrowRight,
  XCircle,
} from 'lucide-react';
import { TargetModel, ServerBatchJob, UserProfile, ImageAnalysisResult } from '../types';
import { apiFetch, readFileAsDataUrl } from '../lib/api';
import { loadUiPrefs, saveUiPrefs } from '../lib/storage';
import { PrivateImage } from './PrivateImage';

interface BatchStudioProps {
  user: UserProfile | null;
  onOpenAuth: () => void;
  onInspectResultInStudio: (result: ImageAnalysisResult) => void;
}

interface PendingUploadFile {
  id: string;
  name: string;
  size: number;
  dataUrl: string;
}

export const BatchStudio: React.FC<BatchStudioProps> = ({
  user,
  onOpenAuth,
  onInspectResultInStudio,
}) => {
  const [targetModel, setTargetModel] = useState<TargetModel>(() => loadUiPrefs().studioOptions.targetModel || 'midjourney');
  const [stagedFiles, setStagedFiles] = useState<PendingUploadFile[]>([]);
  const [serverJobs, setServerJobs] = useState<ServerBatchJob[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadJobs = async () => {
    if (!user) return;
    try {
      const res = await apiFetch<{ jobs: ServerBatchJob[] }>('/api/batch/jobs');
      setServerJobs(res.jobs || []);
    } catch {
      // ignore background poll error
    }
  };

  useEffect(() => {
    loadJobs();
  }, [user]);

  useEffect(() => {
    const hasActive = serverJobs.some((j) => j.status === 'queued' || j.status === 'processing');
    if (!hasActive) return;
    const timer = setInterval(loadJobs, 2000);
    return () => clearInterval(timer);
  }, [serverJobs]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    e.target.value = '';
    if (!files) return;
    setErrorMsg(null);

    const added: PendingUploadFile[] = [];
    for (const file of Array.from(files)) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        setErrorMsg(`Skipped ${file.name}: unsupported format (JPG, PNG, WEBP only).`);
        continue;
      }
      if (file.size > 25 * 1024 * 1024) {
        setErrorMsg(`Skipped ${file.name}: exceeds 25 MB limit.`);
        continue;
      }
      try {
        const dataUrl = await readFileAsDataUrl(file);
        added.push({
          id: `stg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          size: file.size,
          dataUrl,
        });
      } catch {
        setErrorMsg(`Failed to read ${file.name}.`);
      }
    }
    setStagedFiles((prev) => [...prev, ...added]);
  };

  const handleSubmitBatch = async () => {
    if (!user) {
      onOpenAuth();
      return;
    }
    if (stagedFiles.length === 0) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const savedPrefs = loadUiPrefs().studioOptions;
      await apiFetch('/api/batch/jobs', {
        method: 'POST',
        body: JSON.stringify({
          targetModel,
          items: stagedFiles.map((f) => ({ name: f.name, imageData: f.dataUrl })),
          options: {
            ...savedPrefs,
            targetModel,
          },
        }),
      });
      setStagedFiles([]);
      await loadJobs();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to enqueue batch job');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelJob = async (jobId: string) => {
    setErrorMsg(null);
    try {
      await apiFetch(`/api/batch/jobs/${jobId}/cancel`, { method: 'POST' });
      await loadJobs();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to cancel batch job.');
    }
  };

  const handleRetryItem = async (itemId: string) => {
    setErrorMsg(null);
    try {
      await apiFetch(`/api/batch/items/${itemId}/retry`, { method: 'POST', body: JSON.stringify({}) });
      await loadJobs();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to retry batch item.');
    }
  };

  const handleCopyPrompt = async (prompt: string, id: string) => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setErrorMsg('Clipboard access is blocked in this browser context.');
    }
  };

  const handleExportJob = (job: ServerBatchJob, format: 'txt' | 'json' | 'csv') => {
    const completed = job.items.filter((i) => i.status === 'completed' && i.result);
    if (completed.length === 0) return;

    let content = '';
    let mime = 'text/plain;charset=utf-8';
    if (format === 'txt') {
      content = completed
        .map(
          (item, idx) =>
            `# ${idx + 1}. ${item.name}\nPrompt:\n${
              (item.result?.prompts as any)?.[job.target_model] || item.result?.prompts.detailedPrompt
            }\n\nNegative:\n${item.result?.prompts.negativePrompt}\n---\n`
        )
        .join('\n');
    } else if (format === 'json') {
      mime = 'application/json';
      content = JSON.stringify(
        completed.map((i) => ({ file: i.name, analysis: i.result })),
        null,
        2
      );
    } else {
      mime = 'text/csv;charset=utf-8';
      const header = 'File,Score,Subject,Prompt,Negative\n';
      content =
        header +
        completed
          .map((i) => {
            const p = `"${(i.result?.prompts.detailedPrompt || '').replace(/"/g, '""')}"`;
            const n = `"${(i.result?.prompts.negativePrompt || '').replace(/"/g, '""')}"`;
            const s = `"${(i.result?.subject.mainSubject || '').replace(/"/g, '""')}"`;
            return `"${i.name}",${i.result?.quality.overallScore}%,${s},${p},${n}`;
          })
          .join('\n');
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PromptVision_Batch_${job.id}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 pb-20 overflow-x-hidden">
      <div className="border-b border-slate-800 bg-[#090e1a]/90 px-4 sm:px-6 lg:px-8 py-4">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600/20 text-emerald-400 shrink-0">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-white">Batch Processing Studio</h1>
              <p className="text-xs text-slate-400">Background job queue with retry, cancel, and bulk export</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={targetModel}
              onChange={(e) => {
                const nextModel = e.target.value as TargetModel;
                setTargetModel(nextModel);
                const prevOpts = loadUiPrefs().studioOptions;
                saveUiPrefs({ studioOptions: { ...prevOpts, targetModel: nextModel } });
              }}
              className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 min-h-[40px]"
            >
              <option value="midjourney">Midjourney v6.1</option>
              <option value="flux">FLUX.1</option>
              <option value="stablediffusion">Stable Diffusion</option>
              <option value="dalle">DALL-E 3</option>
              <option value="universal">Universal Master</option>
            </select>

            <button
              onClick={handleSubmitBatch}
              disabled={isSubmitting || stagedFiles.length === 0}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 min-h-[40px]"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{isSubmitting ? 'Enqueuing...' : user ? `Run Batch (${stagedFiles.length})` : 'Sign In & Run Batch'}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {errorMsg && (
          <div className="rounded-xl border border-rose-700/60 bg-rose-950/40 p-3.5 text-xs text-rose-200 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <label
          htmlFor="batch-file-upload"
          className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-800 bg-slate-900/30 p-8 sm:p-10 text-center hover:border-emerald-500/60 hover:bg-emerald-950/10 transition-colors cursor-pointer"
        >
          <input
            id="batch-file-upload"
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={handleFileUpload}
          />
          <div className="h-12 w-12 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center mb-3">
            <UploadCloud className="h-6 w-6" />
          </div>
          <h3 className="text-sm font-semibold text-white mb-1">Tap or Drop Multiple Images to Stage Batch</h3>
          <p className="text-xs text-slate-400">JPG, PNG, WEBP up to 25 MB each · Consumes 1 credit per analyzed image</p>
        </label>

        {/* Staged Files Ready to Enqueue */}
        {stagedFiles.length > 0 && (
          <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-white">Staged for Queue ({stagedFiles.length})</span>
              <button onClick={() => setStagedFiles([])} className="text-slate-400 hover:text-rose-400">
                Clear All
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {stagedFiles.map((f) => (
                <div key={f.id} className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img src={f.dataUrl} alt={f.name} className="h-11 w-11 rounded-lg object-cover shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white truncate">{f.name}</p>
                      <p className="text-[11px] font-mono text-slate-500">{(f.size / (1024 * 1024)).toFixed(2)} MB</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setStagedFiles((prev) => prev.filter((x) => x.id !== f.id))}
                    className="p-2 text-slate-500 hover:text-rose-400"
                    aria-label={`Remove ${f.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Active & Past Server Batch Jobs */}
        {!user ? (
          <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-200">Sign in to view and manage your batch processing queues</p>
            <button
              onClick={onOpenAuth}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
            >
              Sign In
            </button>
          </div>
        ) : serverJobs.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-8 text-center">
            <p className="text-sm font-semibold text-slate-300">No batch jobs submitted yet</p>
            <p className="text-xs text-slate-500 mt-1">Stage multiple images above and click Run Batch to begin background analysis.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {serverJobs.map((job) => (
              <div key={job.id} className="rounded-2xl border border-slate-800 bg-[#090e1a] p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
                  <div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-white">{job.id}</span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className="uppercase text-blue-400 font-semibold">{job.target_model}</span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className="capitalize text-slate-300">{job.status}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                      Completed {job.completed_items}/{job.total_items} · Failed {job.failed_items}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(job.status === 'queued' || job.status === 'processing') && (
                      <button
                        onClick={() => handleCancelJob(job.id)}
                        className="px-3 py-2 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-300 text-xs font-medium inline-flex items-center gap-1 min-h-[38px]"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Cancel</span>
                      </button>
                    )}
                    <button
                      onClick={() => handleExportJob(job, 'txt')}
                      disabled={job.completed_items === 0}
                      className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-mono text-slate-200 disabled:opacity-40 min-h-[38px]"
                    >
                      .TXT
                    </button>
                    <button
                      onClick={() => handleExportJob(job, 'json')}
                      disabled={job.completed_items === 0}
                      className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-mono text-slate-200 disabled:opacity-40 min-h-[38px]"
                    >
                      .JSON
                    </button>
                    <button
                      onClick={() => handleExportJob(job, 'csv')}
                      disabled={job.completed_items === 0}
                      className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-mono text-slate-200 disabled:opacity-40 min-h-[38px]"
                    >
                      .CSV
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {job.items.map((item) => {
                    const promptText = item.result
                      ? (item.result.prompts[job.target_model as keyof typeof item.result.prompts] as string) ||
                        item.result.prompts.detailedPrompt
                      : '';
                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-12 w-12 rounded-lg overflow-hidden bg-slate-900 shrink-0 border border-slate-800">
                            <PrivateImage src={item.previewUrl} alt={item.name} className="h-full w-full object-cover" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">{item.name}</p>
                            <p className="text-[11px] font-mono text-slate-500">
                              {(item.size / (1024 * 1024)).toFixed(2)} MB
                              {item.result && ` · ${item.result.quality.overallScore}% completeness`}
                            </p>
                            {item.error && <p className="text-[11px] text-rose-400 mt-0.5">{item.error}</p>}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 justify-end">
                          {item.status === 'completed' && item.result && (
                            <>
                              <span className="inline-flex items-center gap-1 text-xs text-emerald-400 font-medium">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Ready</span>
                              </span>
                              <button
                                onClick={() => handleCopyPrompt(promptText, item.id)}
                                className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 inline-flex items-center gap-1 min-h-[38px]"
                              >
                                {copiedId === item.id ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                                <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                              </button>
                              <button
                                onClick={() => onInspectResultInStudio(item.result!)}
                                className="px-3 py-2 rounded-lg bg-blue-600/20 border border-blue-500/40 text-[11px] text-blue-300 inline-flex items-center gap-1 min-h-[38px]"
                              >
                                <span>Inspect</span>
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            </>
                          )}
                          {item.status === 'processing' && (
                            <span className="inline-flex items-center gap-1.5 text-xs text-blue-400">
                              <Clock className="h-3.5 w-3.5 animate-spin" />
                              <span>Processing ({item.progress}%)</span>
                            </span>
                          )}
                          {item.status === 'pending' && (
                            <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                              <Clock className="h-3.5 w-3.5" />
                              <span>Queued</span>
                            </span>
                          )}
                          {item.status === 'failed' && (
                            <button
                              onClick={() => handleRetryItem(item.id)}
                              className="px-3 py-2 rounded-lg bg-amber-950/60 border border-amber-700 text-amber-300 text-xs inline-flex items-center gap-1 min-h-[38px]"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>Retry</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
