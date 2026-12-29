/**
 * Protected rules (version 2).
 *
 * The week used here is a real one: Monday 21 December 2026 to Sunday 27.
 * Every date is written out, so a test cannot drift when the computer's clock
 * changes.
 */
import { describe, expect, it } from 'vitest';
import {
  ALL_DAYS,
  DEFAULT_PROTECT,
  appliesProtect,
  blockedWindows,
  describeProtect,
  inPeak,
  isDayOff,
  itemLimit,
  peakWindow,
  protectedMinutes,
  saneProtect,
  type ProtectSettings,
} from '../src/lib/rules';

/** Mon 21 ... Sun 27 December 2026 */
const MON = '2026-12-21';
const WED = '2026-12-23';
const FRI = '2026-12-25';
const SAT = '2026-12-26';
const SUN = '2026-12-27';

const on = (over: Partial<ProtectSettings> = {}): ProtectSettings => ({
  ...DEFAULT_PROTECT,
  ...over,
});

describe('saneProtect', () => {
  it('hands back the defaults when nothing was saved yet', () => {
    expect(saneProtect(undefined)).toEqual(DEFAULT_PROTECT);
    expect(saneProtect(null)).toEqual(DEFAULT_PROTECT);
  });

  it('keeps what is valid', () => {
    const saved = on({ dayOff: { on: true, days: [6] } });
    expect(saneProtect(saved).dayOff).toEqual({ on: true, days: [6] });
  });

  it('throws away what a hand-edited file could contain', () => {
    const junk = {
      evening: { on: 'yes', time: 'bedtime', days: ['Monday'] },
      morning: { on: true, time: '08:00', days: [99] },
      dayOff: { on: true, days: [3, 6] },
      maxItems: { on: true, count: 4000 },
      peak: { on: true, start: 'morning', end: 12, days: [] },
    } as unknown as Partial<ProtectSettings>;
    const clean = saneProtect(junk);
    expect(clean.evening).toEqual({ on: false, time: '18:00', days: ALL_DAYS });
    expect(clean.morning.days).toEqual(DEFAULT_PROTECT.morning.days); // 99 is not a day
    expect(clean.dayOff.days).toEqual([3, 6]); // this one was fine
    expect(clean.maxItems.count).toBe(10); // clamped, not 4000
    expect(clean.peak.start).toBe('09:00');
  });

  it('clamps a silly count down to something usable', () => {
    expect(saneProtect({ maxItems: { on: true, count: 0 } }).maxItems.count).toBe(1);
    expect(saneProtect({ maxItems: { on: true, count: -3 } }).maxItems.count).toBe(1);
  });
});

describe('blockedWindows', () => {
  it('returns nothing while every rule is off', () => {
    expect(blockedWindows(DEFAULT_PROTECT, WED)).toEqual([]);
  });

  it('protects the evening from the given time to midnight', () => {
    const protect = on({ evening: { on: true, time: '18:00', days: ALL_DAYS } });
    expect(blockedWindows(protect, WED)).toEqual([{ start: 1080, end: 1440 }]);
  });

  it('only blocks the days that were chosen', () => {
    const protect = on({ evening: { on: true, time: '18:00', days: [0, 2] } }); // Mon, Wed
    expect(blockedWindows(protect, MON).length).toBe(1);
    expect(blockedWindows(protect, WED).length).toBe(1);
    expect(blockedWindows(protect, FRI)).toEqual([]);
  });

  it('protects the morning before the given time', () => {
    const protect = on({ morning: { on: true, time: '08:00', days: ALL_DAYS } });
    expect(blockedWindows(protect, MON)).toEqual([{ start: 0, end: 480 }]);
  });

  it('blocks a whole day off', () => {
    const protect = on({ dayOff: { on: true, days: [6] } });
    expect(isDayOff(protect, SUN)).toBe(true);
    expect(isDayOff(protect, SAT)).toBe(false);
    expect(blockedWindows(protect, SUN)).toEqual([{ start: 0, end: 1440 }]);
  });

  it('does not double count a day that is off and also quiet in the evening', () => {
    const protect = on({
      evening: { on: true, time: '18:00', days: ALL_DAYS },
      dayOff: { on: true, days: [6] },
    });
    expect(blockedWindows(protect, SUN)).toEqual([{ start: 0, end: 1440 }]);
    expect(protectedMinutes(protect, SUN)).toBe(1440);
    expect(protectedMinutes(protect, WED)).toBe(360);
  });

  it('takes a rule literally: nothing after midnight protects the whole day', () => {
    const protect = on({ evening: { on: true, time: '00:00', days: ALL_DAYS } });
    expect(blockedWindows(protect, WED)).toEqual([{ start: 0, end: 1440 }]);
  });

  it('ignores a time that cannot exist on a clock', () => {
    const protect = on({ evening: { on: true, time: '24:00', days: ALL_DAYS } });
    expect(blockedWindows(protect, WED)).toEqual([]);
  });
});

