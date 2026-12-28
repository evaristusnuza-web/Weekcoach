/**
 * The WeekCoach coach (version 2, section 5 of the product document).
 *
 * It is a plain function again — no React, no network, no API key. It reads the week
 * that already exists and returns a short list of **proposals**. It never changes
 * anything itself: the screen shows each proposal with Accept / Not now, and only a
 * press does anything (section 9: the coach suggests, the person decides).
 *
 * Every proposal is structured (`{ key, vars, action }`) so the words come from the
 * dictionary in `src/i18n`, and so the same numbers can be spoken in French.
 *
 * What it looks at
 *  1. A day that is too full next to an empty one           -> move something across
 *  2. A day with no free time left                          -> protect an hour there
 *  3. Blocks that were planned and never marked done        -> carry one forward, or drop it
 *  4. What your own timing taught the app                   -> lengthen or shorten a kind of task
 *  5. Items that did not fit the last plan                  -> cut the biggest one in half
 *  6. Nothing enjoyed at all this week                      -> put one thing you like back in
 *  7. The most important goal with nothing finished by Wednesday -> move one of its blocks earlier
 *  8. A run of good days, or a week that is nearly finished  -> say so plainly
 */
import type {
  Activity,
  BlockType,
  Goal,
  HHMM,
  ISODate,
  Obligation,
  PlanBlock,
  Task,
  UnplacedItem,
} from '../types';
import { addDays, durationMinutes, weekdayIndex } from './time';
import { awakeWindows } from './planner';

/** A change the app can carry out with the functions it already has. */
export type CoachAction =
  | { type: 'none' }
  | { type: 'move'; blockId: string; to: ISODate }
  | { type: 'shorten_block'; blockId: string; minutes: number }
  | { type: 'extend_task'; taskId: string; minutes: number }
  | { type: 'drop_block'; blockId: string }
  | { type: 'replan' };

export type CoachTone = 'info' | 'success' | 'warn';

export interface CoachSuggestion {
  /** a key under `coach.` in src/i18n */
  key: string;
  vars: Record<string, string | number>;
  action: CoachAction;
  tone: CoachTone;
  /** the reason, kept apart from the headline so the card reads clearly */
  whyKey: string;
  whyVars: Record<string, string | number>;
  /** so "Not now" can remember this one item */
  fingerprint: string;
}

/** What the week looked like, all the numbers in one place. */
export interface CoachInput {
  today: ISODate;
  weekStart: ISODate;
  /** the 7 dates on screen */
  dates: ISODate[];
  blocks: PlanBlock[];
  tasks: Task[];
  goals: Goal[];
  activities: Activity[];
  obligations: Obligation[];
  /** what the last plan could not fit */
  unplaced?: UnplacedItem[];
  /** blockId -> minutes it really took, from the "how long did it take?" question */
  actuals?: Record<string, number>;
  /** minutes that must stay free each day (Settings -> Planning rules) */
  dailyRest: number;
  /** the sleep window, so "too full" is measured against the hours you are awake */
  sleep: { start: HHMM; end: HHMM };
  /** short day names in the language on screen, Monday first */
  dayNames: string[];
  /** "Duty", "Goal task", "Something you enjoy" — in the language on screen */
  typeNames: Record<BlockType, string>;
  /** up to how many proposals to hand back */
  limit?: number;
  /** proposals the person already said "Not now" to this session */
  dismissed?: string[];
}

const HOUR = 60;

/** "Wednesday", from the names the screen passed in. */
function dayName(input: CoachInput, iso: ISODate): string {
  return input.dayNames[weekdayIndex(iso)] ?? iso;
}

/** Minutes of work placed on one date. */
function busyMinutes(blocks: PlanBlock[], date: ISODate): number {
  return blocks
    .filter(block => block.date === date)
    .reduce((sum, block) => sum + durationMinutes(block.start_time, block.end_time), 0);
}

/** Awake minutes on a date, from the sleep window. */
function awakeMinutes(sleepStart: string, sleepEnd: string): number {
  return awakeWindows(sleepStart, sleepEnd).reduce((sum, w) => sum + (w.end - w.start), 0);
}

/** Everything that is not a fixed duty, lightest day first. */
function flexibleBlocks(blocks: PlanBlock[]): PlanBlock[] {
  return blocks.filter(block => block.type !== 'obligation' && block.status !== 'done');
}

