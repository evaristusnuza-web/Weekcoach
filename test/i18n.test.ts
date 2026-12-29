/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en';
import { fr } from '../src/i18n/fr';

/**
 * Two cheap checks that catch the mistakes this project actually made:
 *  1. English and French must hold exactly the same keys.
 *  2. Every t('some.key') written in the app must really exist in both dictionaries.
 *
 * A missing key does not crash anything — it silently prints the key on the screen.
 * That is exactly how `goals.goalProgress` once showed up as the text
 * "goals.goalProgress" on two screens, which is why this test exists.
 */
function flatten(value: Record<string, unknown>, prefix = ''): string[] {
  const out: string[] = [];
  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    const isGroup = child && typeof child === 'object' && !Array.isArray(child);
    if (isGroup) out.push(...flatten(child as Record<string, unknown>, path));
    else out.push(path);
  }
  return out;
}

/** All app source files, read as plain text by Vite (no extra packages needed). */
const sources = import.meta.glob('../src/**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const enKeys = flatten(en as unknown as Record<string, unknown>);
const frKeys = flatten(fr as unknown as Record<string, unknown>);

/** t('a.b'), t('a.b', {...}) and tList('a.b') — literal keys only. */
const used = new Set<string>();
for (const text of Object.values(sources)) {
  for (const match of text.matchAll(/\bt(?:List)?\(\s*'([a-zA-Z0-9_.]+)'/g)) used.add(match[1]);
}

describe('the dictionaries', () => {
  it('read more than a handful of files, so a broken scan cannot pass by mistake', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(20);
    expect(used.size).toBeGreaterThan(150);
    expect(enKeys.length).toBeGreaterThan(150);
  });

  it('hold the same keys in English and French', () => {
    expect(enKeys.filter(key => !frKeys.includes(key))).toEqual([]);
    expect(frKeys.filter(key => !enKeys.includes(key))).toEqual([]);
  });

  it('cover every key the app asks for', () => {
    expect([...used].filter(key => !enKeys.includes(key))).toEqual([]);
    expect([...used].filter(key => !frKeys.includes(key))).toEqual([]);
  });

  /**
   * The scan above only sees `t('a.key')` written out in full. These keys are
   * built from data - a role name, a learned tag, a problem code from the import
   * - so they are listed here instead. If one is renamed in the code and not in
   * the dictionaries, this test says so before a user ever sees a bare key.
   */
  it('hold the keys the app builds at run time', () => {
    const dynamic = [
      // lib/estimate.ts: the ways out of an over-full week
      'estimate.fixMove',
      'estimate.fixSplit',
      'estimate.fixDrop',
      'estimate.fixRest',
      // lib/estimate.ts: the reasons behind the plan-quality score
      'estimate.qOver',
      'estimate.qFits',
      'estimate.qSpread',
      'estimate.qPiled',
      'estimate.qMissingDuties',
      'estimate.qAir',
      'estimate.qNoAir',
      'estimate.qNoFun',
      'estimate.qFun',
      'estimate.qNoTasks',
      'estimate.qProtected',
      'estimate.qDone',
      'estimate.qNeutral',
      // lib/ics.ts: what went wrong with a file
      'import.notCalendar',
      'import.noStart',
      'import.badDate',
      'import.noTitle',
      'import.notWeekly',
      'import.empty',
      'import.badColumns',
      'import.unknown',
      // lib/memory.ts: what the app wrote down
      'ai.fact.stated',
      'ai.fact.weekDip',
      'ai.fact.longer',
      'ai.fact.shorter',
      'ai.fact.morningPeak',
      'ai.fact.eveningPeak',
      'ai.fact.noRest',
      // lib/rules.ts: the sentences built from the protected rules
      'rules.eveningSentence',
      'rules.morningSentence',
      'rules.dayOffSentence',
      'rules.maxItemsSentence',
      'rules.peakSentence',
      // screens: lists that come from data
      'nav.rules',
      'nav.ai',
      'ai.roles.student',
      'ai.roles.worker',
      'ai.roles.student_worker',
      'ai.roles.carer',
      'ai.roles.freelance',
      'ai.roles.other',
      'ai.tagsList.morning_peak',
      'ai.tagsList.evening_peak',
      'ai.tagsList.underestimates',
      'ai.tagsList.friday_dip',
      'ai.tagsList.weekend_work',
      'ai.tagsList.no_rest',
      'ai.tagsList.steady',
      // goals: the four spans are looked up by name, and a period is named at run time
      'goals.spans.week',
      'goals.spans.month',
      'goals.spans.quarter',
      'goals.spans.year',
      // lib/reminders.ts: the words of a nudge, translated when it is shown
      'reminders.noteTitle',
      'reminders.body',
      'reminders.allDoneBody',
      'reminders.emptyTitle',
      'reminders.emptyBody',
      // lib/ratings.ts: the five levels of "how did it feel"
      'ratings.rough',
      'ratings.hard',
      'ratings.okay',
      'ratings.good',
      'ratings.great',
      // components/Ratings.tsx: the reading of a week depends on its average
      'ratings.weekGreat',
      'ratings.weekGood',
      'ratings.weekMixed',
      'ratings.weekHard',
      'ratings.weekRough',
    ];
    const missingEn = dynamic.filter(key => !enKeys.includes(key));
    const missingFr = dynamic.filter(key => !frKeys.includes(key));
    expect({ missingEn, missingFr }).toEqual({ missingEn: [], missingFr: [] });
  });

  it('lists every role and tag in both dictionaries, as the screens read them', () => {
    const roles = ['student', 'worker', 'student_worker', 'carer', 'freelance', 'other'];
    const tags = [
      'morning_peak',
      'evening_peak',
      'underestimates',
      'friday_dip',
      'weekend_work',
      'no_rest',
      'steady',
    ];
    expect(roles.every(role => enKeys.includes(`ai.roles.${role}`))).toBe(true);
    expect(roles.every(role => frKeys.includes(`ai.roles.${role}`))).toBe(true);
    expect(tags.every(tag => enKeys.includes(`ai.tagsList.${tag}`))).toBe(true);
    expect(tags.every(tag => frKeys.includes(`ai.tagsList.${tag}`))).toBe(true);
  });
});
