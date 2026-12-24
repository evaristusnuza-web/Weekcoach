import { describe, expect, it } from 'vitest';
import { bestStreak, currentStreak, doneDatesOf, weekStats } from '../src/lib/stats';
import { addDays, mondayOf, weekDates } from '../src/lib/time';
import type { Goal, PlanBlock, Task } from '../src/types';

const MONDAY = '2026-12-21';
const dates = weekDates(MONDAY);
const goal: Goal = {
  id: 'g1',
  user_id: 'u1',
  week_start: MONDAY,
  title: 'Revise maths',
  priority: 1,
};
const tasks: Task[] = [
  { id: 't1', user_id: 'u1', goal_id: 'g1', title: 'Algebra', duration_minutes: 60 },
  { id: 't2', user_id: 'u1', goal_id: 'g1', title: 'Geometry', duration_minutes: 60 },
];
const block = (over: Partial<PlanBlock>): PlanBlock => ({
  id: over.id ?? Math.random().toString(36).slice(2),
  user_id: 'u1',
  type: 'goal_task',
  source_id: 't1',
  title: 'Algebra',
  date: MONDAY,
  start_time: '09:00',
  end_time: '10:00',
  status: 'planned',
  moved: false,
  ...over,
});

describe('progress numbers (section 13)', () => {
  it('completion is done blocks divided by planned blocks', () => {
    const blocks = [
      block({ id: 'a', status: 'done' }),
      block({ id: 'b', status: 'done' }),
      block({ id: 'c', status: 'planned' }),
      block({ id: 'd', status: 'planned' }),
    ];
    const stats = weekStats(blocks, dates, [goal], tasks, addDays(MONDAY, 2));
    expect(stats.completion).toBe(50);
    expect(stats.planned).toBe(4);
    expect(stats.done).toBe(2);
    expect(stats.daysSeen).toBe(3);
  });

  it('counts goal tasks finished per goal', () => {
    const blocks = [
      block({ id: 'a', source_id: 't1', status: 'done' }),
      block({ id: 'b', source_id: 't2', status: 'planned' }),
    ];
    const stats = weekStats(blocks, dates, [goal], tasks, MONDAY);
    expect(stats.goals[0].done).toBe(1);
    expect(stats.goals[0].total).toBe(2);
    expect(stats.goals[0].percent).toBe(50);
  });

  it('a quiet today does not break the streak', () => {
    const today = '2026-12-24';
    const done = [today, addDays(today, -1), addDays(today, -2)];
    expect(currentStreak(done, today)).toBe(3);
    // nothing finished today yet - the run still counts from yesterday
    expect(currentStreak(done.slice(1), today)).toBe(2);
    expect(currentStreak([], today)).toBe(0);
  });

  it('finds the best run ever', () => {
    const done = ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-25', '2026-12-26'];
    expect(bestStreak(done)).toBe(3);
    expect(doneDatesOf([block({ status: 'done' }), block({ id: 'z', status: 'planned' })])).toEqual(
      [MONDAY],
    );
  });
});

describe('week dates', () => {
  it('starts on Monday and holds seven days', () => {
    expect(mondayOf('2026-12-24')).toBe(MONDAY);
    expect(dates).toHaveLength(7);
    expect(dates[0]).toBe(MONDAY);
    expect(dates[6]).toBe('2026-12-27');
    expect(mondayOf(MONDAY)).toBe(MONDAY);
    expect(mondayOf('2026-12-27')).toBe(MONDAY);
  });
});
