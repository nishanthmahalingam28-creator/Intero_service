import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import {
  signIn as svcSignIn,
  signOut as svcSignOut,
  fetchProfile,
} from '@/services/authService';
import type { Profile, Role } from '@/types';

export function homePathForRole(role: Role): string {
  switch (role) {
    case 'super_admin': return '/super';
    case 'admin': return '/admin';
    case 'engineer': return '/engineer';
    case 'customer': return '/portal';
    default: return '/login';
  }
}

interface AuthContextValue {
  profile: Profile | null;
  loading: boolean;
  signIn: (username: string, password: string) => Promise<Profile>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;
      if (data.session?.user) {
        try {
          const p = await fetchProfile(data.session.user.id);
          if (mounted) setProfile(p);
        } catch {
          if (mounted) setProfile(null);
        }
      }
      if (mounted) setLoading(false);
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      (async () => {
        if (session?.user) {
          try {
            const p = await fetchProfile(session.user.id);
            setProfile(p);
          } catch {
            setProfile(null);
          }
        } else {
          setProfile(null);
        }
        setLoading(false);
      })();
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signIn = async (username: string, password: string) => {
    const p = await svcSignIn(username, password);
    setProfile(p);
    return p;
  };

  const signOut = async () => {
    await svcSignOut();
    setProfile(null);
  };

  return (
    <AuthContext.Provider value={{ profile, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
