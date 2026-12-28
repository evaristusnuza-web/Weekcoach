/**
 * The planner obeying the protected rules and the learned sizes (version 2).
 * These tests are separate from planner.test.ts on purpose: that file proves the
 * planner still works with no rules at all, this one proves the rules bite.
 */
import { describe, expect, it } from 'vitest';
import { DEFAULT_PROTECT, type ProtectSettings } from '../src/lib/rules';
import { makePlan, type PlannerInput } from '../src/lib/planner';
import { addDays, toMinutes } from '../src/lib/time';

const MONDAY = '2026-12-21'; // a real Monday
const SUNDAY = addDays(MONDAY, 6);

function input(over: Partial<PlannerInput> = {}): PlannerInput {
  return {
    weekStart: MONDAY,
    sleepStart: '23:00',
    sleepEnd: '06:30', // awake 06:30 - 23:00
    obligations: [],
    tasks: [],
    activities: [],
    ...over,
  };
}

const protect = (over: Partial<ProtectSettings> = {}): ProtectSettings => ({
  ...DEFAULT_PROTECT,
  ...over,
});

/** A 40-minute goal task, repeated n times with different ids. */
function tasks(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    id: `t${i}`,
    goal_id: 'g1',
    title: `Task ${i + 1}`,
    duration_minutes: 40,
    priority: 2 as const,
  }));
}

describe('protected evenings', () => {
  it('never puts new work after the protected time', () => {
    const out = makePlan(
      input({
        protect: protect({ evening: { on: true, time: '18:00', days: [0, 1, 2, 3, 4, 5, 6] } }),
        tasks: tasks(6),
      }),
    );
    expect(out.blocks.length).toBeGreaterThan(0);
    for (const block of out.blocks) {
      expect(toMinutes(block.end_time)).toBeLessThanOrEqual(toMinutes('18:00'));
    }
  });

  it('only protects the days that were chosen', () => {
    const out = makePlan(
      input({
        protect: protect({ evening: { on: true, time: '18:00', days: [0] } }), // Monday only
        tasks: tasks(6),
      }),
    );
    const late = out.blocks.filter(block => toMinutes(block.end_time) > toMinutes('18:00'));
    expect(late.every(block => block.date !== MONDAY)).toBe(true);
  });
});

describe('a day off', () => {
  it('keeps Sunday free of new work', () => {
    const out = makePlan(
      input({ protect: protect({ dayOff: { on: true, days: [6] } }), tasks: tasks(6) }),
    );
    expect(out.blocks.filter(block => block.date === SUNDAY)).toEqual([]);
  });

  it('still places a duty that happens on that day, and says so', () => {
    const out = makePlan(
      input({
        protect: protect({ dayOff: { on: true, days: [2] } }), // Wednesday
        obligations: [
          { id: 'o1', title: 'Shift', days: [2], start_time: '09:00', end_time: '17:00' },
        ],
      }),
    );
    expect(out.blocks.map(block => block.title)).toContain('Shift');
    expect(out.warnings).toContainEqual({ kind: 'rule', day: addDays(MONDAY, 2), title: 'Shift' });
  });

  it('leaves a duty alone that does not touch a protected window', () => {
    const out = makePlan(
      input({
        protect: protect({ dayOff: { on: true, days: [6] } }),
        obligations: [
          { id: 'o1', title: 'Classes', days: [0], start_time: '08:00', end_time: '12:00' },
        ],
      }),
    );
    expect(out.warnings.filter(w => w.kind === 'rule')).toEqual([]);
  });
});

