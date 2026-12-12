import React, { useState, useEffect } from 'react';
import {
  Settings,
  Coins,
  Bell,
  Lock,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  CreditCard,
  Shield,
} from 'lucide-react';
import { UserProfile, CreditTransaction, NotificationItem, ProvidersStatusResponse } from '../types';
import { apiFetch } from '../lib/api';

interface AccountSettingsViewProps {
  user: UserProfile | null;
  initialSection?: 'account' | 'credits';
  providerStatus: ProvidersStatusResponse | null;
  onOpenAuth: () => void;
  onRefreshUser: () => Promise<void>;
  onAccountDeleted: () => void;
}

export const AccountSettingsView: React.FC<AccountSettingsViewProps> = ({
  user,
  initialSection = 'account',
  providerStatus,
  onOpenAuth,
  onRefreshUser,
  onAccountDeleted,
}) => {
  const [section, setSection] = useState<'account' | 'credits' | 'notifications'>(initialSection);
  const [displayName, setDisplayName] = useState(user?.name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [retentionPolicy, setRetentionPolicy] = useState(user?.retentionPolicy || 'user_controlled');
  const [verificationCode, setVerificationCode] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [statusBanner, setStatusBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [transactions, setTransactions] = useState<CreditTransaction[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (user) {
      setDisplayName(user.name);
      setBio(user.bio || '');
      setRetentionPolicy(user.retentionPolicy || 'user_controlled');
      apiFetch<{ transactions: CreditTransaction[] }>('/api/credits')
        .then((res) => setTransactions(res.transactions || []))
        .catch(() => {});
      apiFetch<{ items: NotificationItem[] }>('/api/notifications')
        .then((res) => setNotifications(res.items || []))
        .catch(() => {});
    }
  }, [user]);

  if (!user) {
    return (
      <div className="min-h-screen bg-[#070b14] text-slate-100 p-6 flex items-center justify-center">
        <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-[#090e1a] p-8 text-center space-y-4">
          <Settings className="h-10 w-10 text-blue-400 mx-auto" />
          <h2 className="text-lg font-bold text-white">Account & Credit Ledger</h2>
          <p className="text-xs text-slate-400">Sign in to manage profile settings, data retention, credits, and subscriptions.</p>
          <button
            onClick={onOpenAuth}
            className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
          >
            Sign In
          </button>
        </div>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusBanner(null);
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ displayName, bio, retentionPolicy }),
      });
      await onRefreshUser();
      setStatusBanner({ type: 'ok', text: 'Profile and privacy retention preferences updated.' });
    } catch (err: any) {
      setStatusBanner({ type: 'err', text: err.message });
    }
  };

  const handleVerifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusBanner(null);
    try {
      await apiFetch('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ code: verificationCode }),
      });
      await onRefreshUser();
      setStatusBanner({ type: 'ok', text: 'Email address verified.' });
    } catch (err: any) {
      setStatusBanner({ type: 'err', text: err.message });
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusBanner(null);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setStatusBanner({ type: 'ok', text: 'Password updated successfully.' });
    } catch (err: any) {
      setStatusBanner({ type: 'err', text: err.message });
    }
  };

  const handleUpgradeAttempt = async (planCode: 'free' | 'starter' | 'pro' | 'business') => {
    setStatusBanner(null);
    try {
      const res = await apiFetch<{ message?: string }>('/api/subscriptions/checkout', {
        method: 'POST',
        body: JSON.stringify({ planCode }),
      });
      await onRefreshUser();
      setStatusBanner({ type: 'ok', text: res.message || `Updated plan to ${planCode}` });
    } catch (err: any) {
      setStatusBanner({ type: 'err', text: err.message });
    }
  };

  const handleDeleteAccount = async () => {
    setStatusBanner(null);
    setIsDeletingAccount(true);
    try {
      await apiFetch('/api/auth/account', { method: 'DELETE' });
      onAccountDeleted();
    } catch (err: any) {
      setStatusBanner({ type: 'err', text: err?.message || 'Unable to delete account right now.' });
      setConfirmDelete(false);
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const handleMarkNotificationRead = async (id: string) => {
    setStatusBanner(null);
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
    } catch (err: any) {
      setStatusBanner({ type: 'err', text: err?.message || 'Failed to update notification status.' });
    }
  };

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 pb-20 overflow-x-hidden">
      <div className="border-b border-slate-800 bg-[#090e1a]/90 px-4 sm:px-6 lg:px-8 py-4">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-sm font-bold text-white">Account, Privacy & Credits</h1>
            <p className="text-xs text-slate-400">{user.email} · {user.plan.toUpperCase()} Plan</p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-xs overflow-x-auto max-w-full">
            {[
              { id: 'account', label: 'Account & Security' },
              { id: 'credits', label: 'Credits & Billing' },
              { id: 'notifications', label: `Inbox (${notifications.filter((n) => !n.is_read).length})` },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setSection(t.id as any)}
                className={`px-3 py-2 rounded-md font-medium whitespace-nowrap min-h-[38px] ${
                  section === t.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {statusBanner && (
          <div
            className={`rounded-xl border p-3.5 text-xs flex items-center gap-2 ${
              statusBanner.type === 'ok'
                ? 'border-emerald-700/60 bg-emerald-950/40 text-emerald-200'
                : 'border-rose-700/60 bg-rose-950/40 text-rose-200'
            }`}
          >
            {statusBanner.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
            )}
            <span>{statusBanner.text}</span>
          </div>
        )}

        {section === 'account' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <form onSubmit={handleSaveProfile} className="rounded-2xl border border-slate-800 bg-[#090e1a] p-5 space-y-4">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Shield className="h-4 w-4 text-blue-400" />
                <span>Profile & Data Retention</span>
              </h2>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="text-slate-300 font-semibold block mb-1">Display Name</label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-200 min-h-[40px]"
                  />
                </div>
                <div>
                  <label className="text-slate-300 font-semibold block mb-1">Creative Bio</label>
                  <textarea
                    rows={2}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-200"
                  />
                </div>
                <div>
                  <label className="text-slate-300 font-semibold block mb-1">Uploaded Image Retention Policy</label>
                  <select
                    value={retentionPolicy}
                    onChange={(e) => setRetentionPolicy(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-200 min-h-[40px]"
                  >
                    <option value="user_controlled">Retain privately until manually deleted</option>
                    <option value="30_days">Auto-purge private uploads after 30 days</option>
                    <option value="ephemeral">Ephemeral session deletion</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold min-h-[40px]"
              >
                Save Preferences
              </button>
            </form>

            <div className="space-y-6">
              {!user.emailVerified && (
                <form onSubmit={handleVerifyEmail} className="rounded-2xl border border-amber-800/50 bg-[#090e1a] p-5 space-y-3">
                  <h3 className="text-sm font-bold text-amber-300">Verify Email Address</h3>
                  <p className="text-xs text-slate-400">Enter your verification token to confirm ownership of {user.email}.</p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      placeholder="Verification token"
                      value={verificationCode}
                      onChange={(e) => setVerificationCode(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs font-mono text-white"
                    />
                    <button type="submit" className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white">
                      Verify
                    </button>
                  </div>
                </form>
              )}

              <form onSubmit={handleChangePassword} className="rounded-2xl border border-slate-800 bg-[#090e1a] p-5 space-y-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Lock className="h-4 w-4 text-indigo-400" />
                  <span>Change Password</span>
                </h3>
                <input
                  type="password"
                  required
                  placeholder="Current password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white min-h-[40px]"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder="New password (min 8 chars)"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white min-h-[40px]"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold min-h-[40px]"
                >
                  Update Password
                </button>
              </form>

              <div className="rounded-2xl border border-rose-900/50 bg-rose-950/10 p-5 space-y-3">
                <h3 className="text-sm font-bold text-rose-400 flex items-center gap-2">
                  <Trash2 className="h-4 w-4" />
                  <span>Permanent Account Deletion</span>
                </h3>
                <p className="text-xs text-slate-400">
                  Deletes your account, private uploaded images, saved prompts, and analysis history permanently.
                </p>
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="px-4 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-700/60 text-xs font-semibold transition-colors min-h-[40px]"
                  >
                    Delete My Account
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleDeleteAccount}
                      disabled={isDeletingAccount}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors min-h-[40px]"
                    >
                      {isDeletingAccount ? 'Deleting...' : 'Confirm Permanent Deletion'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      disabled={isDeletingAccount}
                      className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors min-h-[40px]"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {section === 'credits' && (
          <div className="space-y-6">
            {/* Honest Payment Configuration Notice */}
            {!providerStatus?.providers.payments.configured && (
              <div className="rounded-xl border border-amber-700/60 bg-amber-950/30 p-4 text-xs text-amber-200 flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">Payment Provider Status: Unconfigured.</span>{' '}
                  <span>
                    {providerStatus?.providers.payments.message || 'Set STRIPE_SECRET_KEY on the server to process real subscription payments.'}
                  </span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-white flex items-center gap-2">
                    <Coins className="h-4 w-4 text-amber-400" />
                    <span>Credit Balance & Plan</span>
                  </h2>
                  <span className="font-mono tabular-nums text-lg font-bold text-amber-400">
                    {user.creditsRemaining} / {user.totalCredits}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Current Plan: <strong className="text-white uppercase">{user.plan}</strong>. Each single image analysis or comparison consumes 1 credit.
                </p>
                <div className="grid grid-cols-2 gap-2 pt-2">
                  {(['free', 'starter', 'pro', 'business'] as const).map((plan) => (
                    <button
                      key={plan}
                      onClick={() => handleUpgradeAttempt(plan)}
                      disabled={user.plan === plan}
                      className={`py-2 px-3 rounded-xl text-xs font-semibold capitalize border transition-colors ${
                        user.plan === plan
                          ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {user.plan === plan ? `${plan} (Active)` : `Switch to ${plan}`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-5 space-y-3">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-emerald-400" />
                  <span>Credit Transaction Ledger</span>
                </h2>
                {transactions.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">No credit transactions recorded yet.</p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {transactions.map((tx) => (
                      <div key={tx.id} className="flex items-center justify-between p-2.5 rounded-lg bg-slate-950 border border-slate-800/80 text-xs">
                        <div className="min-w-0 pr-2">
                          <p className="text-slate-200 truncate">{tx.reason}</p>
                          <p className="text-[10px] text-slate-500 font-mono">
                            {new Date(tx.created_at).toLocaleString()}
                          </p>
                        </div>
                        <div className="text-right font-mono tabular-nums shrink-0">
                          <span className={tx.delta >= 0 ? 'text-emerald-400' : 'text-amber-400'}>
                            {tx.delta >= 0 ? `+${tx.delta}` : tx.delta}
                          </span>
                          <span className="block text-[10px] text-slate-500">Bal: {tx.balance_after}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {section === 'notifications' && (
          <div className="rounded-2xl border border-slate-800 bg-[#090e1a] p-5 space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Bell className="h-4 w-4 text-blue-400" />
              <span>Notifications</span>
            </h2>
            {notifications.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">You have no notifications.</p>
            ) : (
              <div className="space-y-2">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-3.5 rounded-xl border text-xs flex items-start justify-between gap-3 ${
                      n.is_read ? 'border-slate-800/60 bg-slate-950/40 text-slate-400' : 'border-blue-800/60 bg-blue-950/20 text-slate-200'
                    }`}
                  >
                    <div>
                      <p className="font-semibold text-white">{n.title}</p>
                      <p className="mt-1">{n.body}</p>
                      <p className="text-[10px] font-mono text-slate-500 mt-1">{new Date(n.created_at).toLocaleString()}</p>
                    </div>
                    {!n.is_read && (
                      <button
                        onClick={() => handleMarkNotificationRead(n.id)}
                        className="text-[11px] text-blue-400 hover:text-blue-300 shrink-0"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
