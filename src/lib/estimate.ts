/**
 * Realistic capacity (the "Workload Detector" in the mockups).
 *
 * A plan is only useful if the hours in it are hours you have. This file answers
 * one question in plain numbers:
 *
 *   does what you asked for fit inside the time you actually get?
 *
 * Three ideas, kept apart on purpose:
 *
 *  - AWAKE   the hours between your sleep window, minus your rest rule,
 *            minus any protected time you asked for.
 *  - DEMAND  what you asked for: duties at their fixed times, goal tasks and
 *            something you enjoy. Goal tasks are grown by the size the app
 *            learned from your own "how long did it really take?" answers.
 *  - FIT     what the planner managed to place this week.
 *
 * Everything is computed on the user's own data, on the device. No network.
 */
import type { Activity, BlockType, Goal, ISODate, Obligation, PlanBlock, Task } from '../types';
import { blockedWindows, type ProtectSettings } from './rules';
import { awakeWindows } from './planner';
import { addDays, durationMinutes, subtractIntervals, toMinutes } from './time';

export type LoadStatus = 'roomy' | 'balanced' | 'tight' | 'over';

export interface DayLoad {
  date: ISODate;
  /** minutes you are awake on this date */
  awake: number;
  /** minutes taken by a protected rule (an evening, a morning, a whole day off) */
  protectedMinutes: number;
  /** minutes the planner may use at all: awake, minus protected, minus daily rest */
  capacity: number;
  /** minutes actually used by duties, work and fun */
  used: number;
  /** capacity minus used; can be negative when real life overflowed */
  free: number;
}

export interface TypeLoad {
  type: BlockType;
  /** minutes you asked for */
  asked: number;
  /** minutes the app expects it to really take, with the learned size applied */
  expected: number;
  /** minutes actually placed on the plan */
  placed: number;
}

export interface WeekLoad {
  weekStart: ISODate;
  days: DayLoad[];
  byType: TypeLoad[];
  /** awake minutes in the week */
  awake: number;
  /** minutes you can really use, after protection and rest */
  capacity: number;
  /** what the learned sizes make of the minutes you asked for */
  demand: number;
  /** minutes that are left over, negative means the week is too full */
  slack: number;
  /** minutes by which demand passes capacity (0 when it does not) */
  over: number;
  /** a plain word for the whole week */
  status: LoadStatus;
  /** 0-100: how much of the usable time the plan already holds */
  fillPercent: number;
  /** the busiest day, by minutes used */
  busiest: DayLoad | null;
  /** the quietest day, by free minutes */
  quietest: DayLoad | null;
}

export interface LoadInput {
  weekStart: ISODate;
  sleep: { start: string; end: string };
  obligations: Obligation[];
  tasks: Task[];
  goals: Goal[];
  activities: Activity[];
  blocks: PlanBlock[];
  /** minutes that must stay free every day (Settings -> Rules) */
  dailyRest: number;
  /** the protected rules, if any */
  protect?: ProtectSettings;
  /** learned sizes, e.g. { goal_task: 1.25 } */
  factors?: Partial<Record<BlockType, number>>;
}

const TYPES: BlockType[] = ['obligation', 'goal_task', 'activity'];

/** The same rounding the planner uses, so the two never disagree. */
function sizeOf(minutes: number, type: BlockType, factors: Partial<Record<BlockType, number>>) {
  const factor = factors[type];
  if (!factor || factor === 1) return minutes;
  return Math.max(5, Math.round((minutes * factor) / 5) * 5);
}

/** How many awake minutes a date really has, and how much of them is yours. */
function dayLoad(
  date: ISODate,
  sleep: { start: string; end: string },
  dailyRest: number,
  protect: ProtectSettings | undefined,
): DayLoad {
  const windows = awakeWindows(sleep.start, sleep.end);
  const awake = windows.reduce((sum, w) => sum + (w.end - w.start), 0);
  const blocked = protect ? blockedWindows(protect, date) : [];
  const open = subtractIntervals(windows, blocked);
  const openMinutes = open.reduce((sum, w) => sum + (w.end - w.start), 0);
  // the rest rule is a floor: "leave me 60 free minutes a day", not "and also
  // lose an extra hour of capacity for every day you protect"
  const protectedMinutes = Math.max(0, awake - openMinutes);
  const capacity = Math.max(0, awake - protectedMinutes - dailyRest);
  return {
    date,
    awake,
    protectedMinutes,
    capacity,
    used: 0,
    free: capacity,
  };
}

