/**
 * Goals that live longer than a week (version 3).
 *
 * A goal can be a this-week goal, a month goal, a quarter goal or a year goal.
 * The difference is only ever about *which weeks the goal shows up in* and *how
 * its progress is counted* - the tasks under it are still ordinary tasks, and
 * the planner still plans them one week at a time, because that is the only
 * horizon a person can honestly commit to.
 *
 * Stored as one extra column on the goals table, `period`, holding 'week' |
 * 'month' | 'quarter' | 'year'. An old goal with no period is a week goal.
 */
import {
  PERIOD_KINDS,
  inPeriod,
  milestones,
  periodOf,
  type Period,
  type PeriodKind,
} from './period';
import { durationMinutes, weekDates } from './time';
import type { Goal, ISODate, PlanBlock, Task } from '../types';

/** The span a goal covers. Defaults to one week, which is how v1 worked. */
export const DEFAULT_SPAN: PeriodKind = 'week';

export const goalSpan = (goal: Pick<Goal, 'period'>): PeriodKind =>
  PERIOD_KINDS.includes(goal.period as PeriodKind) ? (goal.period as PeriodKind) : DEFAULT_SPAN;

/** The period a goal lives in, anchored on the week it was created in. */
export function goalPeriod(goal: Goal): Period {
  return periodOf(goalSpan(goal), goal.week_start);
}

/**
 * Should this goal appear in the week on screen?
 *
 * A week goal appears in its own week. A month goal appears in every week of its
 * month, including one that straddles the month end - because that week really is
 * inside the month.
 */
export function goalShowsIn(goal: Goal, weekStart: ISODate): boolean {
  if (goalSpan(goal) === 'week') return goal.week_start === weekStart;
  const period = goalPeriod(goal);
  return weekDates(weekStart).some(date => inPeriod(period, date));
}

/**
 * Where a new goal of a given span is anchored.
 *
 * A month view can begin with the Monday of the week before it - a printed
 * calendar does exactly that - so the anchor has to be the first Monday that is
 * *inside* the period. December 2026 opens on a Tuesday, so its goals are anchored
 * on Monday the 7th; anchoring on 30 November would have filed them under
 * November instead.
 */
export function goalWeekStartFor(span: PeriodKind, weekStart: ISODate): ISODate {
  if (span === 'week') return weekStart;
  const period = periodOf(span, weekStart);
  return period.weeks.find(week => inPeriod(period, week)) ?? period.start;
}

export interface GoalProgress {
  /** tasks the person wrote for this goal */
  tasks: number;
  /** minutes of that work, all of it */
  minutes: number;
  /** tasks already placed on some week's plan */
  scheduled: number;
  /** tasks that have been finished */
  done: number;
  /** 0-100, by finished work rather than by task count */
  percent: number;
  /** weeks of the period the person has actually ticked something off in */
  weeksActive: number;
  /** how many weeks the period covers, so a screen can say "week 3 of 5" */
  weeksTotal: number;
  /** the current week inside the period, 1-based */
  weekNow: number;
}

/**
 * How a goal is going across its whole period. Progress is measured in minutes
 * of finished work, because a "30 minutes" task and a "4 hours" task are not the
 * same achievement.
 */
export function goalProgress(
  goal: Goal,
  tasks: Task[],
  blocks: PlanBlock[],
  today: ISODate,
): GoalProgress {
  const period = goalPeriod(goal);
  const mine = tasks.filter(task => task.goal_id === goal.id);
  const ids = new Set(mine.map(task => task.id));
  const placed = blocks.filter(block => block.type === 'goal_task' && ids.has(block.source_id));
  const finished = placed.filter(block => block.status === 'done');

  const asked = mine.reduce((sum, task) => sum + task.duration_minutes, 0);
  const doneMinutes = finished.reduce((sum, block) => sum + Math.max(0, minutesOf(block)), 0);

  const activeWeeks = new Set(
    finished.filter(block => inPeriod(period, block.date)).map(block => mondayOfBlock(block.date)),
  );
  const list = milestones(period, today);

  return {
    tasks: mine.length,
    minutes: asked,
    scheduled: placed.filter(block => inPeriod(period, block.date)).length,
    done: finished.filter(block => inPeriod(period, block.date)).length,
    percent: asked > 0 ? Math.min(100, Math.round((doneMinutes / asked) * 100)) : 0,
    weeksActive: activeWeeks.size,
    weeksTotal: list.length,
    // "week 3 of 5", counted from today - not from the week the goal was created in
    weekNow: weekNumber(list, today),
  };
}

/**
 * Which week of the period "today" is, 1-based. Before the period it is week 1,
 * after it the last week - a screen should never show "week 0 of 5".
 */
function weekNumber(list: { weekStart: ISODate; weekEnd: ISODate }[], today: ISODate): number {
  const found = list.findIndex(week => today >= week.weekStart && today <= week.weekEnd);
  if (found >= 0) return found + 1;
  if (list.length && today < list[0].weekStart) return 1;
  return Math.max(1, list.length);
}

/** How long a block was, in minutes. Zero when a stored time makes no sense. */
function minutesOf(block: PlanBlock): number {
  const minutes = durationMinutes(block.start_time, block.end_time);
  return Number.isFinite(minutes) ? Math.max(0, minutes) : 0;
}

/** The Monday a date belongs to, for counting active weeks. */
function mondayOfBlock(iso: ISODate): ISODate {
  const period = periodOf('week', iso);
  return period.start;
}

/**
 * One row per week of a period, with what the goal expects in it.
 * Used by the month view to answer "what is this week for?" without a table.
 */
export interface WeekRow {
  weekStart: ISODate;
  label: string;
  minutes: number;
  doneMinutes: number;
  isNow: boolean;
  isPast: boolean;
}

/**
 * Spread a goal's work over the weeks of its period. Tasks are handed to weeks in
 * order, which is what the planner will then try to do for real - this is only the
 * picture, never a promise.
 */
export function weeksOfGoal(
  goal: Goal,
  tasks: Task[],
  blocks: PlanBlock[],
  today: ISODate,
): WeekRow[] {
  const period = goalPeriod(goal);
  const list = milestones(period, today);
  const mine = new Set(tasks.filter(task => task.goal_id === goal.id).map(task => task.id));
  const placedByWeek = new Map<string, { asked: number; done: number }>();
  for (const block of blocks) {
    if (block.type !== 'goal_task') continue;
    if (!mine.has(block.source_id)) continue;
    const monday = mondayOfBlock(block.date);
    const entry = placedByWeek.get(monday) ?? { asked: 0, done: 0 };
    entry.asked += minutesOf(block);
    if (block.status === 'done') entry.done += minutesOf(block);
    placedByWeek.set(monday, entry);
  }

  return list.map(milestone => {
    const entry = placedByWeek.get(milestone.weekStart);
    return {
      weekStart: milestone.weekStart,
      label: milestone.label,
      minutes: entry?.asked ?? 0,
      doneMinutes: entry?.done ?? 0,
      isNow: milestone.isNow,
      isPast: milestone.isPast,
    };
  });
}

/** The goals of one period, oldest first - what the month view lists. */
export function goalsInPeriod(goals: Goal[], period: Period): Goal[] {
  return goals
    .filter(goal => inPeriod(period, goal.week_start))
    .sort((a, b) => a.week_start.localeCompare(b.week_start) || a.title.localeCompare(b.title));
}
