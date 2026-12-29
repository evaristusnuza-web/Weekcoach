/**
 * Importing a timetable the person already has (version 2).
 * The most important test here is the round trip: WeekCoach writes an .ics file,
 * and reading that same file back must give the week it started from.
 */
import { describe, expect, it } from 'vitest';
import {
  dutiesFromEvents,
  normaliseClock,
  parseICS,
  parseTimetableCSV,
  parseTimetableFile,
  unfold,
  unescapeIcs,
} from '../src/lib/ics';
import { csvFromPlan, icsFromPlan, timetableMime, type TimetableInput } from '../src/lib/timetable';
import type { PlanBlock } from '../src/types';

const MONDAY = '2026-12-21';

function block(over: Partial<PlanBlock>): PlanBlock {
  return {
    id: 'b1',
    user_id: 'u1',
    type: 'obligation',
    source_id: 'o1',
    title: 'Classes',
    date: MONDAY,
    start_time: '08:00',
    end_time: '12:00',
    status: 'planned',
    moved: false,
    ...over,
  };
}

/** The words a file needs, in English. See TimetableLabels for what each one is. */
const labels: TimetableInput['labels'] = {
  app: 'WeekCoach',
  weekOf: 'Week of',
  days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  type: { obligation: 'Duty', goal_task: 'Goal task', activity: 'Something you enjoy' },
  date: 'Date',
  title: 'What',
  typeHeading: 'Kind',
  duration: 'Minutes',
  start: 'Start',
  end: 'End',
  status: 'Status',
  moved: 'Moved by hand',
  done: 'Done',
  planned: 'Planned',
  sleep: 'Sleep',
  emptyDay: 'Nothing planned',
  print: 'Print',
  printHint: 'Use your browser to save it as a PDF.',
  madeWith: 'Made with WeekCoach',
};

describe('unfold', () => {
  it('puts a folded line back together', () => {
    // RFC 5545: the fold adds a space after the line break, and the value is
    // joined with no character in between - a long word can be cut anywhere.
    expect(unfold('SUMMARY:Very long title that keeps goi\r\n ng on\r\nEND:VEVENT')).toEqual([
      'SUMMARY:Very long title that keeps going on',
      'END:VEVENT',
    ]);
  });
});

describe('unescapeIcs', () => {
  it('undoes the commas and semicolons a calendar escapes', () => {
    expect(unescapeIcs('Maths\\, Algebra; room 3')).toBe('Maths, Algebra; room 3');
    expect(unescapeIcs('Line one\nline two')).toBe('Line one\nline two');
  });
});

describe('parseICS', () => {
  const file = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VTIMEZONE',
    'TZID:Europe/Paris',
    'BEGIN:STANDARD',
    'DTSTART:19701025T030000',
    'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT',
    'SUMMARY:Classes',
    'DTSTART;TZID=Europe/Paris:20261221T080000',
    'DTEND;TZID=Europe/Paris:20261221T120000',
    'RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'SUMMARY:Dentist',
    'DTSTART:20261223T143000',
    'DURATION:PT45M',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'SUMMARY:Conference day',
    'DTSTART;VALUE=DATE:20261224',
    'DTEND;VALUE=DATE:20261225',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'DTSTART:20261228T090000',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const report = parseICS(file);

  it('reads the repeated event with its days', () => {
    const classes = report.events.find(event => event.title === 'Classes');
    expect(classes).toMatchObject({
      date: MONDAY,
      start: '08:00',
      end: '12:00',
      allDay: false,
      repeats: [0, 2, 4], // Mon, Wed, Fri
    });
  });

  it('works out an end time from a DURATION', () => {
    const dentist = report.events.find(event => event.title === 'Dentist');
    expect(dentist).toMatchObject({ start: '14:30', end: '15:15' });
  });

  it('knows an all-day event has no real clock time', () => {
    const day = report.events.find(event => event.title === 'Conference day');
    expect(day?.allDay).toBe(true);
    expect(day?.date).toBe('2026-12-24');
  });

  it('keeps what it can and reports what it cannot', () => {
    expect(report.events.map(event => event.title)).toEqual([
      'Classes',
      'Dentist',
      'Conference day',
    ]);
    // the untitled event is dropped, and said out loud rather than ignored
    expect(report.problems).toEqual([{ key: 'import.noTitle' }]);
    expect(report.format).toBe('ics');
  });

  it('refuses a file that is not a calendar at all', () => {
    const junk = parseICS('hello, this is a shopping list');
    expect(junk.events).toEqual([]);
    expect(junk.problems[0].key).toBe('import.notCalendar');
  });

  it('ignores the timezone block instead of reading its date as an event', () => {
    expect(report.events.every(event => event.date !== '1970-10-25')).toBe(true);
  });
});

