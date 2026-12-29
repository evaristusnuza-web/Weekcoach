/**
 * The workload detector. Same week as the planner tests: Monday 21 December 2026,
 * awake 06:30 to 23:00 = 990 minutes a day, 60 minutes of rest kept free a day,
 * so 930 usable minutes a day and 6510 in the week (108.5 hours).
 */
import { describe, expect, it } from 'vitest';
import { DEFAULT_PROTECT, type ProtectSettings } from '../src/lib/rules';
import { loadFixes, planQuality, weekLoad, type LoadInput } from '../src/lib/estimate';
import { addDays } from '../src/lib/time';

const MONDAY = '2026-12-21';
const DAY_CAPACITY = 930;
const WEEK_CAPACITY = DAY_CAPACITY * 7;

function loadInput(over: Partial<LoadInput> = {}): LoadInput {
  return {
    weekStart: MONDAY,
    sleep: { start: '23:00', end: '06:30' },
    obligations: [],
    tasks: [],
    goals: [],
    activities: [],
    blocks: [],
    dailyRest: 60,
    ...over,
  };
}

const protect = (over: Partial<ProtectSettings> = {}): ProtectSettings => ({
  ...DEFAULT_PROTECT,
  ...over,
});

/** A task. Note that priority belongs to the GOAL, not the task. */
const task = (id: string, minutes: number, goalId = 'g1') => ({
  id,
  user_id: 'u',
  goal_id: goalId,
  title: `Task ${id}`,
  duration_minutes: minutes,
});

/** A goal with a priority, for the cases where the order matters. */
const goal = (id: string, priority: 1 | 2 | 3) => ({
  id,
  user_id: 'u',
  week_start: MONDAY,
  title: `Goal ${id}`,
  priority,
});

describe('weekLoad', () => {
  it('finds 930 usable minutes a day and none of them used', () => {
    const load = weekLoad(loadInput());
    expect(load.days).toHaveLength(7);
    expect(load.days[0]).toMatchObject({
      date: MONDAY,
      awake: 990,
      capacity: DAY_CAPACITY,
      used: 0,
      free: DAY_CAPACITY,
    });
    expect(load.capacity).toBe(WEEK_CAPACITY);
    expect(load.demand).toBe(0);
    expect(load.status).toBe('roomy');
    expect(load.over).toBe(0);
  });

  it('counts a protected day as no capacity at all', () => {
    const load = weekLoad(loadInput({ protect: protect({ dayOff: { on: true, days: [6] } }) }));
    const sunday = load.days[6];
    expect(sunday.date).toBe(addDays(MONDAY, 6));
    expect(sunday.protectedMinutes).toBe(990);
    expect(sunday.capacity).toBe(0);
    expect(load.capacity).toBe(DAY_CAPACITY * 6);
  });

  it('counts an evening rule as the hours it takes away', () => {
    const load = weekLoad(
      loadInput({ protect: protect({ evening: { on: true, time: '18:00', days: [0] } }) }),
    );
    expect(load.days[0].protectedMinutes).toBe(300); // 18:00 to 23:00
    expect(load.days[0].capacity).toBe(DAY_CAPACITY - 300);
    expect(load.days[1].capacity).toBe(DAY_CAPACITY);
  });

  it('asks for the minutes you typed and expects the minutes you really need', () => {
    const load = weekLoad(
      loadInput({
        tasks: [task('t1', 60), task('t2', 120)],
        factors: { goal_task: 1.25 },
      }),
    );
    const work = load.byType.find(entry => entry.type === 'goal_task');
    expect(work?.asked).toBe(180);
    expect(work?.expected).toBe(225);
    expect(load.demand).toBe(225);
  });

  it('repeats a duty for every day it happens', () => {
    const load = weekLoad(
      loadInput({
        obligations: [
          {
            id: 'o1',
            user_id: 'u',
            title: 'Classes',
            days: [0, 2, 4],
            start_time: '08:00',
            end_time: '12:00',
          },
        ],
      }),
    );
    expect(load.byType.find(e => e.type === 'obligation')?.asked).toBe(720);
  });

  it('says over when the week asks for more than it has', () => {
    const load = weekLoad(loadInput({ tasks: [task('t1', WEEK_CAPACITY + 60)] }));
    expect(load.status).toBe('over');
    expect(load.over).toBe(60);
    expect(load.slack).toBe(-60);
    expect(load.fillPercent).toBeGreaterThan(100);
  });

  it('names tight, balanced and roomy by how full the week is', () => {
    expect(weekLoad(loadInput({ tasks: [task('a', 100)] })).status).toBe('roomy');
    expect(weekLoad(loadInput({ tasks: [task('a', 4500)] })).status).toBe('balanced');
    expect(weekLoad(loadInput({ tasks: [task('a', 6000)] })).status).toBe('tight');
    expect(weekLoad(loadInput({ tasks: [task('a', 7000)] })).status).toBe('over');
  });

  it('knows which day is busy and which one is quiet', () => {
    const load = weekLoad(
      loadInput({
        blocks: [
          {
            id: 'b1',
            user_id: 'u',
            type: 'goal_task',
            source_id: 't1',
            title: 'Reading',
            date: MONDAY,
            start_time: '07:00',
            end_time: '21:00',
            status: 'planned',
            moved: false,
          },
        ],
      }),
    );
    expect(load.busiest?.date).toBe(MONDAY);
    expect(load.busiest?.used).toBe(840);
    expect(load.quietest?.date).toBe(addDays(MONDAY, 1));
  });

  it('lets a day go negative when real life overflowed the plan', () => {
    const load = weekLoad(
      loadInput({
        protect: protect({ dayOff: { on: true, days: [2] } }),
        blocks: [
          {
            id: 'b1',
            user_id: 'u',
            type: 'obligation',
            source_id: 'o1',
            title: 'Shift',
            date: addDays(MONDAY, 2),
            start_time: '09:00',
            end_time: '17:00',
            status: 'planned',
            moved: false,
          },
        ],
      }),
    );
    expect(load.days[2].capacity).toBe(0);
    expect(load.days[2].free).toBe(-480);
  });
});

