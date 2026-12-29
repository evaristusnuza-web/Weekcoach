/**
 * Turning the finished week into a file the person can keep (a "softcopy").
 *
 * Three formats, all plain text, no extra packages:
 *  - `ics`  a calendar file: Google Calendar, Apple Calendar and Outlook all open it.
 *  - `csv`  a spreadsheet file: Excel and Google Sheets open it (a BOM keeps accents).
 *  - `html` a printable page: open it and press "Print" -> "Save as PDF".
 *
 * This file holds no React and no dictionary: every word the person sees is passed
 * in through `labels`, so the functions stay easy to read and easy to test
 * (see test/timetable.test.ts).
 */
import type { BlockType, HHMM, ISODate, PlanBlock } from '../types';
import { addDays, durationMinutes, toMinutes } from './time';

export type PlanFormat = 'ics' | 'csv' | 'html';

/** All the translated words a file needs, so this lib stays free of i18n. */
export interface TimetableLabels {
  app: string;
  weekOf: string;
  /** 7 long day names, Monday first */
  days: string[];
  type: Record<BlockType, string>;
  date: string;
  title: string;
  typeHeading: string;
  duration: string;
  start: string;
  end: string;
  status: string;
  moved: string;
  done: string;
  planned: string;
  sleep: string;
  emptyDay: string;
  print: string;
  printHint: string;
  madeWith: string;
}

export interface TimetableInput {
  weekStart: ISODate;
  blocks: PlanBlock[];
  labels: TimetableLabels;
  /** 'en' or 'fr', used for the page's language tag */
  lang?: string;
  /** shown under the title, may be empty */
  person?: string;
  /** sleep window, printed so the plan makes sense on paper */
  sleep?: { start: HHMM; end: HHMM };
  /** passed in instead of read from the clock, to keep these functions pure */
  generatedAt?: string;
}

/* ------------------------------------------------------------------ helpers */

/** First and last day of the week on screen. */
export function weekRange(weekStart: ISODate): { first: ISODate; last: ISODate } {
  return { first: weekStart, last: addDays(weekStart, 6) };
}

/** Blocks ordered the way a person reads a timetable: by day, then by start time. */
export function sortedBlocks(blocks: PlanBlock[]): PlanBlock[] {
  return [...blocks].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return toMinutes(a.start_time) - toMinutes(b.start_time);
  });
}

