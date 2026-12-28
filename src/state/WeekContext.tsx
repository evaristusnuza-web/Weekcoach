import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useRef,
  type ReactNode,
} from 'react';
import { repository } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { useUI } from './UIContext';
import { languageChosen, useI18n } from '../i18n';
import {
  makePlan,
  type PlannerActivity,
  type PlannerObligation,
  type PlannerTask,
} from '../lib/planner';
import { goalShowsIn, goalWeekStartFor } from '../lib/goals';
import { factorTable } from '../lib/coach';
import {
  DEFAULT_AI_PROFILE,
  observedFacts,
  saneProfile,
  statedFact,
  type AIProfile,
} from '../lib/memory';
import { dueReminder, nudgeMessage, type NudgeMessage } from '../lib/reminders';
import { isRating, saneRatings, type Rating, type RatingMap } from '../lib/ratings';
import { addDays, durationMinutes, mondayOf, toMinutes, todayISO, weekDates } from '../lib/time';
import type { TableName } from '../data/repository';
import type { UnplacedItem } from '../types';
import type {
  Activity,
  BlockType,
  Goal,
  GoalPeriod,
  ISODate,
  Obligation,
  PlanBlock,
  Priority,
  Profile,
  Task,
  Weekday,
} from '../types';

/** Section 5: "Add up to five goals". */
export const MAX_GOALS = 5;

type Row = { id: string; user_id?: string } & Record<string, unknown>;

/** What the last run of the planner could not fit (section 13: "Too much to fit"). */
export interface PlanReport {
  madeAt: string;
  unplaced: UnplacedItem[];
}

/** Last data we managed to load, so an offline phone still shows the plan (section 8). */
const snapshotKey = (userId: string) => `weekcoach.snapshot.${userId}`;

/**
 * How long a block actually took, in minutes, after the person ticked it.
 * Device-only on purpose: it is a habit measurement, not something to sync,
 * and it is what the coach learns from (src/lib/coach.ts).
 */
const actualKey = (userId: string) => `weekcoach.actual.${userId}`;
const aiKey = (userId: string) => `weekcoach.ai.${userId}`;
const ratingsKey = (userId: string) => `weekcoach.ratings.${userId}`;

/**
 * The small part of the browser notification API this app uses, written out here
 * instead of pulled from a package. The app has to keep working where it is
 * missing - older browsers, and the test environment - and that is normal.
 */
interface Notifier {
  permission: string;
  new (title: string, options?: { body?: string }): unknown;
}
const notifier = (globalThis as { Notification?: Notifier }).Notification;

interface Snapshot {
  at: string;
  profile: Profile;
  obligations: Obligation[];
  activities: Activity[];
  goals: Goal[];
  tasks: Task[];
  blocks: PlanBlock[];
}

const reportKey = (userId: string, weekStart: ISODate) => `weekcoach.report.${userId}.${weekStart}`;

export function readReport(userId: string, weekStart: ISODate): PlanReport | null {
  try {
    const raw = localStorage.getItem(reportKey(userId, weekStart));
    return raw ? (JSON.parse(raw) as PlanReport) : null;
  } catch {
    return null;
  }
}

interface WeekValue {
  loading: boolean;
  ready: boolean;
  planning: boolean;
  weekStart: ISODate;
  dates: ISODate[];
  today: ISODate;

  profile: Profile | null;
  obligations: Obligation[];
  activities: Activity[];
  goals: Goal[]; // goals of the week on screen
  allGoals: Goal[]; // every goal on this account, whatever period it covers
  tasks: Task[]; // tasks that belong to those goals
  blocks: PlanBlock[]; // plan blocks inside the week on screen
  allBlocks: PlanBlock[]; // every block, used for the streak

  setWeek(delta: number): void;
  gotoThisWeek(): void;
  reload(): Promise<void>;
  saveProfile(patch: Partial<Omit<Profile, 'id'>>): Promise<void>;

  saveObligation(input: {
    id?: string;
    title: string;
    days: Weekday[];
    start_time: string;
    end_time: string;
  }): Promise<boolean>;
  removeObligation(id: string): Promise<void>;

  saveActivity(input: {
    id?: string;
    title: string;
    times_per_week: number;
    duration_minutes: number;
  }): Promise<boolean>;
  removeActivity(id: string): Promise<void>;

  saveGoal(input: {
    id?: string;
    title: string;
    priority: Priority;
    /** version 3: how long this goal runs. Missing keeps the old value. */
    period?: GoalPeriod;
  }): Promise<boolean>;
  removeGoal(id: string): Promise<void>;

  saveTask(input: {
    id?: string;
    goal_id: string;
    title: string;
    duration_minutes: number;
  }): Promise<boolean>;
  removeTask(id: string): Promise<void>;