describe('loadFixes', () => {
  it('says nothing when the week already fits', () => {
    const input = loadInput({ tasks: [task('t1', 60)] });
    expect(loadFixes(weekLoad(input), input)).toEqual([]);
  });

  it('offers the honest ways out when it does not', () => {
    const input = loadInput({
      // 6800 minutes asked, 6510 usable: the week is over by 290 minutes
      tasks: [task('t1', 3000), task('t2', 2000, 'g2'), task('t3', 1800, 'g3')],
      goals: [goal('g1', 2), goal('g2', 3), goal('g3', 3)],
      blocks: [
        {
          id: 'b1',
          user_id: 'u',
          type: 'goal_task',
          source_id: 't1',
          title: 'Report',
          date: MONDAY,
          start_time: '08:00',
          end_time: '17:00',
          status: 'planned',
          moved: false,
        },
        {
          id: 'b2',
          user_id: 'u',
          type: 'goal_task',
          source_id: 't2',
          title: 'Reading',
          date: addDays(MONDAY, 1),
          start_time: '09:00',
          end_time: '13:00',
          status: 'planned',
          moved: false,
        },
      ],
    });
    const fixes = loadFixes(weekLoad(input), input);
    const actions = fixes.map(f => f.action);
    expect(actions).toContain('move');
    expect(actions).toContain('split');
    expect(actions).toContain('drop');
    // every fix gives back minutes, and none of them touches a duty
    for (const fix of fixes) {
      if (fix.action === 'drop' || fix.action === 'rest') continue;
      expect(fix.minutes).toBeGreaterThan(0);
    }
    expect(fixes.find(f => f.action === 'drop')?.taskId).toBe('t2'); // lowest priority, biggest
  });
});

describe('planQuality', () => {
  it('likes a week that fits, is spread out and leaves air', () => {
    const input = loadInput({
      goals: [
        { id: 'g1', user_id: 'u', week_start: MONDAY, title: 'Finish the report', priority: 1 },
      ],
      tasks: [task('t1', 300), task('t2', 300)],
      activities: [
        { id: 'a1', user_id: 'u', title: 'Football', times_per_week: 2, duration_minutes: 60 },
      ],
      blocks: [
        {
          id: 'b1',
          user_id: 'u',
          type: 'goal_task',
          source_id: 't1',
          title: 'Task t1',
          date: MONDAY,
          start_time: '09:00',
          end_time: '12:00',
          status: 'planned',
          moved: false,
        },
        {
          id: 'b2',
          user_id: 'u',
          type: 'goal_task',
          source_id: 't2',
          title: 'Task t2',
          date: addDays(MONDAY, 2),
          start_time: '09:00',
          end_time: '12:00',
          status: 'planned',
          moved: false,
        },
      ],
    });
    const quality = planQuality(weekLoad(input), input);
    expect(quality.score).toBeGreaterThan(90);
    expect(quality.notes.length).toBeGreaterThan(0);
  });

  it('punishes a week that cannot be done', () => {
    const input = loadInput({ tasks: [task('t1', WEEK_CAPACITY + 600)] });
    const quality = planQuality(weekLoad(input), input);
    expect(quality.score).toBeLessThan(70);
    expect(quality.notes.some(note => note.key === 'estimate.qOver' && !note.good)).toBe(true);
  });

  it('misses the fun', () => {
    const input = loadInput({ tasks: [task('t1', 120)] });
    const quality = planQuality(weekLoad(input), input);
    expect(quality.notes.some(note => note.key === 'estimate.qNoFun')).toBe(true);
  });

  it('never goes below 0 or above 100', () => {
    const impossible = loadInput({
      tasks: Array.from({ length: 30 }, (_, i) => task(`t${i}`, 600)),
      protect: protect({ dayOff: { on: true, days: [0, 1, 2, 3, 4, 5, 6] } }),
    });
    expect(planQuality(weekLoad(impossible), impossible).score).toBeGreaterThanOrEqual(0);

    const perfect = loadInput({
      goals: [{ id: 'g1', user_id: 'u', week_start: MONDAY, title: 'Ship it', priority: 1 }],
      tasks: [task('t1', 120)],
      activities: [
        { id: 'a1', user_id: 'u', title: 'Walk', times_per_week: 3, duration_minutes: 30 },
      ],
      protect: protect({ evening: { on: true, time: '19:00', days: [0, 1, 2] } }),
      blocks: [
        {
          id: 'b1',
          user_id: 'u',
          type: 'goal_task',
          source_id: 't1',
          title: 'Task t1',
          date: MONDAY,
          start_time: '09:00',
          end_time: '11:00',
          status: 'done',
          moved: false,
        },
      ],
    });
    expect(planQuality(weekLoad(perfect), perfect).score).toBeLessThanOrEqual(100);
  });
});
