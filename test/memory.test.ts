/**
 * The device-only memory behind the AI Profile screen (version 3).
 * Every fact here comes from a number the person's own week produced.
 */
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_AI_PROFILE,
  LIFE_ROLES,
  observedFacts,
  profileTags,
  saneProfile,
  statedFact,
  type AIProfile,
} from '../src/lib/memory';
import type { PlanBlock } from '../src/types';

const MONDAY = '2026-12-21';
const TODAY = '2026-12-24';

function block(over: Partial<PlanBlock> = {}): PlanBlock {
  return {
    id: `b${Math.random().toString(36).slice(2, 7)}`,
    user_id: 'u1',
    type: 'goal_task',
    source_id: 't1',
    title: 'Reading',
    date: MONDAY,
    start_time: '09:00',
    end_time: '11:00',
    status: 'done',
    moved: false,
    ...over,
  };
}

describe('saneProfile', () => {
  it('starts from the defaults when nothing was saved', () => {
    expect(saneProfile(undefined)).toEqual({ ...DEFAULT_AI_PROFILE, facts: [] });
    expect(saneProfile('not an object')).toEqual({ ...DEFAULT_AI_PROFILE, facts: [] });
  });

  it('keeps a real profile', () => {
    const saved: AIProfile = {
      ...DEFAULT_AI_PROFILE,
      role: 'student_worker',
      about: 'exams in May',
      weeksStudied: 4,
    };
    expect(saneProfile(saved)).toMatchObject({ role: 'student_worker', weeksStudied: 4 });
  });

  it('throws away a role that does not exist', () => {
    expect(saneProfile({ role: 'wizard' }).role).toBe('');
    expect(saneProfile({ role: 'carer' }).role).toBe('carer');
  });

  it('drops facts that are not facts, and pauses nothing by default', () => {
    const messy = {
      facts: [
        { id: 'a', key: 'ai.fact.longer', source: 'learned', vars: { percent: 125 } },
        { id: 'b', source: 'learned' }, // no key
        'nonsense',
        null,
      ],
    } as unknown as Partial<AIProfile>;
    const clean = saneProfile(messy);
    expect(clean.facts).toHaveLength(1);
    expect(clean.facts[0]).toMatchObject({ key: 'ai.fact.longer', on: true });
  });

  it('cuts a very long "about" instead of letting it fill a screen', () => {
    expect(saneProfile({ about: 'x'.repeat(5000) }).about).toHaveLength(2000);
  });

  it('knows every role it accepts', () => {
    expect(LIFE_ROLES).toContain('student_worker');
    expect(LIFE_ROLES.every(role => saneProfile({ role }).role === role)).toBe(true);
  });
});

describe('statedFact', () => {
  it("keeps the person's own words, trimmed and capped", () => {
    const fact = statedFact('  Sundays are for my family  ', TODAY);
    expect(fact).toMatchObject({
      source: 'stated',
      key: 'ai.fact.stated',
      text: 'Sundays are for my family',
      on: true,
      addedAt: TODAY,
    });
    expect(fact.id.length).toBeGreaterThan(4);
  });

  it('gives two facts two ids', () => {
    expect(statedFact('a', TODAY).id).not.toBe(statedFact('a', TODAY).id);
  });
});

