/**
 * Periods (version 3): a goal can now cover a week, a month, a quarter or a year.
 *
 * Everything here is plain date arithmetic with no clock and no timezone, so it is
 * easy to test. A period always starts on a Monday when it is a week, and on the
 * first day of the month otherwise; it ends on the last day it covers.
 */
import type { ISODate } from '../types';
import { addDays, dateFromISO, isoDate, mondayOf } from './time';

import type { GoalPeriod } from '../types';

/** The same four words the goals table stores; named for date arithmetic here. */
export type PeriodKind = GoalPeriod;

export const PERIOD_KINDS: PeriodKind[] = ['week', 'month', 'quarter', 'year'];

export interface Period {
  kind: PeriodKind;
  /** inclusive, e.g. "2026-12-21" */
  start: ISODate;
  /** inclusive, e.g. "2027-01-31" */
  end: ISODate;
  /** Monday starts of every week inside the period, in order */
  weeks: ISODate[];
  /** which of those weeks holds the date we were asked about */
  currentIndex: number;
}

/** First day of the ISO week (Monday) that holds `iso`. */
export const weekStartOf = (iso: ISODate): ISODate => mondayOf(iso);

function startOfMonth(iso: ISODate): ISODate {
  const d = dateFromISO(iso);
  return isoDate(new Date(Date.UTC(d.getFullYear(), d.getMonth(), 1)));
}

function endOfMonth(iso: ISODate): ISODate {
  const d = dateFromISO(iso);
  return isoDate(new Date(Date.UTC(d.getFullYear(), d.getMonth() + 1, 0)));
}

/**
 * The weeks that cover a date range, as Monday starts, in order. A week counts
 * when its Monday falls inside the range - so a month that opens on a Tuesday
 * still starts with the Monday before it, exactly like a printed calendar.
 */
export function weeksBetween(start: ISODate, end: ISODate): ISODate[] {
  const out: ISODate[] = [];
  let cursor = weekStartOf(start);
  while (cursor <= end) {
    out.push(cursor);
    cursor = addDays(cursor, 7);
  }
  return out;
}

/** The period of a given kind that contains `around`. */
export function periodOf(kind: PeriodKind, around: ISODate): Period {
  if (kind === 'week') {
    const start = weekStartOf(around);
    const end = addDays(start, 6);
    return { kind, start, end, weeks: [start], currentIndex: 0 };
  }

  if (kind === 'year') {
    const year = dateFromISO(around).getFullYear();
    const start = isoDate(new Date(Date.UTC(year, 0, 1)));
    const end = isoDate(new Date(Date.UTC(year, 11, 31)));
    const weeks = weeksBetween(start, end);
    return { kind, start, end, weeks, currentIndex: indexOfWeek(weeks, around) };
  }

  if (kind === 'quarter') {
    const d = dateFromISO(around);
    const firstMonth = Math.floor(d.getMonth() / 3) * 3;
    const start = isoDate(new Date(Date.UTC(d.getFullYear(), firstMonth, 1)));
    const end = endOfMonth(isoDate(new Date(Date.UTC(d.getFullYear(), firstMonth + 2, 1))));
    const weeks = weeksBetween(start, end);
    return { kind, start, end, weeks, currentIndex: indexOfWeek(weeks, around) };
  }

  // month
  const start = startOfMonth(around);
  const end = endOfMonth(around);
  const weeks = weeksBetween(start, end);
  return { kind, start, end, weeks, currentIndex: indexOfWeek(weeks, around) };
}

function indexOfWeek(weeks: ISODate[], iso: ISODate): number {
  const monday = weekStartOf(iso);
  const found = weeks.indexOf(monday);
  return found < 0 ? 0 : found;
}

/** One period forward or back (next month, previous quarter...). */
export function shiftPeriod(kind: PeriodKind, from: ISODate, delta: number): ISODate {
  const d = dateFromISO(from);
  if (kind === 'week') return addDays(weekStartOf(from), delta * 7);
  if (kind === 'year') return isoDate(new Date(Date.UTC(d.getFullYear() + delta, 0, 1)));
  if (kind === 'quarter') {
    // anchor on the first month of the quarter, or "next quarter" from
    // December would land in March instead of January
    const firstMonth = Math.floor(d.getMonth() / 3) * 3;
    return isoDate(new Date(Date.UTC(d.getFullYear(), firstMonth + delta * 3, 1)));
  }
  return isoDate(new Date(Date.UTC(d.getFullYear(), d.getMonth() + delta, 1)));
}

/** A milestone = one week inside a longer period, for the month view. */
export interface Milestone {
  index: number; // 0-based
  label: string; // "W1"
  weekStart: ISODate;
  weekEnd: ISODate;
  /** true when today falls inside this week */
  isNow: boolean;
  /** true when the week is entirely in the past */
  isPast: boolean;
}

export function milestones(period: Period, today: ISODate): Milestone[] {
  return period.weeks.map((weekStart, index) => {
    const weekEnd = addDays(weekStart, 6);
    return {
      index,
      label: `W${index + 1}`,
      weekStart,
      weekEnd,
      isNow: today >= weekStart && today <= weekEnd,
      isPast: weekEnd < today,
    };
  });
}

/** "December 2026", "Q1 2027", "2027", "21 – 27 Dec" */
export function periodLabel(
  period: Period,
  words: { monthNames: string[]; shortMonths: string[]; quarter: string },
): string {
  const start = dateFromISO(period.start);
  const end = dateFromISO(period.end);
  switch (period.kind) {
    case 'year':
      return String(start.getFullYear());
    case 'quarter':
      return `${words.quarter}${Math.floor(start.getMonth() / 3) + 1} ${start.getFullYear()}`;
    case 'month':
      return `${words.monthNames[start.getMonth()]} ${start.getFullYear()}`;
    default:
      return start.getMonth() === end.getMonth()
        ? `${start.getDate()} – ${end.getDate()} ${words.shortMonths[start.getMonth()]}`
        : `${start.getDate()} ${words.shortMonths[start.getMonth()]} – ${end.getDate()} ${words.shortMonths[end.getMonth()]}`;
  }
}

/** Is a date inside the period? */
export function inPeriod(period: Period, iso: ISODate): boolean {
  return iso >= period.start && iso <= period.end;
}
