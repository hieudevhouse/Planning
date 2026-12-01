export interface SessionUser {
  id: string;
  email: string;
  name?: string;
  role?: string;
  status?: string;
}

const TOKEN_KEY = 'accessToken';
const USER_KEY = 'user';

export function getAccessToken(): string | null {
  return typeof window === 'undefined' ? null : window.localStorage.getItem(TOKEN_KEY);
}

export function getSessionUser(): SessionUser | null {
  if (!getAccessToken()) return null;

  const storedUser = window.localStorage.getItem(USER_KEY);
  return storedUser ? JSON.parse(storedUser) : null;
}

export function saveSession(accessToken: string, user: SessionUser) {
  window.localStorage.setItem(TOKEN_KEY, accessToken);
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
}
