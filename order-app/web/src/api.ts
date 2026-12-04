export const DEFAULT_API_URL =
  (import.meta as any).env?.VITE_API_URL || 'http://localhost:3000';

const API_URL_KEY = 'mw_order_api_url';
const TOKEN_KEY = 'mw_order_token';
const USER_KEY = 'mw_order_user';

export function getApiUrl(): string {
  const saved = localStorage.getItem(API_URL_KEY);
  return (saved && saved.trim() ? saved.trim() : DEFAULT_API_URL).replace(/\/+$/, '');
}

export function setApiUrl(url: string) {
  const clean = (url || DEFAULT_API_URL).trim().replace(/\/+$/, '');
  localStorage.setItem(API_URL_KEY, clean || DEFAULT_API_URL);
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getSavedUser(): any | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(token: string, user: any) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user || {}));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export async function apiRequest<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const baseUrl = getApiUrl();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && path !== '/auth/login') {
    clearSession();
    throw new Error('SESSION_EXPIRED');
  }

  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!res.ok) {
    const msg =
      (data && (Array.isArray(data.message) ? data.message.join(', ') : data.message)) ||
      `Request failed (${res.status})`;
    throw new Error(msg);
  }

  return data as T;
}

