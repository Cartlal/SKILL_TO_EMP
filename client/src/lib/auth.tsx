import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { SessionUser, UserRole } from 'shared';
import { ApiError, get, post } from './api';

export type Lang = 'en' | 'kn' | 'hi';

interface AuthState {
  user: SessionUser | null;
  ready: boolean;
  lang: Lang;
  setLang: (l: Lang) => void;
  login: (email: string, password: string, role: UserRole, keepSignedIn: boolean) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem('lang') as Lang | null) ?? 'en');

  useEffect(() => {
    get<{ user: SessionUser }>('/auth/me')
      .then((d) => setUser(d.user))
      .catch((err: unknown) => {
        if (!(err instanceof ApiError && err.status === 401)) console.warn('Session check failed', err);
      })
      .finally(() => setReady(true));
  }, []);

  const changeLang = useCallback((l: Lang) => {
    setLang(l);
    localStorage.setItem('lang', l);
  }, []);

  const login = useCallback(async (email: string, password: string, role: UserRole, keepSignedIn: boolean) => {
    const d = await post<{ user: SessionUser }>('/auth/login', { email, password, role, keepSignedIn });
    setUser(d.user);
  }, []);

  const logout = useCallback(async () => {
    await post('/auth/logout').catch(() => undefined);
    setUser(null);
  }, []);

  return <AuthContext.Provider value={{ user, ready, lang, setLang: changeLang, login, logout }}>{children}</AuthContext.Provider>;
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
  institution: '/institution',
  admin: '/admin'
};