  generatePlan(): Promise<void>;
  planReport: PlanReport | null;
  setBlockStatus(id: string, status: 'planned' | 'done'): Promise<void>;
  moveBlock(id: string, date: ISODate): Promise<void>;
  setBlockTimes(id: string, start: string, end: string): Promise<void>;
  removeBlock(id: string): Promise<void>;
  blocksOn(date: ISODate): PlanBlock[];

  exportData(): void;
  wipeEverything(): Promise<void>;

  /** blockId -> real minutes, from the "how long did it take?" question */
  actuals: Record<string, number>;
  markActual(id: string, minutes: number): void;
  clearActuals(): void;

  /** the AI profile: what the app knows, on this device (version 3) */
  ai: AIProfile;
  setAI(patch: Partial<AIProfile>): void;
  addStatedFact(text: string): void;
  toggleFact(id: string): void;
  removeFact(id: string): void;
  /** look at this week again and write down what it shows */
  studyWeek(): void;
  resetAI(): void;

  /** version 3: how the week actually felt, day by day */
  ratings: RatingMap;
  /** rate a day, or pass null to take the answer back */
  rateDay(date: ISODate, rating: Rating | null): void;
  /** the words of the nudge that went out today, so the screen can show them */
  lastNudge: NudgeMessage | null;
}

const WeekContext = createContext<WeekValue | null>(null);

const emptyProfile = (userId: string): Profile => ({
  id: userId,
  name: '',
  sleep_start: '23:00',
  sleep_end: '06:30',
  language: 'en',
});

