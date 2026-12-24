import type { Goal, ISODate, Profile } from '../types';
import { newId, safeGet, safeSet } from './id';
import {
  DEFAULT_PROFILE,
  TABLES,
  type NewRow,
  type Repository,
  type RowMap,
  type TableName,
} from './repository';

const STORAGE_KEY = 'weekcoach.local.v1';

interface LocalDB {
  profile: Profile | null;
  obligations: RowMap['obligations'][];
  activities: RowMap['activities'][];
  goals: RowMap['goals'][];
  tasks: RowMap['tasks'][];
  plan_blocks: RowMap['plan_blocks'][];
}

const emptyDB = (): LocalDB => ({
  profile: null,
  obligations: [],
  activities: [],
  goals: [],
  tasks: [],
  plan_blocks: [],
});

/**
 * Practice mode: the same shape as the database, stored in localStorage.
 * No sign-up needed, and it works with no internet at all.
 */
export class LocalRepository implements Repository {
  readonly kind = 'local' as const;
  private db: LocalDB;

  constructor(private storage: Storage = globalThis.localStorage ?? memoryStorage()) {
    this.db = { ...emptyDB(), ...safeGet<Partial<LocalDB>>(storage, STORAGE_KEY, {}) };
  }

  private persist() {
    safeSet(this.storage, STORAGE_KEY, this.db);
  }

  async getProfile(userId: string): Promise<Profile> {
    if (!this.db.profile) {
      this.db.profile = { id: userId, ...DEFAULT_PROFILE };
      this.persist();
    }
    return this.db.profile;
  }

  async upsertProfile(userId: string, patch: Partial<Omit<Profile, 'id'>>): Promise<Profile> {
    const base = await this.getProfile(userId);
    this.db.profile = { ...base, ...patch, id: userId };
    this.persist();
    return this.db.profile;
  }

  async list<T extends TableName>(table: T, _userId: string): Promise<RowMap[T][]> {
    const rows = (this.db as unknown as Record<string, RowMap[T][]>)[table];
    return [...rows];
  }

  async insert<T extends TableName>(table: T, userId: string, row: NewRow<T>): Promise<RowMap[T]> {
    const full = { ...row, id: row.id ?? newId(), user_id: userId } as RowMap[T];
    (this.db[table] as RowMap[T][]).push(full);
    this.persist();
    return full;
  }

  async insertMany<T extends TableName>(
    table: T,
    userId: string,
    rows: NewRow<T>[],
  ): Promise<RowMap[T][]> {
    return Promise.all(rows.map(row => this.insert(table, userId, row)));
  }

  async update<T extends TableName>(
    table: T,
    id: string,
    patch: Partial<RowMap[T]>,
  ): Promise<void> {
    const rows = this.db[table] as RowMap[T][];
    const index = rows.findIndex(row => row.id === id);
    if (index === -1) return;
    rows[index] = { ...rows[index], ...patch };
    this.persist();
  }

  async remove(table: TableName, id: string): Promise<void> {
    this.db[table] = (this.db[table] as { id: string }[]).filter(row => row.id !== id) as never;
    this.persist();
  }

  async removeMany(table: TableName, ids: string[]): Promise<void> {
    const gone = new Set(ids);
    this.db[table] = (this.db[table] as { id: string }[]).filter(row => !gone.has(row.id)) as never;
    this.persist();
  }

  async listGoalsForWeek(userId: string, weekStart: ISODate): Promise<Goal[]> {
    const goals = await this.list('goals', userId);
    return goals.filter(goal => goal.week_start === weekStart);
  }

  async listBlocksForDates(userId: string, dates: ISODate[]) {
    const wanted = new Set(dates);
    const blocks = await this.list('plan_blocks', userId);
    return blocks.filter(block => wanted.has(block.date));
  }

  async clearAllTables(userId: string): Promise<void> {
    for (const table of TABLES) this.db[table] = [] as never;
    this.db.profile = null;
    void userId;
    this.persist();
  }

  async deleteAccount(userId: string): Promise<void> {
    await this.clearAllTables(userId);
    try {
      this.storage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    this.db = emptyDB();
  }
}

/** Used when a browser blocks localStorage, so the app never crashes. */
function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => (map.has(k) ? (map.get(k) as string) : null),
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  } as Storage;
}
