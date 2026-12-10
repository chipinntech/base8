import { createContext, useContext, useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { apiFetch } from '../api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  const [merchant, setMerchant] = useState(null);
  const [loading, setLoading] = useState(true);

  // Sync or fetch merchant profile for a verified Supabase user
  async function syncMerchantProfile(supaUser, password = '', brandName = '', phone = '') {
    if (!supaUser) return null;
    try {
      const finalBrand = brandName || supaUser.user_metadata?.brand_name || supaUser.email?.split('@')[0] || 'My Brand';
      const finalPhone = phone || supaUser.user_metadata?.phone || supaUser.user_metadata?.whatsapp_number || '233240000000';
      
      const res = await apiFetch('/api/auth/supabase-sync', {
        method: 'POST',
        body: JSON.stringify({
          userId: supaUser.id,
          email: supaUser.email,
          brandName: finalBrand,
          phone: finalPhone,
          password: password,
        }),
      });
      if (res?.customer) {
        setMerchant(res.customer);
        return res.customer;
      }
    } catch (err) {
      console.warn('[AuthContext] syncMerchantProfile warning:', err.message);
    }
    return null;
  }

  useEffect(() => {
    let mounted = true;

    async function initializeAuth() {
      try {
        if (isSupabaseConfigured && supabase) {
          // 1. Get current Supabase session
          const { data: { session: currentSession }, error } = await supabase.auth.getSession();
          if (error) console.warn('[AuthContext] getSession notice:', error.message);

          if (mounted && currentSession?.user) {
            setSession(currentSession);
            setUser(currentSession.user);
            await syncMerchantProfile(currentSession.user);
          } else if (mounted) {
            // Signed in with a Base 8 account (not Supabase): restore it so a reload keeps you signed in
            const raw = localStorage.getItem('base8_auth_user');
            if (raw) {
              const parsed = JSON.parse(raw);
              setUser(parsed.user);
              setSession(parsed.session);
              setMerchant(parsed.merchant);
            }
          }
        } else {
          // Fallback to local storage if Supabase is offline
          const raw = localStorage.getItem('base8_auth_user');
          if (raw && mounted) {
            const parsed = JSON.parse(raw);
            setUser(parsed.user);
            setSession(parsed.session);
            setMerchant(parsed.merchant);
          }
        }
      } catch (err) {
        console.error('[AuthContext] Initialization error:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    initializeAuth();

    // 2. Listen to real Supabase auth state changes
    let subscription = null;
    if (isSupabaseConfigured && supabase) {
      const { data } = supabase.auth.onAuthStateChange(async (event, newSession) => {
        console.log('[AuthContext Event]:', event, newSession?.user?.email);
        if (!mounted) return;

        if (newSession?.user) {
          setSession(newSession);
          setUser(newSession.user);
          await syncMerchantProfile(newSession.user);
        } else if (event === 'SIGNED_OUT') {
          setSession(null);
          setUser(null);
          setMerchant(null);
          localStorage.removeItem('base8_auth_user');
        }
      });
      subscription = data.subscription;
    }

    return () => {
      mounted = false;
      subscription?.unsubscribe?.();
    };
  }, []);

  async function signIn({ email, password }) {
    if (!isSupabaseConfigured || !supabase) {
      // Local Express fallback
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setUser(data.user);
      setSession({ access_token: data.token });
      setMerchant(data.customer);
      localStorage.setItem('base8_auth_user', JSON.stringify({ user: data.user, session: { access_token: data.token }, merchant: data.customer }));
      return { user: data.user };
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });

    if (error) {
      // If Supabase fails, try server fallback
      try {
        const local = await apiFetch('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
        });
        if (local?.user) {
          setUser(local.user);
          setSession({ access_token: local.token });
          setMerchant(local.customer);
          // Saved so every API call carries this sign-in (the server checks it on store routes)
          localStorage.setItem('base8_auth_user', JSON.stringify({ user: local.user, session: { access_token: local.token }, merchant: local.customer }));
          return { user: local.user };
        }
      } catch {}
      throw error;
    }

    setUser(data.user);
    setSession(data.session);
    await syncMerchantProfile(data.user, password);
    return data;
  }

  async function signUp({ email, password, brandName, phone }) {
    if (!isSupabaseConfigured || !supabase) {
      const data = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, password, brandName, phone }),
      });
      setUser(data.user);
      setSession({ access_token: data.token });
      setMerchant(data.customer);
      localStorage.setItem('base8_auth_user', JSON.stringify({ user: data.user, session: { access_token: data.token }, merchant: data.customer }));
      return { user: data.user };
    }

    const cleanEmail = email.trim().toLowerCase();
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          brand_name: brandName.trim(),
          phone: phone.trim(),
          whatsapp_number: phone.trim(),
        },
      },
    });

    if (error) throw error;

    let supaUser = data.user;
    let supaSession = data.session;

    // If confirmation is off, sign in immediately
    if (!supaSession) {
      const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (!signInErr && signInData?.session) {
        supaUser = signInData.user;
        supaSession = signInData.session;
      }
    }

    setUser(supaUser);
    setSession(supaSession);
    await syncMerchantProfile(supaUser, password, brandName, phone);
    return { user: supaUser, session: supaSession };
  }

  async function signInWithGoogle() {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/dashboard`,
        },
      });
      if (error) throw error;
      return;
    }
    const data = await apiFetch('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ email: 'founder@gmail.com', name: 'Google Merchant' }),
    });
    setUser(data.user);
    setSession({ access_token: data.token });
  }

  async function signOut() {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    setUser(null);
    setSession(null);
    setMerchant(null);
    localStorage.removeItem('base8_auth_user');
    localStorage.removeItem('base8_session');
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        merchant,
        loading,
        isAuthenticated: Boolean(user),
        signIn,
        signUp,
        signInWithGoogle,
        signOut,
        setMerchant,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
