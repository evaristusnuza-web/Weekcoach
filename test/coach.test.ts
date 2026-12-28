import { describe, expect, it } from 'vitest';
import { coachSuggestions, learnedFactors, weekReview } from '../src/lib/coach';
import { addDays } from '../src/lib/time';
import type { Activity, Goal, ISODate, Obligation, PlanBlock, Task } from '../src/types';

/**
 * The coach is a plain function, so these are plain numbers in, words out.
 * Week used: Mon 21 – Sun 27 December 2026, "today" = Wednesday 23.
 */
const weekStart = '2026-12-21'; // Monday: 22 Dec 2026 is a Tuesday
const dates: ISODate[] = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
const today = '2026-12-23'; // Wednesday

const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const typeNames = { obligation: 'duty', goal_task: 'goal task', activity: 'fun thing' };

const block = (over: Partial<PlanBlock>): PlanBlock => ({
  id: 'b1',
  user_id: 'u1',
  type: 'goal_task',
  source_id: 't1',
  title: 'Write report',
  date: '2026-12-23',
  start_time: '09:00',
  end_time: '11:00',
  status: 'planned',
  moved: false,
  ...over,
});

const base = {
  today,
  weekStart,
  dates,
  tasks: [
    { id: 't1', user_id: 'u1', goal_id: 'g1', title: 'Write report', duration_minutes: 120 },
  ] as Task[],
  goals: [
    { id: 'g1', user_id: 'u1', week_start: weekStart, title: 'Finish the report', priority: 2 },
  ] as Goal[],
  activities: [] as Activity[],
  obligations: [] as Obligation[],
  dailyRest: 60,
  sleep: { start: '23:00', end: '06:30' },
  dayNames,
  typeNames,
};

describe('the coach only speaks when there is something to say', () => {
  it('stays quiet about a week with nothing in it', () => {
    expect(coachSuggestions({ ...base, blocks: [] })).toEqual([]);
  });

  it('praises a week that is nearly finished instead of asking for more', () => {
    const blocks = [
      block({ id: 'a', date: '2026-12-21', status: 'done' }),
      block({ id: 'b', date: '2026-12-22', status: 'done' }),
      block({ id: 'c', date: '2026-12-23', status: 'done' }),
      block({ id: 'd', date: '2026-12-23', start_time: '14:00', end_time: '15:00' }),
    ];
    const list = coachSuggestions({ ...base, blocks });
    expect(list.map(item => item.key)).toContain('coach.nearlyDone');
    expect(list[0].tone).toBe('success');
  });

  it('never gives more than the limit, and remembers what was refused', () => {
    const blocks = [
      block({ id: 'old', date: '2026-12-21', title: 'Draft' }),
      block({ id: 'busy', date: '2026-12-23', start_time: '08:00', end_time: '14:00' }),
      block({ id: 'more', date: '2026-12-23', start_time: '15:00', end_time: '18:00' }),
      block({ id: 'light', date: '2026-12-26', start_time: '09:00', end_time: '09:30' }),
    ];
    const first = coachSuggestions({ ...base, blocks, limit: 2 });
    expect(first.length).toBeLessThanOrEqual(2);
    const after = coachSuggestions({
      ...base,
      blocks,
      limit: 2,
      dismissed: first.map(item => item.fingerprint),
    });
    expect(after.map(item => item.fingerprint)).not.toContain(first[0].fingerprint);
  });
});

describe('carrying work forward', () => {
  it('offers to move an open block from a past day to the day with the most room', () => {
    const blocks = [
      block({ id: 'late', date: '2026-12-21', start_time: '09:00', end_time: '10:00' }),
      block({ id: 'full', date: '2026-12-24', start_time: '07:00', end_time: '19:00' }),
    ];
    const list = coachSuggestions({ ...base, blocks });
    const carry = list.find(item => item.key === 'coach.carry');
    expect(carry).toBeTruthy();
    // Thursday is stuffed and Monday is gone, so the first open day is chosen
    expect(carry!.action).toEqual({ type: 'move', blockId: 'late', to: '2026-12-23' });
  });

  it('would rather move a block than drop it, but drops when nowhere is left', () => {
    const blocks = dates.map((date, index) =>
      block({
        id: `d${index}`,
        date,
        start_time: '07:00',
        end_time: '20:00',
        type: 'obligation',
        // the Monday one is still open when today is Wednesday
        status: date < today ? 'planned' : 'done',
      }),
    );
    const list = coachSuggestions({ ...base, blocks });
    expect(list.map(item => item.key)).toContain('coach.carry');
    const carry = list.find(item => item.key === 'coach.carry')!;
    expect(['move', 'drop_block']).toContain(carry.action.type);
  });
});

describe('balancing the days', () => {
  it('moves work off a heavy day onto a light one', () => {
    const blocks = [
      block({ id: 'heavy', date: '2026-12-23', start_time: '08:00', end_time: '16:00' }),
      block({
        id: 'flex',
        date: '2026-12-23',
        start_time: '16:30',
        end_time: '18:30',
        title: 'Study',
      }),
      block({ id: 'light', date: '2026-12-26', start_time: '09:00', end_time: '09:30' }),
    ];
    const rebalance = coachSuggestions({ ...base, blocks }).find(
      item => item.key === 'coach.rebalance',
    );
    expect(rebalance).toBeTruthy();
    expect(rebalance!.vars.day).toBe('Wed');
    expect(rebalance!.action).toEqual({ type: 'move', blockId: 'flex', to: '2026-12-24' });
  });

  it('leaves a week that is already even alone', () => {
    const blocks = [
      block({ id: 'a', date: '2026-12-23', start_time: '09:00', end_time: '10:30' }),
      block({ id: 'b', date: '2026-12-24', start_time: '09:00', end_time: '10:30' }),
    ];
    const keys = coachSuggestions({ ...base, blocks }).map(item => item.key);
    expect(keys).not.toContain('coach.rebalance');
  });

  it('protects a day that breaks the free-time rule', () => {
    const blocks = [
      block({
        id: 'squeezed',
        date: '2026-12-25',
        start_time: '06:30',
        end_time: '23:00',
        title: 'Study day',
      }),
      block({ id: 'free', date: '2026-12-26', start_time: '09:00', end_time: '09:30' }),
    ];
    const noAir = coachSuggestions({ ...base, blocks, dailyRest: 120 }).find(
      item => item.key === 'coach.noAir',
    );
    expect(noAir).toBeTruthy();
    expect(noAir!.vars.free).toBe(0);
    expect(noAir!.whyVars.rest).toBe(120);
  });
});

