/**
 * Importing a timetable you already have (version 2).
 *
 * Most people's fixed week already lives somewhere else: a school portal, a work
 * roster, a Google Calendar. Rather than typing it again, the person can hand
 * WeekCoach the file and pick which events become duties.
 *
 * Everything here is plain text parsing, on the device. A file is read, turned
 * into a list, shown to the person, and only saved when they press Import.
 *
 * Formats understood:
 *  - .ics  (iCalendar, what almost every calendar app exports)
 *  - .csv  (the same file WeekCoach itself writes out - see timetable.ts)
 */
import type { HHMM, ISODate, Weekday } from '../types';
import { toMinutes } from './time';

export interface ImportedEvent {
  title: string;
  /** the date of the first occurrence, or of the single event */
  date: ISODate;
  start: HHMM;
  end: HHMM;
  /** true for an all-day event, which has no clock time of its own */
  allDay: boolean;
  /** weekly repeat days, Monday first; null when the event happens once */
  repeats: Weekday[] | null;
  /** the calendar it came from, when the file says so */
  calendar?: string;
}

export interface ImportReport {
  events: ImportedEvent[];
  /** one line per thing that could not be read - a translation key plus why */
  problems: { key: string; detail?: string }[];
  /** true when the file was cut short (see MAX_EVENTS) */
  truncated: boolean;
  /** which format the file looked like */
  format: 'ics' | 'csv' | 'unknown';
}

/** A calendar file can hold years of events; a week of duties is what we need. */
export const MAX_EVENTS = 300;

/** Titles are capped so one silly event cannot fill a screen. */
const MAX_TITLE = 120;

/* ------------------------------------------------------------------- shared */

/** "08:00" for anything we cannot work out, so an import never invents a time. */
const UNKNOWN_TIME = '09:00';

function pad(value: number, size = 2): string {
  return String(value).padStart(size, '0');
}

function hhmm(hour: number, minute: number): HHMM {
  const h = ((hour % 24) + 24) % 24;
  const m = ((minute % 60) + 60) % 60;
  return `${pad(h)}:${pad(m)}`;
}

/**
 * Un-fold an .ics file. Long lines are split with a space or a tab at the start
 * of the next line, so put them back together before reading them.
 */
export function unfold(raw: string): string[] {
  const out: string[] = [];
  for (const line of raw.split(/\r\n|\r|\n/)) {
    if (/^[ \t]/.test(line) && out.length) {
      out[out.length - 1] += line.slice(1);
      continue;
    }
    out.push(line);
  }
  return out.filter(line => line.length > 0);
}

/** Undo the escaping a calendar app does: \\, \; and \n inside a value. */
export function unescapeIcs(value: string): string {
  return value
    .replace(/\\n/gi, '\n')
    .replace(/\\([,;\\])/g, '$1')
    .trim();
}

/** RRULE's two-letter day codes are Sunday first; WeekCoach is Monday first. */
const RRULE_DAYS: Record<string, Weekday> = {
  SU: 6,
  MO: 0,
  TU: 1,
  WE: 2,
  TH: 3,
  FR: 4,
  SA: 5,
};

function repeatDays(rule: string): Weekday[] | null {
  const match = /BYDAY=([^;]+)/i.exec(rule);
  if (!match) return null;
  const days = match[1]
    .split(',')
    .map(part => RRULE_DAYS[part.trim().slice(-2).toUpperCase()])
    .filter((day): day is Weekday => typeof day === 'number');
  return days.length ? [...new Set(days)] : null;
}

/**
 * Read one iCalendar date-time.
 *   20261221          -> all day
 *   20261221T080000   -> local wall-clock time (what a school portal means)
 *   20261221T080000Z  -> UTC; converted with the device's offset
 */
