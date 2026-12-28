/**
 * The WeekCoach planner (section 5 + the rules in section 13).
 *
 * It is a plain function: data in, plan out. No React, no database, no clock.
 * That makes it easy to read and easy to test (see test/planner.test.ts).
 *
 * Rules it follows
 *  1. Order: obligations first, then goal tasks by priority, then enjoyed activities.
 *  2. Nothing overlaps and nothing is placed inside sleep hours.
 *  3. At least 15 minutes of rest between planned items, and 1 free hour a day.
 *  4. Blocks the user completed or moved by hand stay exactly where they are.
 *  5. What does not fit is returned in `unplaced` instead of being dropped silently.
 *  6. Work is spread over the week: no day is crushed, no day is empty.
 */
import {
  addDays,
  intervalsOverlap,
  subtractIntervals,
  toHHMM,
  toMinutes,
  type Interval,
} from './time';
import type {
  BlockType,
  HHMM,
  ISODate,
  PlanBlock,
  PlannerWarning,
  PlannedBlock,
  UnplacedItem,
} from '../types';
import { blockedWindows, inPeak, itemLimit, peakWindow, type ProtectSettings } from './rules';

export interface PlannerObligation {
  id: string;
  title: string;
  /** 0 = Monday ... 6 = Sunday */
  days: number[];
  start_time: HHMM;
  end_time: HHMM;
}

export interface PlannerActivity {
  id: string;
  title: string;
  times_per_week: number;
  duration_minutes: number;
}

export interface PlannerTask {
  id: string;
  goal_id: string;
  title: string;
  duration_minutes: number;
  /** Taken from the parent goal: 1 = most important. */
  priority: number;
}

export interface PlannerInput {
  weekStart: ISODate; // a Monday
  sleepStart: HHMM;
  sleepEnd: HHMM;
  obligations: PlannerObligation[];
  tasks: PlannerTask[];
  activities: PlannerActivity[];
  /** Blocks already stored for this week. Done or moved ones are respected. */
  existing?: PlanBlock[];
  minGap?: number;
  dailyRestMinutes?: number;
  /**
   * Protected rules (version 2). New work is never placed inside a protected
   * window; a duty the person already typed still lands where it must, and the
   * plan says so.
   */
  protect?: ProtectSettings;
  /**
   * Size multipliers learned from the person's own "how long did it really take"
   * answers, e.g. { goal_task: 1.25 }. Obligations are never resized - they are
   * fixed by the clock.
   */
  factors?: Partial<Record<BlockType, number>>;
}

export interface PlannerOutput {
  /** New blocks to save. Completed and moved blocks are not repeated here. */
  blocks: PlannedBlock[];
  /** Ids of the old blocks that stay in place. */
  keptIds: string[];
  unplaced: UnplacedItem[];
  warnings: PlannerWarning[];
}

const DEFAULT_GAP = 15;
const DEFAULT_DAILY_REST = 60;

/** Awake windows of a day. A sleep that crosses midnight gives one window. */
export function awakeWindows(sleepStart: HHMM, sleepEnd: HHMM): Interval[] {
  const s = toMinutes(sleepStart);
  const e = toMinutes(sleepEnd);
  if (Number.isNaN(s) || Number.isNaN(e) || s === e) return [{ start: 0, end: 1440 }];
  if (s > e) return [{ start: e, end: s }]; // normal case: sleep 23:00 -> 06:30
  // Night shift: sleep in the middle of the day, awake before and after it.
  return [
    { start: 0, end: s },
    { start: e, end: 1440 },
  ];
}

interface DayState {
  date: ISODate;
  awake: Interval[]; // already stripped of protected windows
  protected: Interval[]; // where the person asked for nothing new
  peak: Interval | null; // the window the important work should prefer
  limit: number | null; // at most this many flexible items
  busy: Interval[]; // fixed: obligations, kept blocks, newly placed blocks
  used: number; // minutes of awake time taken by blocks
  perSource: Record<string, number>; // items of one source on this day
  flexCount: number; // tasks and activities already placed on this day
  dutySlots: { start: number; end: number; title: string }[]; // for clash messages
}

const awakeTotal = (day: DayState) => day.awake.reduce((sum, i) => sum + (i.end - i.start), 0);

/**
 * Earliest start on this day where `minutes` fits, or null.
 * `minGap` is respected next to a neighbouring block, but not at the very
 * start or end of the day - using the first minute after waking up is fine.
 */
