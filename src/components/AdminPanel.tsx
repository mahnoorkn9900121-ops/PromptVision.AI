import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Users,
  Cpu,
  FileText,
  Activity,
  Sliders,
  TrendingUp,
  RefreshCw,
  Search,
  MessageSquare,
  AlertTriangle,
  CheckCircle2,
  Coins,
} from 'lucide-react';
import { UserProfile } from '../types';
import { apiFetch } from '../lib/api';

interface AdminPanelProps {
  user: UserProfile | null;
  onBackToApp: () => void;
}

type AdminTab = 'overview' | 'analytics' | 'users' | 'models' | 'logs' | 'feedback' | 'settings';

export const AdminPanel: React.FC<AdminPanelProps> = ({ user, onBackToApp }) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [searchUser, setSearchUser] = useState('');
  const [usersPage, setUsersPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [analytics, setAnalytics] = useState<any>(null);
  const [usersData, setUsersData] = useState<{ users: any[]; pagination: { total: number; page: number; limit: number } }>({
    users: [],
    pagination: { total: 0, page: 1, limit: 25 },
  });
  const [jobsList, setJobsList] = useState<any[]>([]);
  const [modelsData, setModelsData] = useState<{ models: any[]; providers: any[]; connectionStatus: any }>({
    models: [],
    providers: [],
    connectionStatus: null,
  });
  const [logsData, setLogsData] = useState<{ systemEvents: any[]; auditLogs: any[] }>({
    systemEvents: [],
    auditLogs: [],
  });
  const [feedbackList, setFeedbackList] = useState<any[]>([]);
  const [settingsForm, setSettingsForm] = useState<Record<string, string>>({
    credit_cost_per_analysis: '1',
    batch_max_items: '25',
    max_upload_size_mb: '25',
    default_retention_policy: 'user_controlled',
  });
  const [creditInputs, setCreditInputs] = useState<Record<string, string>>({});

  const showBanner = (type: 'ok' | 'err', text: string) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 4000);
  };

  const loadAllAdminData = async (pageOverride?: number) => {
    if (!user || user.role !== 'admin') return;
    setLoading(true);
    try {
      const targetPage = pageOverride ?? usersPage;
      const [anRes, usrRes, jobsRes, modRes, logRes, fbRes, setRes] = await Promise.all([
        apiFetch<any>('/api/admin/analytics'),
        apiFetch<any>(`/api/admin/users?page=${targetPage}&limit=25&search=${encodeURIComponent(searchUser)}`),
        apiFetch<{ jobs: any[] }>('/api/admin/jobs'),
        apiFetch<any>('/api/admin/models'),
        apiFetch<any>('/api/admin/logs?limit=50'),
        apiFetch<{ items: any[] }>('/api/admin/feedback'),
        apiFetch<{ settings: Record<string, string> }>('/api/admin/settings'),
      ]);
      setAnalytics(anRes);
      setUsersData(usrRes);
      setJobsList(jobsRes.jobs || []);
      setModelsData(modRes);
      setLogsData(logRes);
      setFeedbackList(fbRes.items || []);
      if (setRes.settings) {
        setSettingsForm((prev) => ({ ...prev, ...setRes.settings }));
      }
    } catch (err: any) {
      showBanner('err', err.message || 'Failed to load administrative records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'admin') {
      loadAllAdminData();
    }
  }, [user, usersPage]);

  if (!user || user.role !== 'admin') {
    return (
      <div className="min-h-screen bg-[#070b14] text-slate-100 p-6 flex items-center justify-center">
        <div className="max-w-md w-full rounded-2xl border border-rose-900/50 bg-[#090e1a] p-8 text-center space-y-4">
          <AlertTriangle className="h-10 w-10 text-rose-400 mx-auto" />
          <h2 className="text-lg font-bold text-white">Administrator Access Required</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Access to PromptVision AI administration endpoints is strictly protected by role-based access control.
          </p>
          <button
            onClick={onBackToApp}
            className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white min-h-[40px]"
          >
            Return to Studio
          </button>
        </div>
      </div>
    );
  }

  const handleSearchUsers = (e: React.FormEvent) => {
    e.preventDefault();
    setUsersPage(1);
    loadAllAdminData(1);
  };

  const handleUpdateUser = async (targetId: string, payload: Record<string, any>, successMsg: string) => {
    try {
      await apiFetch(`/api/admin/users/${targetId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      showBanner('ok', successMsg);
      await loadAllAdminData();
    } catch (err: any) {
      showBanner('err', err.message || 'Failed to update user.');
    }
  };

  const handleToggleModel = async (modelId: string, payload: { isEnabled?: boolean; isPrimary?: boolean }) => {
    try {
      await apiFetch(`/api/admin/models/${modelId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      showBanner('ok', 'Model configuration updated.');
      await loadAllAdminData();
    } catch (err: any) {
      showBanner('err', err.message || 'Failed to update model.');
    }
  };

  const handleUpdateFeedbackStatus = async (id: string, status: 'open' | 'reviewed' | 'resolved') => {
    try {
      await apiFetch(`/api/admin/feedback/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setFeedbackList((prev) => prev.map((f) => (f.id === id ? { ...f, status } : f)));
      showBanner('ok', `Ticket marked ${status}.`);
    } catch (err: any) {
      showBanner('err', err.message || 'Failed to update ticket.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ settings: settingsForm }),
      });
      showBanner('ok', 'Global platform settings saved and recorded in audit log.');
    } catch (err: any) {
      showBanner('err', err.message || 'Failed to save platform settings.');
    }
  };

  const successRate =
    analytics?.processing?.totalJobs > 0
      ? ((analytics.processing.completedJobs / analytics.processing.totalJobs) * 100).toFixed(1)
      : '—';

  const tabs: Array<{ id: AdminTab; label: string; icon: any }> = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'analytics', label: 'Breakdowns', icon: TrendingUp },
    { id: 'users', label: 'Users', icon: Users },
    { id: 'models', label: 'Models & APIs', icon: Cpu },
    { id: 'logs', label: 'Logs & Jobs', icon: FileText },
    { id: 'feedback', label: 'Support Inbox', icon: MessageSquare },
    { id: 'settings', label: 'Settings', icon: Sliders },
  ];

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 pb-20 overflow-x-hidden">
      {/* Header */}
      <div className="border-b border-purple-900/40 bg-[#0d1021] px-4 sm:px-6 lg:px-8 py-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-purple-600/20 text-purple-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-white tracking-tight">Administration Console</h1>
              <p className="text-xs text-slate-400">Live database metrics, RBAC user management, and provider configuration</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => loadAllAdminData()}
              disabled={loading}
              className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-slate-900 border border-slate-800 inline-flex items-center gap-1.5 min-h-[40px]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              onClick={onBackToApp}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-200 hover:text-white bg-slate-800 border border-slate-700 min-h-[40px]"
            >
              Exit to Studio
            </button>
          </div>
        </div>
      </div>

      {/* Subnav */}
      <div className="border-b border-slate-800 bg-[#090e1a]/80 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex items-center gap-2 overflow-x-auto text-xs py-2.5 scrollbar-none">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-medium whitespace-nowrap transition-colors min-h-[38px] ${
                  activeTab === tab.id
                    ? 'bg-purple-600/20 text-purple-300 border border-purple-500/40'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {banner && (
          <div
            className={`rounded-xl border p-3.5 flex items-center gap-2.5 text-xs ${
              banner.type === 'ok'
                ? 'border-emerald-800 bg-emerald-950/40 text-emerald-300'
                : 'border-rose-800 bg-rose-950/40 text-rose-300'
            }`}
          >
            {banner.type === 'ok' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertTriangle className="h-4 w-4 shrink-0" />}
            <span>{banner.text}</span>
          </div>
        )}

        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-5">
                <span className="text-xs text-slate-400 block mb-1">Registered Users</span>
                <div className="text-2xl font-extrabold text-white font-mono tabular-nums">
                  {analytics?.users?.total ?? 0}
                </div>
                <div className="text-[11px] text-emerald-400 mt-1">
                  {analytics?.users?.active ?? 0} active · +{analytics?.users?.newLast7Days ?? 0} last 7d
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-5">
                <span className="text-xs text-slate-400 block mb-1">Analysis Jobs</span>
                <div className="text-2xl font-extrabold text-white font-mono tabular-nums">
                  {analytics?.processing?.totalJobs ?? 0}
                </div>
                <div className="text-[11px] text-blue-400 mt-1">
                  {analytics?.processing?.totalPrompts ?? 0} prompts synthesized
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-5">
                <span className="text-xs text-slate-400 block mb-1">Job Completion Rate</span>
                <div className="text-2xl font-extrabold text-emerald-400 font-mono tabular-nums">
                  {successRate === '—' ? '—' : `${successRate}%`}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Avg Duration: {analytics?.processing?.avgDurationMs ?? 0}ms
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-5">
                <span className="text-xs text-slate-400 block mb-1">Credit Consumption</span>
                <div className="text-2xl font-extrabold text-amber-400 font-mono tabular-nums">
                  {analytics?.credits?.consumed ?? 0}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {analytics?.credits?.remaining ?? 0} credits remaining across accounts
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-6 space-y-4">
                <h3 className="text-sm font-bold text-white">Recent System Events</h3>
                {logsData.systemEvents.length === 0 ? (
                  <p className="text-xs text-slate-500">No system events recorded yet.</p>
                ) : (
                  <div className="space-y-2 font-mono text-xs">
                    {logsData.systemEvents.slice(0, 6).map((ev: any) => (
                      <div key={ev.id} className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-950 border border-slate-800/80">
                        <span className="text-slate-500 text-[11px] shrink-0">
                          {new Date(ev.created_at).toLocaleTimeString()}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                            ev.level === 'error'
                              ? 'bg-rose-950 text-rose-300'
                              : ev.level === 'security'
                              ? 'bg-purple-950 text-purple-300'
                              : 'bg-blue-950 text-blue-300'
                          }`}
                        >
                          {ev.level}
                        </span>
                        <span className="text-slate-300 break-words">{ev.message}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-6 space-y-4">
                <h3 className="text-sm font-bold text-white">Recent Analysis Jobs</h3>
                {jobsList.length === 0 ? (
                  <p className="text-xs text-slate-500">No image analysis jobs have been run yet.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {jobsList.slice(0, 6).map((job: any) => (
                      <div key={job.id} className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-slate-950 border border-slate-800/80">
                        <div className="min-w-0">
                          <div className="font-medium text-white truncate">{job.original_filename}</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {job.user_email} · {job.model_code}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase shrink-0 ${
                            job.status === 'completed'
                              ? 'bg-emerald-950 text-emerald-300'
                              : job.status === 'failed'
                              ? 'bg-rose-950 text-rose-300'
                              : 'bg-blue-950 text-blue-300'
                          }`}
                        >
                          {job.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ANALYTICS BREAKDOWNS */}
        {activeTab === 'analytics' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-6 space-y-4">
              <h3 className="text-sm font-bold text-white">Analyzed Image Categories (Live DB)</h3>
              {!analytics?.categoryBreakdown?.length ? (
                <p className="text-xs text-slate-500">No analyzed categories recorded yet.</p>
              ) : (
                <div className="space-y-3 text-xs">
                  {analytics.categoryBreakdown.map((item: any, idx: number) => {
                    const max = Math.max(...analytics.categoryBreakdown.map((c: any) => Number(c.count)), 1);
                    const pct = Math.round((Number(item.count) / max) * 100);
                    return (
                      <div key={idx} className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-slate-300">{item.category}</span>
                          <span className="font-mono tabular-nums text-slate-400">{item.count}</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                          <div className="h-full bg-purple-500 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-6 space-y-4">
              <h3 className="text-sm font-bold text-white">Vision Models Executed (Live DB)</h3>
              {!analytics?.modelBreakdown?.length ? (
                <p className="text-xs text-slate-500">No model execution data recorded yet.</p>
              ) : (
                <div className="space-y-3 text-xs">
                  {analytics.modelBreakdown.map((item: any, idx: number) => {
                    const max = Math.max(...analytics.modelBreakdown.map((m: any) => Number(m.count)), 1);
                    const pct = Math.round((Number(item.count) / max) * 100);
                    return (
                      <div key={idx} className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-slate-300 font-mono">{item.model_code}</span>
                          <span className="font-mono tabular-nums text-slate-400">{item.count}</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                          <div className="h-full bg-blue-500 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-6 space-y-3 md:col-span-2">
              <h3 className="text-sm font-bold text-white">API Traffic & Storage Footprint</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs pt-2">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-slate-400 text-[11px]">Stored Images</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-white mt-1">
                    {analytics?.processing?.totalUploads ?? 0}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-slate-400 text-[11px]">Disk Footprint</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-white mt-1">
                    {((analytics?.processing?.storageBytes ?? 0) / (1024 * 1024)).toFixed(2)} MB
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-slate-400 text-[11px]">Logged API Calls</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-white mt-1">
                    {analytics?.api?.totalRequests ?? 0}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-slate-400 text-[11px]">4xx/5xx Responses</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-amber-400 mt-1">
                    {analytics?.api?.errorRequests ?? 0}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: USER MANAGEMENT */}
        {activeTab === 'users' && (
          <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-white">User Directory & Role Access</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Showing {usersData.users.length} of {usersData.pagination.total} accounts
                </p>
              </div>

              <form onSubmit={handleSearchUsers} className="flex gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search email or name..."
                    value={searchUser}
                    onChange={(e) => setSearchUser(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 pl-9 pr-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-purple-500 min-h-[40px]"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white min-h-[40px]"
                >
                  Search
                </button>
              </form>
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="pb-3">User</th>
                    <th className="pb-3">Role</th>
                    <th className="pb-3">Plan</th>
                    <th className="pb-3">Credits</th>
                    <th className="pb-3">Status</th>
                    <th className="pb-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-300">
                  {usersData.users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-900/40">
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-white">{u.display_name || u.email}</div>
                        <div className="text-[11px] text-slate-500">{u.email}</div>
                      </td>
                      <td className="py-3 pr-3">
                        <button
                          onClick={() =>
                            handleUpdateUser(
                              u.id,
                              { roleId: u.role_id === 'admin' ? 'user' : 'admin' },
                              `Updated ${u.email} role.`
                            )
                          }
                          disabled={u.id === user.id}
                          title={u.id === user.id ? 'Cannot demote active self' : 'Click to toggle role'}
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                            u.role_id === 'admin'
                              ? 'bg-purple-950 text-purple-300 border border-purple-800'
                              : 'bg-slate-900 text-slate-400 border border-slate-800'
                          }`}
                        >
                          {u.role_id}
                        </button>
                      </td>
                      <td className="py-3 pr-3 capitalize">{u.plan_code || 'free'}</td>
                      <td className="py-3 pr-3 font-mono tabular-nums">
                        <div className="flex items-center gap-1.5">
                          <span>{u.balance ?? 0}</span>
                          <input
                            type="number"
                            placeholder="+/-"
                            value={creditInputs[u.id] || ''}
                            onChange={(e) => setCreditInputs((prev) => ({ ...prev, [u.id]: e.target.value }))}
                            className="w-16 rounded border border-slate-800 bg-slate-950 px-2 py-1 text-[11px] text-white"
                          />
                          <button
                            onClick={() => {
                              const delta = Number(creditInputs[u.id] || 0);
                              if (!delta) return;
                              handleUpdateUser(
                                u.id,
                                { creditDelta: delta, reason: `Admin adjustment (${delta >= 0 ? '+' : ''}${delta})` },
                                `Adjusted credits for ${u.email}.`
                              );
                              setCreditInputs((prev) => ({ ...prev, [u.id]: '' }));
                            }}
                            className="px-2 py-1 rounded bg-amber-950/60 border border-amber-800/60 text-amber-300 text-[10px] font-semibold"
                          >
                            Apply
                          </button>
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                            u.status === 'active'
                              ? 'text-emerald-400 bg-emerald-950/80'
                              : 'text-rose-400 bg-rose-950/80'
                          }`}
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          disabled={u.id === user.id}
                          onClick={() =>
                            handleUpdateUser(
                              u.id,
                              { status: u.status === 'active' ? 'suspended' : 'active' },
                              `Updated account status for ${u.email}.`
                            )
                          }
                          className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] text-slate-300 disabled:opacity-40"
                        >
                          {u.status === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile User Cards */}
            <div className="md:hidden space-y-3">
              {usersData.users.map((u) => (
                <div key={u.id} className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-white truncate">{u.display_name || u.email}</div>
                      <div className="text-[11px] text-slate-500 truncate">{u.email}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                        u.status === 'active' ? 'text-emerald-400 bg-emerald-950/80' : 'text-rose-400 bg-rose-950/80'
                      }`}
                    >
                      {u.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Role: {u.role_id} · Plan: {u.plan_code || 'free'}</span>
                    <span className="font-mono tabular-nums text-amber-400">{u.balance ?? 0} credits</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      disabled={u.id === user.id}
                      onClick={() =>
                        handleUpdateUser(
                          u.id,
                          { creditDelta: 25, reason: 'Admin quick grant +25' },
                          `Granted +25 credits to ${u.email}.`
                        )
                      }
                      className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-amber-300 inline-flex items-center gap-1 min-h-[38px]"
                    >
                      <Coins className="h-3.5 w-3.5" />
                      <span>+25 Credits</span>
                    </button>
                    <button
                      disabled={u.id === user.id}
                      onClick={() =>
                        handleUpdateUser(
                          u.id,
                          { status: u.status === 'active' ? 'suspended' : 'active' },
                          `Updated status for ${u.email}.`
                        )
                      }
                      className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-200 disabled:opacity-40 min-h-[38px]"
                    >
                      {u.status === 'active' ? 'Suspend' : 'Activate'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: AI MODELS & PROVIDERS */}
        {activeTab === 'models' && (
          <div className="space-y-6">
            {modelsData.connectionStatus && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {Object.entries(modelsData.connectionStatus).map(([key, info]: [string, any]) => (
                  <div key={key} className="rounded-xl border border-slate-800 bg-[#090e1a] p-4 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold uppercase text-slate-200">{key} Provider</span>
                      <span
                        className={`font-mono text-[11px] font-semibold ${
                          info.configured ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {info.configured ? 'CONNECTED' : 'UNCONFIGURED'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">{info.message}</p>
                    <div className="text-[10px] font-mono text-slate-500">Env: {info.envVar}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-6 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-white">Configured Vision & Prompt Synthesis Models</h3>
                <p className="text-xs text-slate-400 mt-0.5">Enable or promote primary vision models stored in database</p>
              </div>

              <div className="space-y-3">
                {modelsData.models.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-xl border border-slate-800 bg-slate-950"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-white">{m.display_name}</span>
                        <span className="text-[10px] font-mono text-slate-400">({m.model_code})</span>
                        {Boolean(m.is_primary) && (
                          <span className="px-1.5 py-0.5 rounded bg-blue-950 border border-blue-800 text-[10px] text-blue-300 font-bold">
                            PRIMARY
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                        Capability: {m.capability} · Avg Latency: {m.avg_latency_ms}ms
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {m.capability === 'vision_analysis' && !m.is_primary && (
                        <button
                          onClick={() => handleToggleModel(m.id, { isPrimary: true })}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-blue-300 hover:bg-slate-800 min-h-[36px]"
                        >
                          Set Primary
                        </button>
                      )}
                      <button
                        onClick={() => handleToggleModel(m.id, { isEnabled: !Boolean(m.is_enabled) })}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium min-h-[36px] ${
                          m.is_enabled ? 'bg-slate-800 text-slate-200' : 'bg-blue-600 text-white'
                        }`}
                      >
                        {m.is_enabled ? 'Disable' : 'Enable'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: AUDIT & SYSTEM LOGS */}
        {activeTab === 'logs' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-6 space-y-4">
              <h3 className="text-sm font-bold text-white">System Events ({logsData.systemEvents.length})</h3>
              <div className="space-y-2 font-mono text-xs max-h-[500px] overflow-y-auto">
                {logsData.systemEvents.map((ev: any) => (
                  <div key={ev.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-slate-500">
                      <span>[{ev.source}] · {ev.level.toUpperCase()}</span>
                      <span>{new Date(ev.created_at).toLocaleString()}</span>
                    </div>
                    <p className="text-slate-300 break-words">{ev.message}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-6 space-y-4">
              <h3 className="text-sm font-bold text-white">Immutable Admin Audit Trail ({logsData.auditLogs.length})</h3>
              {logsData.auditLogs.length === 0 ? (
                <p className="text-xs text-slate-500">No admin actions audited yet.</p>
              ) : (
                <div className="space-y-2 font-mono text-xs max-h-[500px] overflow-y-auto">
                  {logsData.auditLogs.map((log: any) => (
                    <div key={log.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                      <div className="flex items-center justify-between text-[10px] text-purple-300">
                        <span>{log.action}</span>
                        <span className="text-slate-500">{new Date(log.created_at).toLocaleString()}</span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Actor: {log.admin_email || log.admin_user_id} · Target: {log.target_type} ({log.target_id})
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 6: SUPPORT FEEDBACK */}
        {activeTab === 'feedback' && (
          <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-6 space-y-4">
            <h3 className="text-sm font-bold text-white">User Support & Feedback Tickets</h3>
            {feedbackList.length === 0 ? (
              <p className="text-xs text-slate-500">No support inquiries submitted yet.</p>
            ) : (
              <div className="space-y-3">
                {feedbackList.map((fb) => (
                  <div key={fb.id} className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-white">{fb.subject}</span>
                        <span className="text-slate-500 ml-2">
                          ({fb.email || 'Anonymous'}) · {fb.category}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          value={fb.status}
                          onChange={(e) => handleUpdateFeedbackStatus(fb.id, e.target.value as any)}
                          className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs text-slate-200"
                        >
                          <option value="open">Open</option>
                          <option value="reviewed">Reviewed</option>
                          <option value="resolved">Resolved</option>
                        </select>
                      </div>
                    </div>
                    <p className="text-slate-300 leading-relaxed">{fb.message}</p>
                    <div className="text-[10px] text-slate-500">{new Date(fb.created_at).toLocaleString()}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 7: SETTINGS */}
        {activeTab === 'settings' && (
          <form onSubmit={handleSaveSettings} className="rounded-2xl border border-slate-800 bg-[#090e1a] p-6 space-y-5 max-w-2xl">
            <div>
              <h3 className="text-sm font-bold text-white">Global Platform Settings</h3>
              <p className="text-xs text-slate-400 mt-0.5">Persisted directly in platform_settings and audited</p>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="text-slate-300 font-semibold block mb-1.5">Credit Cost Per Image Analysis</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={settingsForm.credit_cost_per_analysis || '1'}
                  onChange={(e) => setSettingsForm({ ...settingsForm, credit_cost_per_analysis: e.target.value })}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-200 min-h-[40px]"
                />
              </div>

              <div>
                <label className="text-slate-300 font-semibold block mb-1.5">Max Images Per Batch Job</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={settingsForm.batch_max_items || '25'}
                  onChange={(e) => setSettingsForm({ ...settingsForm, batch_max_items: e.target.value })}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-200 min-h-[40px]"
                />
              </div>

              <div>
                <label className="text-slate-300 font-semibold block mb-1.5">Max Upload Size (MB)</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={settingsForm.max_upload_size_mb || '25'}
                  onChange={(e) => setSettingsForm({ ...settingsForm, max_upload_size_mb: e.target.value })}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-200 min-h-[40px]"
                />
              </div>

              <div>
                <label className="text-slate-300 font-semibold block mb-1.5">Default User Image Retention Policy</label>
                <select
                  value={settingsForm.default_retention_policy || 'user_controlled'}
                  onChange={(e) => setSettingsForm({ ...settingsForm, default_retention_policy: e.target.value })}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-200 min-h-[40px]"
                >
                  <option value="user_controlled">User controlled explicit deletion</option>
                  <option value="ephemeral_session">Session-only ephemeral retention</option>
                  <option value="30_day_purge">30-day automatic purge</option>
                </select>
              </div>

              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs min-h-[42px]"
              >
                Save Platform Settings
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