function parseICSDate(value: string): { date: ISODate; time: HHMM; allDay: boolean } | null {
  const clean = value.trim();
  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z?)?$/.exec(clean);
  if (!match) return null;
  const [, y, m, d, hh, mm] = match;
  const utc = clean.endsWith('Z');
  if (!hh) return { date: `${y}-${m}-${d}`, time: UNKNOWN_TIME, allDay: true };
  let hour = Number(hh);
  let minute = Number(mm);
  if (utc) {
    // the person's calendar shows local time, so move it back the same way
    const stamp = new Date(`${y}-${m}-${d}T${hh}:${mm}:00Z`).getTime();
    const local = new Date(stamp);
    if (!Number.isNaN(local.getTime())) {
      hour = local.getHours();
      minute = local.getMinutes();
    }
  }
  return { date: `${y}-${m}-${d}`, time: hhmm(hour, minute), allDay: false };
}

/* ---------------------------------------------------------------------- ICS */

/**
 * Turn an .ics file into a list of events.
 *
 * Deliberately forgiving: an event with no END is kept (it becomes an hour), a
 * VTIMEZONE block is ignored, and anything unreadable is counted in `problems`
 * instead of throwing the file away.
 */
export function parseICS(text: string): ImportReport {
  const problems: ImportReport['problems'] = [];
  if (!/BEGIN:VCALENDAR/i.test(text)) {
    return {
      events: [],
      problems: [{ key: 'import.notCalendar' }],
      truncated: false,
      format: 'unknown',
    };
  }

  const events: ImportedEvent[] = [];
  let current: Record<string, string> | null = null;
  let calendar = '';

  for (const line of unfold(text)) {
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const namePart = line.slice(0, colon);
    const value = line.slice(colon + 1);
    const name = namePart.split(';')[0].toUpperCase(); // ignore TZID= and friends

    // BEGIN and END are the two properties whose *value* is the name, so they are
    // matched on the whole line. Reading them like ordinary properties is the
    // classic way to end up with an empty import.
    const section = /^(BEGIN|END):([A-Z.]+)$/i.exec(line.toUpperCase());
    const tag = section ? `${section[1]}:${section[2]}` : name;

    if (tag === 'BEGIN:VCALENDAR') continue;
    if (name === 'X-WR-CALNAME') calendar = unescapeIcs(value);
    if (tag === 'BEGIN:VTIMEZONE') {
      // skip whole blocks we do not use, so their DTSTART lines cannot confuse us
      current = null;
      continue;
    }
    if (tag === 'BEGIN:VEVENT') {
      current = {};
      continue;
    }
    if (tag === 'END:VEVENT') {
      const built = buildEvent(current, problems);
      if (built) events.push(built);
      current = null;
      if (events.length >= MAX_EVENTS) break;
      continue;
    }
    if (tag === 'BEGIN:VTIMEZONE') continue;
    if (current && !tag.startsWith('BEGIN') && !tag.startsWith('END')) {
      current[name] = value;
    }
  }

  if (calendar) for (const event of events) event.calendar = calendar;
  return {
    events,
    problems,
    truncated: events.length >= MAX_EVENTS,
    format: 'ics',
  };
}

function buildEvent(
  raw: Record<string, string> | null,
  problems: ImportReport['problems'],
): ImportedEvent | null {
  if (!raw) return null;
  const start = raw.DTSTART;
  if (!start) {
    problems.push({
      key: 'import.noStart',
      detail: raw.SUMMARY ? unescapeIcs(raw.SUMMARY).slice(0, 40) : '',
    });
    return null;
  }
  const from = parseICSDate(start);
  if (!from) {
    problems.push({ key: 'import.badDate', detail: start.slice(0, 24) });
    return null;
  }
  const to = raw.DTEND ? parseICSDate(raw.DTEND) : null;
  let end = to && !to.allDay ? to.time : '';
  if (!end && raw.DURATION) {
    end = addTime(from.time, raw.DURATION) ?? '';
  }
  if (!end) end = addTime(from.time, 'PT1H') ?? '23:59';

  const title = unescapeIcs(raw.SUMMARY || raw.DESCRIPTION || '').slice(0, MAX_TITLE);
  if (!title) {
    problems.push({ key: 'import.noTitle' });
    return null;
  }

  const rule = raw.RRULE;
  const repeats = rule && /FREQ=WEEKLY/i.test(rule) ? repeatDays(rule) : null;
  if (repeats === null && rule && /FREQ=(MONTHLY|YEARLY)/i.test(rule)) {
    problems.push({ key: 'import.notWeekly', detail: title });
  }

  return {
    title,
    date: from.date,
    start: from.time,
    end,
    allDay: from.allDay,
    repeats,
  };
}