/**
 * The free stretches of a day, in minutes, with the gap already respected.
 * `usable` is what a block may actually occupy.
 */
function freeParts(day: DayState, minGap: number): Interval[] {
  return subtractIntervals(day.awake, day.busy).flatMap(slot => {
    let lo = slot.start;
    let hi = slot.end;
    if (day.busy.some(b => b.end === slot.start)) lo += minGap;
    if (day.busy.some(b => b.start === slot.end)) hi -= minGap;
    return hi - lo >= 0 ? [{ start: lo, end: hi }] : [];
  });
}

/** The earliest start that fits, or null. Optionally kept inside one window. */
function findSlot(
  day: DayState,
  minutes: number,
  minGap: number,
  inside?: Interval | null,
): number | null {
  for (const slot of freeParts(day, minGap)) {
    const lo = inside ? Math.max(slot.start, inside.start) : slot.start;
    const hi = inside ? Math.min(slot.end, inside.end) : slot.end;
    if (hi - lo >= minutes) return lo;
  }
  return null;
}

export function makePlan(input: PlannerInput): PlannerOutput {
  const gap = input.minGap ?? DEFAULT_GAP;
  const dailyRest = input.dailyRestMinutes ?? DEFAULT_DAILY_REST;
  const factors = input.factors ?? {};
  /** Round to the nearest 5 minutes so a learned 1.25x does not produce 63 minutes. */
  const sized = (minutes: number, type: BlockType): number => {
    const factor = factors[type];
    if (!factor || factor === 1) return minutes;
    return Math.max(5, Math.round((minutes * factor) / 5) * 5);
  };
  const newBlocks: PlannedBlock[] = [];
  const warnings: PlannerWarning[] = [];
  const unplaced: UnplacedItem[] = [];

  /* ---- 1. One state object per day, Monday first ---- */
  const rawAwake = awakeWindows(input.sleepStart, input.sleepEnd);
  const protect = input.protect;
  const days: DayState[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(input.weekStart, i);
    // new work never lands inside a protected window
    const blocked = protect ? blockedWindows(protect, date) : [];
    const awake = blocked.length ? subtractIntervals(rawAwake, blocked) : rawAwake;
    return {
      date,
      awake,
      protected: blocked,
      peak: protect ? peakWindow(protect, date) : null,
      limit: protect ? itemLimit(protect, date) : null,
      busy: [],
      used: 0,
      perSource: {},
      flexCount: 0,
      dutySlots: [],
    };
  });
  const byDate = new Map(days.map(d => [d.date, d]));
  /** the roomiest stretch of the week, only used to explain what cannot fit */
  const bestWindow = Math.max(
    0,
    ...days.map(day => Math.max(0, ...day.awake.map(w => w.end - w.start), 0)),
  );
  /**
   * Could this item ever fit on some day of this week? A task longer than the
   * whole free stretch can not, whatever else happens - so we say that clearly
   * instead of blaming the week for being full.
   */
  const canEverFitAnywhere = (minutes: number) => bestWindow >= minutes;
  /**
   * Why did this not fit? "too_long" only when there is real free time somewhere
   * and the item is still bigger than it - otherwise the honest answer is that
   * the week has no room left.
   */
  const tooLongForAnyDay = (minutes: number, widest: number) =>
    widest > 0 && !canEverFitAnywhere(minutes) ? 'too_long' : 'no_room';

  /**
   * Mark time as taken. A block that runs past midnight also blocks the early
   * hours of the next day, so nothing is ever planned on top of it.
   */
  const occupy = (date: ISODate, start: number, end: number, sourceId: string) => {
    const day = byDate.get(date);
    if (!day) return;
    if (end <= 1440) {
      day.busy.push({ start, end });
      day.used += end - start;
    } else {
      day.busy.push({ start, end: 1440 });
      day.used += 1440 - start;
      const next = byDate.get(addDays(date, 1));
      if (next) {
        next.busy.push({ start: 0, end: end - 1440 });
        next.used += end - 1440;
      }
    }
    day.perSource[sourceId] = (day.perSource[sourceId] ?? 0) + 1;
  };

  const block = (
    type: BlockType,
    sourceId: string,
    title: string,
    date: ISODate,
    start: number,
    end: number,
  ): PlannedBlock => ({
    type,
    source_id: sourceId,
    title,
    date,
    start_time: toHHMM(start),
    end_time: toHHMM(end),
  });

  /* ---- 2. Keep blocks the user finished or moved by hand ---- */
  const kept: PlanBlock[] = (input.existing ?? []).filter(b => b.status === 'done' || b.moved);
  const keptIds = kept.map(b => b.id);
  const keptTaskIds = new Set<string>();
  const keptObligationDay = new Set<string>(); // "obligationId|date"
  const keptActivityCount: Record<string, number> = {};

  for (const item of kept) {
    const start = toMinutes(item.start_time);
    let end = toMinutes(item.end_time);
    if (Number.isNaN(start) || Number.isNaN(end)) continue;
    if (end <= start) end += 1440; // it passed midnight
    occupy(item.date, start, end, item.source_id);
    if (item.type !== 'obligation') {
      const keptDay = byDate.get(item.date);
      if (keptDay) keptDay.flexCount += 1;
    }
    if (item.type === 'goal_task') keptTaskIds.add(item.source_id);
    if (item.type === 'obligation') keptObligationDay.add(`${item.source_id}|${item.date}`);
    if (item.type === 'activity') {
      keptActivityCount[item.source_id] = (keptActivityCount[item.source_id] ?? 0) + 1;
    }
  }

  /* ---- 3. Obligations are the fixed points of the week ---- */
  for (const obligation of input.obligations) {
    const start = toMinutes(obligation.start_time);
    let end = toMinutes(obligation.end_time);
    if (Number.isNaN(start) || Number.isNaN(end) || start === end) continue;
    if (end <= start) end += 1440; // a night duty that passes midnight

    for (const weekday of obligation.days) {
      if (weekday < 0 || weekday > 6) continue;
      const date = addDays(input.weekStart, weekday);
      const day = byDate.get(date);
      if (!day) continue;
      if (keptObligationDay.has(`${obligation.id}|${date}`)) continue; // moved or finished

      const clash = day.dutySlots.find(b => intervalsOverlap(b.start, b.end, start, end));
      if (clash) {
        warnings.push({ kind: 'clash', day: date, titles: [obligation.title, clash.title] });
      }
      // A duty inside sleep hours: place it (real life wins) but ask the user to fix it.
      const insideSleep = !day.awake.some(w =>
        intervalsOverlap(w.start, w.end, start, Math.min(end, 1440)),
      );
      if (insideSleep) warnings.push({ kind: 'sleep', day: date, title: obligation.title });

      // a duty inside a protected window: real life wins, but the plan says so
      if (protect) {
        const windows = blockedWindows(protect, date);
        if (windows.some(w => intervalsOverlap(w.start, w.end, start, Math.min(end, 1440)))) {
          warnings.push({ kind: 'rule', day: date, title: obligation.title });
        }
      }

      occupy(date, start, end, obligation.id);
      day.dutySlots.push({ start, end, title: obligation.title });
      newBlocks.push(block('obligation', obligation.id, obligation.title, date, start, end));
    }
  }

  /* ---- 4. Place one flexible item on the day with the most room left ---- */
  const place = (
    sourceId: string,
    title: string,
    type: BlockType,
    minutes: number,
    preferPeak = false,
  ): boolean => {
    if (minutes <= 0) return false;
    const candidates = days.flatMap(day => {
      if (awakeTotal(day) - day.used - minutes < dailyRest) return []; // free time a day
      if (day.limit !== null && day.flexCount >= day.limit) return []; // "at most 4 a day"
      // When the person said "my best hours are 09:00-12:00", the important work
      // gets its own candidate inside that window, so it is not lost behind an
      // earlier fragment of free time.
      const peakSlot = preferPeak && day.peak ? findSlot(day, minutes, gap, day.peak) : null;
      const slot = peakSlot ?? findSlot(day, minutes, gap);
      if (slot === null) return [];
      const fitsSomewhereElse = peakSlot === null && findSlot(day, minutes, gap) !== null;
      return [
        {
          day,
          slot,
          free: awakeTotal(day) - day.used - minutes,
          repeated: (day.perSource[sourceId] ?? 0) > 0,
          peak: !fitsSomewhereElse && inPeak(day.peak, slot, minutes),
        },
      ];
    });
    if (candidates.length === 0) return false;

    // Balanced week, in this order:
    //   1. the day with the fewest flexible items (work is spread over the week)
    //   2. a day that does not already hold this same item
    //   3. inside the peak window, when this is the important work and a peak is set
    //   4. the day with the most room left
    //   5. earlier in the week, then earlier in the day
    candidates.sort(
      (a, b) =>
        a.day.flexCount - b.day.flexCount ||
        Number(a.repeated) - Number(b.repeated) ||
        Number(!a.peak) - Number(!b.peak) ||
        b.free - a.free ||
        a.day.date.localeCompare(b.day.date) ||
        a.slot - b.slot,
    );
    const chosen = candidates[0];
    occupy(chosen.day.date, chosen.slot, chosen.slot + minutes, sourceId);
    chosen.day.flexCount += 1;
    newBlocks.push(
      block(type, sourceId, title, chosen.day.date, chosen.slot, chosen.slot + minutes),
    );
    return true;
  };

  /* ---- 5. Goal tasks: priority 1 first, longer tasks first inside a priority ---- */
  const tasks = [...input.tasks].sort(
    (a, b) =>
      a.priority - b.priority ||
      b.duration_minutes - a.duration_minutes ||
      a.title.localeCompare(b.title),
  );
  for (const task of tasks) {
    if (keptTaskIds.has(task.id)) continue;
    const needed = sized(task.duration_minutes, 'goal_task');
    const fitted = place(task.id, task.title, 'goal_task', needed, task.priority === 1);
    if (!fitted) {
      unplaced.push({
        type: 'goal_task',
        source_id: task.id,
        title: task.title,
        minutes: needed,
        reason: tooLongForAnyDay(task.duration_minutes, bestWindow),
      });
    }
  }

  /* ---- 6. Enjoyed activities fill the gaps - rest is part of the plan too ---- */
  const activities = [...input.activities].sort(
    (a, b) => b.times_per_week * b.duration_minutes - a.times_per_week * a.duration_minutes,
  );
  for (const activity of activities) {
    const already = keptActivityCount[activity.id] ?? 0;
    const wanted = Math.max(0, Math.min(7, Math.round(activity.times_per_week || 0)) - already);
    for (let i = 0; i < wanted; i++) {
      const needed = sized(activity.duration_minutes, 'activity');
      const fitted = place(activity.id, activity.title, 'activity', needed);
      if (!fitted) {
        unplaced.push({
          type: 'activity',
          source_id: activity.id,
          title: activity.title,
          minutes: needed,
          reason: tooLongForAnyDay(activity.duration_minutes, bestWindow),
        });
        break; // the rest of the same activity will not fit either
      }
    }
  }

  /* ---- 7. A day with no free hour left gets a gentle note ---- */
  for (const day of days) {
    if (day.busy.length > 0 && awakeTotal(day) - day.used < dailyRest) {
      warnings.push({ kind: 'full', day: day.date });
    }
  }

  return { blocks: newBlocks, keptIds, unplaced, warnings };
}

