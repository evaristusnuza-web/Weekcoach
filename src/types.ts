/**
 * Data types - one per table in section 14 of the product document.
 * Column names are kept identical to the database so the code is easy to follow.
 */

/** Text time of day, 24h clock, e.g. "07:30". */
export type HHMM = string;

/** Calendar date, e.g. "2026-12-24". */
export type ISODate = string;

/** 0 = Monday ... 6 = Sunday (same order the app shows a week). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type Language = 'en' | 'fr';

export type Priority = 1 | 2 | 3;

export interface Profile {
  id: string;
  name: string;
  sleep_start: HHMM;
  sleep_end: HHMM;
  language: Language;
}

export interface Obligation {
  id: string;
  user_id: string;
  title: string;
  days: Weekday[];
  start_time: HHMM;
  end_time: HHMM;
}

/** Something the user enjoys - scheduled a few times per week. */
export interface Activity {
  id: string;
  user_id: string;
  title: string;
  times_per_week: number;
  duration_minutes: number;
}

/** How long a goal runs: one week, or a whole month, quarter or year. */
export type GoalPeriod = 'week' | 'month' | 'quarter' | 'year';

export interface Goal {
  id: string;
  user_id: string;
  week_start: ISODate;
  title: string;
  priority: Priority;
  /**
   * version 3. Missing on goals written by version 1, where every goal was a
   * week goal, so an old row keeps working unchanged.
   */
  period?: GoalPeriod;
}

export interface Task {
  id: string;
  user_id: string;
  goal_id: string;
  title: string;
  duration_minutes: number;
}

export type BlockType = 'obligation' | 'goal_task' | 'activity';
export type BlockStatus = 'planned' | 'done';

export interface PlanBlock {
  id: string;
  user_id: string;
  type: BlockType;
  source_id: string;
  /** Shown on the card and kept even if the source is later deleted. */
  title: string;
  date: ISODate;
  start_time: HHMM;
  end_time: HHMM;
  status: BlockStatus;
  /** true = the user moved it by hand, so "Make my plan" must leave it alone. */
  moved: boolean;
}

/** A whole week, ready to hand to the screens. */
export interface WeekData {
  profile: Profile;
  obligations: Obligation[];
  activities: Activity[];
  goals: Goal[];
  tasks: Task[];
  blocks: PlanBlock[];
}

/** Result of the planner (see lib/planner.ts). */
/** A block the planner wants to store: the same fields as plan_blocks, minus id/user_id. */
export interface PlannedBlock {
  type: BlockType;
  source_id: string;
  title: string;
  date: ISODate;
  start_time: HHMM;
  end_time: HHMM;
}

/** Warnings are structured; the screen turns them into kind, localised words. */
export type PlannerWarning =
  | { kind: 'clash'; day: ISODate; titles: string[] }
  | { kind: 'sleep'; day: ISODate; title: string }
  | { kind: 'full'; day: ISODate }
  /** a duty sits inside a protected window (version 2 rules) */
  | { kind: 'rule'; day: ISODate; title: string };

export interface UnplacedItem {
  type: BlockType;
  source_id: string;
  title: string;
  minutes: number;
  /** no_room = the week is already full, too_long = longer than any free stretch. */
  reason: 'no_room' | 'too_long';
}

export interface PlanResult {
  blocks: PlannedBlock[];
  unplaced: UnplacedItem[];
  warnings: PlannerWarning[];
}