/** iCalendar separates values with , and ; so those must be escaped. */
function escapeIcs(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** RFC 5545 asks for lines under 75 octets: fold the long ones with CRLF + space. */
function fold(line: string): string {
  if (line.length <= 74) return line;
  return `${line.slice(0, 74)}\r\n ${fold(line.slice(74))}`;
}

/** "2026-12-22" + "08:00" -> "20261222T080000" (local time, no zone). */
function icsLocal(date: ISODate, time: HHMM): string {
  const clean = /^\d{2}:\d{2}$/.test(time.slice(0, 5)) ? time.slice(0, 5) : '00:00';
  return `${date.replace(/-/g, '')}T${clean.replace(':', '')}00`;
}

/** "2026-12-24T19:15:00.000Z" -> "20261224T191500Z" for DTSTAMP. */
function icsUtc(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '19700101T000000Z';
  const n = (value: number, size = 2) => String(value).padStart(size, '0');
  return (
    `${d.getUTCFullYear()}${n(d.getUTCMonth() + 1)}${n(d.getUTCDate())}` +
    `T${n(d.getUTCHours())}${n(d.getUTCMinutes())}${n(d.getUTCSeconds())}Z`
  );
}

/** 150 minutes -> "2.5 h" for the summary chips. */
function hoursText(minutes: number): string {
  return String(Math.round((minutes / 60) * 10) / 10);
}

/* ---------------------------------------------------------------------- ICS */

/** A .ics file (iCalendar) with one event per block of the week. */
export function icsFromPlan(input: TimetableInput): string {
  const { first, last } = weekRange(input.weekStart);
  const stamp = icsUtc(input.generatedAt ?? new Date().toISOString());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//WeekCoach//Weekly plan//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcs(`${input.labels.app} ${first} – ${last}`)}`,
  ];

  for (const block of sortedBlocks(input.blocks)) {
    const minutes = durationMinutes(block.start_time, block.end_time);
    // A block that runs past midnight finishes on the next date.
    const endsNextDay = toMinutes(block.end_time) <= toMinutes(block.start_time);
    const endDate = endsNextDay ? addDays(block.date, 1) : block.date;
    const describe = [
      input.labels.type[block.type],
      `${input.labels.duration}: ${minutes} min`,
      block.status === 'done' ? input.labels.done : input.labels.planned,
      block.moved ? input.labels.moved : '',
    ]
      .filter(Boolean)
      .join(' · ');

    lines.push(
      'BEGIN:VEVENT',
      `UID:weekcoach-${block.id}@weekcoach.app`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icsLocal(block.date, block.start_time)}`,
      `DTEND:${icsLocal(endDate, block.end_time)}`,
      `SUMMARY:${escapeIcs(block.title)}`,
      `DESCRIPTION:${escapeIcs(describe)}`,
      'TRANSP:OPAQUE',
      'END:VEVENT',
    );
  }

  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

/* ---------------------------------------------------------------------- CSV */

/** A .csv file: one row per block, easy to sort or print from a spreadsheet. */
export function csvFromPlan(input: TimetableInput): string {
  const { labels } = input;
  const rows: string[][] = [
    [
      labels.date,
      labels.title,
      labels.typeHeading,
      labels.start,
      labels.end,
      labels.duration,
      labels.status,
      labels.moved,
    ],
  ];

  for (const block of sortedBlocks(input.blocks)) {
    const minutes = durationMinutes(block.start_time, block.end_time);
    rows.push([
      block.date,
      block.title,
      labels.type[block.type],
      block.start_time,
      block.end_time,
      `${minutes} min`,
      block.status === 'done' ? labels.done : labels.planned,
      block.moved ? labels.moved : '',
    ]);
  }

  const body = rows
    .map(row => row.map(cell => `"${cell.replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
  // The BOM makes Excel read é and è correctly.
  return `\ufeff${body}\r\n`;
}

/* -------------------------------------------------- printable page (to PDF) */

/** A self-contained page: open it and use the browser's Print → Save as PDF. */
export function htmlFromPlan(input: TimetableInput): string {
  const { first, last } = weekRange(input.weekStart);
  const { labels } = input;

  const byDate = new Map<ISODate, PlanBlock[]>();
  for (let day = 0; day < 7; day++) byDate.set(addDays(first, day), []);
  for (const block of sortedBlocks(input.blocks)) byDate.get(block.date)?.push(block);

  const total = input.blocks.reduce((sum, b) => sum + durationMinutes(b.start_time, b.end_time), 0);
  const done = input.blocks
    .filter(block => block.status === 'done')
    .reduce((sum, b) => sum + durationMinutes(b.start_time, b.end_time), 0);

  const days = [...byDate.entries()]
    .map(([date, list], index) => {
      const rows = list.length
        ? list
            .map(
              block => `<tr class="${block.status === 'done' ? 'is-done' : ''}">
        <td class="time">${block.start_time} – ${block.end_time}</td>
        <td class="title">${escapeHtml(block.title)}</td>
        <td class="kind">${escapeHtml(labels.type[block.type])}</td>
        <td class="state">${
          block.status === 'done' ? escapeHtml(labels.done) : escapeHtml(labels.planned)
        }</td>
      </tr>`,
            )
            .join('')
        : `<tr><td class="empty" colspan="4">${escapeHtml(labels.emptyDay)}</td></tr>`;
      const dayMinutes = list.reduce(
        (sum, block) => sum + durationMinutes(block.start_time, block.end_time),
        0,
      );
      return `<section class="day">
      <h2><span>${escapeHtml(labels.days[index] ?? date)}</span>
        <span class="count">${date} · ${hoursText(dayMinutes)} h</span></h2>
      <table>${rows}</table>
    </section>`;
    })
    .join('\n');

  const chips = [
    `<span class="chip">${escapeHtml(labels.duration)} ${hoursText(total)} h</span>`,
    `<span class="chip">${escapeHtml(labels.done)} ${hoursText(done)} h</span>`,
    `<span class="chip">${input.blocks.length} × ${escapeHtml(labels.planned)}</span>`,
    input.sleep
      ? `<span class="chip">${escapeHtml(labels.sleep)} ${input.sleep.start} – ${input.sleep.end}</span>`
      : '',
  ]
    .filter(Boolean)
    .join('\n    ');

  return `<!doctype html>
<html lang="${input.lang === 'fr' ? 'fr' : 'en'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(labels.app)} · ${first} – ${last}</title>
<style>
  :root { --brand:#4338CA; --coral:#FF7A66; --mint:#34D399; --ink:#1E1B2E; --muted:#5b5675; --line:#e4e0f5; }
  * { box-sizing:border-box; }
  body { margin:0; padding:24px; background:#F8F7FF; color:var(--ink);
         font:16px/1.55 'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif; }
  h1 { font-size:26px; margin:0 0 4px; color:var(--brand); }
  .sub { color:var(--muted); margin:0 0 18px; }
  .meta { display:flex; flex-wrap:wrap; gap:10px; margin-bottom:22px; }
  .chip { border:1px solid var(--line); background:#fff; border-radius:999px; padding:6px 12px; font-size:14px; }
  .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(270px,1fr)); gap:14px; }
  .day { background:#fff; border:1px solid var(--line); border-radius:16px; padding:14px; break-inside:avoid; }
  .day h2 { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:baseline;
            gap:6px; margin:0 0 8px; font-size:17px; }
  .count { color:var(--muted); font-size:13px; font-weight:400; }
  table { width:100%; border-collapse:collapse; }
  td { padding:7px 4px; border-bottom:1px solid var(--line); vertical-align:top; }
  tr:last-child td { border-bottom:0; }
  .time { white-space:nowrap; color:var(--muted); font-size:14px; width:33%; }
  .title { font-weight:600; }
  .kind, .state { color:var(--muted); font-size:13px; }
  tr.is-done .title { text-decoration:line-through; color:var(--muted); }
  tr.is-done .state { color:#0F8A63; font-weight:600; }
  .empty { color:var(--muted); font-style:italic; text-align:center; padding:14px 0; }
  footer { margin-top:22px; color:var(--muted); font-size:13px; display:flex; gap:12px;
           align-items:center; justify-content:space-between; flex-wrap:wrap; }
  button { min-height:48px; border:0; border-radius:999px; background:var(--coral); color:var(--ink);
           font:inherit; font-weight:700; padding:0 20px; cursor:pointer; }
  @media print {
    body { background:#fff; padding:0; }
    button, .hint { display:none; }
    .day { border-color:#CFC9E8; }
    @page { margin:14mm; }
  }
</style>
</head>
<body>
  <h1>${escapeHtml(labels.weekOf)}</h1>
  <p class="sub">${first} – ${last}${input.person ? ` · ${escapeHtml(input.person)}` : ''}</p>
  <div class="meta">
    ${chips}
  </div>
  <div class="grid">
${days}
  </div>
  <footer>
    <span>${escapeHtml(labels.madeWith)}</span>
    <button onclick="window.print()">${escapeHtml(labels.print)}</button>
  </footer>
  <p class="sub hint" style="margin-top:10px;font-size:13px">${escapeHtml(labels.printHint)}</p>
</body>
</html>
`;
}

/* ------------------------------------------------------------- file handing */

export function timetableFileName(weekStart: ISODate, format: PlanFormat): string {
  return `weekcoach-plan-${weekStart}.${format}`;
}

export function timetableMime(format: PlanFormat): string {
  if (format === 'ics') return 'text/calendar;charset=utf-8';
  if (format === 'csv') return 'text/csv;charset=utf-8';
  return 'text/html;charset=utf-8';
}

/**
 * Build the file and give it to the browser.
 * The printable page opens in a new tab when that is allowed (so Print is one tap
 * away) and falls back to a plain download when a pop-up blocker says no.
 */
export function downloadTimetable(input: TimetableInput, format: PlanFormat): void {
  const body =
    format === 'ics'
      ? icsFromPlan(input)
      : format === 'csv'
        ? csvFromPlan(input)
        : htmlFromPlan(input);
  const mime = timetableMime(format);
  const blob = new Blob([body], { type: mime });

  // Most browsers make a file URL from the blob. Where that is missing (an old
  // browser, or the test environment) fall back to a data URL of the same text.
  const canBlob = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
  const url = canBlob
    ? URL.createObjectURL(blob)
    : `data:${mime};charset=utf-8,${encodeURIComponent(body)}`;
  const release = () => {
    if (canBlob) URL.revokeObjectURL(url);
  };

  if (format === 'html' && globalThis.open) {
    const opened = globalThis.open(url, '_blank', 'noopener');
    if (opened) {
      setTimeout(release, 60_000);
      return;
    }
  }

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = timetableFileName(input.weekStart, format);
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(release, 3000);
}
