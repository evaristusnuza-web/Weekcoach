import type { Activity, Goal, ISODate, Obligation, PlanBlock, Profile, Task } from '../types';

/** One entry per table (section 14 of the product document). */
export interface RowMap {
  obligations: Obligation;
  activities: Activity;
  goals: Goal;
  tasks: Task;
  plan_blocks: PlanBlock;
}

export type TableName = keyof RowMap;

/** A row the app wants to create: no id and no user_id yet. */
export type NewRow<T extends TableName> = Omit<RowMap[T], 'id' | 'user_id'> & { id?: string };

export const DEFAULT_PROFILE: Omit<Profile, 'id'> = {
  name: '',
  sleep_start: '23:00',
  sleep_end: '06:30',
  language: 'en',
};

/**
 * Everything the screens need from storage, in one small interface.
 *
 * Two classes follow it:
 *  - SupabaseRepository: a real account, data on your Supabase project.
 *  - LocalRepository: practice mode, data kept on this device only.
 *
 * Keeping the app away from raw database calls makes version 2 (AI coach,
 * reminders) and version 3 (month goals, sharing) easy to add later.
 */
export interface Repository {
  readonly kind: 'supabase' | 'local';

  getProfile(userId: string): Promise<Profile>;
  upsertProfile(userId: string, patch: Partial<Omit<Profile, 'id'>>): Promise<Profile>;

  list<T extends TableName>(table: T, userId: string): Promise<RowMap[T][]>;
  insert<T extends TableName>(table: T, userId: string, row: NewRow<T>): Promise<RowMap[T]>;
  insertMany<T extends TableName>(
    table: T,
    userId: string,
    rows: NewRow<T>[],
  ): Promise<RowMap[T][]>;
  update<T extends TableName>(table: T, id: string, patch: Partial<RowMap[T]>): Promise<void>;
  remove(table: TableName, id: string): Promise<void>;
  removeMany(table: TableName, ids: string[]): Promise<void>;

  /** Only the goals that belong to one week. */
  listGoalsForWeek(userId: string, weekStart: ISODate): Promise<Goal[]>;
  /** Only the plan blocks that fall inside the given dates. */
  listBlocksForDates(userId: string, dates: ISODate[]): Promise<PlanBlock[]>;

  /** Used when the user deletes their account. */
  clearAllTables(userId: string): Promise<void>;
  /** Removes the rows, and the account too when the storage supports it. */
  deleteAccount(userId: string): Promise<void>;
}

export const TABLES: TableName[] = ['obligations', 'activities', 'goals', 'tasks', 'plan_blocks'];
