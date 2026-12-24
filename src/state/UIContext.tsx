import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export type ThemeChoice = 'light' | 'dark' | 'system';
export type Tone = 'info' | 'success' | 'error';

export interface ToastRequest {
  message: string;
  tone?: Tone;
  /** "Undo" plus what to do when pressed (section 13: delete offers undo). */
  actionLabel?: string;
  onAction?: () => void;
  /** Milliseconds before it disappears on its own. */
  duration?: number;
}

export interface Toast extends ToastRequest {
  id: number;
}

interface UIValue {
  theme: ThemeChoice;
  setTheme(next: ThemeChoice): void;
  isDark: boolean;
  online: boolean;
  toasts: Toast[];
  toast(request: ToastRequest): void;
  dismissToast(id: number): void;
}

const UIContext = createContext<UIValue | null>(null);
const THEME_KEY = 'weekcoach.theme';

function readTheme(): ThemeChoice {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  } catch {
    /* ignore */
  }
  return 'system';
}

export function UIProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeChoice>(readTheme);
  const [isDark, setIsDark] = useState(false);
  const [online, setOnline] = useState(() => globalThis.navigator?.onLine ?? true);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  /* Light and dark mode (section 7) */
  useEffect(() => {
    const media = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && Boolean(media?.matches));
      setIsDark(dark);
      document.documentElement.classList.toggle('dark', dark);
      document
        .querySelector('meta[name="theme-color"]:not([media])')
        ?.setAttribute('content', dark ? '#14121F' : '#4338CA');
    };
    apply();
    media?.addEventListener('change', apply);
    return () => media?.removeEventListener('change', apply);
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  /* "No internet: show the last loaded plan" (section 15) */
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    globalThis.addEventListener?.('online', up);
    globalThis.addEventListener?.('offline', down);
    return () => {
      globalThis.removeEventListener?.('online', up);
      globalThis.removeEventListener?.('offline', down);
    };
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((list) => list.filter((item) => item.id !== id));
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
  }, []);

  const toast = useCallback(
    (request: ToastRequest) => {
      const id = nextId.current++;
      const item: Toast = { tone: 'info', duration: 4500, ...request, id };
      setToasts((list) => [...list.slice(-2), item]);
      const timer = setTimeout(() => dismissToast(id), item.duration);
      timers.current.set(id, timer);
    },
    [dismissToast],
  );

  // Clear pending timers if the app unmounts.
  useEffect(
    () => () => {
      timers.current.forEach((timer) => clearTimeout(timer));
      timers.current.clear();
    },
    [],
  );

  const setTheme = useCallback((next: ThemeChoice) => setThemeState(next), []);

  const value = useMemo<UIValue>(
    () => ({ theme, setTheme, isDark, online, toasts, toast, dismissToast }),
    [theme, setTheme, isDark, online, toasts, toast, dismissToast],
  );

  return <UIContext.Provider value={value}>{children}</UIContext.Provider>;
}

export function useUI(): UIValue {
  const value = useContext(UIContext);
  if (!value) throw new Error('useUI must be used inside <UIProvider>');
  return value;
}
