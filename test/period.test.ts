/**
 * Long periods (version 3): month, quarter and year goals.
 * Dates are written out on purpose - these tests must give the same answer in
 * any country and on any day of the year.
 */
import { describe, expect, it } from 'vitest';
import {
  PERIOD_KINDS,
  inPeriod,
  milestones,
  periodLabel,
  periodOf,
  shiftPeriod,
  weeksBetween,
} from '../src/lib/period';

const words = {
  monthNames: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
  shortMonths: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  quarter: 'Q',
};

describe('periodOf', () => {
  it('a week is the Monday to the Sunday that hold the date', () => {
    // 23 December 2026 is a Wednesday
    expect(periodOf('week', '2026-12-23')).toMatchObject({
      start: '2026-12-21',
      end: '2026-12-27',
      weeks: ['2026-12-21'],
      currentIndex: 0,
    });
  });

  it('a month runs from the first day to the last day', () => {
    const month = periodOf('month', '2026-12-23');
    expect(month.start).toBe('2026-12-01');
    expect(month.end).toBe('2026-12-31');
  });

  it('handles February in a leap year', () => {
    expect(periodOf('month', '2028-02-10').end).toBe('2028-02-29');
    expect(periodOf('month', '2026-02-10').end).toBe('2026-02-28');
  });

  it('a quarter is three months long', () => {
    const q = periodOf('quarter', '2026-12-23');
    expect(q.start).toBe('2026-10-01');
    expect(q.end).toBe('2026-12-31');
    const first = periodOf('quarter', '2027-01-04');
    expect(first.start).toBe('2027-01-01');
    expect(first.end).toBe('2027-03-31');
  });

  it('a year is a year', () => {
    const y = periodOf('year', '2026-12-23');
    expect(y.start).toBe('2026-01-01');
    expect(y.end).toBe('2026-12-31');
    expect(y.weeks.length).toBeGreaterThanOrEqual(52);
  });

  it('numbers the weeks from one, and says which week is the asked one', () => {
    const month = periodOf('month', '2026-12-23');
    // Mondays inside December 2026: 30 Nov? no - 30 Nov is outside. 7, 14, 21, 28
    expect(month.weeks).toEqual([
      '2026-11-30',
      '2026-12-07',
      '2026-12-14',
      '2026-12-21',
      '2026-12-28',
    ]);
    expect(month.currentIndex).toBe(3); // the week of the 21st is the fourth one
    expect(month.weeks[month.currentIndex]).toBe('2026-12-21');
  });
});

describe('weeksBetween', () => {
  it('walks the Mondays of a range', () => {
    // 4 January 2027 is a Monday, so its own week counts too
    expect(weeksBetween('2026-12-21', '2027-01-04')).toEqual([
      '2026-12-21',
      '2026-12-28',
      '2027-01-04',
    ]);
  });

  it('is one week for a week', () => {
    expect(weeksBetween('2026-12-22', '2026-12-26')).toEqual(['2026-12-21']);
  });
});

describe('shiftPeriod', () => {
  it('moves whole weeks', () => {
    expect(shiftPeriod('week', '2026-12-23', 1)).toBe('2026-12-28');
    expect(shiftPeriod('week', '2026-12-23', -1)).toBe('2026-12-14');
  });

  it('moves whole months without falling off the end', () => {
    expect(shiftPeriod('month', '2026-12-23', 1)).toBe('2027-01-01');
    expect(shiftPeriod('month', '2026-01-31', -1)).toBe('2025-12-01');
  });

  it('moves quarters and years', () => {
    expect(shiftPeriod('quarter', '2026-12-23', 1)).toBe('2027-01-01');
    // one quarter back from December is the start of Q3, which is July
    expect(shiftPeriod('quarter', '2026-12-23', -1)).toBe('2026-07-01');
    expect(shiftPeriod('year', '2026-12-23', 1)).toBe('2027-01-01');
  });
});

describe('milestones', () => {
  it('gives every week of a month a label and a range', () => {
    const month = periodOf('month', '2026-12-23');
    const list = milestones(month, '2026-12-23');
    expect(list).toHaveLength(5);
    expect(list[0].label).toBe('W1');
    expect(list[3]).toMatchObject({ weekStart: '2026-12-21', weekEnd: '2026-12-27', isNow: true });
    expect(list[0].isPast).toBe(true);
    expect(list[4].isPast).toBe(false);
  });

  it('marks none as now when the date is outside the period', () => {
    const month = periodOf('month', '2026-12-23');
    expect(milestones(month, '2027-05-05').every(m => !m.isNow)).toBe(true);
  });
});

describe('periodLabel', () => {
  it('names each kind of period', () => {
    expect(periodLabel(periodOf('month', '2026-12-23'), words)).toBe('December 2026');
    expect(periodLabel(periodOf('quarter', '2026-12-23'), words)).toBe('Q4 2026');
    expect(periodLabel(periodOf('year', '2026-12-23'), words)).toBe('2026');
  });

  it('names a week by its two dates, with short months', () => {
    expect(periodLabel(periodOf('week', '2026-12-23'), words)).toBe('21 – 27 Dec');
    // a week that crosses into January must show both months
    expect(periodLabel(periodOf('week', '2026-12-31'), words)).toBe('28 Dec – 3 Jan');
  });
});

describe('inPeriod', () => {
  it('includes both ends', () => {
    const month = periodOf('month', '2026-12-23');
    expect(inPeriod(month, '2026-12-01')).toBe(true);
    expect(inPeriod(month, '2026-12-31')).toBe(true);
    expect(inPeriod(month, '2027-01-01')).toBe(false);
  });
});

describe('PERIOD_KINDS', () => {
  it('is the order the screen shows', () => {
    expect(PERIOD_KINDS).toEqual(['week', 'month', 'quarter', 'year']);
  });

  it('gives every kind a period that contains the date', () => {
    for (const kind of PERIOD_KINDS) {
      const period = periodOf(kind, '2026-12-24');
      expect(inPeriod(period, '2026-12-24')).toBe(true);
      expect(period.weeks.length).toBeGreaterThan(0);
      expect(period.weeks[period.currentIndex]).toBeDefined();
    }
  });
});
