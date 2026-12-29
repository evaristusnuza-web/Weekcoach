/**
 * Daily nudges and per-day ratings - the two small version 2 / version 3 pieces
 * that are easy to get wrong, because they depend on the clock.
 * Every Date below is built explicitly, so no test ever depends on when it ran.
 */
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_REMINDER,
  dueReminder,
  minutesNow,
  minutesUntil,
  nudgeMessage,
  saneReminder,
} from '../src/lib/reminders';
import {
  isRating,
  rateWeek,
  saneRatings,
  weakestWeekday,
  type RatingMap,
} from '../src/lib/ratings';
import type { PlanBlock } from '../src/types';

const TODAY = '2026-12-24';
const at = (hour: number, minute = 0) => new Date(2026, 11, 24, hour, minute, 0);

function block(over: Partial<PlanBlock> = {}): PlanBlock {
  return {
    id: 'b1',
    user_id: 'u1',
    type: 'goal_task',
    source_id: 't1',
    title: 'Reading',
    date: TODAY,
    start_time: '09:00',
    end_time: '10:00',
    status: 'planned',
    moved: false,
    ...over,
  };
}

describe('dueReminder', () => {
  it('says nothing while the switch is off', () => {
    expect(dueReminder(DEFAULT_REMINDER, TODAY, at(20), true)).toEqual({
      due: false,
      reason: 'off',
    });
  });

  it('waits until the chosen time', () => {
    const settings = { on: true, at: '08:00' };
    expect(dueReminder(settings, TODAY, at(7, 59), true).reason).toBe('early');
    expect(dueReminder(settings, TODAY, at(8, 0), true).due).toBe(true);
    expect(dueReminder(settings, TODAY, at(23, 30), true).due).toBe(true);
  });

  it('fires once a day, no matter how often the app is opened', () => {
    const settings = { on: true, at: '08:00', lastFired: TODAY };
    expect(dueReminder(settings, TODAY, at(9), true)).toEqual({ due: false, reason: 'already' });
    // the next day it is due again
    expect(dueReminder({ ...settings, lastFired: '2026-12-23' }, TODAY, at(9), true).due).toBe(
      true,
    );
  });

  it('is honest about a browser that cannot show anything', () => {
    expect(dueReminder({ on: true, at: '08:00' }, TODAY, at(9), false).reason).toBe('unsupported');
  });

  it('does not fire for a time that is not a clock time', () => {
    expect(dueReminder({ on: true, at: 'morning' }, TODAY, at(9), true).reason).toBe('early');
  });
});

describe('nudgeMessage', () => {
  it('counts what is on today, without naming anything', () => {
    const message = nudgeMessage([block(), block({ id: 'b2', status: 'done' })], TODAY);
    expect(message).toEqual({
      titleKey: 'reminders.noteTitle',
      bodyKey: 'reminders.body',
      vars: { total: 2, done: 1 },
    });
  });

  it('celebrates a clear day', () => {
    const message = nudgeMessage([block({ status: 'done' })], TODAY);
    expect(message.bodyKey).toBe('reminders.allDoneBody');
  });

  it('says so when there is nothing planned', () => {
    expect(nudgeMessage([block({ date: '2026-12-25' })], TODAY).titleKey).toBe(
      'reminders.emptyTitle',
    );
  });
});

describe('saneReminder', () => {
  it('falls back to the defaults', () => {
    expect(saneReminder(undefined)).toEqual({
      on: false,
      at: '08:00',
      lastFired: undefined,
      asked: false,
    });
    expect(saneReminder('nonsense')).toEqual({
      on: false,
      at: '08:00',
      lastFired: undefined,
      asked: false,
    });
  });

  it('keeps what is real', () => {
    expect(saneReminder({ on: true, at: '18:30', lastFired: TODAY, asked: true })).toEqual({
      on: true,
      at: '18:30',
      lastFired: TODAY,
      asked: true,
    });
  });

  it('refuses a hand-written time that is not a time', () => {
    expect(saneReminder({ on: true, at: '25:99' }).at).toBe('08:00');
  });
});

describe('minutesNow / minutesUntil', () => {
  it('reads a Date as minutes since midnight', () => {
    expect(minutesNow(at(8, 5))).toBe(485);
    expect(minutesNow(at(0, 0))).toBe(0);
  });

  it('counts down to a time that has not come yet, and not to one that has', () => {
    expect(minutesUntil({ on: true, at: '09:00' }, at(8, 30))).toBe(30);
    expect(minutesUntil({ on: true, at: '08:00' }, at(9, 0))).toBeNull();
    expect(minutesUntil({ on: true, at: 'nope' }, at(9, 0))).toBeNull();
  });
});

/* ------------------------------------------------------------------ ratings */

describe('isRating / saneRatings', () => {
  it('accepts the five levels only', () => {
    expect([1, 2, 3, 4, 5].every(isRating)).toBe(true);
    expect(isRating(0)).toBe(false);
    expect(isRating(6)).toBe(false);
    expect(isRating('good')).toBe(false);
  });

  it('drops anything odd from a stored map', () => {
    const saved = {
      '2026-12-21': 4,
      '2026-12-22': 9,
      yesterday: 3,
      '2026-12-23': 'fine',
    };
    expect(saneRatings(saved)).toEqual({ '2026-12-21': 4 });
    expect(saneRatings(null)).toEqual({});
  });
});

describe('rateWeek', () => {
  const dates = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'];

  it('keeps quiet after one answered day', () => {
    expect(rateWeek({ '2026-12-21': 5 }, dates).average).toBeNull();
  });

  it('averages two or more, and names the best and worst day', () => {
    const map: RatingMap = { '2026-12-21': 2, '2026-12-22': 5, '2026-12-23': 4 };
    const summary = rateWeek(map, dates);
    expect(summary).toMatchObject({
      counted: 3,
      average: 3.7,
      worst: { date: '2026-12-21', rating: 2 },
      best: { date: '2026-12-22', rating: 5 },
      wordKey: 'ratings.weekGood',
    });
  });

  it('has a word for every band', () => {
    const wordFor = (ratings: number[]) =>
      rateWeek(
        Object.fromEntries(ratings.map((rating, index) => [dates[index], rating])) as RatingMap,
        dates,
      ).wordKey;
    expect(wordFor([5, 5, 5, 5])).toBe('ratings.weekGreat');
    expect(wordFor([4, 4, 4, 4])).toBe('ratings.weekGood');
    expect(wordFor([3, 3, 3, 3])).toBe('ratings.weekMixed');
    expect(wordFor([2, 2, 2, 2])).toBe('ratings.weekHard');
    expect(wordFor([1, 1, 1, 1])).toBe('ratings.weekRough');
  });
});

describe('weakestWeekday', () => {
  it('will not name a day from one week', () => {
    expect(weakestWeekday({ '2026-12-22': 1 }, 1)).toBeNull();
  });

  it('names the weekday that keeps landing low', () => {
    // Tuesdays 22 and 29 December, Fridays 25 December and 1 January
    const map: RatingMap = {
      '2026-12-22': 1,
      '2026-12-29': 2,
      '2026-12-25': 4,
      '2027-01-01': 5,
    };
    expect(weakestWeekday(map, 2)).toEqual({ weekday: 1, average: 1.5 });
  });

  it('ignores a weekday answered only once', () => {
    const map: RatingMap = { '2026-12-22': 1, '2026-12-23': 5, '2026-12-24': 5 };
    expect(weakestWeekday(map, 2)).toBeNull();
  });
});
