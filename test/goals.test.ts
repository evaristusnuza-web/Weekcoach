/**
 * Goals that run longer than a week (version 3), and how their progress is counted.
 *
 * December 2026 is used throughout, because its shape exercises the awkward cases:
 *   1 December 2026  = Tuesday   (the month does not start on a Monday)
 *   21 December 2026 = Monday
 *   28 December 2026 = Monday, and that week runs into January
 *   1 January 2027   = Friday
 *   4 January 2027   = Monday
 */
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SPAN,
  goalPeriod,
  goalProgress,
  goalShowsIn,
  goalSpan,
  goalWeekStartFor,
  goalsInPeriod,
  weeksOfGoal,
} from '../src/lib/goals';
import { periodOf } from '../src/lib/period';
import type { Goal, PlanBlock, Task } from '../src/types';

const DECEMBER = '2026-12-01';
const WEEK_OF_21 = '2026-12-21';
const WEEK_OF_28 = '2026-12-28';
const WEEK_OF_4_JAN = '2027-01-04';
/** the first Monday inside December 2026 */
const DECEMBER_ANCHOR = '2026-12-07';

function goal(over: Partial<Goal> = {}): Goal {
  return {
    id: 'g1',
    user_id: 'u1',
    week_start: DECEMBER,
    title: 'Learn TypeScript',
    priority: 1,
    ...over,
  };
}

const monthGoal = () => goal({ period: 'month', week_start: DECEMBER_ANCHOR });

function task(id: string, minutes: number, goalId = 'g1'): Task {
  return { id, user_id: 'u1', goal_id: goalId, title: `Task ${id}`, duration_minutes: minutes };
}

function block(over: Partial<PlanBlock> = {}): PlanBlock {
  return {
    id: `b${Math.random().toString(36).slice(2, 7)}`,
    user_id: 'u1',
    type: 'goal_task',
    source_id: 't1',
    title: 'Task t1',
    date: WEEK_OF_21,
    start_time: '09:00',
    end_time: '11:00',
    status: 'done',
    moved: false,
    ...over,
  };
}

describe('goalSpan', () => {
  it('treats an old goal as a week goal', () => {
    expect(goalSpan(goal({ period: undefined }))).toBe(DEFAULT_SPAN);
    expect(goalSpan({} as Goal)).toBe('week');
  });

  it('accepts the four real values and nothing else', () => {
    expect(goalSpan(goal({ period: 'quarter' }))).toBe('quarter');
    expect(goalSpan(goal({ period: 'decade' as never }))).toBe('week');
  });
});

describe('goalWeekStartFor', () => {
  it('leaves a week goal where it is', () => {
    expect(goalWeekStartFor('week', WEEK_OF_21)).toBe(WEEK_OF_21);
  });

  it('anchors on the first Monday inside the month, not the one before it', () => {
    // December 2026 opens on a Tuesday; 30 November is still November
    expect(goalWeekStartFor('month', WEEK_OF_21)).toBe(DECEMBER_ANCHOR);
    // January 2027 opens on a Friday; 28 December is still December
    expect(goalWeekStartFor('month', WEEK_OF_4_JAN)).toBe(WEEK_OF_4_JAN);
  });

  it('anchors quarters and years the same way', () => {
    // Q4 2026 opens 1 October, a Thursday
    expect(goalWeekStartFor('quarter', WEEK_OF_21)).toBe('2026-10-05');
    // 2026 opens 1 January, a Thursday
    expect(goalWeekStartFor('year', DECEMBER)).toBe('2026-01-05');
  });
});

describe('goalShowsIn', () => {
  it('shows a week goal only in its own week', () => {
    const weekGoal = goal({ period: 'week', week_start: WEEK_OF_21 });
    expect(goalShowsIn(weekGoal, WEEK_OF_21)).toBe(true);
    expect(goalShowsIn(weekGoal, WEEK_OF_28)).toBe(false);
  });

  it('shows a month goal in every week of that month', () => {
    expect(goalShowsIn(monthGoal(), WEEK_OF_21)).toBe(true);
    expect(goalShowsIn(monthGoal(), '2026-12-14')).toBe(true);
    // the last week of December ends in January but is still part of the month
    expect(goalShowsIn(monthGoal(), WEEK_OF_28)).toBe(true);
    expect(goalShowsIn(monthGoal(), '2027-01-11')).toBe(false);
  });

  it('shows a January goal in the week that straddles the month end', () => {
    const january = goal({ period: 'month', week_start: WEEK_OF_4_JAN });
    expect(goalShowsIn(january, WEEK_OF_4_JAN)).toBe(true);
    expect(goalShowsIn(january, WEEK_OF_28)).toBe(true); // 28 Dec - 3 Jan touches January
    expect(goalShowsIn(january, '2026-12-14')).toBe(false);
  });

  it('shows a year goal all year, and not in the next one', () => {
    const yearGoal = goal({ period: 'year', week_start: goalWeekStartFor('year', DECEMBER) });
    expect(yearGoal.week_start).toBe('2026-01-05');
    expect(goalShowsIn(yearGoal, WEEK_OF_21)).toBe(true);
    expect(goalShowsIn(yearGoal, '2026-02-02')).toBe(true);
    expect(goalShowsIn(yearGoal, '2027-01-11')).toBe(false);
  });
});

