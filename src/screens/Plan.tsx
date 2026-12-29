import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Download,
  Info,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
} from 'lucide-react';
import { BlockCard, EditBlockDialog, MoveBlockDialog } from '../components/Block';
import { CoachCard } from '../components/CoachCard';
import { DownloadPlanDialog } from '../components/DownloadPlan';
import { EmptyState } from '../components/Feedback';
import { useWeek } from '../state/WeekContext';
import { useI18n } from '../i18n';
import { auditObligations, awakeWindows } from '../lib/planner';
import { durationMinutes, formatDuration, toMinutes, todayISO } from '../lib/time';
import type { ISODate, PlanBlock } from '../types';

/** Minutes of the day that stay free, ignoring sleep (section 13: 1 free hour). */
function freeMinutes(
  block: PlanBlock[],
  date: ISODate,
  sleepStart: string,
  sleepEnd: string,
): number {
  const awake = awakeWindows(sleepStart, sleepEnd);
  const awakeMinutes = awake.reduce((sum, w) => sum + (w.end - w.start), 0);
  const used = block
    .filter(item => item.date === date)
    .reduce(
      (sum, item) =>
        sum +
        Math.min(
          durationMinutes(item.start_time, item.end_time),
          1440 - toMinutes(item.start_time),
        ),
      0,
    );
  return Math.max(0, awakeMinutes - used);
}