/** A day that can still swallow work, or null when the whole week is spoken for. */
function roomiestDay(input: CoachInput, avoid: ISODate): ISODate | null {
  const capacity = awakeMinutes(input.sleep.start, input.sleep.end);
  let best: ISODate | null = null;
  let bestFree = -1;
  for (const date of input.dates) {
    if (date === avoid) continue;
    if (date < input.today) continue; // never push work into the past
    const free = capacity - busyMinutes(input.blocks, date);
    if (free > bestFree) {
      bestFree = free;
      best = date;
    }
  }
  return best;
}

export interface LearnedFactor {
  type: BlockType;
  /** 1.25 means "this kind of block runs a quarter longer than planned" */
  factor: number;
  samples: number;
}

/**
 * The raw comparison: for every block with a real answer, planned minutes
 * against actual minutes, grouped by kind. Kept separate from `learnedFactors`
 * so the planner can use it too.
 */
export function factorTable(
  blocks: PlanBlock[],
  actuals?: Record<string, number>,
): LearnedFactor[] {
  const measured = actuals ?? {};
  const buckets = new Map<BlockType, { planned: number; real: number; samples: number }>();
  for (const block of blocks) {
    const real = measured[block.id];
    if (!real || real <= 0) continue;
    const planned = durationMinutes(block.start_time, block.end_time);
    if (planned <= 0) continue;
    const entry = buckets.get(block.type) ?? { planned: 0, real: 0, samples: 0 };
    entry.planned += planned;
    entry.real += real;
    entry.samples += 1;
    buckets.set(block.type, entry);
  }
  return [...buckets.entries()]
    .filter(([, value]) => value.samples >= 2 && value.planned > 0)
    .map(([type, value]) => ({
      type,
      factor: Math.round((value.real / value.planned) * 20) / 20, // steps of 5%
      samples: value.samples,
    }));
}

/**
 * How much longer a kind of block really runs, from the person's own answers.
 * Returns e.g. [{ type: 'goal_task', factor: 1.3, samples: 4 }].
 * Only kinds that are clearly off (15% or more) are returned: a 4% wobble is
 * not worth changing a plan over.
 */
export function learnedFactors(input: CoachInput): LearnedFactor[] {
  return factorTable(input.blocks, input.actuals).filter(
    entry => entry.factor >= 1.15 || entry.factor <= 0.85,
  );
}