describe('at most a few things a day', () => {
  it('spreads the items instead of stacking them', () => {
    const out = makePlan(
      input({ protect: protect({ maxItems: { on: true, count: 2 } }), tasks: tasks(7) }),
    );
    const perDay = new Map<string, number>();
    for (const block of out.blocks) {
      perDay.set(block.date, (perDay.get(block.date) ?? 0) + 1);
    }
    expect([...perDay.values()].every(n => n <= 2)).toBe(true);
    expect(out.blocks.length).toBe(7);
  });

  it('reports what no longer fits instead of hiding it', () => {
    const out = makePlan(
      input({
        protect: protect({ dayOff: { on: true, days: [5, 6] } }),
        // ten hours each: five days are left, so only five of these can ever land
        tasks: Array.from({ length: 10 }, (_, i) => ({
          id: `t${i}`,
          goal_id: 'g1',
          title: `Task ${i + 1}`,
          duration_minutes: 600,
          priority: 2 as const,
        })),
      }),
    );
    expect(out.blocks.length).toBe(5);
    expect(out.unplaced).toHaveLength(5);
    expect(out.unplaced.every(item => item.reason === 'no_room')).toBe(true);
    // nothing landed on the two days that are off
    expect(out.blocks.filter(block => block.date >= addDays(MONDAY, 5))).toEqual([]);
  });
});

describe('the peak window', () => {
  it('prefers it for the most important work', () => {
    const out = makePlan(
      input({
        protect: protect({ peak: { on: true, start: '09:00', end: '11:00', days: [0] } }),
        obligations: [
          // Monday is already busy from 06:30 to 09:00, so the only clean place
          // for a 60-minute block is inside the peak or after it
          { id: 'o1', title: 'Classes', days: [0], start_time: '06:30', end_time: '08:30' },
        ],
        tasks: [
          {
            id: 't1',
            goal_id: 'g1',
            title: 'The important thing',
            duration_minutes: 60,
            priority: 1,
          },
        ],
      }),
    );
    const important = out.blocks.find(block => block.title === 'The important thing');
    expect(important).toBeDefined();
    expect(important?.date).toBe(MONDAY);
    expect(toMinutes(important!.start_time)).toBeGreaterThanOrEqual(toMinutes('09:00'));
    expect(toMinutes(important!.end_time)).toBeLessThanOrEqual(toMinutes('11:00'));
  });
});

describe('learned sizes', () => {
  it('makes flexible work longer by the factor the app learned', () => {
    const plain = makePlan(
      input({
        tasks: [{ id: 't1', goal_id: 'g1', title: 'Essay', duration_minutes: 60, priority: 2 }],
      }),
    );
    const learned = makePlan(
      input({
        tasks: [{ id: 't1', goal_id: 'g1', title: 'Essay', duration_minutes: 60, priority: 2 }],
        factors: { goal_task: 1.5 },
      }),
    );
    const minutes = (block: { start_time: string; end_time: string }) =>
      toMinutes(block.end_time) - toMinutes(block.start_time);
    expect(minutes(plain.blocks[0])).toBe(60);
    expect(minutes(learned.blocks[0])).toBe(90);
  });

  it('never resizes a duty - the clock decides those', () => {
    const out = makePlan(
      input({
        obligations: [
          { id: 'o1', title: 'Classes', days: [0], start_time: '08:00', end_time: '12:00' },
        ],
        factors: { obligation: 2 },
      }),
    );
    const duty = out.blocks.find(block => block.title === 'Classes');
    expect(duty?.start_time).toBe('08:00');
    expect(duty?.end_time).toBe('12:00');
  });

  it('says how long it tried to fit, not what was typed', () => {
    const out = makePlan(
      input({
        protect: protect({ dayOff: { on: true, days: [0, 1, 2, 3, 4, 5, 6] } }),
        tasks: [{ id: 't1', goal_id: 'g1', title: 'Essay', duration_minutes: 60, priority: 2 }],
        factors: { goal_task: 1.25 },
      }),
    );
    expect(out.unplaced).toEqual([
      { type: 'goal_task', source_id: 't1', title: 'Essay', minutes: 75, reason: 'no_room' },
    ]);
  });
});

describe('with no rules at all', () => {
  it('behaves exactly as before', () => {
    const withDefaults = makePlan(input({ protect: DEFAULT_PROTECT, tasks: tasks(5) }));
    const without = makePlan(input({ tasks: tasks(5) }));
    expect(withDefaults.blocks).toEqual(without.blocks);
    expect(withDefaults.warnings).toEqual([]);
  });
});
