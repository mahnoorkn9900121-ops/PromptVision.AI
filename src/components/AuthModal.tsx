import React, { useState, useEffect } from 'react';
import { Sparkles, X, Mail, Lock, User, ShieldCheck, KeyRound } from 'lucide-react';
import { UserProfile } from '../types';
import { apiFetch, setAuthToken } from '../lib/api';

interface AuthModalProps {
  isOpen: boolean;
  initialMode: 'signin' | 'signup';
  onClose: () => void;
  onLoginSuccess: (user: UserProfile) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  initialMode,
  onClose,
  onLoginSuccess,
}) => {
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot' | 'reset' | 'admin-claim'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [passcode, setPasscode] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [adminStatus, setAdminStatus] = useState<{ hasAdmin: boolean; passcodeConfigured: boolean }>({
    hasAdmin: false,
    passcodeConfigured: false,
  });

  useEffect(() => {
    setMode(initialMode);
    setErrorMsg(null);
    setInfoMsg(null);
  }, [initialMode, isOpen]);

  useEffect(() => {
    if (isOpen) {
      apiFetch<{ hasAdmin: boolean; passcodeConfigured: boolean }>('/api/auth/admin-bootstrap-status')
        .then((s) => setAdminStatus(s))
        .catch(() => {});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const mapServerUser = (u: any): UserProfile => ({
    id: u.id,
    name: u.displayName || u.email.split('@')[0],
    email: u.email,
    avatarUrl: u.avatarUrl || '',
    role: u.role === 'admin' ? 'admin' : 'user',
    plan: u.plan || 'free',
    creditsRemaining: u.creditsRemaining ?? 15,
    totalCredits: u.totalCredits ?? 15,
    imagesAnalyzed: u.imagesAnalyzed ?? 0,
    promptsGenerated: u.promptsGenerated ?? 0,
    emailVerified: Boolean(u.emailVerified),
    joinedDate: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      if (mode === 'signin') {
        const res = await apiFetch<{ token: string; user: any }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAuthToken(res.token);
        onLoginSuccess(mapServerUser(res.user));
        onClose();
      } else if (mode === 'signup') {
        const res = await apiFetch<{ token: string; user: any; verificationPreviewCode?: string }>('/api/auth/signup', {
          method: 'POST',
          body: JSON.stringify({ email, password, name }),
        });
        setAuthToken(res.token);
        onLoginSuccess(mapServerUser(res.user));
        onClose();
      } else if (mode === 'forgot') {
        const res = await apiFetch<{ message: string; resetPreviewCode?: string }>('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        setInfoMsg(
          res.resetPreviewCode
            ? `${res.message} Preview reset code (SMTP unconfigured): ${res.resetPreviewCode}`
            : res.message
        );
        setMode('reset');
      } else if (mode === 'reset') {
        await apiFetch('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ email, resetCode, newPassword: password }),
        });
        setInfoMsg('Password updated successfully. You can now sign in.');
        setMode('signin');
      } else if (mode === 'admin-claim') {
        const res = await apiFetch<{ token: string; user: any }>('/api/auth/claim-admin', {
          method: 'POST',
          body: JSON.stringify({ email, password, name, passcode }),
        });
        setAuthToken(res.token);
        onLoginSuccess(mapServerUser(res.user));
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Authentication failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-2xl border border-slate-800 bg-[#0d1424] p-6 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          aria-label="Close authentication modal"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="text-center mb-6">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-md mb-3">
            {mode === 'admin-claim' ? <ShieldCheck className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
          </div>
          <h3 className="text-lg font-bold text-white">
            {mode === 'signin' && 'Sign in to PromptVision AI'}
            {mode === 'signup' && 'Create Your Account'}
            {mode === 'forgot' && 'Recover Password'}
            {mode === 'reset' && 'Set New Password'}
            {mode === 'admin-claim' && 'Claim Administrator Access'}
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            {mode === 'signin' && 'Access your private image workspace, library, and credits'}
            {mode === 'signup' && 'Starts with 15 free reverse-engineering credits'}
            {mode === 'forgot' && 'Generate a timed password recovery token'}
            {mode === 'reset' && 'Enter your recovery code and new password (min 8 chars)'}
            {mode === 'admin-claim' &&
              (!adminStatus.hasAdmin
                ? 'First-run setup: claim the initial administrator account'
                : 'Enter the server ADMIN_BOOTSTRAP_PASSCODE to elevate an account')}
          </p>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 rounded-lg bg-rose-950/70 border border-rose-800/80 text-rose-200 text-xs">
            {errorMsg}
          </div>
        )}
        {infoMsg && (
          <div className="mb-4 p-3 rounded-lg bg-emerald-950/70 border border-emerald-800/80 text-emerald-200 text-xs break-words">
            {infoMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {(mode === 'signup' || mode === 'admin-claim') && (
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">Display Name</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  required={mode === 'signup'}
                  placeholder="Alex Rivera"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950/80 pl-10 pr-3.5 py-2.5 text-xs text-slate-200 placeholder-slate-600 focus:border-blue-500 focus:outline-none min-h-[42px]"
                />
              </div>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-slate-300 block mb-1">Email Address</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
              <input
                type="email"
                required
                placeholder="you@domain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-950/80 pl-10 pr-3.5 py-2.5 text-xs text-slate-200 placeholder-slate-600 focus:border-blue-500 focus:outline-none min-h-[42px]"
              />
            </div>
          </div>

          {mode === 'reset' && (
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">Reset Code</label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  required
                  placeholder="Enter reset token"
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950/80 pl-10 pr-3.5 py-2.5 text-xs font-mono text-slate-200 placeholder-slate-600 focus:border-blue-500 focus:outline-none min-h-[42px]"
                />
              </div>
            </div>
          )}

          {mode !== 'forgot' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-300">
                  {mode === 'reset' ? 'New Password' : 'Password'}
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => setMode('forgot')}
                    className="text-[11px] text-blue-400 hover:text-blue-300"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder="Minimum 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950/80 pl-10 pr-3.5 py-2.5 text-xs text-slate-200 placeholder-slate-600 focus:border-blue-500 focus:outline-none min-h-[42px]"
                />
              </div>
            </div>
          )}

          {mode === 'admin-claim' && adminStatus.passcodeConfigured && (
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">Admin Bootstrap Passcode</label>
              <input
                type="password"
                required
                placeholder="Server ADMIN_BOOTSTRAP_PASSCODE"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-950/80 px-3.5 py-2.5 text-xs text-slate-200 placeholder-slate-600 focus:border-purple-500 focus:outline-none min-h-[42px]"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className={`w-full py-2.5 rounded-xl text-white font-semibold text-xs shadow-md disabled:opacity-50 transition-colors min-h-[44px] ${
              mode === 'admin-claim'
                ? 'bg-purple-600 hover:bg-purple-500'
                : 'bg-blue-600 hover:bg-blue-500'
            }`}
          >
            {isSubmitting
              ? 'Processing...'
              : mode === 'signin'
              ? 'Sign In'
              : mode === 'signup'
              ? 'Create Account'
              : mode === 'forgot'
              ? 'Request Reset Code'
              : mode === 'reset'
              ? 'Update Password'
              : 'Claim Administrator Access'}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-slate-800/80 text-center text-xs text-slate-400 space-y-2">
          {mode === 'signin' ? (
            <p>
              Need an account?{' '}
              <button onClick={() => setMode('signup')} className="font-semibold text-blue-400 hover:text-blue-300">
                Sign Up
              </button>
            </p>
          ) : (
            <p>
              Already have an account?{' '}
              <button onClick={() => setMode('signin')} className="font-semibold text-blue-400 hover:text-blue-300">
                Sign In
              </button>
            </p>
          )}

          {(!adminStatus.hasAdmin || adminStatus.passcodeConfigured) && mode !== 'admin-claim' && (
            <p>
              <button
                type="button"
                onClick={() => setMode('admin-claim')}
                className="text-[11px] text-purple-400 hover:text-purple-300"
              >
                {!adminStatus.hasAdmin ? 'First-run Admin Setup' : 'Claim Admin with Passcode'}
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
