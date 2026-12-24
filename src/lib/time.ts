import type { HHMM, ISODate, Weekday } from '../types';

/* ------------------------------------------------------------------ *
 * Time of day
 * ------------------------------------------------------------------ */

/** "07:30" -> 450 minutes. Returns NaN for bad input so callers can validate. */
export function toMinutes(time: HHMM): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!m) return NaN;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return NaN;
  return h * 60 + min;
}

/** 450 -> "07:30". Values above a day wrap around (1500 -> "01:00"). */
export function toHHMM(minutes: number): HHMM {
  const wrapped = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** 450 -> "07:30" (24h clock, no AM/PM confusion). */
export function formatMinutes(minutes: number): string {
  return toHHMM(minutes);
}

/**
 * Duration of a block. A night item may pass midnight:
 * start "22:00", end "01:00" counts as 3 hours, not minus 21.
 */
export function durationMinutes(start: HHMM, end: HHMM): number {
  const s = toMinutes(start);
  const e = toMinutes(end);
  if (Number.isNaN(s) || Number.isNaN(e)) return 0;
  return e > s ? e - s : e + 1440 - s;
}

/** 90 -> "1 h 30 min", 45 -> "45 min". */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

/* ------------------------------------------------------------------ *
 * Dates (kept as plain "YYYY-MM-DD" strings - no timezone surprises)
 * ------------------------------------------------------------------ */

export function isoDate(d: Date): ISODate {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function dateFromISO(iso: ISODate): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function todayISO(): ISODate {
  return isoDate(new Date());
}

export function addDays(iso: ISODate, days: number): ISODate {
  const d = dateFromISO(iso);
  d.setDate(d.getDate() + days);
  return isoDate(d);
}

/** JS calls Sunday 0. WeekCoach calls Monday 0. */
export function weekdayIndex(iso: ISODate): Weekday {
  return ((dateFromISO(iso).getDay() + 6) % 7) as Weekday;
}

/** Monday of the week that contains `iso`. */
export function mondayOf(iso: ISODate): ISODate {
  return addDays(iso, -weekdayIndex(iso));
}

/** The 7 dates of a week, Monday first. */
export function weekDates(monday: ISODate): ISODate[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export const WEEKDAYS: Weekday[] = [0, 1, 2, 3, 4, 5, 6];

/**
 * Human label for a date: "Today", "Tomorrow" or "Thu 24 Dec".
 * `names` comes from the translation file so the app can switch to French.
 */
export function friendlyDate(
  iso: ISODate,
  names: { shortDays: string[]; months: string[] },
  today = todayISO(),
): string {
  const diff = Math.round((dateFromISO(iso).getTime() - dateFromISO(today).getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  const d = dateFromISO(iso);
  return `${names.shortDays[weekdayIndex(iso)]} ${d.getDate()} ${names.months[d.getMonth()]}`;
}

/* ------------------------------------------------------------------ *
 * Interval maths used by the planner
 * ------------------------------------------------------------------ */

export type Interval = { start: number; end: number };

export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}

export function intervalsOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function mergeIntervals(list: Interval[]): Interval[] {
  const sorted = [...list].sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const item of sorted) {
    const last = out[out.length - 1];
    if (last && item.start <= last.end) {
      last.end = Math.max(last.end, item.end);
    } else {
      out.push({ ...item });
    }
  }
  return out;
}

/** Remove busy time from free time: subtract(base, busy). */
export function subtractIntervals(base: Interval[], busy: Interval[]): Interval[] {
  const merged = mergeIntervals(busy);
  let free = base.map((i) => ({ ...i }));
  for (const block of merged) {
    const next: Interval[] = [];
    for (const slot of free) {
      if (!intervalsOverlap(slot.start, slot.end, block.start, block.end)) {
        next.push(slot);
        continue;
      }
      if (block.start > slot.start) next.push({ start: slot.start, end: block.start });
      if (block.end < slot.end) next.push({ start: block.end, end: slot.end });
    }
    free = next;
  }
  return free.filter((i) => i.end > i.start);
}
