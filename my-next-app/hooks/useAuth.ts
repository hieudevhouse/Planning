import { useState, useEffect } from 'react';
import { clearSession, getSessionUser, type SessionUser } from '../lib/session';

export const useAuth = () => {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    function readSession() {
      try {
        setUser(getSessionUser());
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    }
    function syncSession(event: StorageEvent) {
      if (event.key === 'accessToken' || event.key === 'user' || event.key === null) readSession();
    }
    readSession();
    window.addEventListener('storage', syncSession);
    return () => window.removeEventListener('storage', syncSession);
  }, []);

  const logout = () => {
    clearSession();
    setUser(null);
  };

  return { user, loading, logout };
};
