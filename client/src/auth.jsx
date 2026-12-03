import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { api } from './api.js';
import { Spinner } from './components/ui.jsx';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [session, setSession] = useState({ user: null, scope: null, expiresAt: null });
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null); // e.g. "Your session has expired"
  const timer = useRef();

  const refresh = useCallback(async () => {
    try {
      const data = await api('/auth/me', { silent: true });
      setSession(data);
      return data;
    } catch {
      setSession({ user: null, scope: null, expiresAt: null });
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  // The API says the session ended (expired, suspended, signed out elsewhere).
  useEffect(() => {
    const onEnded = (event) => {
      setNotice(event.detail.message);
      refresh();
    };
    window.addEventListener('session-ended', onEnded);
    return () => window.removeEventListener('session-ended', onEnded);
  }, [refresh]);

  // Sign out on screen at the moment the session expires, not on the next click.
  useEffect(() => {
    clearTimeout(timer.current);
    if (!session.expiresAt) return undefined;
    const ms = new Date(session.expiresAt).getTime() - Date.now();
    timer.current = setTimeout(() => {
      setNotice('Your session has expired. Sign in again.');
      setSession({ user: null, scope: null, expiresAt: null });
    }, Math.max(ms, 0) + 500);
    return () => clearTimeout(timer.current);
  }, [session.expiresAt]);

  const value = useMemo(() => ({
    ...session,
    loading,
    notice,
    clearNotice: () => setNotice(null),
    refresh,
    async login(email, password, { admin = false } = {}) {
      const data = await api(admin ? '/auth/admin/login' : '/auth/login', { method: 'POST', body: { email, password }, silent: true });
      setNotice(null);
      setSession(data);
      return data;
    },
    async logout() {
      await api('/auth/logout', { method: 'POST' }).catch(() => {});
      setSession({ user: null, scope: null, expiresAt: null });
    },
  }), [session, loading, notice, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Route guards. These only decide what to *show*; the real protection is on
 * the server, which re-checks role and approval on every request.
 */
export function RequireAgent() {
  const { user, scope, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Spinner label="Checking your session" />;
  if (!user || user.role !== 'agent' || scope !== 'full') {
    if (user?.role === 'qc_admin') return <Navigate to="/admin" replace />;
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  if (user.agencyStatus !== 'approved') return <Navigate to="/application" replace />;
  return <Outlet />;
}

export function RequireAdmin() {
  const { user, scope, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Spinner label="Checking your session" />;
  if (!user || user.role !== 'qc_admin' || scope !== 'full') {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}
