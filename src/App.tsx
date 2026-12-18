import {useCallback, useEffect, useState} from 'react';
import {apiRequest} from './api';
import {AuthView} from './components/AuthView';
import {DashboardShell} from './components/DashboardShell';
import {LandingPage} from './components/LandingPage';
import type {AuthUser, ToastItem} from './types';

type AppScreen = 'landing' | 'auth' | 'dashboard';

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('landing');
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [hasUsers, setHasUsers] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, kind: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, {id, message, kind}]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  useEffect(() => {
    apiRequest<{has_users: boolean}>('/api/auth/status', null)
      .then((res) => setHasUsers(res.has_users))
      .catch(() => {});
  }, []);

  function handleExploreDashboard() {
    if (authToken && authUser) {
      setScreen('dashboard');
    } else {
      apiRequest<{has_users: boolean}>('/api/auth/status', null)
        .then((res) => setHasUsers(res.has_users))
        .catch(() => {});
      setScreen('auth');
    }
  }

  function handleAuthenticated(token: string, user: AuthUser) {
    setAuthToken(token);
    setAuthUser(user);
    setHasUsers(true);
    setScreen('dashboard');
  }

  function handleSignOut() {
    setAuthToken(null);
    setAuthUser(null);
    setScreen('landing');
    notify('Signed out of FoodPulse AI console.', 'info');
  }

  return (
    <>
      {/* Global Toast Notifications */}
      <div className="fixed top-4 right-4 z-[60] flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-xl border px-4 py-2.5 text-xs font-medium shadow-lg backdrop-blur-md ${
              t.kind === 'error'
                ? 'border-rose-500/40 bg-rose-950/90 text-rose-200'
                : t.kind === 'info'
                  ? 'border-sky-500/40 bg-slate-900/95 text-sky-200'
                  : 'border-emerald-500/40 bg-emerald-950/90 text-emerald-200'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>

      {screen === 'landing' && (
        <LandingPage onExploreDashboard={handleExploreDashboard} onNotify={notify} />
      )}

      {screen === 'auth' && (
        <AuthView
          hasUsers={hasUsers}
          onBack={() => setScreen('landing')}
          onAuthenticated={handleAuthenticated}
          onNotify={notify}
        />
      )}

      {screen === 'dashboard' && authToken && authUser && (
        <DashboardShell
          token={authToken}
          user={authUser}
          onSignOut={handleSignOut}
          onBackToLanding={() => setScreen('landing')}
          onNotify={notify}
        />
      )}
    </>
  );
}
