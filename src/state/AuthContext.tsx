import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { supabase, PRACTICE_USER_ID } from '../lib/supabase';
import { hasCloud } from '../lib/env';

export type AuthUser = { id: string; email: string | null; name: string };

/** Short codes; the screen decides which kind sentence to show. */
export type AuthIssue = 'network' | 'invalid' | 'weak' | 'taken' | 'confirm' | 'unknown';

interface AuthValue {
  mode: 'cloud' | 'local';
  loading: boolean;
  user: AuthUser | null;
  /** true right after the user opens the "new password" link from their email */
  recovering: boolean;
  /** true once the user finished (or skipped) the welcome screen */
  welcomed: boolean;
  markWelcomed(): void;
  signUp(email: string, password: string, name: string): Promise<AuthIssue | null>;
  signIn(email: string, password: string): Promise<AuthIssue | null>;
  signOut(): Promise<void>;
  resetPassword(email: string): Promise<AuthIssue | null>;
  setNewPassword(password: string): Promise<AuthIssue | null>;
  endRecovery(): void;
  /** Used after "delete my account", so the person sees Welcome again. */
  resetWelcome(): void;
}

const AuthContext = createContext<AuthValue | null>(null);

const welcomeKey = (userId: string) => `weekcoach.welcomed.${userId}`;

function mapAuthError(message: string): AuthIssue {
  const text = message.toLowerCase();
  if (/failed to fetch|network|fetch|timeout/.test(text)) return 'network';
  if (/password/.test(text) && /(length|short|weak|character)/.test(text)) return 'weak';
  if (/already|registered|taken|exists/.test(text)) return 'taken';
  if (/invalid login|invalid credentials|not confirm|confirm your email/.test(text)) {
    return /confirm/.test(text) ? 'confirm' : 'invalid';
  }
  return 'unknown';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(
    // No cloud settings: the app opens in practice mode right away.
    supabase ? null : { id: PRACTICE_USER_ID, email: null, name: '' },
  );
  const [loading, setLoading] = useState(Boolean(supabase));
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let active = true;

    const readSession = async () => {
      const { data } = await client.auth.getSession();
      if (!active) return;
      const account = data.session?.user;
      setUser(
        account
          ? {
              id: account.id,
              email: account.email ?? null,
              name: String(account.user_metadata?.name ?? ''),
            }
          : null,
      );
      setLoading(false);
    };

    void readSession();
    const { data: listener } = client.auth.onAuthStateChange((event, session) => {
      // Opening the email link puts the app in "choose a new password" mode.
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      const account = session?.user;
      setUser(
        account
          ? {
              id: account.id,
              email: account.email ?? null,
              name: String(account.user_metadata?.name ?? ''),
            }
          : null,
      );
      setLoading(false);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const markWelcomed = useCallback(() => {
    if (!user) return;
    try {
      localStorage.setItem(welcomeKey(user.id), 'yes');
    } catch {
      /* nothing to do */
    }
    setWelcomed(true);
  }, [user]);

  const [welcomed, setWelcomed] = useState(() => {
    const id = supabase ? '' : PRACTICE_USER_ID;
    try {
      return id ? localStorage.getItem(welcomeKey(id)) === 'yes' : false;
    } catch {
      return false;
    }
  });

  // When the signed-in person changes, look up whether they already saw Welcome.
  useEffect(() => {
    if (!user) {
      setWelcomed(false);
      return;
    }
    try {
      setWelcomed(localStorage.getItem(welcomeKey(user.id)) === 'yes');
    } catch {
      setWelcomed(true); // if storage is blocked, do not trap the user on Welcome
    }
  }, [user]);

  const signUp = useCallback(
    async (email: string, password: string, name: string): Promise<AuthIssue | null> => {
      const clean = email.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s.]+\.[^@\s]+$/.test(clean)) return 'invalid';
      if (password.length < 8) return 'weak'; // section 13: at least 8 characters
      if (!supabase) return 'network';
      const { data, error } = await supabase.auth.signUp({
        email: clean,
        password,
        options: { data: { name: name.trim() } },
      });
      if (error) return mapAuthError(error.message);
      // If the project asks for email confirmation there is no session yet.
      return data.session ? null : 'confirm';
    },
    [],
  );

  const signIn = useCallback(async (email: string, password: string): Promise<AuthIssue | null> => {
    const clean = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s.]+\.[^@\s]+$/.test(clean)) return 'invalid';
    if (!supabase) return 'network';
    const { error } = await supabase.auth.signInWithPassword({ email: clean, password });
    if (error) return mapAuthError(error.message);
    return null;
  }, []);

  const setNewPassword = useCallback(async (password: string): Promise<AuthIssue | null> => {
    if (!supabase) return 'network';
    if (password.length < 8) return 'weak';
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return mapAuthError(error.message);
    setRecovering(false);
    return null;
  }, []);

  const endRecovery = useCallback(() => setRecovering(false), []);

  const resetWelcome = useCallback(() => {
    try {
      if (user) localStorage.removeItem(welcomeKey(user.id));
    } catch {
      /* ignore */
    }
    setWelcomed(false);
  }, [user]);

  const resetPassword = useCallback(async (email: string): Promise<AuthIssue | null> => {
    const clean = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s.]+\.[^@\s]+$/.test(clean)) return 'invalid';
    if (!supabase) return 'network';
    const { error } = await supabase.auth.resetPasswordForEmail(clean, {
      redirectTo: `${window.location.origin}${window.location.pathname}`,
    });
    if (error) return mapAuthError(error.message);
    return null;
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      mode: hasCloud ? 'cloud' : 'local',
      loading,
      user,
      recovering,
      welcomed,
      markWelcomed,
      signUp,
      signIn,
      signOut,
      resetPassword,
      setNewPassword,
      endRecovery,
      resetWelcome,
    }),
    [
      loading,
      user,
      recovering,
      welcomed,
      markWelcomed,
      signUp,
      signIn,
      signOut,
      resetPassword,
      setNewPassword,
      endRecovery,
      resetWelcome,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}
