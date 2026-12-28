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
});
