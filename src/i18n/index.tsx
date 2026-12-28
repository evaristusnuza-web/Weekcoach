import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { en } from './en';
import { fr } from './fr';
import type { ISODate, Language } from '../types';
import { dateFromISO, todayISO, weekdayIndex } from '../lib/time';

const dictionaries: Record<Language, typeof en> = { en, fr };
const STORAGE_KEY = 'weekcoach.language';

type Var = string | number;

function lookup(dict: typeof en, path: string): string | string[] | undefined {
  let node: unknown = dict;
  for (const part of path.split('.')) {
    if (node && typeof node === 'object' && part in (node as Record<string, unknown>)) {
      node = (node as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return typeof node === 'string' || Array.isArray(node) ? (node as string | string[]) : undefined;
}

function fill(text: string, vars?: Record<string, Var>): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in vars ? String(vars[key]) : whole,
  );
}

interface I18nValue {
  lang: Language;
  setLang(lang: Language): void;
  /** t('today.title') or t('plan.successToast', { n: 12 }) */
  t(path: string, vars?: Record<string, Var>): string;
  /** Some messages are a list, e.g. a random celebration line. */
  tList(path: string): string[];
  dayNames: { short: string[]; long: string[] };
  months: string[];
  /** the twelve months abbreviated - used by a month or week heading */
  shortMonths: string[];
  /** "Today", "Tomorrow" or "Thu 24 Dec" - in the language on screen. */
  dayLabel(iso: ISODate, from?: ISODate): string;
}

const I18nContext = createContext<I18nValue | null>(null);

/** true when the person picked a language inside the app (not just the browser default) */
export function languageChosen(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'en' || localStorage.getItem(STORAGE_KEY) === 'fr';
  } catch {
    return false;
  }
}

function detectLang(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'fr') return saved;
  } catch {
    /* ignore */
  }
  return (globalThis.navigator?.language ?? 'en').toLowerCase().startsWith('fr') ? 'fr' : 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(detectLang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Writing the key is what marks "this person chose a language".
  // Without that mark, a fresh profile's default language would overwrite the
  // browser language on the first run.
  const setLang = useCallback((next: Language) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo<I18nValue>(() => {
    const dict = dictionaries[lang] ?? en;
    const t = (path: string, vars?: Record<string, Var>) => {
      const found = lookup(dict, path) ?? lookup(en, path);
      if (Array.isArray(found)) return found.join(' ');
      return fill(found ?? path, vars);
    };
    const tList = (path: string) => {
      const found = lookup(dict, path) ?? lookup(en, path);
      return Array.isArray(found) ? found : [found ?? path];
    };
    const dayLabel = (iso: ISODate, from: ISODate = todayISO()) => {
      const dayMs = 86400000;
      const diff = Math.round((dateFromISO(iso).getTime() - dateFromISO(from).getTime()) / dayMs);
      if (diff === 0) return t('common.today');
      if (diff === 1) return t('common.tomorrow');
      if (diff === -1) return t('common.yesterday');
      const date = dateFromISO(iso);
      return `${dict.days.short[weekdayIndex(iso)]} ${date.getDate()} ${dict.months[date.getMonth()]}`;
    };
    return {
      lang,
      setLang,
      t,
      tList,
      dayNames: { short: dict.days.short, long: dict.days.long },
      months: dict.months,
      shortMonths: dict.shortMonths,
      dayLabel,
    };
  }, [lang, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside <I18nProvider>');
  return value;
}
