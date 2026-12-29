import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Circle,
  Flag,
  Flame,
  Percent,
  Timer,
  TrendingUp,
} from 'lucide-react';
import { CoachReview } from '../components/CoachReview';
import { EmptyState, Stat } from '../components/Feedback';
import { RatingsCard } from '../components/Ratings';
import { useWeek } from '../state/WeekContext';
import { useI18n } from '../i18n';
import { bestStreak, currentStreak, doneDatesOf, weekStats } from '../lib/stats';
import { addDays, formatDuration } from '../lib/time';

export function ProgressScreen() {
  const { blocks, allBlocks, goals, tasks, dates, weekStart, today, setWeek, gotoThisWeek } =
    useWeek();
  const { t, dayNames, dayLabel } = useI18n();

  const stats = weekStats(blocks, dates, goals, tasks, today);
  const finishedDays = doneDatesOf(allBlocks);
  const streak = currentStreak(finishedDays, today);
  const best = bestStreak(finishedDays);
  const yesterdayHadWork = finishedDays.includes(addDays(today, -1));
  const todayHadWork = finishedDays.includes(today);

  if (blocks.length === 0) {
    return (
      <div className="mx-auto grid w-full max-w-2xl gap-5 py-2">
        <h1>{t('progress.title')}</h1>
        <EmptyState
          icon={<TrendingUp size={22} aria-hidden />}
          title={t('progress.noData')}
          body={t('progress.completionHelp')}
          action={
            <Link to="/week" className="btn btn-primary">
              {t('plan.make')}
            </Link>
          }
        />
        {/* a week with no plan can still be answered - that is often the point */}
        <RatingsCard />
      </div>
    );
  }

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-5 py-2">
      <header className="card card-hero">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2">
              <TrendingUp size={22} aria-hidden className="text-brand" />
              {t('progress.title')}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {t('progress.weekLabel', { date: dayLabel(weekStart) })} ·{' '}
              {t('progress.seen', { days: stats.daysSeen })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn btn-quiet min-h-12 w-12 rounded-full p-0"
              onClick={() => setWeek(-1)}
              aria-label={t('week.previous')}
            >
              <ChevronLeft size={20} aria-hidden />
            </button>
            <button type="button" className="btn btn-quiet btn-sm" onClick={gotoThisWeek}>
              {t('common.today')}
            </button>
            <button
              type="button"
              className="btn btn-quiet min-h-12 w-12 rounded-full p-0"
              onClick={() => setWeek(1)}
              aria-label={t('week.next')}
            >
              <ChevronRight size={20} aria-hidden />
            </button>
          </div>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          icon={<Percent size={20} aria-hidden />}
          value={`${stats.completion}%`}
          label={t('progress.completion')}
          hint={`${stats.done} / ${stats.planned}`}
          tone="success"
        />
        <Stat
          icon={<Flame size={20} aria-hidden />}
          value={streak > 0 ? t('progress.streakValue', { n: streak }) : t('common.none')}
          label={t('progress.streak')}
          hint={streak > 0 ? t('progress.bestStreak', { n: best }) : t('progress.noStreak')}
          tone="action"
        />
        <Stat
          icon={<Timer size={20} aria-hidden />}
          value={formatDuration(stats.minutesDone)}
          label={t('progress.timeFinished')}
          hint={t('progress.minutesDone', { n: stats.minutesDone })}
        />
      </div>

      <RatingsCard />

      <CoachReview />

      {/* Gentle nudge, never blame (section 7 and 13) */}
      {!todayHadWork && !yesterdayHadWork ? (
        <p className="card flex items-start gap-2 border-warn bg-warn-soft">
          <Flag size={18} aria-hidden className="mt-0.5 shrink-0" />
          {t('progress.missedDay')}
        </p>
      ) : null}

      <section className="card">
        <h2 className="text-base font-semibold">{t('progress.completion')}</h2>
        <div
          role="progressbar"
          aria-valuenow={stats.completion}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={t('progress.completion')}
          className="mt-3 h-3 w-full overflow-hidden rounded-full bg-surface-2"
        >
          <div
            className="h-full rounded-full bg-success transition-all duration-500"
            style={{ width: `${stats.completion}%` }}
          />
        </div>
        <ul className="mt-4 grid grid-cols-7 gap-1 text-center">
          {stats.byDay.map((day, index) => {
            const complete = day.planned > 0 && day.done === day.planned;
            const partial = day.done > 0 && !complete;
            return (
              <li key={day.date} className="grid gap-1 justify-items-center">
                <span className="text-xs text-muted">{dayNames.short[index]}</span>
                {complete ? (
                  <CircleCheck size={22} aria-hidden className="text-success" />
                ) : partial ? (
                  <CircleCheck size={22} aria-hidden className="text-brand" />
                ) : (
                  <Circle size={22} aria-hidden className="text-muted" />
                )}
                <span className="sr-only">
                  {dayNames.long[index]}: {day.done} {t('common.of')} {day.planned}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      {stats.goals.length > 0 ? (
        <section className="card">
          <h2 className="text-base font-semibold">{t('progress.goalsAdvanced')}</h2>
          <ul className="mt-3 grid gap-3">
            {stats.goals.map(goal => (
              <li key={goal.id}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="min-w-0 truncate font-medium">
                    <span className="mr-2 text-xs text-muted">P{goal.priority}</span>
                    {goal.title}
                  </p>
                  <p className="shrink-0 text-sm text-muted">
                    {t('goals.goalProgress', { done: goal.done, total: goal.total })}
                  </p>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={goal.percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={goal.title}
                  className="mt-1 h-2 w-full overflow-hidden rounded-full bg-surface-2"
                >
                  <div
                    className="h-full rounded-full bg-brand transition-all duration-500"
                    style={{ width: `${goal.percent}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <p className="text-sm text-muted">{t('progress.restDay')}</p>
    </div>
  );
}