describe('learning from your own answers', () => {
  const blocks = [
    block({ id: 'm1', date: '2026-12-21', status: 'done', start_time: '09:00', end_time: '10:00' }),
    block({ id: 'm2', date: '2026-12-22', status: 'done', start_time: '09:00', end_time: '10:00' }),
    block({ id: 'wait', date: '2026-12-26', start_time: '09:00', end_time: '10:00' }),
  ];

  it('needs two answers before it claims anything', () => {
    expect(
      learnedFactors({ ...base, blocks, actuals: { m1: 90 } }).map(entry => entry.type),
    ).toEqual([]);
    const two = learnedFactors({ ...base, blocks, actuals: { m1: 90, m2: 90 } });
    expect(two).toEqual([{ type: 'goal_task', factor: 1.5, samples: 2 }]);
  });

  it('suggests a longer block when your kind of task runs long', () => {
    const list = coachSuggestions({ ...base, blocks, actuals: { m1: 90, m2: 90 } });
    const longer = list.find(item => item.key === 'coach.runsLong');
    expect(longer).toBeTruthy();
    expect(longer!.vars.type).toBe('goal task');
    expect(longer!.vars.factor).toBe(150);
    expect(longer!.action).toEqual({ type: 'shorten_block', blockId: 'wait', minutes: 90 });
  });

  it('suggests trimming when you always finish early', () => {
    const list = coachSuggestions({ ...base, blocks, actuals: { m1: 30, m2: 30 } });
    expect(list.map(item => item.key)).toContain('coach.runsShort');
  });
});

describe('the leftovers and the gaps', () => {
  it('offers to cut the item that did not fit', () => {
    const list = coachSuggestions({
      ...base,
      blocks: [block({ id: 'b', date: '2026-12-26', start_time: '09:00', end_time: '10:00' })],
      unplaced: [
        {
          type: 'goal_task',
          source_id: 't1',
          title: 'Write report',
          minutes: 180,
          reason: 'no_room',
        },
      ],
    });
    const cut = list.find(item => item.key === 'coach.leftover');
    expect(cut).toBeTruthy();
    expect(cut!.action).toEqual({ type: 'extend_task', taskId: 't1', minutes: 90 });
  });

  it('notices a week with no duty clashing and nothing you enjoy', () => {
    const list = coachSuggestions({
      ...base,
      blocks: [
        block({
          id: 'x',
          date: '2026-12-24',
          type: 'obligation',
          start_time: '08:00',
          end_time: '12:00',
        }),
      ],
      activities: [
        { id: 'a1', user_id: 'u1', title: 'Guitar', times_per_week: 2, duration_minutes: 45 },
      ],
    });
    expect(list.map(item => item.key)).toContain('coach.noFun');
  });
});

describe('the weekly review', () => {
  it('counts what was finished and names the strongest day', () => {
    const blocks = [
      block({ id: 'a', date: '2026-12-21', status: 'done' }),
      block({ id: 'b', date: '2026-12-22', status: 'done' }),
      block({
        id: 'c',
        date: '2026-12-22',
        status: 'done',
        start_time: '14:00',
        end_time: '15:00',
      }),
      block({ id: 'd', date: '2026-12-23' }),
    ];
    const review = weekReview({ ...base, blocks }, 2);
    const keys = review.worked.map(item => item.key);
    expect(keys).toContain('coach.reviewDone');
    expect(keys).toContain('coach.reviewBestDay');
    const done = review.worked.find(item => item.key === 'coach.reviewDone')!;
    expect(done.vars.percent).toBe(75); // 3 of 4
    expect(review.worked.find(item => item.key === 'coach.reviewBestDay')!.vars.day).toBe('Tue');
  });

  it('puts timing first, then doing less, and always ends with one thing', () => {
    const blocks = [
      block({
        id: 'm1',
        date: '2026-12-21',
        status: 'done',
        start_time: '09:00',
        end_time: '10:00',
      }),
      block({
        id: 'm2',
        date: '2026-12-22',
        status: 'done',
        start_time: '09:00',
        end_time: '10:00',
      }),
    ];
    const timing = weekReview({ ...base, blocks, actuals: { m1: 120, m2: 120 } }, 0);
    expect(timing.tryNext!.key).toBe('coach.reviewTryTiming');

    const slipped = weekReview(
      {
        ...base,
        blocks: [block({ id: 'p', date: '2026-12-21' }), block({ id: 'q', date: '2026-12-22' })],
      },
      0,
    );
    expect(slipped.tryNext!.key).toBe('coach.reviewTryLess');

    const empty = weekReview({ ...base, blocks: [] }, 0);
    expect(empty.tryNext!.key).toBe('coach.reviewTryPlan');
  });
});
