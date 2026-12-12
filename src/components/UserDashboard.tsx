import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Coins,
  Layers,
  ArrowRight,
  CheckCircle2,
  History,
  Bookmark,
  Clock,
  Trash2,
} from 'lucide-react';
import { UserProfile, ImageAnalysisResult } from '../types';
import { apiFetch } from '../lib/api';
import {
  loadRecentActivities,
  clearRecentActivities,
  loadGuestLibrary,
  loadGuestHistory,
  RecentActivityItem,
} from '../lib/storage';
import { PrivateImage } from './PrivateImage';

interface UserDashboardProps {
  user: UserProfile | null;
  onOpenAuth: () => void;
  onNavigate: (view: string) => void;
  onOpenAnalysis: (analysis: ImageAnalysisResult) => void;
}

export const UserDashboard: React.FC<UserDashboardProps> = ({
  user,
  onOpenAuth,
  onNavigate,
  onOpenAnalysis,
}) => {
  const [recentHistory, setRecentHistory] = useState<any[]>([]);
  const [recentActivities, setRecentActivities] = useState<RecentActivityItem[]>(() => loadRecentActivities());
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setRecentActivities(loadRecentActivities());
  }, [user]);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    apiFetch<{ items: any[] }>('/api/history?page=1&limit=8')
      .then((res) => setRecentHistory(res.items || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user]);

  const handleClearActivities = () => {
    clearRecentActivities();
    setRecentActivities([]);
  };

  if (!user) {
    const guestLibrary = loadGuestLibrary();
    const guestHistory = loadGuestHistory();

    return (
      <div className="min-h-screen bg-[#070b14] text-slate-100 pb-20 overflow-x-hidden">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-6">
          <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-400">
                <Sparkles className="h-4 w-4" />
                <span>Creator Workspace Overview</span>
              </div>
              <h1 className="text-xl font-bold text-white">Local Session & Cloud Workspace</h1>
              <p className="text-xs text-slate-400 leading-relaxed">
                Sign in to unlock server-side Gemini image reverse engineering, private credit balances, batch queues, and cross-device prompt synchronization.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                onClick={onOpenAuth}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white min-h-[42px]"
              >
                Sign In / Create Account
              </button>
              <button
                onClick={() => onNavigate('studio')}
                className="px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-xs font-semibold text-slate-200 min-h-[42px]"
              >
                Open Studio
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-5">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                <span>Local Saved Prompts</span>
                <Bookmark className="h-4 w-4 text-amber-400" />
              </div>
              <div className="text-3xl font-extrabold text-white font-mono tabular-nums">{guestLibrary.length}</div>
              <button onClick={() => onNavigate('library')} className="text-[11px] text-blue-400 hover:underline mt-2">
                Browse local library
              </button>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-5">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                <span>Local Inspected Samples</span>
                <History className="h-4 w-4 text-blue-400" />
              </div>
              <div className="text-3xl font-extrabold text-white font-mono tabular-nums">{guestHistory.length}</div>
              <button onClick={() => onNavigate('history')} className="text-[11px] text-blue-400 hover:underline mt-2">
                View local session history
              </button>
            </div>
          </div>

          {recentActivities.length > 0 && (
            <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-indigo-400" />
                  <h2 className="text-sm font-bold text-white">Recent Browser Activities</h2>
                </div>
                <button
                  onClick={handleClearActivities}
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-400 min-h-[36px] px-2"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear Log</span>
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {recentActivities.slice(0, 6).map((act) => (
                  <button
                    key={act.id}
                    onClick={() => onNavigate(act.view)}
                    className="p-3 rounded-xl border border-slate-800 bg-slate-950/60 hover:border-slate-700 text-left flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{act.title}</p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {act.action} · {new Date(act.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const avgQuality =
    recentHistory.length > 0
      ? (recentHistory.reduce((acc, item) => acc + Number(item.overallScore || 0), 0) / recentHistory.length).toFixed(1)
      : '—';

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 pb-20 overflow-x-hidden">
      <div className="border-b border-slate-800 bg-[#090e1a]/90 px-4 sm:px-6 lg:px-8 py-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight">Welcome, {user.name}</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              {user.email} · <span className="capitalize text-blue-400 font-medium">{user.plan} Plan</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => onNavigate('studio')}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs inline-flex items-center gap-2 min-h-[40px]"
            >
              <Sparkles className="h-4 w-4" />
              <span>Analyze Image</span>
            </button>
            <button
              onClick={() => onNavigate('batch')}
              className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-200 font-semibold text-xs inline-flex items-center gap-2 min-h-[40px]"
            >
              <Layers className="h-4 w-4 text-emerald-400" />
              <span>Batch Studio</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Real Database KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-5">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
              <span>Images Analyzed</span>
              <Sparkles className="h-4 w-4 text-blue-400" />
            </div>
            <div className="text-3xl font-extrabold text-white font-mono tabular-nums">{user.imagesAnalyzed}</div>
            <div className="text-[11px] text-slate-500 mt-1">Recorded in private history</div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-5">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
              <span>Prompts Synthesized</span>
              <Layers className="h-4 w-4 text-indigo-400" />
            </div>
            <div className="text-3xl font-extrabold text-white font-mono tabular-nums">{user.promptsGenerated}</div>
            <div className="text-[11px] text-slate-500 mt-1">Multi-model prompt sets</div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-5">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
              <span>Credits Remaining</span>
              <Coins className="h-4 w-4 text-amber-400" />
            </div>
            <div className="text-3xl font-extrabold text-white font-mono tabular-nums">
              {user.creditsRemaining}
              <span className="text-sm font-normal text-slate-500"> / {user.totalCredits}</span>
            </div>
            <button onClick={() => onNavigate('credits')} className="text-[11px] text-blue-400 hover:underline mt-1">
              View credit ledger
            </button>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-5">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
              <span>Mean Prompt Completeness</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="text-3xl font-extrabold text-emerald-400 font-mono tabular-nums">
              {avgQuality === '—' ? '—' : `${avgQuality}%`}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">Across your recent analyses</div>
          </div>
        </div>

        {/* Recent Server Analyses */}
        <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-blue-400" />
              <h2 className="text-sm font-bold text-white">Recent Reverse-Engineered Images</h2>
            </div>
            <button
              onClick={() => onNavigate('history')}
              className="text-xs text-blue-400 hover:text-blue-300 font-medium inline-flex items-center gap-1"
            >
              <span>Full History</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          {loading ? (
            <div className="h-32 rounded-xl bg-slate-900/50 animate-pulse" />
          ) : recentHistory.length === 0 ? (
            <div className="py-12 text-center space-y-3 border border-dashed border-slate-800 rounded-xl px-4">
              <p className="text-sm font-semibold text-slate-300">No analyzed images yet</p>
              <p className="text-xs text-slate-500">Upload an image in the Studio to see your real analysis records and rubric scores here.</p>
              <button
                onClick={() => onNavigate('studio')}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white min-h-[38px]"
              >
                Open Studio
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {recentHistory.map((item) => (
                <div
                  key={item.id}
                  onClick={() => {
                    onOpenAnalysis(item.analysis);
                    onNavigate('studio');
                  }}
                  className="p-3 rounded-xl border border-slate-800 bg-slate-950/60 hover:border-slate-700 flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-12 w-12 rounded-lg overflow-hidden bg-slate-900 shrink-0">
                      <PrivateImage src={item.analysis.imageUrl} alt={item.analysis.imageName} className="h-full w-full object-cover" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{item.analysis.imageName}</p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {item.category} · <span className="font-mono text-emerald-400">{item.overallScore}%</span>
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-500 shrink-0" />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Local Session Activity Log */}
        {recentActivities.length > 0 && (
          <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-indigo-400" />
                <h2 className="text-sm font-bold text-white">Recent Browser Activity</h2>
              </div>
              <button
                onClick={handleClearActivities}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-400 min-h-[36px] px-2"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear Log</span>
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {recentActivities.slice(0, 6).map((act) => (
                <button
                  key={act.id}
                  onClick={() => onNavigate(act.view)}
                  className="p-3 rounded-xl border border-slate-800 bg-slate-950/60 hover:border-slate-700 text-left flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{act.title}</p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {act.action} · {new Date(act.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