export function WeekProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { toast, online, rules, coach, reminder, setReminder } = useUI();
  const { t, tList, dayNames, lang, setLang } = useI18n();
  const userId = user?.id ?? null;

  const [loading, setLoading] = useState(true);
  const [actuals, setActuals] = useState<Record<string, number>>({});
  const [ai, setAIState] = useState<AIProfile>(DEFAULT_AI_PROFILE);
  const aiRef = useRef<AIProfile>(DEFAULT_AI_PROFILE);
  aiRef.current = ai;
  /** version 3: how each day of the week actually felt, 1 to 5 */
  const [ratings, setRatings] = useState<RatingMap>({});
  const ratingsRef = useRef<RatingMap>({});
  ratingsRef.current = ratings;
  /** the words of the nudge that went out today, so a screen can show them */
  const [lastNudge, setLastNudge] = useState<NudgeMessage | null>(null);
  const profileRef = useRef<Profile | null>(null);
  const [ready, setReady] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [profile, setProfileState] = useState<Profile | null>(null);
  /**
   * The same setter, with one extra job: remember the value in a ref, so the
   * "study this week" callback below always reads the current sleep window
   * instead of the one from the render it was created in.
   */
  const setProfile = useCallback(
    (next: Profile | null | ((p: Profile | null) => Profile | null)) => {
      setProfileState(prev => {
        const value = typeof next === 'function' ? next(prev) : next;
        profileRef.current = value;
        return value;
      });
    },
    [],
  );
  const [obligations, setObligations] = useState<Obligation[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [allGoals, setAllGoals] = useState<Goal[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [allBlocks, setAllBlocks] = useState<PlanBlock[]>([]);
  const [weekStart, setWeekStart] = useState<ISODate>(() => mondayOf(todayISO()));
  const [planReport, setPlanReport] = useState<PlanReport | null>(null);
  const adoptedLang = useRef(false);

  const dates = useMemo(() => weekDates(weekStart), [weekStart]);
  const today = todayISO();
  const blocks = useMemo(
    () => allBlocks.filter(block => dates.includes(block.date)),
    [allBlocks, dates],
  );

  const blocksOn = useCallback(
    (date: ISODate) =>
      allBlocks
        .filter(block => block.date === date)
        .sort((a, b) => toMinutes(a.start_time) - toMinutes(b.start_time)),
    [allBlocks],
  );

  /**
   * Cloud mode needs internet before writing anything.
   * Practice mode always works - it only touches this device (section 15).
   */
  const canWrite = useCallback(() => {
    if (repository.kind === 'supabase' && !online) {
      toast({ message: t('profile.offlineBanner'), tone: 'error', duration: 6000 });
      return false;
    }
    return true;
  }, [online, t, toast]);

  /** Section 15: "Save failed: keep what the user typed and offer to try again." */
  const saveFailed = useCallback(
    (retry?: () => void) =>
      toast({
        message: t('profile.saveFailed'),
        tone: 'error',
        duration: 7000,
        actionLabel: retry ? t('common.retry') : undefined,
        onAction: retry,
      }),
    [t, toast],
  );

  const reload = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const [nextProfile, storedObligations, storedActivities, allGoals, allTasks, storedBlocks] =
        await Promise.all([
          repository.getProfile(userId),
          repository.list('obligations', userId),
          repository.list('activities', userId),
          repository.list('goals', userId),
          repository.list('tasks', userId),
          repository.list('plan_blocks', userId),
        ]);
      // a month goal shows in every week of its month; a week goal only its own
      const weekGoals = allGoals.filter(goal => goalShowsIn(goal, weekStart));
      const goalIds = new Set(weekGoals.map(goal => goal.id));
      setProfile(nextProfile);
      setObligations(storedObligations);
      setActivities(storedActivities);
      setGoals(weekGoals);
      setAllGoals(allGoals);
      setTasks(allTasks.filter(task => goalIds.has(task.goal_id)));
      setAllBlocks(storedBlocks);
      setPlanReport(readReport(userId, weekStart));
      setReady(true);
      try {
        const snapshot: Snapshot = {
          at: new Date().toISOString(),
          profile: nextProfile,
          obligations: storedObligations,
          activities: storedActivities,
          goals: allGoals,
          tasks: allTasks,
          blocks: storedBlocks,
        };
        localStorage.setItem(snapshotKey(userId), JSON.stringify(snapshot));
      } catch {
        /* a full storage box must not break the app */
      }

      // A returning user gets the language saved on their account - but never
      // over a language this person already picked on this device.
      if (!adoptedLang.current && nextProfile.language) {
        adoptedLang.current = true;
        if (!languageChosen() && nextProfile.language !== lang) setLang(nextProfile.language);
      }
    } catch {
      // Section 15: no internet -> show the last loaded plan and explain the rest.
      const shown = useLastSnapshot(userId);
      if (shown) {
        toast({ message: t('profile.offlineBanner'), tone: 'error', duration: 7000 });
      } else {
        saveFailed(() => void reload());
      }
    } finally {
      setLoading(false);
    }
  }, [userId, weekStart, saveFailed, toast, t, lang, setLang]);

  /** Paint the stored snapshot; true when there was one to show. */
  function useLastSnapshot(id: string): boolean {
    try {
      const raw = localStorage.getItem(snapshotKey(id));
      if (!raw) return false;
      const snapshot = JSON.parse(raw) as Snapshot;
      const weekGoals = snapshot.goals.filter(goal => goalShowsIn(goal, weekStart));
      const goalIds = new Set(weekGoals.map(goal => goal.id));
      setProfile(snapshot.profile);
      setObligations(snapshot.obligations ?? []);
      setActivities(snapshot.activities ?? []);
      setGoals(weekGoals);
      setAllGoals(snapshot.goals);
      setTasks((snapshot.tasks ?? []).filter(task => goalIds.has(task.goal_id)));
      setAllBlocks(snapshot.blocks ?? []);
      setReady(true);
      return true;
    } catch {
      return false;
    }
  }

  // A different week means a different planner report.
  useEffect(() => {
    if (userId) setPlanReport(readReport(userId, weekStart));
  }, [userId, weekStart]);

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      setObligations([]);
      setActivities([]);
      setGoals([]);
      setTasks([]);
      setAllBlocks([]);
      setReady(false);
      setLoading(false);
      return;
    }
    void reload();
  }, [userId, reload]);

  /* ------------------------- account ------------------------- */
  const saveProfile = useCallback(
    async (patch: Partial<Omit<Profile, 'id'>>) => {
      if (!userId || !canWrite()) return;
      setProfile(current => ({ ...(current ?? emptyProfile(userId)), ...patch }));
      try {
        setProfile(await repository.upsertProfile(userId, patch));
        toast({ message: t('common.saved'), tone: 'success' });
      } catch {
        saveFailed(() => void saveProfile(patch));
      }
    },
    [userId, canWrite, toast, t, saveFailed],
  );

  /* --------------------- undo for deletes -------------------- */
  const restoreRows = useCallback(
    async (rows: { table: TableName; row: Row }[]) => {
      if (!userId) return;
      try {
        // Sorted so a parent (goal) is put back before its children (tasks, blocks).
        const order: TableName[] = ['goals', 'tasks', 'obligations', 'activities', 'plan_blocks'];
        const sorted = [...rows].sort((a, b) => order.indexOf(a.table) - order.indexOf(b.table));
        for (const { table, row } of sorted) {
          const { user_id: _dropUser, ...rest } = row;
          void _dropUser;
          await repository.insert(table, userId, rest as never);
        }
        await reload();
        toast({ message: t('common.undone'), tone: 'success' });
      } catch {
        saveFailed();
      }
    },
    [userId, reload, toast, t, saveFailed],
  );

  const undoableDelete = useCallback(
    (message: string, rows: { table: TableName; row: Row }[]) =>
      toast({
        message,
        actionLabel: t('common.undo'),
        onAction: () => void restoreRows(rows),
        duration: 7000,
      }),
    [toast, t, restoreRows],
  );

  /* -------------------------- duties ------------------------- */
  const saveObligation = useCallback<WeekValue['saveObligation']>(
    async input => {
      if (!userId || !canWrite()) return false;
      const payload = {
        title: input.title.trim(),
        days: input.days,
        start_time: input.start_time,
        end_time: input.end_time,
      };
      try {
        if (input.id) await repository.update('obligations', input.id, payload);
        else await repository.insert('obligations', userId, payload);
        await reload();
        toast({ message: t('common.saved'), tone: 'success' });
        return true;
      } catch {
        saveFailed(() => void saveObligation(input));
        return false;
      }
    },
    [userId, canWrite, reload, toast, t, saveFailed],
  );

  const removeObligation = useCallback(
    async (id: string) => {
      if (!userId || !canWrite()) return;
      const gone = obligations.find(item => item.id === id);
      if (!gone) return;
      const related = allBlocks.filter(block => block.source_id === id);
      try {
        if (related.length)
          await repository.removeMany(
            'plan_blocks',
            related.map(b => b.id),
          );
        await repository.remove('obligations', id);
        await reload();
        undoableDelete(t('setup.deletedDuty'), [
          { table: 'obligations', row: gone as unknown as Row },
          ...related.map(row => ({ table: 'plan_blocks' as const, row: row as unknown as Row })),
        ]);
      } catch {
        saveFailed(() => void removeObligation(id));
      }
    },
    [userId, canWrite, obligations, allBlocks, reload, undoableDelete, t, saveFailed],
  );

  /* ------------------------ enjoyables ----------------------- */
  const saveActivity = useCallback<WeekValue['saveActivity']>(
    async input => {
      if (!userId || !canWrite()) return false;
      const payload = {
        title: input.title.trim(),
        times_per_week: Math.max(1, Math.min(7, Math.round(input.times_per_week) || 1)),
        duration_minutes: Math.max(5, Math.round(input.duration_minutes) || 30),
      };
      try {
        if (input.id) await repository.update('activities', input.id, payload);
        else await repository.insert('activities', userId, payload);
        await reload();
        toast({ message: t('common.saved'), tone: 'success' });
        return true;
      } catch {
        saveFailed(() => void saveActivity(input));
        return false;
      }
    },
    [userId, canWrite, reload, toast, t, saveFailed],
  );

  const removeActivity = useCallback(
    async (id: string) => {
      if (!userId || !canWrite()) return;
      const gone = activities.find(item => item.id === id);
      if (!gone) return;
      const related = allBlocks.filter(block => block.source_id === id);
      try {
        if (related.length)
          await repository.removeMany(
            'plan_blocks',
            related.map(b => b.id),
          );
        await repository.remove('activities', id);
        await reload();
        undoableDelete(t('setup.deletedEnjoy'), [
          { table: 'activities', row: gone as unknown as Row },
          ...related.map(row => ({ table: 'plan_blocks' as const, row: row as unknown as Row })),
        ]);
      } catch {
        saveFailed(() => void removeActivity(id));
      }
    },
    [userId, canWrite, activities, allBlocks, reload, undoableDelete, t, saveFailed],
  );

  /* --------------------------- goals ------------------------- */
  const saveGoal = useCallback<WeekValue['saveGoal']>(
    async input => {
      if (!userId || !canWrite()) return false;
      if (!input.id && goals.length >= MAX_GOALS) {
        toast({ message: t('goals.limitReached'), tone: 'error', duration: 6000 });
        return false;
      }
      const payload = {
        title: input.title.trim(),
        priority: input.priority,
        period: input.period,
        // A long goal is anchored on the first week of its period, so every week
        // you scroll through agrees on which month or quarter it belongs to.
        week_start: input.id
          ? (goals.find(goal => goal.id === input.id)?.week_start ?? weekStart)
          : goalWeekStartFor(input.period ?? 'week', weekStart),
      };
      try {
        if (input.id) await repository.update('goals', input.id, payload);
        else await repository.insert('goals', userId, payload);
        await reload();
        toast({ message: t('common.saved'), tone: 'success' });
        return true;
      } catch {
        saveFailed(() => void saveGoal(input));
        return false;
      }
    },
    [userId, canWrite, goals.length, weekStart, reload, toast, t, saveFailed],
  );

  const removeGoal = useCallback(
    async (id: string) => {
      if (!userId || !canWrite()) return;
      const goal = goals.find(item => item.id === id);
      if (!goal) return;
      const itsTasks = tasks.filter(task => task.goal_id === id);
      const taskIds = new Set(itsTasks.map(task => task.id));
      const itsBlocks = allBlocks.filter(block => taskIds.has(block.source_id));
      try {
        if (itsBlocks.length)
          await repository.removeMany(
            'plan_blocks',
            itsBlocks.map(b => b.id),
          );
        if (itsTasks.length)
          await repository.removeMany(
            'tasks',
            itsTasks.map(task => task.id),
          );
        await repository.remove('goals', id);
        await reload();
        undoableDelete(t('goals.deletedGoal'), [
          { table: 'goals', row: goal as unknown as Row },
          ...itsTasks.map(row => ({ table: 'tasks' as const, row: row as unknown as Row })),
          ...itsBlocks.map(row => ({ table: 'plan_blocks' as const, row: row as unknown as Row })),
        ]);
      } catch {
        saveFailed(() => void removeGoal(id));
      }
    },
    [userId, canWrite, goals, tasks, allBlocks, reload, undoableDelete, t, saveFailed],
  );

  /* --------------------------- tasks ------------------------- */
  const saveTask = useCallback<WeekValue['saveTask']>(
    async input => {
      if (!userId || !canWrite()) return false;
      const payload = {
        goal_id: input.goal_id,
        title: input.title.trim(),
        duration_minutes: Math.max(5, Math.round(input.duration_minutes) || 30),
      };
      try {
        if (input.id) await repository.update('tasks', input.id, payload);
        else await repository.insert('tasks', userId, payload);
        await reload();
        toast({ message: t('common.saved'), tone: 'success' });
        return true;
      } catch {
        saveFailed(() => void saveTask(input));
        return false;
      }
    },
    [userId, canWrite, reload, toast, t, saveFailed],
  );

  const removeTask = useCallback(
    async (id: string) => {
      if (!userId || !canWrite()) return;
      const task = tasks.find(item => item.id === id);
      if (!task) return;
      const itsBlocks = allBlocks.filter(block => block.source_id === id);
      try {
        if (itsBlocks.length)
          await repository.removeMany(
            'plan_blocks',
            itsBlocks.map(b => b.id),
          );
        await repository.remove('tasks', id);
        await reload();
        undoableDelete(t('goals.deletedTask'), [
          { table: 'tasks', row: task as unknown as Row },
          ...itsBlocks.map(row => ({ table: 'plan_blocks' as const, row: row as unknown as Row })),
        ]);
      } catch {
        saveFailed(() => void removeTask(id));
      }
    },
    [userId, canWrite, tasks, allBlocks, reload, undoableDelete, t, saveFailed],
  );

  /* ------------------------- the planner --------------------- */
  const generatePlan = useCallback(async () => {
    if (!userId || !profile || !canWrite()) return;
    if (obligations.length === 0 && goals.length === 0 && activities.length === 0) {
      toast({ message: t('plan.nothingToPlan'), tone: 'info', duration: 6000 });
      return;
    }

    setPlanning(true);
    const planObligations: PlannerObligation[] = obligations.map(item => ({
      id: item.id,
      title: item.title,
      days: item.days,
      start_time: item.start_time,
      end_time: item.end_time,
    }));
    const priorityById = new Map(goals.map(goal => [goal.id, Number(goal.priority)]));
    const planTasks: PlannerTask[] = tasks.map(task => ({
      id: task.id,
      goal_id: task.goal_id,
      title: task.title,
      duration_minutes: task.duration_minutes,
      priority: priorityById.get(task.goal_id) ?? 2,
    }));
    const planActivities: PlannerActivity[] = activities.map(item => ({
      id: item.id,
      title: item.title,
      times_per_week: item.times_per_week,
      duration_minutes: item.duration_minutes,
    }));

    /*
     * Settings -> Rules decides the rest between items AND the protected windows.
     * Anything the person confirmed about their own timing (the "how long did it
     * really take?" answers) is folded in here, so the learning changes future
     * plans and not just the coach's advice. It only ever sizes flexible work -
     * a class or a shift stays exactly where the clock puts it.
     */
    const factors: Partial<Record<BlockType, number>> = {};
    if (coach.askTiming) {
      for (const entry of factorTable(blocks, actuals)) {
        factors[entry.type] = entry.factor;
      }
    }

    const result = makePlan({
      weekStart,
      sleepStart: profile.sleep_start,
      sleepEnd: profile.sleep_end,
      obligations: planObligations,
      tasks: planTasks,
      activities: planActivities,
      existing: blocks,
      minGap: rules.minGap,
      dailyRestMinutes: rules.dailyRest,
      protect: rules.protect,
      factors,
    });

    /* Section 13: a new plan keeps the blocks you finished or moved by hand. */
    const replaceable = blocks.filter(block => block.status === 'planned' && !block.moved);
    try {
      if (replaceable.length) {
        await repository.removeMany(
          'plan_blocks',
          replaceable.map(block => block.id),
        );
      }
      if (result.blocks.length) {
        await repository.insertMany(
          'plan_blocks',
          userId,
          result.blocks.map(block => ({ ...block, status: 'planned' as const, moved: false })),
        );
      }
      await reload();
      const report: PlanReport = { madeAt: new Date().toISOString(), unplaced: result.unplaced };
      setPlanReport(report);
      try {
        localStorage.setItem(reportKey(userId, weekStart), JSON.stringify(report));
      } catch {
        /* the report is a helper, not the data itself */
      }
      toast({
        message: result.blocks.length
          ? t('plan.successToast', { n: result.blocks.length })
          : t('plan.nothingNew'),
        tone: result.blocks.length ? 'success' : 'info',
        duration: 6000,
      });
      if (result.unplaced.length) {
        toast({
          message: t('plan.unplacedTitle') + ' · ' + result.unplaced.length,
          tone: 'error',
          duration: 7000,
        });
      }
    } catch {
      saveFailed(() => void generatePlan());
    } finally {
      setPlanning(false);
    }
  }, [
    userId,
    profile,
    canWrite,
    obligations,
    goals,
    activities,
    tasks,
    weekStart,
    blocks,
    rules,
    reload,
    toast,
    t,
    saveFailed,
  ]);

  /* ------------------------ plan blocks ---------------------- */
  const setBlockStatus = useCallback(
    async (id: string, status: 'planned' | 'done') => {
      if (!userId || !canWrite()) return;
      const before = allBlocks.find(block => block.id === id);
      if (!before) return;
      setAllBlocks(list => list.map(block => (block.id === id ? { ...block, status } : block)));
      try {
        await repository.update('plan_blocks', id, { status });
        if (status === 'done') {
          const lines = tList('today.celebrate');
          toast({
            message: lines[Math.floor(Math.random() * lines.length)] ?? t('common.done'),
            tone: 'success',
            duration: 2600,
          });
        }
      } catch {
        setAllBlocks(list => list.map(block => (block.id === id ? before : block)));
        saveFailed(() => void setBlockStatus(id, status));
      }
    },
    [userId, canWrite, allBlocks, tList, t, toast, saveFailed],
  );

  const moveBlock = useCallback(
    async (id: string, date: ISODate) => {
      if (!userId || !canWrite()) return;
      const block = allBlocks.find(item => item.id === id);
      if (!block || block.date === date) return;
      try {
        await repository.update('plan_blocks', id, { date, moved: true });
        setAllBlocks(list =>
          list.map(item => (item.id === id ? { ...item, date, moved: true } : item)),
        );
        toast({
          message: t('plan.movedTo', { day: dayNames.long[mondayWeekday(date)] ?? date }),
          tone: 'success',
          actionLabel: t('common.undo'),
          onAction: () =>
            void restoreRows([{ table: 'plan_blocks', row: block as unknown as Row }]),
        });
      } catch {
        saveFailed(() => void moveBlock(id, date));
      }
    },
    [userId, canWrite, allBlocks, toast, t, dayNames, restoreRows, saveFailed],
  );

  const setBlockTimes = useCallback(
    async (id: string, start: string, end: string) => {
      if (!userId || !canWrite()) return;
      const block = allBlocks.find(item => item.id === id);
      if (!block) return;
      const patch = { start_time: start, end_time: end, moved: true };
      setAllBlocks(list => list.map(item => (item.id === id ? { ...item, ...patch } : item)));
      try {
        await repository.update('plan_blocks', id, patch);
        const startMin = toMinutes(start);
        const endMin = toMinutes(end) <= toMinutes(start) ? toMinutes(end) + 1440 : toMinutes(end);
        const clashes = blocks.some(
          item =>
            item.id !== id &&
            item.date === block.date &&
            toMinutes(item.start_time) < endMin &&
            startMin < toMinutes(item.end_time),
        );
        toast({
          message: clashes ? t('plan.overlapWarn') : t('common.saved'),
          tone: clashes ? 'error' : 'success',
          duration: clashes ? 7000 : 2600,
        });
      } catch {
        setAllBlocks(list => list.map(item => (item.id === id ? block : item)));
        saveFailed(() => void setBlockTimes(id, start, end));
      }
    },
    [userId, canWrite, allBlocks, blocks, toast, t, saveFailed],
  );

  const removeBlock = useCallback(
    async (id: string) => {
      if (!userId || !canWrite()) return;
      const gone = allBlocks.find(block => block.id === id);
      if (!gone) return;
      setAllBlocks(list => list.filter(block => block.id !== id));
      try {
        await repository.remove('plan_blocks', id);
        undoableDelete(t('plan.deletedBlock'), [
          { table: 'plan_blocks', row: gone as unknown as Row },
        ]);
      } catch {
        setAllBlocks(list => [...list, gone]);
        saveFailed(() => void removeBlock(id));
      }
    },
    [userId, canWrite, allBlocks, undoableDelete, t, saveFailed],
  );

  /* ----------------------- account tools --------------------- */
  useEffect(() => {
    if (!userId) return;
    try {
      const raw = localStorage.getItem(actualKey(userId));
      setActuals(raw ? (JSON.parse(raw) as Record<string, number>) : {});
    } catch {
      setActuals({});
    }
  }, [userId]);

  const writeActuals = useCallback(
    (next: Record<string, number>) => {
      setActuals(next);
      if (!userId) return;
      try {
        localStorage.setItem(actualKey(userId), JSON.stringify(next));
      } catch {
        /* a full device store must never break the app */
      }
    },
    [userId],
  );

  const markActual = useCallback(
    (id: string, minutes: number) => {
      if (!Number.isFinite(minutes) || minutes <= 0) return;
      writeActuals({ ...actuals, [id]: Math.round(minutes) });
    },
    [actuals, writeActuals],
  );

  const clearActuals = useCallback(() => {
    writeActuals({});
    if (userId) {
      try {
        localStorage.removeItem(actualKey(userId));
      } catch {
        /* ignore */
      }
    }
  }, [userId, writeActuals]);

  /* ---------------- the AI profile (version 3, this device only) --------- */

  /**
   * Read the profile back. It is stored per person, and always passed through
   * saneProfile, so a value written by hand (or by an older version of the app)
   * cannot break a screen.
   */
  useEffect(() => {
    if (!userId) {
      setAIState(DEFAULT_AI_PROFILE);
      return;
    }
    try {
      const raw = localStorage.getItem(aiKey(userId));
      setAIState(raw ? saneProfile(JSON.parse(raw)) : DEFAULT_AI_PROFILE);
    } catch {
      setAIState(DEFAULT_AI_PROFILE);
    }
  }, [userId]);

  /**
   * The day ratings, and the daily nudge.
   *
   * Both are deliberately device-only. A rating is a feeling and a nudge is a
   * promise to yourself: neither belongs in a cloud table, and neither needs one.
   */
  useEffect(() => {
    if (!userId) {
      setRatings({});
      return;
    }
    try {
      const saved = localStorage.getItem(ratingsKey(userId));
      setRatings(saved ? saneRatings(JSON.parse(saved)) : {});
    } catch {
      setRatings({});
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    try {
      localStorage.setItem(ratingsKey(userId), JSON.stringify(ratings));
    } catch {
      /* a rating is not worth a message */
    }
  }, [ratings, userId]);

  /**
   * The nudge itself. It only runs while this tab is open, because there is no
   * server and no push service - which is also why it can never reach somebody
   * else's device. Once a day, at the hour that was chosen, and it writes down
   * that it fired so the same nudge is not repeated.
   */
  useEffect(() => {
    if (!reminder.on || !today) return;

    const fire = () => {
      const nudge = dueReminder(reminder, today, new Date(), Boolean(notifier));
      if (!nudge.due) return;
      const message = nudgeMessage(blocks, today);
      setLastNudge(message);
      setReminder({ lastFired: today });
      try {
        if (notifier && notifier.permission === 'granted') {
          new notifier(t(message.titleKey), { body: t(message.bodyKey, message.vars) });
        }
      } catch {
        /* a browser that refuses to notify is not a problem to show the person */
      }
    };

    fire();
    // and then every five minutes, so a nudge set for 08:00 still arrives when the
    // app was already sitting open when the hour struck
    const timer = setInterval(fire, 5 * 60 * 1000);
    return () => clearInterval(timer);
  }, [reminder, today, blocks, setReminder, t]);

  const writeAI = useCallback(
    (next: AIProfile) => {
      setAIState(next);
      if (!userId) return;
      try {
        localStorage.setItem(aiKey(userId), JSON.stringify(next));
      } catch {
        /* the profile is a helper; a full device store must not break the app */
      }
    },
    [userId],
  );

  const setAI = useCallback(
    (patch: Partial<AIProfile>) => {
      writeAI({ ...aiRef.current, ...patch });
    },
    [writeAI],
  );

  const addStatedFact = useCallback(
    (text: string) => {
      if (!text.trim()) return;
      const current = aiRef.current;
      writeAI({
        ...current,
        facts: [statedFact(text, todayISO()), ...current.facts].slice(0, 40),
        savedAt: todayISO(),
      });
    },
    [writeAI],
  );

  const toggleFact = useCallback(
    (id: string) => {
      const current = aiRef.current;
      writeAI({
        ...current,
        facts: current.facts.map(fact => (fact.id === id ? { ...fact, on: !fact.on } : fact)),
      });
    },
    [writeAI],
  );

  const removeFact = useCallback(
    (id: string) => {
      const current = aiRef.current;
      writeAI({ ...current, facts: current.facts.filter(fact => fact.id !== id) });
    },
    [writeAI],
  );

  /**
   * What the week shows, written down as facts. Learned facts are replaced each
   * time (they are a reading of the data, not a note), stated facts are kept.
   */
  const studyWeek = useCallback(() => {
    const current = aiRef.current;
    const profileData = profileRef.current;
    if (!profileData) return;
    const factors = factorTable(blocks, actuals).filter(
      entry => entry.factor >= 1.15 || entry.factor <= 0.85,
    );
    const fresh = observedFacts(
      {
        blocks,
        actuals,
        sleepStart: profileData.sleep_start,
        sleepEnd: profileData.sleep_end,
        factors,
      },
      todayISO(),
    );
    const kept = current.facts.filter(fact => fact.source === 'stated');
    writeAI({
      ...current,
      facts: [...fresh, ...kept].slice(0, 40),
      weeksStudied: current.weeksStudied + 1,
      savedAt: todayISO(),
    });
  }, [blocks, actuals, writeAI]);

  const rateDay = useCallback((date: ISODate, rating: Rating | null) => {
    setRatings(current => {
      const next = { ...current };
      if (rating === null || !isRating(rating)) delete next[date];
      else next[date] = rating;
      return next;
    });
  }, []);

  const resetAI = useCallback(() => {
    writeAI({ ...DEFAULT_AI_PROFILE, facts: [] });
    if (userId) {
      try {
        localStorage.removeItem(aiKey(userId));
      } catch {
        /* ignore */
      }
    }
  }, [userId, writeAI]);

  const exportData = useCallback(() => {
    const payload = {
      app: 'WeekCoach',
      version: 1,
      exported_at: new Date().toISOString(),
      data: {
        profile,
        obligations,
        activities,
        goals,
        tasks,
        plan_blocks: allBlocks,
        actual_minutes: actuals,
        ratings,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `weekcoach-${today}.json`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    toast({ message: t('profile.exportDone'), tone: 'success' });
  }, [profile, obligations, activities, goals, tasks, allBlocks, actuals, today, toast, t]);

  const wipeEverything = useCallback(async () => {
    if (!userId) return;
    try {
      await repository.deleteAccount(userId);
    } catch {
      // Rows are gone even when the project does not allow deleting the account.
      try {
        await repository.clearAllTables(userId);
      } catch {
        saveFailed();
        return;
      }
    }
    setActuals({});
    setAIState(DEFAULT_AI_PROFILE);
    try {
      localStorage.removeItem(actualKey(userId));
      localStorage.removeItem(aiKey(userId));
      localStorage.removeItem(ratingsKey(userId));
    } catch {
      /* ignore */
    }
    setProfile(null);
    setObligations([]);
    setActivities([]);
    setGoals([]);
    setAllGoals([]);
    setTasks([]);
    setAllBlocks([]);
    setReady(false);
    try {
      localStorage.removeItem(snapshotKey(userId));
      localStorage.removeItem(reportKey(userId, weekStart));
    } catch {
      /* ignore */
    }
    toast({ message: t('profile.deleted'), tone: 'info', duration: 6000 });
  }, [userId, weekStart, toast, t, saveFailed]);

  /* -------------------------- week nav ----------------------- */
  const setWeek = useCallback(
    (delta: number) => setWeekStart(current => addDays(current, delta * 7)),
    [],
  );
  const gotoThisWeek = useCallback(() => setWeekStart(mondayOf(todayISO())), []);

  const value = useMemo<WeekValue>(
    () => ({
      loading,
      ready,
      planning,
      weekStart,
      dates,
      today,
      profile,
      obligations,
      activities,
      goals,
      allGoals,
      tasks,

      blocks,
      allBlocks,
      planReport,
      setWeek,
      gotoThisWeek,
      reload,
      saveProfile,
      saveObligation,
      removeObligation,
      saveActivity,
      removeActivity,
      saveGoal,
      removeGoal,
      saveTask,
      removeTask,
      generatePlan,
      setBlockStatus,
      moveBlock,
      setBlockTimes,
      removeBlock,
      blocksOn,
      exportData,
      wipeEverything,
      actuals,
      markActual,
      clearActuals,
      ai,
      setAI,
      addStatedFact,
      toggleFact,
      removeFact,
      studyWeek,
      resetAI,
      ratings,
      rateDay,
      lastNudge,
    }),
    [
      loading,
      ready,
      planning,
      weekStart,
      dates,
      today,
      profile,
      obligations,
      activities,
      goals,
      allGoals,
      tasks,
      blocks,
      allBlocks,
      planReport,
      setWeek,
      gotoThisWeek,
      reload,
      saveProfile,
      saveObligation,
      removeObligation,
      saveActivity,
      removeActivity,
      saveGoal,
      removeGoal,
      saveTask,
      removeTask,
      generatePlan,
      setBlockStatus,
      moveBlock,
      setBlockTimes,
      removeBlock,
      blocksOn,
      exportData,
      wipeEverything,
      actuals,
      markActual,
      clearActuals,
      ai,
      setAI,
      addStatedFact,
      toggleFact,
      removeFact,
      studyWeek,
      resetAI,
      ratings,
      rateDay,
      lastNudge,
    ],
  );

  return <WeekContext.Provider value={value}>{children}</WeekContext.Provider>;
}

/** 0 = Monday ... 6 = Sunday, without touching timezones. */
function mondayWeekday(iso: ISODate): number {
  return (new Date(`${iso}T00:00:00`).getDay() + 6) % 7;
}

export function useWeek(): WeekValue {
  const value = useContext(WeekContext);
  if (!value) throw new Error('useWeek must be used inside <WeekProvider>');
  return value;
}

/** Length of a stored block, correct even when it passes midnight. */
export function blockMinutes(block: PlanBlock): number {
  return durationMinutes(block.start_time, block.end_time);
}
