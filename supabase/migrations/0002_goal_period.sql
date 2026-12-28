-- WeekCoach - version 3: goals that run longer than a week.
--
-- Run this AFTER 0001_init.sql. In the Supabase dashboard: SQL Editor -> paste
-- this whole file -> Run. It only adds one column, so nothing you already
-- saved is touched. Goals written before this change are 'week' goals, which is
-- exactly how they behaved.

alter table public.goals
  add column if not exists period text not null default 'week'
  constraint goals_period_check
  check (period in ('week', 'month', 'quarter', 'year'));

comment on column public.goals.period is
  'How long the goal runs: week, month, quarter or year. Default week.';