export function PlanScreen() {
  const {
    profile,
    obligations,
    activities,
    tasks,
    blocks,
    dates,
    weekStart,
    setWeek,
    gotoThisWeek,
    planning,
    generatePlan,
    planReport,
    setBlockStatus,
    moveBlock,
    setBlockTimes,
    removeBlock,
  } = useWeek();
  const { t, dayNames, dayLabel } = useI18n();
  const [moving, setMoving] = useState<PlanBlock | null>(null);
  const [editing, setEditing] = useState<PlanBlock | null>(null);
  const [askDownload, setAskDownload] = useState(false);

  const today = todayISO();
  const sleepStart = profile?.sleep_start ?? '23:00';
  const sleepEnd = profile?.sleep_end ?? '06:30';

  const warnings = useMemo(
    () =>
      auditObligations({
        weekStart,
        sleepStart,
        sleepEnd,
        obligations: obligations.map(item => ({
          id: item.id,
          title: item.title,
          days: item.days,
          start_time: item.start_time,
          end_time: item.end_time,
        })),
      }),
    [weekStart, sleepStart, sleepEnd, obligations],
  );

  const byDate = useMemo(() => {
    const map = new Map<ISODate, PlanBlock[]>();
    for (const date of dates) map.set(date, []);
    for (const block of blocks) map.get(block.date)?.push(block);
    for (const list of map.values()) {
      list.sort((a, b) => toMinutes(a.start_time) - toMinutes(b.start_time));
    }
    return map;
  }, [blocks, dates]);

  const planned = blocks.length;
  const done = blocks.filter(block => block.status === 'done').length;
  // The button is only useful once there is something to place.
  const hasSource = obligations.length > 0 || tasks.length > 0 || activities.length > 0;

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-5 py-2">
      <header className="card card-hero">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2">
              <CalendarDays size={22} aria-hidden className="text-brand" />
              {t('plan.title')}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {t('goals.weekOf', { date: dayLabel(weekStart) })} ·{' '}
              {t('plan.summary', { planned, done })}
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

        {/* One main action per screen: while the week is empty the invitation
            lives in the panel below instead, so the button is not doubled. */}
        {planned > 0 ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-primary flex-1 basis-56 sm:flex-none"
              disabled={planning}
              onClick={() => void generatePlan()}
            >
              {planning ? (
                <Info size={20} aria-hidden className="animate-spin" />
              ) : (
                <Sparkles size={20} aria-hidden />
              )}
              {planning ? t('plan.making') : t('plan.remake')}
            </button>
            {/* Section 5 "download a softcopy of the finished week" */}
            <button
              type="button"
              className="btn btn-quiet flex-1 basis-56 sm:flex-none"
              onClick={() => setAskDownload(true)}
            >
              <Download size={18} aria-hidden />
              {t('download.title')}
            </button>
          </div>
        ) : null}
        <p className="mt-2 text-sm text-muted">{t('plan.keptNote')}</p>
      </header>

      <CoachCard />

      {warnings.length > 0 ? (
        <section className="card border-warn">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <TriangleAlert size={18} aria-hidden className="text-warn" />
            {t('plan.warnTitle')}
          </h2>
          <ul className="mt-2 grid gap-1 text-sm">
            {warnings.map((warning, index) => (
              <li key={`${warning.kind}-${index}`} className="text-muted">
                {warning.kind === 'clash'
                  ? t('plan.warnClash', {
                      a: warning.titles[0],
                      b: warning.titles[1] || t('plan.otherDuty'),
                      day: dayLabel(warning.day),
                    })
                  : warning.kind === 'sleep'
                    ? t('plan.warnSleep', {
                        a: warning.title,
                        day: dayLabel(warning.day),
                      })
                    : warning.kind === 'rule'
                      ? t('plan.warnRule', {
                          title: warning.title,
                          day: dayLabel(warning.day),
                        })
                      : t('plan.warnFull', { day: dayLabel(warning.day) })}
              </li>
            ))}
          </ul>
          <Link to="/setup" className="btn btn-quiet btn-sm mt-3">
            {t('profile.editSetup')}
          </Link>
        </section>
      ) : null}

      {planReport && planReport.unplaced.length > 0 ? (
        <section className="card border-action bg-action-soft/40">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <TriangleAlert size={18} aria-hidden className="text-action" />
            {t('plan.unplacedTitle')}
          </h2>
          <p className="mt-1 text-sm text-muted">{t('plan.unplacedHelp')}</p>
          <ul className="mt-3 grid gap-2">
            {planReport.unplaced.map(item => (
              <li
                key={`${item.source_id}-${item.title}`}
                className="list-row justify-between gap-2"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{item.title}</span>
                  <span className="text-sm text-muted">
                    {formatDuration(item.minutes)} ·{' '}
                    {item.reason === 'too_long'
                      ? t('plan.unplacedTooLong')
                      : t('plan.unplacedNoRoom')}
                  </span>
                </span>
                <Link to="/goals" className="btn btn-quiet btn-sm shrink-0">
                  {t('goals.title')}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {planned === 0 ? (
        <EmptyState
          icon={<CalendarDays size={22} aria-hidden />}
          title={hasSource ? t('plan.empty') : t('plan.nothingToPlan')}
          body={hasSource ? t('plan.keptNote') : t('setup.intro')}
          action={
            hasSource ? (
              <button type="button" className="btn btn-primary" onClick={() => void generatePlan()}>
                <Sparkles size={20} aria-hidden />
                {t('plan.make')}
              </button>
            ) : (
              <div className="flex flex-wrap justify-center gap-2">
                <Link to="/setup" className="btn btn-primary">
                  {t('setup.dutyTitle')}
                </Link>
                <Link to="/goals" className="btn btn-quiet">
                  {t('goals.title')}
                </Link>
              </div>
            )
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {dates.map((date, index) => {
            const list = byDate.get(date) ?? [];
            const isToday = date === today;
            const free = freeMinutes(blocks, date, sleepStart, sleepEnd);
            return (
              <section
                key={date}
                className={`card flex flex-col gap-3 ${isToday ? 'border-brand bg-brand-soft/30' : ''}`}
                aria-label={dayNames.long[index]}
              >
                <header className="flex items-center justify-between gap-2">
                  <h2 className="font-heading text-base font-semibold">
                    {dayNames.long[index]}
                    <span className="ml-2 text-sm font-normal text-muted">{dayLabel(date)}</span>
                  </h2>
                  <span className="pill bg-surface-2 text-muted">
                    <Coffee size={12} aria-hidden />
                    {formatDuration(free)}
                  </span>
                </header>

                {list.length === 0 ? (
                  <p className="rounded-xl bg-surface-2 px-3 py-4 text-center text-sm text-muted">
                    {t('today.empty')}
                  </p>
                ) : (
                  <ul className="grid gap-2">
                    {list.map(block => (
                      <li key={block.id} className="relative">
                        <BlockCard
                          block={block}
                          onToggleDone={() =>
                            void setBlockStatus(
                              block.id,
                              block.status === 'done' ? 'planned' : 'done',
                            )
                          }
                          onMove={() => setMoving(block)}
                          onEdit={() => setEditing(block)}
                          onDelete={() => void removeBlock(block.id)}
                        />
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-auto grid gap-2">
                  <p className="flex items-center gap-1 text-xs text-muted">
                    <Check size={12} aria-hidden />
                    {list.filter(block => block.status === 'done').length} / {list.length}{' '}
                    {t('common.done').toLowerCase()}
                  </p>
                  {/* the free hour is shown as a striped band, never by colour alone */}
                  {free >= 60 ? (
                    <p className="free-keep">
                      <ShieldCheck size={14} aria-hidden />
                      {t('plan.freeKept', { time: formatDuration(free) })}
                    </p>
                  ) : (
                    <p className="free-none">
                      <TriangleAlert size={14} aria-hidden />
                      {t('plan.freeTight', { time: formatDuration(free) })}
                    </p>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <DownloadPlanDialog open={askDownload} onClose={() => setAskDownload(false)} />

      <MoveBlockDialog
        block={moving}
        weekStart={weekStart}
        onPick={date => moving && void moveBlock(moving.id, date)}
        onClose={() => setMoving(null)}
      />

      {editing ? (
        <EditBlockDialog
          key={editing.id}
          block={editing}
          onClose={() => setEditing(null)}
          onSave={async (start, end) => {
            await setBlockTimes(editing.id, start, end);
          }}
        />
      ) : null}
    </div>
  );
}
