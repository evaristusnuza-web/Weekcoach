/**
 * Per-day ratings (version 3).
 *
 * One question a week, asked after the day is over: how did it go? Five answers,
 * all of them ordinary words, none of them a diagnosis. The point is not to score
 * a person - it is to notice that Thursdays keep going badly, which is a planning
 * problem and not a character flaw.
 *
 * Stored on the device under `weekcoach.ratings.<userId>`, and included in the
 * export, because it is the person's data.
 */
import type { ISODate } from '../types';

export type Rating = 1 | 2 | 3 | 4 | 5;

export const RATINGS: Rating[] = [1, 2, 3, 4, 5];

export type RatingMap = Record<ISODate, Rating>;

/** How the app asks for each level. Kept as keys so both languages can answer. */
export const RATING_KEYS = [
  'ratings.rough',
  'ratings.hard',
  'ratings.okay',
  'ratings.good',
  'ratings.great',
] as const;

/** The face for each level. Never colour alone: the shape changes too. */
export const RATING_FACES: Record<Rating, string> = {
  1: '😖',
  2: '😐',
  3: '🙂',
  4: '😊',
  5: '🤩',
};

/** Nothing is required; an empty week is an honest week. */
export const EMPTY_RATINGS: RatingMap = {};

/** Is this a level the app understands? */
export function isRating(value: unknown): value is Rating {
  return typeof value === 'number' && (RATINGS as number[]).includes(value);
}

/**
 * Clean a stored map. Anything odd is dropped rather than guessed at, because a
 * saved file can be edited by hand and a screen must not crash over it.
 */
export function saneRatings(input: unknown): RatingMap {
  if (typeof input !== 'object' || input === null) return {};
  const out: RatingMap = {};
  for (const [date, value] of Object.entries(input as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    if (!isRating(value)) continue;
    out[date] = value;
  }
  return out;
}

export interface RatingSummary {
  /** how many days were answered */
  counted: number;
  average: number | null;
  best: { date: ISODate; rating: Rating } | null;
  worst: { date: ISODate; rating: Rating } | null;
  /** how the week felt overall, as a translation key */
  wordKey: string | null;
}

/**
 * A short reading of a week. Two answered days is enough to say something small;
 * below that the app keeps quiet instead of inventing a pattern.
 */
export function rateWeek(map: RatingMap, dates: ISODate[]): RatingSummary {
  const entries = dates
    .filter(date => isRating(map[date]))
    .map(date => ({ date, rating: map[date] }));
  if (entries.length < 2) {
    return { counted: entries.length, average: null, best: null, worst: null, wordKey: null };
  }
  const total = entries.reduce((sum, entry) => sum + entry.rating, 0);
  const average = Math.round((total / entries.length) * 10) / 10;
  const sorted = [...entries].sort((a, b) => a.rating - b.rating);
  return {
    counted: entries.length,
    average,
    best: sorted[sorted.length - 1],
    worst: sorted[0],
    wordKey:
      average >= 4.2
        ? 'ratings.weekGreat'
        : average >= 3.4
          ? 'ratings.weekGood'
          : average >= 2.6
            ? 'ratings.weekMixed'
            : average >= 1.8
              ? 'ratings.weekHard'
              : 'ratings.weekRough',
  };
}

/**
 * The honest link between ratings and plans: which weekday keeps landing low.
 * Needs two answered weeks before it will name a day, so one bad Tuesday is not
 * turned into a rule about Tuesdays.
 */
export function weakestWeekday(
  map: RatingMap,
  weekdaysSeen: number,
): { weekday: number; average: number } | null {
  if (weekdaysSeen < 2) return null;
  const buckets = new Map<number, { total: number; count: number }>();
  for (const [date, rating] of Object.entries(map)) {
    const weekday = weekdayIndexOf(date);
    const entry = buckets.get(weekday) ?? { total: 0, count: 0 };
    entry.total += rating;
    entry.count += 1;
    buckets.set(weekday, entry);
  }
  let worst: { weekday: number; average: number } | null = null;
  for (const [weekday, entry] of buckets) {
    if (entry.count < 2) continue;
    const average = entry.total / entry.count;
    if (!worst || average < worst.average) worst = { weekday, average };
  }
  return worst;
}

/** Monday first, from a date, without touching a clock. */
function weekdayIndexOf(iso: ISODate): number {
  const [y, m, d] = iso.split('-').map(Number);
  const stamp = new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  return (stamp.getDay() + 6) % 7;
}
