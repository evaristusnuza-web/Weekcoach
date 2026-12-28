/**
 * What the app knows about you — version 3's "AI Profile".
 *
 * This file holds two things:
 *
 *  1. The shapes of the memory (the profile a person can read, edit, export and
 *     delete) and where it is stored: on this device, in localStorage, under
 *     `weekcoach.ai`. Nothing here goes to a server.
 *  2. The plain arithmetic that turns the week's own numbers into short, checkable
 *     statements ("your goal tasks ran 25% longer than planned, from 4 answers").
 *
 * There is no model and no guesswork: every fact says where it came from and how
 * many measurements it rests on, and every fact can be switched off.
 */
import { newId } from '../data/id';
import type { BlockType, ISODate, PlanBlock } from '../types';
import { durationMinutes, weekdayIndex } from './time';

/** Where a piece of memory came from. */
export type FactSource = 'stated' | 'learned';

export interface MemoryFact {
  id: string;
  source: FactSource;
  /** a translation key for learned facts, e.g. "ai.fact.longer" */
  key: string;
  /** the numbers behind the sentence */
  vars: Record<string, string | number>;
  /** the person's own words, kept as they were typed (stated facts only) */
  text?: string;
  /** false = remembered, but not used */
  on: boolean;
  addedAt: ISODate;
}

/** The one choice a person makes about how they spend their time. */
export type LifeRole = 'student' | 'worker' | 'student_worker' | 'carer' | 'freelance' | 'other';

export const LIFE_ROLES: LifeRole[] = [
  'student',
  'worker',
  'student_worker',
  'carer',
  'freelance',
  'other',
];

/** Everything the app keeps about a person, on the device. */
export interface AIProfile {
  /** false = stop learning and stop changing plans (the "Pause AI learning" switch) */
  learning: boolean;
  role: LifeRole | '';
  /** free text, e.g. "exams in May, gym on Tuesdays, Sundays are for family" */
  about: string;
  facts: MemoryFact[];
  /** how many weeks this device has been used, so the screen can say so */
  weeksStudied: number;
  /** when the person last pressed "Save & study" */
  savedAt?: ISODate;
}

export const DEFAULT_AI_PROFILE: AIProfile = {
  learning: true,
  role: '',
  about: '',
  facts: [],
  weeksStudied: 0,
};

/** A chip on the profile screen: a short label the numbers support. */
export type ProfileTag =
  | 'morning_peak'
  | 'evening_peak'
  | 'underestimates'
  | 'friday_dip'
  | 'weekend_work'
  | 'no_rest'
  | 'steady';

/**
 * Clean a saved profile, so a hand-edited localStorage value cannot crash a
 * screen. Anything unexpected falls back to the default.
 */
export function saneProfile(input: unknown): AIProfile {
  const d = DEFAULT_AI_PROFILE;
  if (typeof input !== 'object' || input === null) return { ...d, facts: [] };
  const raw = input as Partial<AIProfile>;
  const facts = Array.isArray(raw.facts)
    ? raw.facts
        .filter(
          (fact): fact is MemoryFact =>
            !!fact && typeof fact.key === 'string' && typeof fact.id === 'string',
        )
        .slice(0, 50)
        .map((fact): MemoryFact => ({
          ...fact,
          source: fact.source === 'stated' ? 'stated' : 'learned',
          vars: typeof fact.vars === 'object' && fact.vars !== null ? fact.vars : {},
          on: fact.on !== false,
          addedAt: typeof fact.addedAt === 'string' ? fact.addedAt : '',
        }))
    : [];
  return {
    learning: raw.learning !== false,
    role: LIFE_ROLES.includes(raw.role as LifeRole) ? (raw.role as LifeRole) : '',
    about: typeof raw.about === 'string' ? raw.about.slice(0, 2000) : '',
    facts,
    weeksStudied:
      typeof raw.weeksStudied === 'number' && raw.weeksStudied >= 0
        ? Math.round(raw.weeksStudied)
        : 0,
    savedAt: typeof raw.savedAt === 'string' ? raw.savedAt : undefined,
  };
}

/** A new fact the person stated in their own words. */
export function statedFact(text: string, today: ISODate): MemoryFact {
  const clean = text.trim().slice(0, 300);
  return {
    id: newId(),
    source: 'stated',
    key: 'ai.fact.stated',
    vars: {},
    text: clean,
    on: true,
    addedAt: today,
  };
}

/* ------------------------------------------------------------------ *
 * The arithmetic: what the week's own numbers say                    *
 * ------------------------------------------------------------------ */

export interface ObservedWeek {
  blocks: PlanBlock[];
  /** blockId -> minutes it really took */
  actuals?: Record<string, number>;
  /** the sleep window as HHMM strings, used for the "peak" guesses */
  sleepStart: string;
  sleepEnd: string;
  /** block type -> learned factor, from lib/coach.ts */
  factors?: { type: BlockType; factor: number; samples: number }[];
  /** which block types are called what, on screen */
  typeNames?: Record<BlockType, string>;
}

