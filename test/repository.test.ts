import { beforeEach, describe, expect, it } from 'vitest';
import { LocalRepository } from '../src/data/localRepository';

/**
 * The practice-mode store. The same shape is used by Supabase, so these tests
 * describe what the screens expect from any database.
 */
const USER = 'user-a';
const WEEK = '2026-12-21';

describe('the local repository', () => {
  let repo: LocalRepository;

  beforeEach(() => {
    localStorage.clear();
    repo = new LocalRepository();
  });

  it('creates a profile with kind defaults', async () => {
    const profile = await repo.getProfile(USER);
    expect(profile.id).toBe(USER);
    expect(profile.sleep_start).toBe('23:00');
    expect(profile.sleep_end).toBe('06:30');
    expect(profile.language).toBe('en');

    const updated = await repo.upsertProfile(USER, { name: 'Amina', language: 'fr' });
    expect(updated.name).toBe('Amina');
    expect(updated.language).toBe('fr');
    expect((await repo.getProfile(USER)).name).toBe('Amina');
  });

  it('stores a duty with its days and times', async () => {
    const created = await repo.insert('obligations', USER, {
      title: 'Classes',
      days: [0, 2, 4],
      start_time: '08:00',
      end_time: '13:00',
    });
    expect(created.user_id).toBe(USER);

    const list = await repo.list('obligations', USER);
    expect(list).toHaveLength(1);
    expect(list[0].days).toEqual([0, 2, 4]);

    await repo.update('obligations', created.id, { title: 'Lectures' });
    expect((await repo.list('obligations', USER))[0].title).toBe('Lectures');

    await repo.remove('obligations', created.id);
    expect(await repo.list('obligations', USER)).toHaveLength(0);
  });

  it('lets a deleted row come back for the undo button', async () => {
    const goal = await repo.insert('goals', USER, {
      week_start: WEEK,
      title: 'Revise maths',
      priority: 1,
    });
    await repo.remove('goals', goal.id);
    expect(await repo.listGoalsForWeek(USER, WEEK)).toHaveLength(0);

    // Undo puts the row back with the same id, only the owner is set again.
    const { user_id: _dropUser, ...rest } = goal;
    void _dropUser;
    await repo.insert('goals', USER, rest as never);
    const back = await repo.listGoalsForWeek(USER, WEEK);
    expect(back).toHaveLength(1);
    expect(back[0].id).toBe(goal.id);
  });

  it('keeps goals apart by week, and plan blocks apart by date', async () => {
    await repo.insert('goals', USER, { week_start: WEEK, title: 'This week', priority: 1 });
    await repo.insert('goals', USER, { week_start: '2026-12-28', title: 'Next week', priority: 2 });
    expect(await repo.listGoalsForWeek(USER, WEEK)).toHaveLength(1);

    const block = await repo.insert('plan_blocks', USER, {
      type: 'goal_task',
      source_id: 't1',
      title: 'Algebra',
      date: WEEK,
      start_time: '09:00',
      end_time: '10:00',
      status: 'planned',
      moved: false,
    });
    expect(await repo.listBlocksForDates(USER, [WEEK])).toHaveLength(1);
    expect(await repo.listBlocksForDates(USER, ['2026-12-27'])).toHaveLength(0);

    await repo.update('plan_blocks', block.id, { status: 'done' });
    expect((await repo.listBlocksForDates(USER, [WEEK]))[0].status).toBe('done');
  });

  it('inserts many blocks in one go, the way the planner does', async () => {
    const rows = Array.from({ length: 12 }, (_, index) => ({
      type: 'activity' as const,
      source_id: `a${index}`,
      title: `Item ${index}`,
      date: WEEK,
      start_time: '07:00',
      end_time: '08:00',
      status: 'planned' as const,
      moved: false,
    }));
    await repo.insertMany('plan_blocks', USER, rows);
    expect(await repo.list('plan_blocks', USER)).toHaveLength(12);

    await repo.removeMany(
      'plan_blocks',
      (await repo.list('plan_blocks', USER)).slice(0, 5).map(b => b.id),
    );
    expect(await repo.list('plan_blocks', USER)).toHaveLength(7);
  });

  it('clears everything when the account is deleted', async () => {
    await repo.insert('obligations', USER, {
      title: 'Classes',
      days: [0],
      start_time: '08:00',
      end_time: '12:00',
    });
    await repo.upsertProfile(USER, { name: 'Amina' });
    await repo.deleteAccount(USER);
    expect(await repo.list('obligations', USER)).toHaveLength(0);
    expect((await repo.getProfile(USER)).name).toBe('');
  });
});