describe('dutiesFromEvents', () => {
  it('turns a weekly repeat into one duty with several days', () => {
    const duties = dutiesFromEvents(parseICS('BEGIN:VCALENDAR\r\n').events);
    expect(duties).toEqual([]);

    const report = parseICS(
      [
        'BEGIN:VCALENDAR',
        'BEGIN:VEVENT',
        'SUMMARY:Classes',
        'DTSTART:20261221T080000',
        'DTEND:20261221T120000',
        'RRULE:FREQ=WEEKLY;BYDAY=MO,WE',
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n'),
    );
    expect(dutiesFromEvents(report.events)).toEqual([
      { title: 'Classes', days: [0, 2], start_time: '08:00', end_time: '12:00' },
    ]);
  });

  it('gives a one-off event the weekday of its own date', () => {
    // 23 December 2026 is a Wednesday
    const report = parseICS(
      [
        'BEGIN:VCALENDAR',
        'BEGIN:VEVENT',
        'SUMMARY:Dentist',
        'DTSTART:20261223T143000',
        'DTEND:20261223T151500',
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n'),
    );
    expect(dutiesFromEvents(report.events)).toEqual([
      { title: 'Dentist', days: [2], start_time: '14:30', end_time: '15:15' },
    ]);
  });

  it('gives an all-day event a working day instead of nothing', () => {
    const report = parseICS(
      [
        'BEGIN:VCALENDAR',
        'BEGIN:VEVENT',
        'SUMMARY:On call',
        'DTSTART;VALUE=DATE:20261226',
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n'),
    );
    expect(dutiesFromEvents(report.events)).toEqual([
      { title: 'On call', days: [5], start_time: '09:00', end_time: '17:00' },
    ]);
  });

  it('merges two events that are the same duty on two days', () => {
    const report = {
      events: [
        {
          title: 'Gym',
          date: MONDAY,
          start: '18:00',
          end: '19:00',
          allDay: false,
          repeats: null,
        },
        {
          title: 'Gym',
          date: '2026-12-23',
          start: '18:00',
          end: '19:00',
          allDay: false,
          repeats: null,
        },
      ],
    };
    expect(dutiesFromEvents(report.events)).toEqual([
      { title: 'Gym', days: [0, 2], start_time: '18:00', end_time: '19:00' },
    ]);
  });
});

describe('the round trip with the file WeekCoach writes', () => {
  const input: TimetableInput = {
    weekStart: MONDAY,
    generatedAt: '2026-12-21T12:00:00.000Z',
    labels,
    blocks: [
      block({ id: 'b1', title: 'Classes', start_time: '08:00', end_time: '12:00' }),
      block({
        id: 'b2',
        type: 'goal_task',
        source_id: 't1',
        title: 'Report, draft 1',
        date: '2026-12-23',
        start_time: '14:30',
        end_time: '16:00',
      }),
      block({
        id: 'b3',
        type: 'activity',
        source_id: 'a1',
        title: 'Football',
        date: '2026-12-26',
        start_time: '18:00',
        end_time: '19:30',
        status: 'done',
      }),
    ],
  };

  it('reads back every block, with its escaped comma intact', () => {
    const written = icsFromPlan(input);
    const report = parseICS(written);
    expect(report.events).toHaveLength(3);
    expect(report.events.map(event => event.title)).toEqual([
      'Classes',
      'Report, draft 1',
      'Football',
    ]);
    expect(report.events.map(event => `${event.date} ${event.start}-${event.end}`).sort()).toEqual([
      '2026-12-21 08:00-12:00',
      '2026-12-23 14:30-16:00',
      '2026-12-26 18:00-19:30',
    ]);
  });

  it('is offered as a calendar file, not a text file', () => {
    expect(timetableMime('ics')).toContain('text/calendar');
  });
});

describe('parseTimetableCSV', () => {
  const csv = [
    'Date,What,Start,End,Minutes,Type,Status',
    '2026-12-21,Classes,08:00,12:00,240,Duty,Planned',
    '2026-12-23,"Report, draft 1",14:30,16:00,90,Goal task,Planned',
    'not-a-date,Broken,09:00,10:00,60,Duty,Planned',
  ].join('\n');

  it('reads its own columns whatever order they are in', () => {
    const report = parseTimetableCSV(csv);
    expect(report.events.map(event => event.title)).toEqual(['Classes', 'Report, draft 1']);
    expect(report.events[1]).toMatchObject({ start: '14:30', end: '16:00' });
    expect(report.problems).toEqual([{ key: 'import.badDate', detail: 'not-a-date' }]);
  });

  it('says when there is nothing to read at all', () => {
    const report = parseTimetableCSV('a,b,c\n1,2,3');
    expect(report.events).toEqual([]);
    expect(report.problems[0].key).toBe('import.badColumns');
  });

  it('reads a French export by looking at the values, not the words', () => {
    const french = csvFromPlan({
      weekStart: MONDAY,
      generatedAt: '2026-12-21T12:00:00.000Z',
      lang: 'fr',
      labels: {
        ...labels,
        date: 'Date',
        title: 'Quoi',
        start: 'Début',
        end: 'Fin',
        typeHeading: 'Type',
      },
      blocks: [block({ id: 'b1', title: 'Cours', start_time: '08:00', end_time: '12:00' })],
    });
    const report = parseTimetableCSV(french);
    expect(report.events).toEqual([
      {
        title: 'Cours',
        date: MONDAY,
        start: '08:00',
        end: '12:00',
        allDay: false,
        repeats: null,
        calendar: undefined,
      },
    ]);
  });
});

describe('parseTimetableFile', () => {
  it('works out the format from the contents', () => {
    expect(parseTimetableFile('BEGIN:VCALENDAR\r\nEND:VCALENDAR').format).toBe('ics');
    expect(parseTimetableFile('Date,What,Start\n2026-12-21,Classes,08:00').format).toBe('csv');
    expect(parseTimetableFile('one word only').problems[0].key).toBe('import.unknown');
  });
});

describe('normaliseClock', () => {
  it('accepts the shapes a spreadsheet produces', () => {
    expect(normaliseClock('8:00')).toBe('08:00');
    expect(normaliseClock('08:00:00')).toBe('08:00');
    expect(normaliseClock('2026-12-21T14:30')).toBe('14:30');
    expect(normaliseClock('morning')).toBe('09:00');
  });
});
