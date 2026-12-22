import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, clearStoredAuth, getStoredAuth, setStoredAuth } from '../lib/api';
import { disconnectSocket } from '../lib/socket';
import type { AuthResponse, User } from '../lib/types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (login: string, password: string) => Promise<User>;
  register: (input: { email: string; username: string; name?: string; password: string }) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  applyAuth: (auth: AuthResponse) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => getStoredAuth()?.user ?? null);
  const [loading, setLoading] = useState(true);

  const applyAuth = useCallback((auth: AuthResponse) => {
    setStoredAuth({ accessToken: auth.accessToken, refreshToken: auth.refreshToken, user: auth.user });
    setUser(auth.user);
  }, []);

  const refreshUser = useCallback(async () => {
    if (!getStoredAuth()) {
      setUser(null);
      return;
    }
    try {
      const profile = await api.auth.me();
      setUser(profile);
      const stored = getStoredAuth();
      if (stored) {
        setStoredAuth({ ...stored, user: profile });
      }
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!getStoredAuth()) {
        if (active) {
          setLoading(false);
        }
        return;
      }
      try {
        const profile = await api.auth.me();
        if (active) {
          setUser(profile);
          const stored = getStoredAuth();
          if (stored) {
            setStoredAuth({ ...stored, user: profile });
          }
        }
      } catch {
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onExpired = () => {
      disconnectSocket();
      setUser(null);
    };
    const onUpdated = (event: Event) => {
      const detail = (event as CustomEvent<User>).detail;
      if (detail) {
        setUser(detail);
      }
    };
    window.addEventListener('auth:expired', onExpired);
    window.addEventListener('auth:updated', onUpdated as EventListener);
    return () => {
      window.removeEventListener('auth:expired', onExpired);
      window.removeEventListener('auth:updated', onUpdated as EventListener);
    };
  }, []);

  const login = useCallback(
    async (loginValue: string, password: string) => {
      const auth = await api.auth.login({ login: loginValue, password });
      applyAuth(auth);
      return auth.user;
    },
    [applyAuth],
  );

  const register = useCallback(
    async (input: { email: string; username: string; name?: string; password: string }) => {
      const auth = await api.auth.register(input);
      applyAuth(auth);
      return auth.user;
    },
    [applyAuth],
  );

  const logout = useCallback(async () => {
    const stored = getStoredAuth();
    try {
      if (stored?.refreshToken) {
        await api.auth.logout(stored.refreshToken);
      }
    } catch {}
    clearStoredAuth();
    disconnectSocket();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, logout, refreshUser, applyAuth }),
    [user, loading, login, register, logout, refreshUser, applyAuth],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return context;
}
