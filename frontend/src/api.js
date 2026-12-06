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
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export function formatGhs(amount) {
  const num = Number(amount || 0);
  return `₵${num.toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