export function weekLoad(input: LoadInput): WeekLoad {
  const factors = input.factors ?? {};
  const dates: ISODate[] = Array.from({ length: 7 }, (_, i) => addDays(input.weekStart, i));
  const days = dates.map(date => dayLoad(date, input.sleep, input.dailyRest, input.protect));
  const byDate = new Map(days.map(d => [d.date, d]));

  /* what the plan holds, day by day */
  const placed: Record<BlockType, number> = { obligation: 0, goal_task: 0, activity: 0 };
  for (const block of input.blocks) {
    const minutes = durationMinutes(block.start_time, block.end_time);
    if (minutes <= 0) continue;
    placed[block.type] += minutes;
    const day = byDate.get(block.date);
    if (day) {
      day.used += minutes;
      day.free = day.capacity - day.used;
    }
  }

  /* what was asked for, whether it fits or not */
  const asked: Record<BlockType, number> = { obligation: 0, goal_task: 0, activity: 0 };
  for (const obligation of input.obligations) {
    const minutes = durationMinutes(obligation.start_time, obligation.end_time);
    if (minutes > 0) asked.obligation += minutes * obligation.days.length;
  }
  for (const task of input.tasks) asked.goal_task += task.duration_minutes;
  for (const activity of input.activities) {
    asked.activity += activity.duration_minutes * activity.times_per_week;
  }

  const byType = TYPES.map(type => ({
    type,
    asked: asked[type],
    expected: sizeOf(asked[type], type, factors),
    placed: placed[type],
  }));

  const awake = days.reduce((sum, d) => sum + d.awake, 0);
  const capacity = days.reduce((sum, d) => sum + d.capacity, 0);
  const demand = byType.reduce((sum, t) => sum + t.expected, 0);
  const slack = capacity - demand;

  return {
    weekStart: input.weekStart,
    days,
    byType,
    awake,
    capacity,
    demand,
    slack,
    over: Math.max(0, -slack),
    status: statusOf(demand, capacity),
    fillPercent: capacity > 0 ? Math.round((demand / capacity) * 100) : 100,
    busiest: most(days, d => d.used),
    quietest: most(days, d => d.free),
  };
}

function statusOf(demand: number, capacity: number): LoadStatus {
  if (capacity <= 0) return demand > 0 ? 'over' : 'roomy';
  const ratio = demand / capacity;
  if (ratio > 1) return 'over';
  if (ratio > 0.9) return 'tight';
  if (ratio > 0.6) return 'balanced';
  return 'roomy';
}

function most<T>(list: T[], score: (item: T) => number): T | null {
  let best: T | null = null;
  let bestScore = -Infinity;
  for (const item of list) {
    const value = score(item);
    if (value > bestScore) {
      best = item;
      bestScore = value;
    }
  }
  return best;
}

/**
 * One thing the person could do about an over-full week, with the minutes it saves.
 * `key` is a translation key; the screen adds the numbers.
 */
export interface LoadFix {
  key: string;
  minutes: number;
  /** what to tap: a block to move, a task to split, an item to let go */
  action: 'move' | 'split' | 'drop' | 'rest' | 'protect';
  blockId?: string;
  taskId?: string;
  date?: ISODate;
}

/**
 * Concrete ways to get the week back under water. Ordered: first the thing that
 * saves the most time, and always reversible - nothing here deletes a duty.
 */
