import {useState, type FormEvent} from 'react';
import {ArrowLeft, Lock} from 'lucide-react';
import {apiRequest} from '../api';
import type {AuthUser} from '../types';

interface AuthViewProps {
  hasUsers: boolean;
  onBack: () => void;
  onAuthenticated: (token: string, user: AuthUser) => void;
  onNotify: (msg: string, kind?: 'success' | 'error' | 'info') => void;
}

export function AuthView({hasUsers, onBack, onAuthenticated, onNotify}: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>(hasUsers ? 'login' : 'register');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');

    if (mode === 'register' && password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        const res = await apiRequest<{token: string; user: AuthUser}>('/api/auth/login', null, {
          method: 'POST',
          body: JSON.stringify({username, password}),
        });
        onNotify(`Signed in as ${res.user.fullName}`, 'success');
        onAuthenticated(res.token, res.user);
      } else {
        const res = await apiRequest<{token: string; user: AuthUser}>('/api/auth/register', null, {
          method: 'POST',
          body: JSON.stringify({full_name: fullName, username, email, password}),
        });
        onNotify(`Account created for ${res.user.fullName}`, 'success');
        onAuthenticated(res.token, res.user);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0B1120] text-[#F1F5F9] flex items-center justify-center p-6">
      <div className="glass-surface-elevated w-full max-w-md rounded-2xl p-8">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white mb-6 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Landing Page</span>
        </button>

        <div className="flex items-center gap-2.5 mb-2">
          <Lock className="h-5 w-5 text-[#F97316]" />
          <h1 className="text-2xl font-bold text-white">
            {mode === 'register' ? (hasUsers ? 'Create Operator Account' : 'Claim First Admin Account') : 'Admin Sign In'}
          </h1>
        </div>
        <p className="text-sm text-slate-400 mb-6">
          {mode === 'register'
            ? hasUsers
              ? 'Register a new FoodPulse AI operator account.'
              : 'No admin account exists yet. Create the initial admin login to manage orders, restaurants, and analytics.'
            : 'Sign in with your FoodPulse AI credentials to access protected analytics and CRUD tools.'}
        </p>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-900/90 border border-slate-800 mb-6">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMsg('');
            }}
            className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              mode === 'login' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setErrorMsg('');
            }}
            className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              mode === 'register' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Register
          </button>
        </div>

        {errorMsg && (
          <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Pavitra Suresh"
                className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white focus:border-[#F97316] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">
              {mode === 'login' ? 'Username or Email' : 'Username'}
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={mode === 'login' ? 'admin or operator@foodpulse.local' : 'pavitra_admin'}
              className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white focus:border-[#F97316] focus:outline-none"
            />
          </div>

          {mode === 'register' && (
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operator@foodpulse.local"
                className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white focus:border-[#F97316] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white focus:border-[#F97316] focus:outline-none"
            />
          </div>

          {mode === 'register' && (
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Confirm Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white focus:border-[#F97316] focus:outline-none"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-gradient-to-r from-[#F97316] to-[#FB7185] py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60 cursor-pointer"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'register'
                ? hasUsers
                  ? 'Create Account'
                  : 'Create Admin Account & Enter'
                : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
