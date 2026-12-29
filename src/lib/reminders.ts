/**
 * Daily nudges (version 2's "reminders").
 *
 * A reminder here is deliberately small and honest:
 *  - it only ever runs while the app is open on this device;
 *  - the person presses a button before the browser is ever asked for permission;
 *  - it says what is on today's plan, in numbers, and nothing else.
 *
 * There is no server and no push service, so nothing leaves the phone. If the app
 * is closed at 08:00 the nudge appears the next time it is opened - late, but
 * never invented.
 */
import type { ISODate, PlanBlock } from '../types';

export interface ReminderSettings {
  on: boolean;
  /** "08:00" - the time of day the person wants to be nudged */
  at: string;
  /** the last date a nudge was actually shown, so one day never gets two */
  lastFired?: ISODate;
  /** whether the browser was asked yet, so the request is not spammed */
  asked?: boolean;
}

export const DEFAULT_REMINDER: ReminderSettings = { on: false, at: '08:00' };

/** minutes since midnight, or NaN for anything that is not a clock time. */
function clock(value: string): number {
  const [h, m] = value.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return NaN;
  return h * 60 + m;
}

/** "14:05" as minutes since midnight. */
export function minutesNow(now: Date): number {
  return now.getHours() * 60 + now.getMinutes();
}

export interface Nudge {
  /** true when a reminder should be raised right now */
  due: boolean;
  /** why it is not due, as a translation key */
  reason?: 'off' | 'early' | 'already' | 'unsupported';
}

/**
 * Should a nudge be raised?
 *
 * `supported` is false when the browser has no notifications at all (an older
 * desktop browser), so the screen can say so instead of pressing a dead button.
 */
export function dueReminder(
  settings: ReminderSettings,
  today: ISODate,
  now: Date,
  supported: boolean,
): Nudge {
  if (!settings.on) return { due: false, reason: 'off' };
  if (!supported) return { due: false, reason: 'unsupported' };
  if (settings.lastFired === today) return { due: false, reason: 'already' };
  const at = clock(settings.at);
  if (!Number.isFinite(at)) return { due: false, reason: 'early' };
  if (minutesNow(now) < at) return { due: false, reason: 'early' };
  return { due: true };
}

/**
 * The words for a nudge, kept as a key plus numbers so the screen can translate
 * them. Only schedule facts, never titles or notes - the same rule the coach
 * follows in section 9 of the product document.
 */
export interface NudgeMessage {
  titleKey: string;
  bodyKey: string;
  vars: Record<string, string | number>;
}

export function nudgeMessage(blocks: PlanBlock[], today: ISODate): NudgeMessage {
  const mine = blocks.filter(block => block.date === today);
  const done = mine.filter(block => block.status === 'done').length;
  if (!mine.length)
    return { titleKey: 'reminders.emptyTitle', bodyKey: 'reminders.emptyBody', vars: {} };
  return {
    titleKey: 'reminders.noteTitle',
    bodyKey: done === mine.length ? 'reminders.allDoneBody' : 'reminders.body',
    vars: { total: mine.length, done },
  };
}

/** Clamped, so a hand-edited saved value cannot produce a nonsense time. */
export function saneReminder(input: unknown): ReminderSettings {
  const raw = (
    typeof input === 'object' && input !== null ? input : {}
  ) as Partial<ReminderSettings>;
  // a real clock time, not just something shaped like one: '25:99' is refused
  const at =
    typeof raw.at === 'string' && clock(raw.at) >= 0 && clock(raw.at) < 1440
      ? raw.at
      : DEFAULT_REMINDER.at;
  return {
    on: raw.on === true,
    at,
    lastFired: typeof raw.lastFired === 'string' ? raw.lastFired : undefined,
    asked: raw.asked === true,
  };
}

/** How many minutes until the next nudge, for the "you will be nudged at" line. */
export function minutesUntil(settings: ReminderSettings, now: Date): number | null {
  const at = clock(settings.at);
  if (!Number.isFinite(at)) return null;
  const delta = at - minutesNow(now);
  return delta > 0 ? delta : null;
}
