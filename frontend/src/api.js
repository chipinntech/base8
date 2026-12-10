import { supabase, isSupabaseConfigured } from './lib/supabase';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export async function apiFetch(path, options = {}) {
  let token = '';
  try {
    if (isSupabaseConfigured && supabase) {
      const { data } = await supabase.auth.getSession();
      token = data?.session?.access_token || '';
    }
    if (!token) {
      const raw = localStorage.getItem('base8_auth_user');
      if (raw) {
        const parsed = JSON.parse(raw);
        token = parsed.session?.access_token || '';
      }
    }
  } catch {}

  const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};
  const url = path.startsWith('http') ? path : `${API_BASE}${path}`;

  const res = await fetch(url, {
    ...options,
    // After options, so a request's own headers never drop the sign-in token
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
      ...authHeaders,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export function formatGhs(amount) {
  const num = Number(amount || 0);
  return `₵${num.toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
