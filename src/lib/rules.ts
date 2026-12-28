/**
 * Protected rules (version 2).
 *
 * These are the promises a person makes to themselves: "no work after 18:00",
 * "Sunday is mine", "no more than four things a day", "mornings are for the
 * important work". A rule never removes a duty — real life wins and the app
 * says so — but it does stop the planner from *adding* work into that time.
 *
 * The shapes live here, in one file, so `planner.ts`, the coach and the
 * Settings screen all read the same rules and cannot drift apart.
 */
import type { HHMM, ISODate } from '../types';
import { mergeIntervals, toMinutes, weekdayIndex } from './time';
import type { Interval } from './time';

export interface ProtectSettings {
  /** nothing flexible after this time */
  evening: { on: boolean; time: HHMM; days: number[] };
  /** nothing flexible before this time */
  morning: { on: boolean; time: HHMM; days: number[] };
  /** a whole day that stays free of flexible work */
  dayOff: { on: boolean; days: number[] };
  /** at most this many flexible items on a day */
  maxItems: { on: boolean; count: number };
  /** the window where the most important work should go */
  peak: { on: boolean; start: HHMM; end: HHMM; days: number[] };
}

/** every weekday index, Monday first (0 = Monday, 6 = Sunday) */
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

export const DEFAULT_PROTECT: ProtectSettings = {
  evening: { on: false, time: '18:00', days: ALL_DAYS },
  morning: { on: false, time: '08:00', days: ALL_DAYS },
  dayOff: { on: false, days: [6] },
  maxItems: { on: false, count: 4 },
  peak: { on: false, start: '09:00', end: '12:00', days: [0, 1, 2, 3, 4] },
};

/** Clamped, so a hand-edited localStorage value can never break the planner. */
export function saneProtect(input: Partial<ProtectSettings> | null | undefined): ProtectSettings {
  const d = DEFAULT_PROTECT;
  const days = (value: unknown, fallback: number[]) =>
    Array.isArray(value) && value.every(v => typeof v === 'number' && v >= 0 && v <= 6)
      ? (value as number[])
      : fallback;
  const time = (value: unknown, fallback: HHMM) =>
    typeof value === 'string' && /^\d{2}:\d{2}$/.test(value) ? value : fallback;
  const flag = (value: unknown, fallback: boolean) =>
    typeof value === 'boolean' ? value : fallback;
  const count = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value)
      ? Math.min(10, Math.max(1, Math.round(value)))
      : fallback;

  return {
    evening: {
      on: flag(input?.evening?.on, d.evening.on),
      time: time(input?.evening?.time, d.evening.time),
      days: days(input?.evening?.days, d.evening.days),
    },
    morning: {
      on: flag(input?.morning?.on, d.morning.on),
      time: time(input?.morning?.time, d.morning.time),
      days: days(input?.morning?.days, d.morning.days),
    },
    dayOff: {
      on: flag(input?.dayOff?.on, d.dayOff.on),
      days: days(input?.dayOff?.days, d.dayOff.days),
    },
    maxItems: {
      on: flag(input?.maxItems?.on, d.maxItems.on),
      count: count(input?.maxItems?.count, d.maxItems.count),
    },
    peak: {
      on: flag(input?.peak?.on, d.peak.on),
      start: time(input?.peak?.start, d.peak.start),
      end: time(input?.peak?.end, d.peak.end),
      days: days(input?.peak?.days, d.peak.days),
    },
  };
}

const applies = (days: number[], iso: ISODate) => days.includes(weekdayIndex(iso));

/**
 * Time ranges on this date that the planner must not fill with new work.
 * A quiet period that runs to midnight reaches the end of the day; a day off
 * blocks all of it.
 */
export function blockedWindows(protect: ProtectSettings, date: ISODate): Interval[] {
  const out: Interval[] = [];

  if (protect.evening.on && applies(protect.evening.days, date)) {
    const start = toMinutes(protect.evening.time);
    if (Number.isFinite(start) && start < 1440) out.push({ start, end: 1440 });
  }
  if (protect.morning.on && applies(protect.morning.days, date)) {
    const end = toMinutes(protect.morning.time);
    if (Number.isFinite(end) && end > 0) out.push({ start: 0, end });
  }
  if (protect.dayOff.on && applies(protect.dayOff.days, date)) out.push({ start: 0, end: 1440 });
  // merged, so "no work after 18:00" on a Sunday that is also a day off is still
  // one day of 1440 protected minutes and not two
  return mergeIntervals(out);
}

/** Is this date touched by any protected rule at all? (used for the striped band) */
export function appliesProtect(protect: ProtectSettings, date: ISODate): boolean {
  return (
    (protect.evening.on && applies(protect.evening.days, date)) ||
    (protect.morning.on && applies(protect.morning.days, date)) ||
    (protect.dayOff.on && applies(protect.dayOff.days, date)) ||
    protect.maxItems.on ||
    (protect.peak.on && applies(protect.peak.days, date))
  );
}

/** Is this day completely protected? */
export function isDayOff(protect: ProtectSettings, date: ISODate): boolean {
  return protect.dayOff.on && applies(protect.dayOff.days, date);
}

/**
 * How many flexible items may be on this date at all, or null for "no limit".
 * The date is accepted so callers can pass one, but the rule as written in the
 * spec ("max 4 meetings per day") counts every day the same.
 */
export function itemLimit(protect: ProtectSettings, _date?: ISODate): number | null {
  return protect.maxItems.on ? Math.max(0, protect.maxItems.count) : null;
}

/** Should the important work prefer a particular window on this date? */
export function peakWindow(protect: ProtectSettings, date: ISODate): Interval | null {
  if (!protect.peak.on || !applies(protect.peak.days, date)) return null;
  const start = toMinutes(protect.peak.start);
  const end = toMinutes(protect.peak.end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  return { start, end };
}

/** Is a proposed placement inside the peak window? */
export function inPeak(window: Interval | null, start: number, minutes: number): boolean {
  if (!window) return false;
  return start >= window.start && start + minutes <= window.end;
}

/** How long a whole day is blocked, in minutes — for the "Sunday is yours" band. */
export function protectedMinutes(protect: ProtectSettings, date: ISODate): number {
  return blockedWindows(protect, date).reduce((sum, w) => sum + (w.end - w.start), 0);
}

/** A short human summary, e.g. "no work after 18:00 · Sunday free · max 4 a day". */
export function describeProtect(
  protect: ProtectSettings,
  words: {
    evening: string;
    morning: string;
    dayOff: string;
    maxItems: string;
    peak: string;
    dayNames: string[];
  },
): string[] {
  const list: string[] = [];
  if (protect.evening.on) list.push(words.evening.replace('{time}', protect.evening.time));
  if (protect.morning.on) list.push(words.morning.replace('{time}', protect.morning.time));
  if (protect.dayOff.on) {
    const names = protect.dayOff.days.map(index => words.dayNames[index]).filter(Boolean);
    list.push(words.dayOff.replace('{days}', names.join(', ')));
  }
  if (protect.maxItems.on) list.push(words.maxItems.replace('{n}', String(protect.maxItems.count)));
  if (protect.peak.on)
    list.push(words.peak.replace('{from}', protect.peak.start).replace('{to}', protect.peak.end));
  return list;
}
