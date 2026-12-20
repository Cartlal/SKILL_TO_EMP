import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { RegisterRequest, SessionUser, UserRole } from 'shared';
import { readStoredLang, setUiLanguage, type SupportedLang } from '../i18n';
import { ApiError, get, post } from './api';
import { registerDesktopDeviceOnce } from './desktop';

export type Lang = SupportedLang;
export type ActiveRole = Exclude<UserRole, 'institution'>;

interface AuthState {
  user: SessionUser | null;
  ready: boolean;
  lang: Lang;
  setLang: (l: Lang) => void;
  login: (email: string, password: string, role: ActiveRole, keepSignedIn: boolean) => Promise<void>;
  register: (input: RegisterRequest) => Promise<void>;
  /** Reloads the signed-in user, for example after the profile steps are finished. */
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);
  const [lang, setLang] = useState<Lang>(() => readStoredLang());

  useEffect(() => {
    get<{ user: SessionUser }>('/auth/me')
      .then((d) => {
        if (d.user.role === 'institution') {
          void post('/auth/logout').catch(() => undefined);
          setUser(null);
          return;
        }
        setUser(d.user);
        if (d.user.role === 'learner') void registerDesktopDeviceOnce(d.user.id);
      })
      .catch((err: unknown) => {
        if (!(err instanceof ApiError && err.status === 401)) console.warn('Session check failed', err);
      })
      .finally(() => setReady(true));
  }, []);

  const changeLang = useCallback((l: Lang) => {
    setLang(l);
    setUiLanguage(l);
  }, []);

  const login = useCallback(async (email: string, password: string, role: ActiveRole, keepSignedIn: boolean) => {
    const d = await post<{ user: SessionUser }>('/auth/login', { email, password, role, keepSignedIn });
    setUser(d.user);
    if (d.user.role === 'learner') void registerDesktopDeviceOnce(d.user.id);
  }, []);

  const register = useCallback(async (input: RegisterRequest) => {
    const d = await post<{ user: SessionUser }>('/auth/register', input);
    setUser(d.user);
  }, []);

  const refresh = useCallback(async () => {
    const d = await get<{ user: SessionUser }>('/auth/me');
    if (d.user.role === 'institution') {
      await post('/auth/logout').catch(() => undefined);
      setUser(null);
      return;
    }
    setUser(d.user);
  }, []);

  const logout = useCallback(async () => {
    await post('/auth/logout').catch(() => undefined);
    setUser(null);
  }, []);

  return <AuthContext.Provider value={{ user, ready, lang, setLang: changeLang, login, register, refresh, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

/** The first page for each role after sign-in. */
export const HOME: Record<UserRole, string> = {
  learner: '/learner',
  recruiter: '/recruiter',
  institution: '/login',
  admin: '/admin'
};