/** The proposals, most useful first. Never more than `limit` (default 3). */
export function coachSuggestions(input: CoachInput): CoachSuggestion[] {
  const out: CoachSuggestion[] = [];
  const push = (item: CoachSuggestion) => {
    if (!input.dismissed?.includes(item.fingerprint)) out.push(item);
  };

  const fullWeek = input.blocks.length > 0;

  /* 8 — say something true before anything else */
  const doneCount = input.blocks.filter(block => block.status === 'done').length;
  if (fullWeek && input.blocks.length >= 4 && doneCount / input.blocks.length >= 0.75) {
    push({
      key: 'coach.nearlyDone',
      vars: { done: doneCount, total: input.blocks.length },
      whyKey: 'coach.nearlyDoneWhy',
      whyVars: {},
      action: { type: 'none' },
      tone: 'success',
      fingerprint: 'nearly-done',
    });
  }

  /* 3 — work that was planned but never finished */
  const missed = input.blocks
    .filter(block => block.date < input.today && block.status === 'planned')
    .sort((a, b) => a.date.localeCompare(b.date));
  if (missed.length > 0) {
    const first = missed[0];
    const to = roomiestDay(input, first.date);
    push({
      key: 'coach.carry',
      vars: { title: first.title, n: missed.length, day: dayName(input, first.date) },
      whyKey: to ? 'coach.carryWhyMove' : 'coach.carryWhyDrop',
      whyVars: { day: dayName(input, first.date) },
      action: to
        ? { type: 'move', blockId: first.id, to }
        : { type: 'drop_block', blockId: first.id },
      tone: 'info',
      fingerprint: `carry-${first.id}`,
    });
  }

  /* 1 and 2 — a day that is too full, or one with no air left in it */
  const movedIds = new Set<string>();
  const capacity = awakeMinutes(input.sleep.start, input.sleep.end);
  const load = input.dates.map(date => ({
    date,
    busy: busyMinutes(input.blocks, date),
    free: capacity - busyMinutes(input.blocks, date),
  }));
  const heavy = load.filter(day => day.date >= input.today).sort((a, b) => b.busy - a.busy)[0];
  // the destination is the day with the most room left, never a day already gone
  const lightDate = heavy ? roomiestDay(input, heavy.date) : null;
  const light = load.find(day => day.date === lightDate);

  if (heavy && light && heavy.busy - light.busy >= 2 * HOUR) {
    const candidates = flexibleBlocks(input.blocks)
      .filter(block => block.date === heavy.date)
      .sort(
        (a, b) =>
          durationMinutes(b.start_time, b.end_time) - durationMinutes(a.start_time, a.end_time),
      );
    const item = candidates.find(
      block => durationMinutes(block.start_time, block.end_time) <= (heavy.busy - light.busy) / 2,
    );
    if (item) {
      const minutes = durationMinutes(item.start_time, item.end_time);
      movedIds.add(item.id);
      push({
        key: 'coach.rebalance',
        vars: {
          title: item.title,
          day: dayName(input, heavy.date),
          to: dayName(input, light.date),
          hours: Math.round((minutes / HOUR) * 10) / 10,
        },
        whyKey: 'coach.rebalanceWhy',
        whyVars: {
          day: dayName(input, heavy.date),
          to: dayName(input, light.date),
          hours: Math.round(((heavy.busy - light.busy) / HOUR) * 10) / 10,
        },
        action: { type: 'move', blockId: item.id, to: light.date },
        tone: 'info',
        fingerprint: `rebalance-${item.id}-${light.date}`,
      });
    }
  }

  const tight = load
    .filter(day => day.date >= input.today && day.free < input.dailyRest && !movedIds.has(day.date))
    .sort((a, b) => a.free - b.free)[0];
  if (tight && input.dailyRest > 0) {
    const candidates = flexibleBlocks(input.blocks)
      .filter(block => block.date === tight.date && !movedIds.has(block.id))
      .sort(
        (a, b) =>
          durationMinutes(b.start_time, b.end_time) - durationMinutes(a.start_time, b.end_time),
      );
    const item = candidates[0];
    const to = roomiestDay(input, tight.date);
    if (item && to) {
      movedIds.add(item.id);
      movedIds.add(tight.date);
      push({
        key: 'coach.noAir',
        vars: {
          day: dayName(input, tight.date),
          free: Math.max(0, Math.round(tight.free)),
          title: item.title,
          to: dayName(input, to),
        },
        whyKey: 'coach.noAirWhy',
        whyVars: { rest: input.dailyRest },
        action: { type: 'move', blockId: item.id, to },
        tone: 'warn',
        fingerprint: `no-air-${tight.date}-${item.id}`,
      });
    }
  }

  /* 4 — what your own timing taught the app */
  for (const entry of learnedFactors(input)) {
    const waiting = input.blocks.find(
      block => block.type === entry.type && block.status === 'planned' && block.date >= input.today,
    );
    if (!waiting) continue;
    const minutes =
      Math.round((durationMinutes(waiting.start_time, waiting.end_time) * entry.factor) / 5) * 5;
    const grows = entry.factor > 1;
    push({
      key: grows ? 'coach.runsLong' : 'coach.runsShort',
      vars: {
        type: input.typeNames[entry.type],
        factor: Math.round(entry.factor * 100),
        title: waiting.title,
      },
      whyKey: 'coach.learnedWhy',
      whyVars: { n: entry.samples },
      action: { type: 'shorten_block', blockId: waiting.id, minutes },
      tone: 'info',
      fingerprint: `learned-${entry.type}-${waiting.id}`,
    });
  }

  /* 5 — something that did not fit the last plan */
  const leftover = (input.unplaced ?? []).sort((a, b) => b.minutes - a.minutes)[0];
  if (leftover) {
    const task = input.tasks.find(item => item.id === leftover.source_id);
    const half = Math.max(25, Math.round(leftover.minutes / 2 / 5) * 5);
    push({
      key: 'coach.leftover',
      vars: { title: leftover.title, minutes: leftover.minutes },
      whyKey: task ? 'coach.leftoverWhySplit' : 'coach.leftoverWhyRoom',
      whyVars: { half },
      action: task ? { type: 'extend_task', taskId: task.id, minutes: half } : { type: 'replan' },
      tone: 'warn',
      fingerprint: `leftover-${leftover.source_id}`,
    });
  }

  /* 6 — a week with nothing you enjoy in it */
  const enjoyedPlanned = input.blocks.some(block => block.type === 'activity');
  const hasActivity = input.activities.some(item => item.times_per_week > 0);
  if (fullWeek && !enjoyedPlanned && hasActivity) {
    push({
      key: 'coach.noFun',
      vars: {},
      whyKey: 'coach.noFunWhy',
      whyVars: {},
      action: { type: 'replan' },
      tone: 'warn',
      fingerprint: 'no-activity',
    });
  }

  /* 7 — the goal you said matters most, with nothing finished */
  const topGoal = input.goals
    .filter(goal => Number(goal.priority) === 1)
    .sort((a, b) => a.title.localeCompare(b.title))[0];
  const midWeek = addDays(input.weekStart, 2);
  if (topGoal && input.today >= midWeek) {
    const mine = input.blocks.filter(
      block => block.source_id && isGoalTaskOf(block, topGoal, input.tasks),
    );
    const finished = mine.some(block => block.status === 'done');
    const waiting = mine.find(block => block.status === 'planned');
    if (mine.length > 0 && !finished && waiting) {
      push({
        key: 'coach.topGoalWaiting',
        vars: { title: topGoal.title },
        whyKey: 'coach.topGoalWhy',
        whyVars: {},
        action: { type: 'none' },
        tone: 'warn',
        fingerprint: `top-goal-${topGoal.id}`,
      });
    }
  }

  /* a light nudge when there is nothing else to say */
  if (out.length === 0 && fullWeek) {
    push({
      key: 'coach.looksGood',
      vars: {},
      whyKey: 'coach.looksGoodWhy',
      whyVars: {},
      action: { type: 'none' },
      tone: 'success',
      fingerprint: 'looks-good',
    });
  }

  return out.slice(0, input.limit ?? 3);
}

