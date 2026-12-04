import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, setAccessToken, getAccessToken, refresh } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // restore the session from the refresh cookie on first load
  useEffect(() => {
    (async () => {
      try {
        if (await refresh()) {
          const { user, mailEnabled } = await api('/auth/me');
          setUser({ ...user, mailEnabled });
        }
      } catch {
        /* no session */
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const login = useCallback(async (email, password) => {
    const data = await api('/auth/login', { method: 'POST', body: { email, password } });
    setAccessToken(data.accessToken);
    setUser({ ...data.user, mailEnabled: data.mailEnabled });
    return data.user;
  }, []);

  const register = useCallback(async (name, email, password, universityId) => {
    const data = await api('/auth/register', { method: 'POST', body: { name, email, password, universityId } });
    setAccessToken(data.accessToken);
    setUser({ ...data.user, mailEnabled: data.mailEnabled });
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      /* ignore */
    }
    setAccessToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, getAccessToken }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