/** "08:00" + "PT1H30M" -> "09:30". Only the shapes calendar apps really write. */
function addTime(from: HHMM, duration: string): string | null {
  const match = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(
    duration.trim().toUpperCase(),
  );
  if (!match) return null;
  const [, days, hours, minutes] = match;
  const total =
    toMinutes(from) + Number(days ?? 0) * 1440 + Number(hours ?? 0) * 60 + Number(minutes ?? 0);
  if (!Number.isFinite(total)) return null;
  return hhmm(Math.floor(total / 60) % 24, total % 60);
}

/* ---------------------------------------------------------------------- CSV */

/** Split one CSV line, honouring quotes. */
function splitCSVLine(line: string): string[] {
  const out: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') quoted = false;
      else cell += char;
      continue;
    }
    if (char === '"') quoted = true;
    else if (char === ',') {
      out.push(cell);
      cell = '';
    } else cell += char;
  }
  out.push(cell);
  return out.map(value => value.trim());
}

/**
 * Read the .csv WeekCoach writes (and any similar export). The header row decides
 * which column is which, so the order does not matter.
 */
export function parseTimetableCSV(text: string): ImportReport {
  const lines = unfold(text);
  if (!lines.length) {
    return { events: [], problems: [{ key: 'import.empty' }], truncated: false, format: 'unknown' };
  }
  const header = splitCSVLine(lines[0]).map(cell => cell.toLowerCase());
  const at = (...names: string[]) => {
    for (const name of names) {
      const index = header.findIndex(cell => cell.includes(name));
      if (index >= 0) return index;
    }
    return -1;
  };
  let colDate = at('date');
  let colTitle = at('title', 'summary', 'event', 'what');
  let colStart = at('start');
  let colEnd = at('end');

  // The header of a file WeekCoach wrote is in the language it was written in -
  // "Date" or "Date" in French, "Début" instead of "Start". So when the words do
  // not match, look at the VALUES instead: a date column, two clock columns and
  // the first column of words. This works for any spreadsheet export.
  if (colDate < 0 || colTitle < 0 || colStart < 0) {
    const body = lines.slice(1, 6).map(splitCSVLine);
    const width = Math.max(header.length, ...body.map(row => row.length));
    const cellAt = (row: number, col: number) => (body[row] ?? [])[col]?.trim() ?? '';
    const guessDate = () => {
      for (let col = 0; col < width; col++) {
        if (body.some((_, row) => /^\d{4}-\d{2}-\d{2}/.test(cellAt(row, col)))) return col;
      }
      return -1;
    };
    const guessClocks = () => {
      const found: number[] = [];
      for (let col = 0; col < width; col++) {
        if (col === colDate || col === guessDate()) continue;
        if (body.some((_, row) => /^\d{1,2}:\d{2}$/.test(cellAt(row, col)))) found.push(col);
      }
      return found;
    };
    const guessTitle = () => {
      const skip = new Set([guessDate(), ...guessClocks()]);
      for (let col = 0; col < width; col++) {
        if (skip.has(col)) continue;
        const value = cellAt(0, col);
        if (value && !/^(\d+ ?min|\d+|\d+-\d+)$/i.test(value)) return col;
      }
      return -1;
    };
    if (colDate < 0) colDate = guessDate();
    if (colStart < 0) colStart = guessClocks()[0] ?? -1;
    if (colEnd < 0) colEnd = guessClocks()[1] ?? -1;
    if (colTitle < 0) colTitle = guessTitle();
  }

  if (colDate < 0 || colTitle < 0 || colStart < 0) {
    return {
      events: [],
      problems: [{ key: 'import.badColumns' }],
      truncated: false,
      format: 'csv',
    };
  }

  const events: ImportedEvent[] = [];
  const problems: ImportReport['problems'] = [];
  for (const line of lines.slice(1)) {
    if (events.length >= MAX_EVENTS) break;
    const cells = splitCSVLine(line);
    const date = cells[colDate] ?? '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      if (date) problems.push({ key: 'import.badDate', detail: date.slice(0, 24) });
      continue;
    }
    const title = (cells[colTitle] ?? '').slice(0, MAX_TITLE);
    if (!title) continue;
    const start = normaliseClock(cells[colStart] ?? '');
    const end = colEnd >= 0 ? normaliseClock(cells[colEnd] ?? '') : '';
    events.push({
      title,
      date,
      start,
      end: end && toMinutes(end) > toMinutes(start) ? end : (addTime(start, 'PT1H') ?? '23:59'),
      allDay: false,
      repeats: null,
    });
  }

  return { events, problems, truncated: events.length >= MAX_EVENTS, format: 'csv' };
}

