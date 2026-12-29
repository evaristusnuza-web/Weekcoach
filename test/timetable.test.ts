import { describe, expect, it } from 'vitest';
import {
  csvFromPlan,
  downloadTimetable,
  htmlFromPlan,
  icsFromPlan,
  sortedBlocks,
  timetableFileName,
  weekRange,
  type TimetableLabels,
} from '../src/lib/timetable';
import type { PlanBlock } from '../src/types';

/** The words a file needs, in English here. */
const labels: TimetableLabels = {
  app: 'WeekCoach',
  weekOf: 'My week',
  days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  type: { obligation: 'Duty', goal_task: 'Goal task', activity: 'Something you enjoy' },
  date: 'Date',
  title: 'What',
  typeHeading: 'Kind',
  duration: 'Length',
  start: 'Start',
  end: 'End',
  status: 'Status',
  moved: 'Moved by you',
  done: 'Done',
  planned: 'Planned',
  sleep: 'Sleep',
  emptyDay: 'Free',
  print: 'Print or save as PDF',
  printHint: 'Choose Save as PDF.',
  madeWith: 'Made with WeekCoach',
};

const block = (over: Partial<PlanBlock>): PlanBlock => ({
  id: 'b1',
  user_id: 'u1',
  type: 'obligation',
  source_id: 'o1',
  title: 'Classes',
  date: '2026-12-22',
  start_time: '08:00',
  end_time: '13:00',
  status: 'planned',
  moved: false,
  ...over,
});

const input = (blocks: PlanBlock[], weekStart = '2026-12-22') => ({
  weekStart,
  blocks,
  labels,
  generatedAt: '2026-12-24T19:15:00.000Z',
});

describe('weekRange and sorting', () => {
  it('spans Monday to Sunday', () => {
    expect(weekRange('2026-12-22')).toEqual({ first: '2026-12-22', last: '2026-12-28' });
  });

  it('orders blocks by day, then by start time', () => {
    const list = sortedBlocks([
      block({ id: 'c', date: '2026-12-23', start_time: '07:00' }),
      block({ id: 'b', date: '2026-12-22', start_time: '14:00' }),
      block({ id: 'a', date: '2026-12-22', start_time: '08:00' }),
    ]);
    expect(list.map(item => item.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('the calendar file (.ics)', () => {
  const ics = icsFromPlan(input([block({})]));

  it('opens and closes a valid calendar', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR')).toBe(true);
    expect(ics).toContain('VERSION:2.0');
    expect(ics.trimEnd().endsWith('END:VCALENDAR')).toBe(true);
    expect(ics).toContain('\r\n'); // iCalendar wants CRLF line endings
  });

  it('writes one event with the block times as local time', () => {
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('DTSTART:20261222T080000');
    expect(ics).toContain('DTEND:20261222T130000');
    expect(ics).toContain('SUMMARY:Classes');
    expect(ics).toContain('UID:weekcoach-b1@weekcoach.app');
    expect(ics).toContain('DTSTAMP:20261224T191500Z');
  });

  it('pushes a block that runs past midnight onto the next date', () => {
    const late = icsFromPlan(input([block({ start_time: '22:30', end_time: '01:00' })]));
    expect(late).toContain('DTSTART:20261222T223000');
    expect(late).toContain('DTEND:20261223T010000');
  });

  it('escapes commas in a title, which would otherwise split the value', () => {
    const escaped = icsFromPlan(input([block({ title: 'Read, then write; repeat' })]));
    expect(escaped).toContain('SUMMARY:Read\\, then write\\; repeat');
  });

  it('says what is finished and folds long lines', () => {
    const done = icsFromPlan(input([block({ status: 'done', title: 'x'.repeat(90) })]));
    expect(done).toContain('Done');
    expect(done.split('\r\n').every(line => line.length <= 75)).toBe(true);
  });

  it('is not empty when the week is empty', () => {
    const bare = icsFromPlan(input([]));
    expect(bare).not.toContain('BEGIN:VEVENT');
    expect(bare).toContain('END:VCALENDAR');
  });
});

describe('the spreadsheet file (.csv)', () => {
  it('has a header row and one row per block, quoted', () => {
    const csv = csvFromPlan(
      input([
        block({}),
        block({ id: 'b2', title: 'Gym', type: 'activity', start_time: '17:00', end_time: '18:00' }),
      ]),
    );
    const rows = csv
      .replace(/^\ufeff/, '')
      .trimEnd()
      .split('\r\n');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain('"Length"');
    expect(rows[1]).toContain('"Classes"');
    expect(rows[1]).toContain('"300 min"'); // 08:00 -> 13:00
    expect(rows[2]).toContain('"Gym"');
  });

  it('starts with a BOM so Excel keeps accents, and doubles quotes inside a title', () => {
    const csv = csvFromPlan(input([block({ title: 'The "big" report été' })]));
    expect(csv.startsWith('\ufeff')).toBe(true);
    expect(csv).toContain('"The ""big"" report été"');
  });
});

describe('the printable page (.html)', () => {
  const html = htmlFromPlan(
    input([block({ status: 'done' }), block({ id: 'b2', date: '2026-12-23', title: 'Gym' })]),
  );

  it('is a standalone page with print styles and a print button', () => {
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('@media print');
    expect(html).toContain('window.print()');
    expect(html).toContain('<html lang="en"');
  });

  it('shows every day of the week, even the empty ones', () => {
    expect(html).toContain('Monday');
    expect(html).toContain('Sunday');
    expect(html).toContain('Free'); // the empty-day word
    expect(html.match(/<section class="day">/g)).toHaveLength(7);
  });

  it('marks the finished block and escapes anything the person typed', () => {
    expect(html).toContain('class="is-done"');
    const risky = htmlFromPlan(input([block({ title: '<script>bad</script>' })]));
    expect(risky).toContain('&lt;script&gt;');
    expect(risky).not.toContain('<script>bad');
  });
});

describe('file naming', () => {
  it('names the file after the week so downloads do not pile up confusingly', () => {
    expect(timetableFileName('2026-12-22', 'ics')).toBe('weekcoach-plan-2026-12-22.ics');
    expect(timetableFileName('2026-12-22', 'csv')).toBe('weekcoach-plan-2026-12-22.csv');
    expect(timetableFileName('2026-12-22', 'html')).toBe('weekcoach-plan-2026-12-22.html');
  });
});

describe('handing the file to the browser', () => {
  it('still downloads where createObjectURL is missing, and names the file after the week', () => {
    const seen: string[] = [];
    const proto = HTMLAnchorElement.prototype;
    const originalClick = proto.click;
    const hadObjectURL = typeof URL.createObjectURL === 'function';
    proto.click = function () {
      seen.push(
        `${this.getAttribute('download')}|${(this.getAttribute('href') ?? '').slice(0, 5)}`,
      );
    };
    try {
      downloadTimetable(input([block({})]), 'ics');
      downloadTimetable(input([block({})]), 'csv');
    } finally {
      proto.click = originalClick;
      if (hadObjectURL && typeof URL.revokeObjectURL === 'function') {
        /* nothing to undo in a browser run */
      }
    }
    expect(seen).toHaveLength(2);
    expect(seen[0].startsWith('weekcoach-plan-2026-12-22.ics|')).toBe(true);
    expect(seen[1].startsWith('weekcoach-plan-2026-12-22.csv|')).toBe(true);
  });
});
