import { apiRequest, getAuthToken, setAuthToken } from './apiClient';

export interface User {
  email: string;
  displayName: string | null;
  photoURL: string | null;
}

const listeners = new Set<(user: User | null) => void>();

function notifyListeners(user: User | null) {
  listeners.forEach((cb) => cb(user));
}

export async function loginAdminWithCredentials(email: string, password: string): Promise<User> {
  const res = await apiRequest<{ token: string; user: User }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  setAuthToken(res.token);
  notifyListeners(res.user);
  return res.user;
}

export async function loginAdminWithGoogle(): Promise<User> {
  throw new Error('Google Sign-In is disabled. Please sign in with your admin email and password.');
}

export async function logoutAdmin(): Promise<void> {
  try {
    await apiRequest('/auth/logout', { method: 'POST' });
  } catch {
    // ignore network errors on logout
  }
  setAuthToken(null);
  notifyListeners(null);
}

export function subscribeToAuthChanges(callback: (user: User | null) => void) {
  listeners.add(callback);

  const token = getAuthToken();
  if (!token) {
    callback(null);
  } else {
    apiRequest<{ user: User | null }>('/auth/me')
      .then((res) => {
        if (!res.user) setAuthToken(null);
        callback(res.user);
      })
      .catch(() => {
        callback(null);
      });
  }

  return () => {
    listeners.delete(callback);
  };
}

export async function hashPin(pin: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(pin.trim());
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}
