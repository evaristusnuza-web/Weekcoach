import { durationMinutes, addDays, weekdayIndex } from './time';
import type { Goal, ISODate, PlanBlock, Task } from '../types';

export interface DayCount {
  date: ISODate;
  weekday: number; // 0 = Monday
  planned: number;
  done: number;
  minutes: number;
}

export interface GoalCount {
  id: string;
  title: string;
  priority: number;
  total: number;
  done: number;
  percent: number;
}

export interface WeekStats {
  planned: number;
  done: number;
  /** Completed planned blocks divided by all planned blocks (section 13). */
  completion: number;
  minutesPlanned: number;
  minutesDone: number;
  byDay: DayCount[];
  goals: GoalCount[];
  /** How many days of this week have already passed. */
  daysSeen: number;
}

export function weekStats(
  blocks: PlanBlock[],
  dates: ISODate[],
  goals: Goal[],
  tasks: Task[],
  today: ISODate,
): WeekStats {
  const byDay: DayCount[] = dates.map(date => {
    const items = blocks.filter(block => block.date === date);
    return {
      date,
      weekday: weekdayIndex(date),
      planned: items.length,
      done: items.filter(item => item.status === 'done').length,
      minutes: items.reduce(
        (sum, item) => sum + durationMinutes(item.start_time, item.end_time),
        0,
      ),
    };
  });

  const doneBlocks = blocks.filter(block => block.status === 'done');
  const percent = (done: number, total: number) =>
    total === 0 ? 0 : Math.round((done / total) * 100);

  const goalCounts: GoalCount[] = goals
    .map(goal => {
      const itsTasks = tasks.filter(task => task.goal_id === goal.id);
      const taskIds = new Set(itsTasks.map(task => task.id));
      const done = doneBlocks.filter(block => taskIds.has(block.source_id)).length;
      const total = itsTasks.length;
      return {
        id: goal.id,
        title: goal.title,
        priority: Number(goal.priority),
        total,
        done,
        percent: percent(done, total),
      };
    })
    .sort((a, b) => a.priority - b.priority || b.percent - a.percent);

  return {
    planned: blocks.length,
    done: doneBlocks.length,
    completion: percent(doneBlocks.length, blocks.length),
    minutesPlanned: blocks.reduce(
      (sum, item) => sum + durationMinutes(item.start_time, item.end_time),
      0,
    ),
    minutesDone: doneBlocks.reduce(
      (sum, item) => sum + durationMinutes(item.start_time, item.end_time),
      0,
    ),
    byDay,
    goals: goalCounts,
    daysSeen: dates.filter(date => date <= today).length,
  };
}

/**
 * Streak: consecutive days with at least one finished task (section 13).
 * Today does not break the run while it is still going.
 */
export function currentStreak(doneDates: ISODate[], today: ISODate): number {
  const set = new Set(doneDates);
  let cursor = set.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (set.has(cursor)) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

/** Longest run ever, so a quiet week does not erase the whole story. */
export function bestStreak(doneDates: ISODate[]): number {
  const sorted = [...new Set(doneDates)].sort();
  let best = 0;
  let run = 0;
  let previous: ISODate | null = null;
  for (const date of sorted) {
    run = previous && addDays(previous, 1) === date ? run + 1 : 1;
    best = Math.max(best, run);
    previous = date;
  }
  return best;
}

/** Dates that hold at least one finished block. */
export function doneDatesOf(blocks: PlanBlock[]): ISODate[] {
  const set = new Set<string>();
  for (const block of blocks) if (block.status === 'done') set.add(block.date);
  return [...set];
}