describe('goalPeriod', () => {
  it('names the period a goal was anchored in', () => {
    const period = goalPeriod(monthGoal());
    expect(period.kind).toBe('month');
    expect(period.start).toBe('2026-12-01');
    expect(period.end).toBe('2026-12-31');
  });
});

describe('goalProgress', () => {
  const tasks = [task('t1', 120), task('t2', 180)];

  it('measures finished minutes against asked minutes', () => {
    const blocks = [block({ source_id: 't1' })]; // 09:00-11:00 = 120 minutes
    const progress = goalProgress(monthGoal(), tasks, blocks, '2026-12-23');
    expect(progress).toMatchObject({
      tasks: 2,
      minutes: 300,
      done: 1,
      percent: 40, // 120 of 300 minutes, not 1 of 2 tasks
      weeksTotal: 5,
    });
  });

  it('says zero rather than dividing by nothing', () => {
    expect(goalProgress(goal(), [], [], '2026-12-23').percent).toBe(0);
  });

  it('counts the weeks work actually happened in', () => {
    const blocks = [
      block({ source_id: 't1', date: '2026-12-07' }),
      block({ source_id: 't2', date: '2026-12-08' }), // same week as the one above
      block({ source_id: 't2', date: '2026-12-22' }), // a different week
    ];
    const progress = goalProgress(
      monthGoal(),
      [task('t1', 120), task('t2', 120)],
      blocks,
      '2026-12-23',
    );
    expect(progress.weeksActive).toBe(2);
  });

  it('says which week of the period today is', () => {
    expect(goalProgress(monthGoal(), tasks, [], '2026-12-02').weekNow).toBe(1);
    expect(goalProgress(monthGoal(), tasks, [], '2026-12-23').weekNow).toBe(4);
  });

  it('ignores finished work that happened outside the period', () => {
    const blocks = [block({ source_id: 't1', date: '2027-02-09' })];
    expect(goalProgress(monthGoal(), tasks, blocks, '2026-12-23').done).toBe(0);
  });
});

describe('weeksOfGoal', () => {
  it('gives one row per week of the period', () => {
    const rows = weeksOfGoal(monthGoal(), [task('t1', 120)], [], '2026-12-23');
    expect(rows).toHaveLength(5);
    expect(rows.map(row => row.label)).toEqual(['W1', 'W2', 'W3', 'W4', 'W5']);
    expect(rows[0]).toMatchObject({ minutes: 0, isNow: false, isPast: true });
    expect(rows[3].weekStart).toBe(WEEK_OF_21);
    expect(rows[3].isNow).toBe(true);
    expect(rows[4].isPast).toBe(false);
  });

  it('puts finished minutes under the week they happened in', () => {
    const rows = weeksOfGoal(
      monthGoal(),
      [task('t1', 120)],
      [block({ source_id: 't1', date: WEEK_OF_21, start_time: '09:00', end_time: '10:30' })],
      '2026-12-23',
    );
    expect(rows[3]).toMatchObject({ minutes: 90, doneMinutes: 90 });
    expect(rows[0].minutes).toBe(0);
  });
});

describe('goalsInPeriod', () => {
  it('lists the goals anchored in the range, oldest first', () => {
    const goals = [
      goal({ id: 'a', week_start: WEEK_OF_21 }),
      goal({ id: 'b', week_start: DECEMBER_ANCHOR }),
      goal({ id: 'c', week_start: WEEK_OF_4_JAN }),
    ];
    expect(goalsInPeriod(goals, periodOf('month', '2026-12-15')).map(item => item.id)).toEqual([
      'b',
      'a',
    ]);
  });
});
