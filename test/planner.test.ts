import { describe, expect, it } from 'vitest';
import { makePlan, type PlannerInput } from '../src/lib/planner';
import { addDays, toMinutes, weekDates } from '../src/lib/time';

const MONDAY = '2026-12-21'; // a real Monday

function input(over: Partial<PlannerInput> = {}): PlannerInput {
  return {
    weekStart: MONDAY,
    sleepStart: '23:00',
    sleepEnd: '06:30',
    obligations: [],
    tasks: [],
    activities: [],
    ...over,
  };
}

interface AnyBlock {
  date: string;
  start_time: string;
  end_time: string;
  title?: string;
}

/** True when two blocks on the same day share a minute. */
function overlaps(a: AnyBlock, b: AnyBlock) {
  if (a.date !== b.date) return false;
  const aEnd =
    toMinutes(a.end_time) <= toMinutes(a.start_time)
      ? toMinutes(a.end_time) + 1440
      : toMinutes(a.end_time);
  const bEnd =
    toMinutes(b.end_time) <= toMinutes(b.start_time)
      ? toMinutes(b.end_time) + 1440
      : toMinutes(b.end_time);
  return toMinutes(a.start_time) < bEnd && toMinutes(b.start_time) < aEnd;
}

function pairs(items: AnyBlock[]) {
  const bad: string[] = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (overlaps(items[i], items[j])) bad.push(`${items[i].title} / ${items[j].title}`);
    }
  }
  return bad;
}