describe('observedFacts', () => {
  it('says nothing about an empty week', () => {
    expect(observedFacts({ blocks: [], sleepStart: '23:00', sleepEnd: '06:30' }, TODAY)).toEqual(
      [],
    );
  });

  it('notices a day where half the plan fell over', () => {
    const blocks = [
      block({ id: 'a', date: '2026-12-25', status: 'planned' }),
      block({ id: 'b', date: '2026-12-25', status: 'planned' }),
      block({ id: 'c', date: '2026-12-25', status: 'done' }),
      block({ id: 'd', date: '2026-12-25', status: 'done' }),
    ];
    const facts = observedFacts({ blocks, sleepStart: '23:00', sleepEnd: '06:30' }, TODAY);
    const dip = facts.find(fact => fact.key === 'ai.fact.weekDip');
    expect(dip?.vars).toMatchObject({ weekday: 4, percent: 50 }); // Friday
  });

  it('will not claim a pattern from one block', () => {
    const facts = observedFacts(
      {
        blocks: [block({ status: 'planned' }), block({ status: 'done' })],
        sleepStart: '23:00',
        sleepEnd: '06:30',
      },
      TODAY,
    );
    expect(facts.some(fact => fact.key === 'ai.fact.weekDip')).toBe(false);
  });

  it('repeats back the size it learned', () => {
    const facts = observedFacts(
      {
        blocks: [block()],
        sleepStart: '23:00',
        sleepEnd: '06:30',
        factors: [{ type: 'goal_task', factor: 1.25, samples: 4 }],
        typeNames: { obligation: 'Duty', goal_task: 'Goal task', activity: 'Fun' },
      },
      TODAY,
    );
    const longer = facts.find(fact => fact.key === 'ai.fact.longer');
    expect(longer?.vars).toMatchObject({ type: 'Goal task', percent: 125, samples: 4 });
  });

  it('guesses morning or evening from when the finished work happened', () => {
    const morning = observedFacts(
      {
        blocks: [
          block({ start_time: '07:00', end_time: '08:00' }),
          block({ start_time: '08:00', end_time: '09:00' }),
          block({ start_time: '09:00', end_time: '10:00' }),
        ],
        sleepStart: '23:00',
        sleepEnd: '07:00',
      },
      TODAY,
    );
    expect(morning.some(fact => fact.key === 'ai.fact.morningPeak')).toBe(true);

    const evening = observedFacts(
      {
        blocks: [
          block({ start_time: '18:00', end_time: '19:00' }),
          block({ start_time: '19:00', end_time: '20:00' }),
          block({ start_time: '20:00', end_time: '21:00' }),
        ],
        sleepStart: '23:00',
        sleepEnd: '07:00',
      },
      TODAY,
    );
    expect(evening.some(fact => fact.key === 'ai.fact.eveningPeak')).toBe(true);
  });

  it('notices a week with no room in it', () => {
    const facts = observedFacts(
      {
        blocks: [
          block({ start_time: '07:00', end_time: '22:00' }),
          block({ date: '2026-12-22', start_time: '07:00', end_time: '22:00' }),
          block({ date: '2026-12-23', start_time: '07:00', end_time: '22:00' }),
          block({ date: '2026-12-24', start_time: '07:00', end_time: '22:00' }),
        ],
        sleepStart: '23:00',
        sleepEnd: '06:30',
      },
      TODAY,
    );
    expect(facts.some(fact => fact.key === 'ai.fact.noRest')).toBe(true);
  });
});

describe('profileTags', () => {
  it('turns switched-on facts into chips', () => {
    const profile: AIProfile = {
      ...DEFAULT_AI_PROFILE,
      facts: [
        {
          id: 'f1',
          source: 'learned',
          key: 'ai.fact.longer',
          vars: {},
          on: true,
          addedAt: TODAY,
        },
        {
          id: 'f2',
          source: 'learned',
          key: 'ai.fact.weekDip',
          vars: { weekday: 4 },
          on: true,
          addedAt: TODAY,
        },
      ],
    };
    const tags = profileTags(profile, { blocks: [], sleepStart: '23:00', sleepEnd: '06:30' });
    expect(tags).toContain('underestimates');
    expect(tags).toContain('friday_dip');
  });

  it('ignores a chip the person switched off', () => {
    const profile: AIProfile = {
      ...DEFAULT_AI_PROFILE,
      facts: [
        {
          id: 'f1',
          source: 'learned',
          key: 'ai.fact.longer',
          vars: {},
          on: false,
          addedAt: TODAY,
        },
      ],
    };
    expect(profileTags(profile, { blocks: [], sleepStart: '23:00', sleepEnd: '06:30' })).toEqual(
      [],
    );
  });

  it('notices work that lands at the weekend', () => {
    const tags = profileTags(DEFAULT_AI_PROFILE, {
      blocks: [block({ date: '2026-12-26' })],
      sleepStart: '23:00',
      sleepEnd: '06:30',
    });
    expect(tags).toContain('weekend_work');
  });

  it('calls a quiet, steady week steady', () => {
    const tags = profileTags(DEFAULT_AI_PROFILE, {
      blocks: [block()],
      sleepStart: '23:00',
      sleepEnd: '06:30',
    });
    expect(tags).toEqual(['steady']);
  });
});