/** "8:00", "08:00", "08:00:00" and "2026-12-21T08:00" all mean the same clock time. */
export function normaliseClock(value: string): HHMM {
  const match = /(?:^|T)(\d{1,2}):(\d{2})/.exec(value.trim());
  if (!match) return UNKNOWN_TIME;
  return hhmm(Number(match[1]), Number(match[2]));
}

/** Pick the parser by what is inside the file, not by its name. */
export function parseTimetableFile(text: string): ImportReport {
  if (/BEGIN:VCALENDAR/i.test(text)) return parseICS(text);
  if (/,/.test(text.split('\n')[0] ?? '')) return parseTimetableCSV(text);
  return { events: [], problems: [{ key: 'import.unknown' }], truncated: false, format: 'unknown' };
}

/* --------------------------------------------------- import -> what to save */

/** A duty the person agreed to import. */
export interface ImportedDuty {
  title: string;
  days: Weekday[];
  start_time: HHMM;
  end_time: HHMM;
}

/** Monday first, matching weekdayIndex(). */
function dayIndexOf(iso: ISODate): Weekday {
  const [y, m, d] = iso.split('-').map(Number);
  const stamp = new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  return ((stamp.getDay() + 6) % 7) as Weekday;
}

/**
 * Turn the picked events into duties for the given week.
 *
 * A repeated event becomes one duty with several days - which is exactly how the
 * app stores a timetable. A single event becomes a duty on that one weekday, so
 * importing "Dentist on Tue 9am" repeats weekly until the person changes it; the
 * screen says so in plain words.
 */
export function dutiesFromEvents(events: ImportedEvent[]): ImportedDuty[] {
  const byKey = new Map<string, ImportedDuty>();
  for (const event of events) {
    const start = event.start;
    const end = event.allDay ? '17:00' : event.end;
    const days = event.repeats ?? [dayIndexOf(event.date)];
    // Something that ends before it starts runs past midnight. Keep it honest by
    // stopping at the end of the day; the planner never plans across midnight.
    const endTime = toMinutes(end) <= toMinutes(start) ? '23:59' : end;
    const duty: ImportedDuty = {
      title: event.title,
      days: [...new Set(days)].sort((a, b) => a - b),
      start_time: event.allDay ? '09:00' : start,
      end_time: event.allDay ? '17:00' : endTime,
    };
    // The same class at the same time on two days is one duty, not two.
    const key = `${duty.title}|${duty.start_time}|${duty.end_time}`;
    const seen = byKey.get(key);
    if (seen) seen.days = [...new Set([...seen.days, ...duty.days])].sort((a, b) => a - b);
    else byKey.set(key, duty);
  }

  return [...byKey.values()].filter(
    duty => toMinutes(duty.end_time) > toMinutes(duty.start_time) || duty.end_time === '23:59',
  );
}
