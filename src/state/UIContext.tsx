import { DEFAULT_REMINDER, saneReminder, type ReminderSettings } from '../lib/reminders';
import { PERIOD_KINDS, type PeriodKind } from '../lib/period';
import { DEFAULT_PROTECT, saneProtect, type ProtectSettings } from '../lib/rules';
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

/**
 * The two numbers the planner balances a week with (section 13).
 * They live on this device, in Settings -> Planning rules, so a person can ask
 * for a longer break between items without touching any code.
 */
export interface PlanRules {
  /** minutes of rest left between two planned items */
  minGap: number;
  /** minutes that must stay free every day */
  dailyRest: number;
  /** version 2: the promises a person protects their week with */
  protect: ProtectSettings;
}

export const DEFAULT_RULES: PlanRules = {
  minGap: 15,
  dailyRest: 60,
  protect: DEFAULT_PROTECT,
};
export const RULE_LIMITS = {
  minGap: { min: 0, max: 120 },
  dailyRest: { min: 0, max: 360 },
} as const;

/**
 * The two coach switches (version 2). Both live on this device, like the theme,
 * so turning the coach off is one press and needs no account.
 */
export interface CoachSettings {
  /** show proposals on the Week and Progress screens */
  suggestions: boolean;
  /** after ticking a block, ask how long it really took (the coach learns from this) */
  askTiming: boolean;
}

export const DEFAULT_COACH: CoachSettings = { suggestions: true, askTiming: true };

interface UIValue {
  /** version 2: the daily nudge, if the person asked for one */
  reminder: ReminderSettings;
  setReminder(patch: Partial<ReminderSettings>): void;
  /** which span the Month & Goals screen opens on (version 3) */
  period: PeriodKind;
  setPeriod(next: PeriodKind): void;
  theme: ThemeChoice;
  setTheme(next: ThemeChoice): void;
  isDark: boolean;
  online: boolean;
  rules: PlanRules;
  setRules(patch: Partial<PlanRules>): void;
  resetRules(): void;
  coach: CoachSettings;
  setCoach(patch: Partial<CoachSettings>): void;
  toasts: Toast[];
  toast(request: ToastRequest): void;
  dismissToast(id: number): void;
}

const UIContext = createContext<UIValue | null>(null);
const THEME_KEY = 'weekcoach.theme';
const RULES_KEY = 'weekcoach.rules';
const COACH_KEY = 'weekcoach.coach';
const PERIOD_KEY = 'weekcoach.period';
const REMINDER_KEY = 'weekcoach.reminder';

function readTheme(): ThemeChoice {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  } catch {
    /* ignore */
  }
  return 'system';
}

/** Keep the saved numbers inside the limits, whatever got written there. */
function clamp(value: unknown, limit: { min: number; max: number }, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(limit.max, Math.max(limit.min, Math.round(n)));
}

/** What was saved about the daily nudge, or nothing at all. */
function readReminder(): ReminderSettings {
  try {
    const saved = localStorage.getItem(REMINDER_KEY);
    return saved ? saneReminder(JSON.parse(saved)) : DEFAULT_REMINDER;
  } catch {
    return DEFAULT_REMINDER;
  }
}

/** The last period the person was looking at, or 'month' on a fresh device. */
function readPeriod(): PeriodKind {
  try {
    const saved = localStorage.getItem(PERIOD_KEY);
    return saved && PERIOD_KINDS.includes(saved as PeriodKind) ? (saved as PeriodKind) : 'month';
  } catch {
    return 'month';
  }
}

function readCoach(): CoachSettings {
  try {
    const saved = localStorage.getItem(COACH_KEY);
    if (!saved) return DEFAULT_COACH;
    const parsed = JSON.parse(saved) as Partial<CoachSettings>;
    return {
      suggestions: typeof parsed.suggestions === 'boolean' ? parsed.suggestions : true,
      askTiming: typeof parsed.askTiming === 'boolean' ? parsed.askTiming : true,
    };
  } catch {
    return DEFAULT_COACH;
  }
}