/** Which goal a planned block belongs to (blocks carry the task id, not the goal id). */
export function isGoalTaskOf(block: PlanBlock, goal: Goal, tasks: Task[]): boolean {
  if (block.type !== 'goal_task') return false;
  const task = tasks.find(item => item.id === block.source_id);
  return task ? task.goal_id === goal.id : false;
}

/** Three honest sentences about the week that just happened. */
export interface CoachReview {
  worked: { key: string; vars: Record<string, string | number> }[];
  tryNext: { key: string; vars: Record<string, string | number> } | null;
}

export function weekReview(input: CoachInput, streak: number): CoachReview {
  const worked: CoachReview['worked'] = [];
  const total = input.blocks.length;
  const done = input.blocks.filter(block => block.status === 'done').length;
  const moved = input.blocks.filter(block => block.moved).length;

  if (total > 0) {
    worked.push({
      key: 'coach.reviewDone',
      vars: { done, total, percent: Math.round((done / total) * 100) },
    });
  }

  const busiest = input.dates
    .map(date => ({
      date,
      n: input.blocks.filter(b => b.date === date && b.status === 'done').length,
    }))
    .sort((a, b) => b.n - a.n)[0];
  if (busiest && busiest.n >= 2) {
    worked.push({
      key: 'coach.reviewBestDay',
      vars: { day: dayName(input, busiest.date), n: busiest.n },
    });
  }
  if (moved >= 2) {
    worked.push({ key: 'coach.reviewMoved', vars: { n: moved } });
  }
  if (streak >= 3) {
    worked.push({ key: 'coach.reviewStreak', vars: { n: streak } });
  }

  const factors = learnedFactors(input);
  const missed = input.blocks.filter(b => b.status === 'planned' && b.date < input.today).length;

  let tryNext: CoachReview['tryNext'] = null;
  if (factors.some(entry => entry.factor >= 1.15)) {
    const worst = factors.sort((a, b) => b.factor - a.factor)[0];
    tryNext = {
      key: 'coach.reviewTryTiming',
      vars: { type: input.typeNames[worst.type], factor: Math.round(worst.factor * 100) },
    };
  } else if (missed >= 2) {
    tryNext = { key: 'coach.reviewTryLess', vars: { n: missed } };
  } else if (total === 0) {
    tryNext = { key: 'coach.reviewTryPlan', vars: {} };
  } else if (!input.blocks.some(block => block.type === 'activity')) {
    tryNext = { key: 'coach.reviewTryFun', vars: {} };
  } else {
    tryNext = { key: 'coach.reviewTryKeep', vars: {} };
  }

  return { worked, tryNext };
}