export function loadFixes(load: WeekLoad, input: LoadInput): LoadFix[] {
  if (load.over <= 0) return [];
  const fixes: LoadFix[] = [];

  /* 1. the last flexible block of the busiest day can usually move */
  const busy = load.busiest;
  if (busy && busy.used > 0) {
    const movable = input.blocks
      .filter(block => block.date === busy.date && block.type !== 'obligation')
      .sort((a, b) => toMinutes(b.start_time) - toMinutes(a.start_time))[0];
    const quiet = load.quietest;
    if (movable && quiet && quiet.free > 0) {
      fixes.push({
        key: 'estimate.fixMove',
        minutes: durationMinutes(movable.start_time, movable.end_time),
        action: 'move',
        blockId: movable.id,
        date: quiet.date,
      });
    }
  }

  /* 2. a long stretch of work is easier to start when it is two shorter ones */
  const long = input.blocks
    .filter(block => block.type === 'goal_task')
    .sort(
      (a, b) =>
        durationMinutes(b.start_time, b.end_time) - durationMinutes(a.start_time, a.end_time),
    )[0];
  if (long) {
    fixes.push({
      key: 'estimate.fixSplit',
      minutes: Math.floor(durationMinutes(long.start_time, long.end_time) / 4),
      action: 'split',
      blockId: long.id,
      date: long.date,
    });
  }

  /* 3. the lowest-priority task of the week is the honest thing to let go */
  const priorityByGoal = new Map(input.goals.map(goal => [goal.id, Number(goal.priority)]));
  const lowest = input.tasks
    .filter(task => (priorityByGoal.get(task.goal_id) ?? 2) >= 2)
    .sort(
      (a, b) =>
        // priority 3 ("someday") goes before priority 2, and a bigger task is
        // worth more sleep than a small one
        (priorityByGoal.get(b.goal_id) ?? 2) - (priorityByGoal.get(a.goal_id) ?? 2) ||
        b.duration_minutes - a.duration_minutes,
    )[0];
  if (lowest) {
    fixes.push({
      key: 'estimate.fixDrop',
      minutes: lowest.duration_minutes,
      action: 'drop',
      taskId: lowest.id,
    });
  }

  /* 4. if the week has no protected time, the real problem may be the opposite */
  if (!input.protect || !input.protect.evening.on) {
    fixes.push({ key: 'estimate.fixRest', minutes: input.dailyRest, action: 'rest' });
  }

  return fixes;
}

/**
 * How good is this plan? A number plus the reasons, so it can never be a grade
 * you cannot argue with. Version 3 of the product document asks for this; it is
 * computed here, from the person's own data, with nothing sent anywhere.
 */
export interface PlanScore {
  score: number;
  /** one line per thing that helped or hurt - a translation key plus numbers */
  notes: { key: string; good: boolean; vars?: Record<string, string | number> }[];
}

export function planQuality(load: WeekLoad, input: LoadInput): PlanScore {
  const notes: PlanScore['notes'] = [];
  let score = 100;

  const change = (amount: number, key: string, good: boolean) => {
    score = Math.max(0, Math.min(100, score + amount));
    notes.push({ key, good });
  };

  /* a plan that is impossible is not a good plan */
  if (load.over > 0)
    change(
      -25 - Math.min(15, Math.round((load.over / Math.max(1, load.capacity)) * 60)),
      'estimate.qOver',
      false,
    );
  else change(10, 'estimate.qFits', true);

  /* work spread over the week, not stacked on one day */
  const daysUsed = load.days.filter(day => day.used > 0).length;
  if (daysUsed >= 4) change(10, 'estimate.qSpread', true);
  else if (load.days.some(day => day.used > 0)) change(-10, 'estimate.qPiled', false);

  /* duties honoured: every duty the person typed should be on the plan */
  const dutyMinutes = load.byType.find(t => t.type === 'obligation');
  if (dutyMinutes && dutyMinutes.asked > 0 && dutyMinutes.placed < dutyMinutes.asked) {
    change(-15, 'estimate.qMissingDuties', false);
  }

  /* the plan leaves air: some free minutes on most days */
  const airy = load.days.filter(day => day.free > input.dailyRest).length;
  if (airy >= 5) change(10, 'estimate.qAir', true);
  else change(-10, 'estimate.qNoAir', false);

  /* something you enjoy is part of a week, not a reward left over */
  const fun = load.byType.find(t => t.type === 'activity');
  if (fun && fun.asked === 0) change(-10, 'estimate.qNoFun', false);
  else if (fun && fun.placed > 0) change(10, 'estimate.qFun', true);

  /* goals have work attached, otherwise a goal is a wish */
  if (input.goals.length > 0 && input.tasks.length === 0) {
    change(-10, 'estimate.qNoTasks', false);
  }

  /* protecting time you promised yourself counts */
  const protectedUsed = load.days.reduce((sum, day) => sum + day.protectedMinutes, 0);
  if (protectedUsed > 0) change(10, 'estimate.qProtected', true);

  /* finished work is the only score that matters in the end */
  const done = input.blocks.filter(block => block.status === 'done').length;
  if (input.blocks.length > 0 && done / input.blocks.length >= 0.6)
    change(10, 'estimate.qDone', true);

  if (!notes.length) notes.push({ key: 'estimate.qNeutral', good: true });
  return { score, notes };
}