function readRules(): PlanRules {
  try {
    const saved = localStorage.getItem(RULES_KEY);
    if (!saved) return DEFAULT_RULES;
    const parsed = JSON.parse(saved) as Partial<PlanRules>;
    return {
      minGap: clamp(parsed.minGap, RULE_LIMITS.minGap, DEFAULT_RULES.minGap),
      dailyRest: clamp(parsed.dailyRest, RULE_LIMITS.dailyRest, DEFAULT_RULES.dailyRest),
      protect: saneProtect(parsed.protect),
    };
  } catch {
    return DEFAULT_RULES;
  }
}

export function UIProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeChoice>(readTheme);
  const [period, setPeriodState] = useState<PeriodKind>(readPeriod);
  const [reminder, setReminderState] = useState<ReminderSettings>(readReminder);
  const [rules, setRulesState] = useState<PlanRules>(readRules);
  const [coach, setCoachState] = useState<CoachSettings>(readCoach);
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

  useEffect(() => {
    try {
      localStorage.setItem(RULES_KEY, JSON.stringify(rules));
    } catch {
      /* ignore */
    }
  }, [rules]);

  const setReminder = useCallback((patch: Partial<ReminderSettings>) => {
    setReminderState(current => {
      const next = saneReminder({ ...current, ...patch });
      try {
        localStorage.setItem(REMINDER_KEY, JSON.stringify(next));
      } catch {
        /* a nudge is not worth breaking the app over */
      }
      return next;
    });
  }, []);

  const setPeriod = useCallback((next: PeriodKind) => {
    if (!PERIOD_KINDS.includes(next)) return;
    setPeriodState(next);
    try {
      localStorage.setItem(PERIOD_KEY, next);
    } catch {
      /* a preference is not worth an error message */
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(COACH_KEY, JSON.stringify(coach));
    } catch {
      /* ignore */
    }
  }, [coach]);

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
    setToasts(list => list.filter(item => item.id !== id));
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
  }, []);

  const toast = useCallback(
    (request: ToastRequest) => {
      const id = nextId.current++;
      const item: Toast = { tone: 'info', duration: 4500, ...request, id };
      setToasts(list => [...list.slice(-2), item]);
      const timer = setTimeout(() => dismissToast(id), item.duration);
      timers.current.set(id, timer);
    },
    [dismissToast],
  );

  // Clear pending timers if the app unmounts.
  useEffect(
    () => () => {
      timers.current.forEach(timer => clearTimeout(timer));
      timers.current.clear();
    },
    [],
  );

  const setTheme = useCallback((next: ThemeChoice) => setThemeState(next), []);

  /** Only the two allowed numbers can be changed, and never past their limits. */
  const setRules = useCallback((patch: Partial<PlanRules>) => {
    setRulesState(current => ({
      minGap:
        patch.minGap === undefined
          ? current.minGap
          : clamp(patch.minGap, RULE_LIMITS.minGap, current.minGap),
      dailyRest:
        patch.dailyRest === undefined
          ? current.dailyRest
          : clamp(patch.dailyRest, RULE_LIMITS.dailyRest, current.dailyRest),
      protect: patch.protect === undefined ? current.protect : saneProtect(patch.protect),
    }));
  }, []);

  const resetRules = useCallback(() => setRulesState(DEFAULT_RULES), []);

  const setCoach = useCallback((patch: Partial<CoachSettings>) => {
    setCoachState(current => ({ ...current, ...patch }));
  }, []);

  const value = useMemo<UIValue>(
    () => ({
      reminder,
      setReminder,
      period,
      setPeriod,
      theme,
      setTheme,
      isDark,
      online,
      rules,
      setRules,
      resetRules,
      coach,
      setCoach,
      toasts,
      toast,
      dismissToast,
    }),
    [
      reminder,
      setReminder,
      period,
      setPeriod,
      theme,
      setTheme,
      isDark,
      online,
      rules,
      setRules,
      resetRules,
      coach,
      setCoach,
      toasts,
      toast,
      dismissToast,
    ],
  );

  return <UIContext.Provider value={value}>{children}</UIContext.Provider>;
}

export function useUI(): UIValue {
  const value = useContext(UIContext);
  if (!value) throw new Error('useUI must be used inside <UIProvider>');
  return value;
}
