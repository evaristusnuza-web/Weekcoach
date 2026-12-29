import type { SupabaseClient } from '@supabase/supabase-js';
import type { Goal, ISODate, Profile } from '../types';
import { newId } from './id';
import {
  DEFAULT_PROFILE,
  TABLES,
  type NewRow,
  type Repository,
  type RowMap,
  type TableName,
} from './repository';

function fail(action: string, error: { message: string } | null): never {
  throw new Error(`${action}: ${error?.message ?? 'unknown error'}`);
}

/**
 * The real database: Supabase Postgres with Row Level Security.
 * Every query filters on user_id, and the database policies make sure a user
 * can only ever touch their own rows (section 8 and 15).
 */
export class SupabaseRepository implements Repository {
  readonly kind = 'supabase' as const;

  constructor(private client: SupabaseClient) {}

  async getProfile(userId: string): Promise<Profile> {
    const { data, error } = await this.client
      .from('profiles')
      .select('id, name, sleep_start, sleep_end, language')
      .eq('id', userId)
      .maybeSingle();
    if (error) fail('read profile', error);
    if (data) return { ...DEFAULT_PROFILE, ...data } as Profile;

    // A trigger normally creates this row. If it is missing, create it here.
    return this.upsertProfile(userId, DEFAULT_PROFILE);
  }

  async upsertProfile(userId: string, patch: Partial<Omit<Profile, 'id'>>): Promise<Profile> {
    const row = { id: userId, ...DEFAULT_PROFILE, ...patch };
    const { data, error } = await this.client.from('profiles').upsert(row).select().single();
    if (error) fail('save profile', error);
    return data as Profile;
  }

  async list<T extends TableName>(table: T, userId: string): Promise<RowMap[T][]> {
    const { data, error } = await this.client
      .from(table)
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: true });
    if (error) fail(`read ${table}`, error);
    return (data ?? []) as RowMap[T][];
  }

  async insert<T extends TableName>(table: T, userId: string, row: NewRow<T>): Promise<RowMap[T]> {
    const payload = { user_id: userId, id: newId(), ...row };
    const { data, error } = await this.client.from(table).insert(payload).select().single();
    if (error) fail(`add to ${table}`, error);
    return data as RowMap[T];
  }

  async insertMany<T extends TableName>(
    table: T,
    userId: string,
    rows: NewRow<T>[],
  ): Promise<RowMap[T][]> {
    if (rows.length === 0) return [];
    const payload = rows.map(row => ({ user_id: userId, id: newId(), ...row }));
    const { data, error } = await this.client.from(table).insert(payload).select();
    if (error) fail(`add to ${table}`, error);
    return (data ?? []) as RowMap[T][];
  }

  async update<T extends TableName>(
    table: T,
    id: string,
    patch: Partial<RowMap[T]>,
  ): Promise<void> {
    const { error } = await this.client
      .from(table)
      .update(patch as Record<string, unknown>)
      .eq('id', id);
    if (error) fail(`update ${table}`, error);
  }

  async remove(table: TableName, id: string): Promise<void> {
    const { error } = await this.client.from(table).delete().eq('id', id);
    if (error) fail(`delete from ${table}`, error);
  }

  async removeMany(table: TableName, ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const { error } = await this.client.from(table).delete().in('id', ids);
    if (error) fail(`delete from ${table}`, error);
  }

  async listGoalsForWeek(userId: string, weekStart: ISODate): Promise<Goal[]> {
    const { data, error } = await this.client
      .from('goals')
      .select('*')
      .eq('user_id', userId)
      .eq('week_start', weekStart);
    if (error) fail('read goals', error);
    return (data ?? []) as Goal[];
  }

  async listBlocksForDates(userId: string, dates: ISODate[]) {
    if (dates.length === 0) return [];
    const { data, error } = await this.client
      .from('plan_blocks')
      .select('*')
      .eq('user_id', userId)
      .in('date', dates);
    if (error) fail('read plan', error);
    return (data ?? []) as RowMap['plan_blocks'][];
  }

  async clearAllTables(userId: string): Promise<void> {
    for (const table of TABLES) {
      const { error } = await this.client.from(table).delete().eq('user_id', userId);
      if (error) fail(`clear ${table}`, error);
    }
  }

  /**
   * Deletes every row the user owns, then the auth account itself through the
   * `delete_my_account` Postgres function defined in supabase/migrations.
   */
  async deleteAccount(userId: string): Promise<void> {
    await this.clearAllTables(userId);
    const { error } = await this.client.rpc('delete_my_account');
    if (error) fail('delete account', error);
  }
}
