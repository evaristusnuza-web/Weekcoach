import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  Clock,
  MoveRight,
  Sparkles,
  Sunrise,
} from 'lucide-react';
import { BlockCard, EditBlockDialog, MoveBlockDialog } from '../components/Block';
import { Celebration, EmptyState } from '../components/Feedback';
import { useWeek } from '../state/WeekContext';
import { useI18n } from '../i18n';
import { formatDuration, friendlyDate, toMinutes } from '../lib/time';
import type { PlanBlock } from '../types';

export function TodayScreen() {
  const {
    blocksOn,
    allBlocks,
    today,
    weekStart,
    dates,
    setBlockStatus,
    moveBlock,
    setBlockTimes,
    removeBlock,
    generatePlan,
    planning,
  } = useWeek();
  const { t, dayNames, months } = useI18n();
  const [moving, setMoving] = useState<PlanBlock | null>(null);
  const [editing, setEditing] = useState<PlanBlock | null>(null);
  const [fire, setFire] = useState(0);

  const names = { shortDays: dayNames.short, months };
  const list = blocksOn(today);
  const doneCount = list.filter(block => block.status === 'done').length;
  const left = list.length - doneCount;
  const weekIsEmpty = allBlocks.filter(block => dates.includes(block.date)).length === 0;
  const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();
  const nextUp = list.find(
    block => toMinutes(block.start_time) >= nowMinutes && block.status !== 'done',
  );

  const overdue = allBlocks
    .filter(block => block.date < today && block.status === 'planned' && dates.includes(block.date))
    .sort(
      (a, b) => a.date.localeCompare(b.date) || toMinutes(a.start_time) - toMinutes(b.start_time),
    );

  const toggle = (block: PlanBlock) => {
    const next = block.status === 'done' ? 'planned' : 'done';
    void setBlockStatus(block.id, next);
    if (next === 'done') setFire(value => value + 1);
  };

  return (
    <div className="relative mx-auto grid w-full max-w-2xl gap-5 py-2">
      <Celebration fire={fire} />

      <header className="card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2">
              <Sunrise size={22} aria-hidden className="text-brand" />
              {t('today.title')}
            </h1>
            <p className="mt-1 text-sm text-muted">{friendlyDate(today, names, today)}</p>
          </div>
          {list.length > 0 ? (
            <span className="pill bg-brand-soft text-brand">
              <CheckCircle2 size={14} aria-hidden />
              {doneCount} / {list.length} {t('common.done').toLowerCase()}
            </span>
          ) : null}
        </div>

        {nextUp ? (
          <p className="mt-3 flex items-center gap-2 text-sm">
            <Clock size={16} aria-hidden className="text-action" />
            <span className="font-semibold">{t('today.nextUp')}</span>
            <span className="truncate text-muted">
              {nextUp.start_time} · {nextUp.title}
            </span>
          </p>
        ) : null}
        {left > 0 ? (
          <p className="mt-1 text-sm text-muted">{t('today.remaining', { n: left })}</p>
        ) : null}
        {list.length > 0 && doneCount === list.length ? (
          <p className="mt-3 font-heading text-base font-semibold text-success">
            ✓ {t('today.allDone')}
          </p>
        ) : null}
      </header>

      {list.length === 0 ? (
        weekIsEmpty ? (
          <EmptyState
            icon={<CalendarPlus size={22} aria-hidden />}
            title={t('today.noPlanYet')}
            body={t('plan.empty')}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Link to="/setup" className="btn btn-quiet">
                  {t('profile.editSetup')}
                </Link>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={planning}
                  onClick={() => void generatePlan()}
                >
                  <Sparkles size={20} aria-hidden />
                  {planning ? t('plan.making') : t('today.goPlan')}
                </button>
              </div>
            }
          />
        ) : (
          <EmptyState
            icon={<CheckCircle2 size={22} aria-hidden />}
            title={t('today.empty')}
            body={t('progress.restDay')}
            action={
              <Link to="/week" className="btn btn-quiet">
                {t('nav.week')}
                <ArrowRight size={18} aria-hidden />
              </Link>
            }
          />
        )
      ) : (
        <ul className="grid gap-3">
          {list.map(block => (
            <li key={block.id} className="relative">
              <BlockCard
                block={block}
                onToggleDone={() => toggle(block)}
                onMove={() => setMoving(block)}
                onEdit={() => setEditing(block)}
                onDelete={() => void removeBlock(block.id)}
              />
            </li>
          ))}
        </ul>
      )}

      {overdue.length > 0 ? (
        <section className="card">
          <h2 className="text-base font-semibold">{t('today.pastNote')}</h2>
          <ul className="mt-3 grid gap-2">
            {overdue.slice(0, 6).map(block => (
              <li key={block.id} className="list-row justify-between gap-2">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{block.title}</span>
                  <span className="text-sm text-muted">
                    {friendlyDate(block.date, names, today)} · {block.start_time} ·{' '}
                    {formatDuration(
                      Math.max(0, toMinutes(block.end_time) - toMinutes(block.start_time)),
                    )}
                  </span>
                </span>
                <button
                  type="button"
                  className="btn btn-quiet btn-sm shrink-0"
                  onClick={() => setMoving(block)}
                >
                  <MoveRight size={16} aria-hidden />
                  {t('today.moveCta')}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <MoveBlockDialog
        block={moving}
        weekStart={weekStart}
        today={today}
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