/** At least this many finished blocks before the app will claim a pattern. */
const MIN_SAMPLES = 3;

/**
 * Facts the app worked out by itself. It only ever states what it can count,
 * and it stays quiet when there is not enough to count.
 */
export function observedFacts(week: ObservedWeek, today: ISODate): MemoryFact[] {
  const out: MemoryFact[] = [];
  const done = week.blocks.filter(block => block.status === 'done');
  if (!done.length) return out;

  /* how the week splits across the days — a "you run out of steam on Friday" line */
  const perDay = new Map<number, { done: number; planned: number }>();
  for (const block of week.blocks) {
    const day = weekdayIndex(block.date);
    const entry = perDay.get(day) ?? { done: 0, planned: 0 };
    entry.planned += 1;
    if (block.status === 'done') entry.done += 1;
    perDay.set(day, entry);
  }
  const weakest = [...perDay.entries()]
    .filter(([, value]) => value.planned >= MIN_SAMPLES)
    .sort((a, b) => a[1].done / a[1].planned - b[1].done / b[1].planned)[0];
  if (weakest && weakest[1].done / weakest[1].planned <= 0.5) {
    out.push({
      id: newId(),
      source: 'learned',
      key: 'ai.fact.weekDip',
      vars: {
        weekday: weakest[0],
        percent: Math.round((weakest[1].done / weakest[1].planned) * 100),
      },
      on: true,
      addedAt: today,
    });
  }

  /* how long things really took, per kind of block (the caller measured it) */
  for (const entry of week.factors ?? []) {
    out.push({
      id: newId(),
      source: 'learned',
      key: entry.factor >= 1 ? 'ai.fact.longer' : 'ai.fact.shorter',
      vars: {
        type: week.typeNames?.[entry.type] ?? entry.type,
        percent: Math.round(entry.factor * 100),
        samples: entry.samples,
      },
      on: true,
      addedAt: today,
    });
  }

  /* when the finished work happened — the closest thing to a peak hour we have */
  const starts = done
    .map(block => Number.parseInt(block.start_time.slice(0, 2), 10))
    .filter(hour => Number.isFinite(hour));
  if (starts.length >= MIN_SAMPLES) {
    const average = starts.reduce((sum, hour) => sum + hour, 0) / starts.length;
    const rounded = Math.floor(average);
    out.push({
      id: newId(),
      source: 'learned',
      key: average < 12 ? 'ai.fact.morningPeak' : 'ai.fact.eveningPeak',
      vars: { hour: `${String(rounded).padStart(2, '0')}:00`, samples: starts.length },
      on: true,
      addedAt: today,
    });
  }

  /* whether the week had any room in it at all */
  const worked = done.reduce(
    (sum, block) => sum + durationMinutes(block.start_time, block.end_time),
    0,
  );
  const awake = Math.max(1, awakeHours(week.sleepStart, week.sleepEnd) * week.blocks.length);
  if (worked / awake > 0.8) {
    out.push({
      id: newId(),
      source: 'learned',
      key: 'ai.fact.noRest',
      vars: { percent: Math.round((worked / awake) * 100) },
      on: true,
      addedAt: today,
    });
  }

  return out;
}

/** Roughly how many hours a day the person is awake, from the sleep window. */
function awakeHours(sleepStart: string, sleepEnd: string): number {
  const as = Number.parseInt(sleepStart, 10);
  const ae = Number.parseInt(sleepEnd, 10);
  if (!Number.isFinite(as) || !Number.isFinite(ae)) return 16;
  const asleep = ae > as ? as + 24 - ae : as - ae;
  return Math.max(4, 24 - asleep);
}

/** The chips the profile screen shows, derived from what is stored. */
export function profileTags(profile: AIProfile, week: ObservedWeek): ProfileTag[] {
  const tags = new Set<ProfileTag>();
  for (const fact of profile.facts) {
    if (!fact.on) continue;
    if (fact.key === 'ai.fact.morningPeak') tags.add('morning_peak');
    if (fact.key === 'ai.fact.eveningPeak') tags.add('evening_peak');
    if (fact.key === 'ai.fact.longer') tags.add('underestimates');
    if (fact.key === 'ai.fact.noRest') tags.add('no_rest');
    if (fact.key === 'ai.fact.weekDip' && Number(fact.vars.weekday) === 4) tags.add('friday_dip');
  }
  if (week.blocks.some(block => block.status === 'done' && weekdayIndex(block.date) >= 5)) {
    tags.add('weekend_work');
  }
  if (!tags.size && week.blocks.some(block => block.status === 'done')) tags.add('steady');
  return [...tags];
}