/**
 * Look at the duties without changing anything: which ones fight for the same
 * hour, and which ones sit inside the sleep hours. Used by the week screen and
 * by the setup screen so the user can fix a clash (section 13).
 */
export function auditObligations(input: {
  weekStart: ISODate;
  sleepStart: HHMM;
  sleepEnd: HHMM;
  obligations: PlannerObligation[];
}): PlannerWarning[] {
  const windows = awakeWindows(input.sleepStart, input.sleepEnd);
  const warnings: PlannerWarning[] = [];
  const seen = new Set<string>();

  for (let weekday = 0; weekday < 7; weekday++) {
    const date = addDays(input.weekStart, weekday);
    const active = input.obligations
      .filter(item => item.days.includes(weekday))
      .map(item => {
        const start = toMinutes(item.start_time);
        let end = toMinutes(item.end_time);
        if (Number.isNaN(start) || Number.isNaN(end) || start === end) return null;
        if (end <= start) end += 1440;
        return { id: item.id, title: item.title, start, end };
      })
      .filter((item): item is { id: string; title: string; start: number; end: number } =>
        Boolean(item),
      )
      .sort((a, b) => a.start - b.start);

    for (const item of active) {
      const insideSleep = !windows.some(w =>
        intervalsOverlap(w.start, w.end, item.start, Math.min(item.end, 1440)),
      );
      if (insideSleep) warnings.push({ kind: 'sleep', day: date, title: item.title });
    }

    for (let i = 1; i < active.length; i++) {
      const previous = active[i - 1];
      const current = active[i];
      if (intervalsOverlap(previous.start, previous.end, current.start, current.end)) {
        const key = `${previous.id}|${current.id}|${weekday}`;
        if (!seen.has(key)) {
          seen.add(key);
          warnings.push({ kind: 'clash', day: date, titles: [previous.title, current.title] });
        }
      }
    }
  }
  return warnings;
}