describe('the planner places the week in the right order', () => {
  it('puts every duty on its own days with the times the user typed', () => {
    const out = makePlan(
      input({
        obligations: [
          { id: 'o1', title: 'Classes', days: [0, 2], start_time: '08:00', end_time: '12:00' },
        ],
      }),
    );
    const duties = out.blocks.filter(block => block.type === 'obligation');
    expect(duties).toHaveLength(2);
    expect(duties.map(block => block.date).sort()).toEqual([MONDAY, addDays(MONDAY, 2)]);
    expect(duties[0].start_time).toBe('08:00');
    expect(duties[0].end_time).toBe('12:00');
  });

  it('never overlaps and never uses sleep hours', () => {
    const out = makePlan(
      input({
        obligations: [
          {
            id: 'o1',
            title: 'Work',
            days: [0, 1, 2, 3, 4],
            start_time: '08:00',
            end_time: '17:00',
          },
        ],
        activities: [{ id: 'a1', title: 'Football', times_per_week: 5, duration_minutes: 60 }],
        tasks: [
          { id: 't1', goal_id: 'g1', title: 'Report', duration_minutes: 90, priority: 1 },
          { id: 't2', goal_id: 'g1', title: 'Emails', duration_minutes: 45, priority: 2 },
        ],
      }),
    );

    expect(pairs(out.blocks)).toEqual([]);
    for (const block of out.blocks) {
      expect(toMinutes(block.start_time)).toBeGreaterThanOrEqual(toMinutes('06:30'));
      expect(toMinutes(block.end_time)).toBeLessThanOrEqual(toMinutes('23:00'));
    }
    // A balanced week: work is spread, not dumped on Monday.
    const daysUsed = new Set(out.blocks.filter(b => b.type !== 'obligation').map(b => b.date));
    expect(daysUsed.size).toBeGreaterThanOrEqual(4);
  });

  it('keeps at least 15 minutes of rest between two planned items', () => {
    const out = makePlan(
      input({
        obligations: [
          {
            id: 'o1',
            title: 'Classes',
            days: [0, 1, 2, 3, 4, 5, 6],
            start_time: '08:00',
            end_time: '12:00',
          },
        ],
        activities: [{ id: 'a1', title: 'Running', times_per_week: 1, duration_minutes: 30 }],
      }),
    );
    const running = out.blocks.find(block => block.type === 'activity');
    expect(running).toBeDefined();
    const sameDay = out.blocks.filter(block => block.date === running?.date);
    for (const other of sameDay) {
      if (other === running) continue;
      const gap =
        toMinutes(other.start_time) >= toMinutes(running?.end_time ?? '00:00')
          ? toMinutes(other.start_time) - toMinutes(running?.end_time ?? '00:00')
          : toMinutes(running?.start_time ?? '00:00') - toMinutes(other.end_time);
      expect(gap).toBeGreaterThanOrEqual(15);
    }
  });

  it('plans duties first, then priority 1 tasks, and drops the least important when the week is full', () => {
    const tasks = [
      { id: 'p1a', goal_id: 'g1', title: 'Must do one', duration_minutes: 180, priority: 1 },
      { id: 'p1b', goal_id: 'g1', title: 'Must do two', duration_minutes: 180, priority: 1 },
      { id: 'p1c', goal_id: 'g1', title: 'Must do three', duration_minutes: 180, priority: 1 },
      { id: 'p1d', goal_id: 'g1', title: 'Must do four', duration_minutes: 180, priority: 1 },
      { id: 'p1e', goal_id: 'g1', title: 'Must do five', duration_minutes: 180, priority: 1 },
      { id: 'p1f', goal_id: 'g1', title: 'Must do six', duration_minutes: 180, priority: 1 },
      { id: 'p3a', goal_id: 'g3', title: 'Nice to have', duration_minutes: 180, priority: 3 },
      { id: 'p3b', goal_id: 'g3', title: 'Nice maybe', duration_minutes: 180, priority: 3 },
      { id: 'p3c', goal_id: 'g3', title: 'Nice later', duration_minutes: 180, priority: 3 },
    ];
    const out = makePlan(
      input({
        sleepStart: '22:00',
        sleepEnd: '06:00',
        obligations: [
          {
            id: 'o1',
            title: 'Work',
            days: [0, 1, 2, 3, 4, 5, 6],
            start_time: '08:00',
            end_time: '18:00',
          },
        ],
        tasks,
      }),
    );

    const placed = new Set(out.blocks.filter(b => b.type === 'goal_task').map(b => b.source_id));
    expect(out.unplaced.length).toBeGreaterThan(0);
    // Every unplaced item is a low priority one - priority 1 was placed first.
    for (const item of out.unplaced) {
      expect(tasks.find(task => task.id === item.source_id)?.priority).toBe(3);
    }
    for (const task of tasks.filter(item => item.priority === 1)) {
      expect(placed.has(task.id)).toBe(true);
    }
    expect(pairs(out.blocks)).toEqual([]);
  });

  it('gives enjoyed activities their places per week', () => {
    const out = makePlan(
      input({
        activities: [{ id: 'a1', title: 'Music', times_per_week: 3, duration_minutes: 30 }],
      }),
    );
    expect(out.blocks.filter(block => block.type === 'activity')).toHaveLength(3);
    expect(out.unplaced).toHaveLength(0);
  });

  it('does not double an activity the user already finished', () => {
    const out = makePlan(
      input({
        activities: [{ id: 'a1', title: 'Music', times_per_week: 3, duration_minutes: 30 }],
        existing: [
          {
            id: 'b1',
            user_id: 'u1',
            type: 'activity',
            source_id: 'a1',
            title: 'Music',
            date: addDays(MONDAY, 3),
            start_time: '10:00',
            end_time: '10:30',
            status: 'done',
            moved: false,
          },
        ],
      }),
    );
    const fresh = out.blocks.filter(block => block.type === 'activity');
    expect(fresh).toHaveLength(2); // one of the three already happened
    expect(out.keptIds).toEqual(['b1']);
  });

  it('keeps a block the user moved by hand and does not plan that task again', () => {
    const moved = {
      id: 'b9',
      user_id: 'u1',
      type: 'goal_task' as const,
      source_id: 't1',
      title: 'Report',
      date: addDays(MONDAY, 5),
      start_time: '09:00',
      end_time: '10:00',
      status: 'planned' as const,
      moved: true,
    };
    const out = makePlan(
      input({
        tasks: [{ id: 't1', goal_id: 'g1', title: 'Report', duration_minutes: 60, priority: 1 }],
        existing: [moved],
      }),
    );
    expect(out.blocks.filter(block => block.source_id === 't1')).toHaveLength(0);
    expect(out.keptIds).toContain('b9');
    expect(pairs([...out.blocks, moved])).toEqual([]);
  });

  it('says what does not fit instead of hiding it', () => {
    // 24 blocks of ten hours cannot all fit in one week.
    const tasks = Array.from({ length: 24 }, (_, index) => ({
      id: `t${index}`,
      goal_id: 'g1',
      title: `Task ${index + 1}`,
      duration_minutes: 600,
      priority: 1 as const,
    }));
    const out = makePlan(input({ tasks }));
    expect(out.unplaced.length).toBeGreaterThan(0);
    expect(out.unplaced.every(item => item.reason === 'no_room')).toBe(true);
    expect(pairs(out.blocks)).toEqual([]);
  });

  it('warns when two duties fight for the same hour', () => {
    const out = makePlan(
      input({
        obligations: [
          { id: 'o1', title: 'Classes', days: [0], start_time: '08:00', end_time: '12:00' },
          { id: 'o2', title: 'Sport club', days: [0], start_time: '11:00', end_time: '12:30' },
        ],
      }),
    );
    const clash = out.warnings.find(warning => warning.kind === 'clash');
    expect(clash).toBeDefined();
    if (clash?.kind === 'clash') {
      expect(clash.titles).toHaveLength(2);
      expect([...clash.titles].sort()).toEqual(['Classes', 'Sport club']);
    }
  });

  it('warns when a duty sits inside sleep hours', () => {
    const out = makePlan(
      input({
        obligations: [
          { id: 'o1', title: 'Night shift', days: [0], start_time: '00:00', end_time: '05:00' },
        ],
      }),
    );
    expect(out.warnings.some(warning => warning.kind === 'sleep')).toBe(true);
  });

  it('lets a night duty pass midnight and protects the next morning', () => {
    const out = makePlan(
      input({
        obligations: [
          { id: 'o1', title: 'Night guard', days: [0], start_time: '22:00', end_time: '01:00' },
        ],
        tasks: [{ id: 't1', goal_id: 'g1', title: 'Reading', duration_minutes: 60, priority: 1 }],
      }),
    );
    const duty = out.blocks.find(block => block.type === 'obligation');
    expect(duty?.start_time).toBe('22:00');
    expect(duty?.end_time).toBe('01:00');

    const tuesday = out.blocks.filter(block => block.date === addDays(MONDAY, 1));
    for (const block of tuesday) {
      // Nothing may start before 01:15 on Tuesday (the duty ends at 01:00 + rest).
      expect(toMinutes(block.start_time)).toBeGreaterThanOrEqual(toMinutes('01:15'));
    }
    expect(pairs(out.blocks)).toEqual([]);
  });

  it('plans a night shift day: sleep in the middle of the day', () => {
    const out = makePlan(
      input({
        sleepStart: '08:00', // sleep 08:00 -> 16:00
        sleepEnd: '16:00',
        activities: [{ id: 'a1', title: 'Gym', times_per_week: 1, duration_minutes: 60 }],
      }),
    );
    const gym = out.blocks.find(block => block.type === 'activity');
    expect(gym).toBeDefined();
    const start = toMinutes(gym?.start_time ?? '00:00');
    expect(start >= toMinutes('16:00') || start <= toMinutes('08:00')).toBe(true);
  });

  it('only touches the seven days of the shown week', () => {
    const out = makePlan(
      input({
        obligations: [
          {
            id: 'o1',
            title: 'Classes',
            days: [0, 1, 2, 3, 4],
            start_time: '08:00',
            end_time: '12:00',
          },
        ],
        activities: [{ id: 'a1', title: 'Friends', times_per_week: 7, duration_minutes: 45 }],
        tasks: [{ id: 't1', goal_id: 'g1', title: 'Study', duration_minutes: 90, priority: 1 }],
      }),
    );
    const dates = new Set(weekDates(MONDAY));
    for (const block of out.blocks) expect(dates.has(block.date)).toBe(true);
  });

  it('returns nothing when the user has not filled anything in', () => {
    const out = makePlan(input());
    expect(out.blocks).toEqual([]);
    expect(out.unplaced).toEqual([]);
    expect(out.warnings).toEqual([]);
  });
});