describe('appliesProtect', () => {
  it('is false while every rule is off', () => {
    expect(appliesProtect(DEFAULT_PROTECT, WED)).toBe(false);
  });

  it('is true on any day the item limit touches', () => {
    const protect = on({ maxItems: { on: true, count: 3 } });
    expect(appliesProtect(protect, WED)).toBe(true);
  });

  it('is only true on the days an evening rule covers', () => {
    const protect = on({ evening: { on: true, time: '18:00', days: [6] } });
    expect(appliesProtect(protect, SUN)).toBe(true);
    expect(appliesProtect(protect, MON)).toBe(false);
  });
});

describe('itemLimit', () => {
  it('is null when the rule is off', () => {
    expect(itemLimit(DEFAULT_PROTECT, MON)).toBeNull();
  });

  it('is the chosen count when it is on', () => {
    expect(itemLimit(on({ maxItems: { on: true, count: 4 } }), MON)).toBe(4);
  });
});

describe('peakWindow', () => {
  it('is null when the rule is off or the day is not chosen', () => {
    expect(peakWindow(DEFAULT_PROTECT, MON)).toBeNull();
    const protect = on({ peak: { on: true, start: '09:00', end: '12:00', days: [0, 1] } });
    expect(peakWindow(protect, WED)).toBeNull();
  });

  it('gives the minutes of the window on a day it covers', () => {
    const protect = on({ peak: { on: true, start: '09:00', end: '12:00', days: [0, 1, 2] } });
    expect(peakWindow(protect, WED)).toEqual({ start: 540, end: 720 });
  });

  it('refuses a window that ends before it starts', () => {
    const protect = on({ peak: { on: true, start: '14:00', end: '09:00', days: ALL_DAYS } });
    expect(peakWindow(protect, WED)).toBeNull();
  });

  it('checks a proposed placement against the window', () => {
    const window = { start: 540, end: 720 };
    expect(inPeak(window, 540, 60)).toBe(true); // 09:00 for an hour
    expect(inPeak(window, 660, 60)).toBe(true); // 11:00, ends exactly at noon
    expect(inPeak(window, 660, 90)).toBe(false); // would run past noon
    expect(inPeak(window, 480, 60)).toBe(false); // 08:00 is too early
    expect(inPeak(null, 540, 60)).toBe(false);
  });
});

describe('describeProtect', () => {
  const words = {
    evening: 'No work after {time}',
    morning: 'No work before {time}',
    dayOff: '{days} is yours',
    maxItems: 'At most {n} things a day',
    peak: 'Best work {from}–{to}',
    dayNames: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  };

  it('says nothing when nothing is protected', () => {
    expect(describeProtect(DEFAULT_PROTECT, words)).toEqual([]);
  });

  it('fills in the time, the days and the count', () => {
    const protect = on({
      evening: { on: true, time: '18:00', days: ALL_DAYS },
      dayOff: { on: true, days: [6] },
      maxItems: { on: true, count: 4 },
    });
    expect(describeProtect(protect, words)).toEqual([
      'No work after 18:00',
      'Sun is yours',
      'At most 4 things a day',
    ]);
  });

  it('names every day that is off', () => {
    const protect = on({ dayOff: { on: true, days: [4, 6] } });
    expect(describeProtect(protect, words)).toEqual(['Fri, Sun is yours']);
  });
});
