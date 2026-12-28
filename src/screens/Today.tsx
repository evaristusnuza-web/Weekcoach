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
import { CoachCard } from '../components/CoachCard';
import { useWeek } from '../state/WeekContext';
import { useI18n } from '../i18n';
import { useUI } from '../state/UIContext';
import { durationMinutes, formatDuration, toMinutes } from '../lib/time';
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
    actuals,
  } = useWeek();
  const { t, dayLabel } = useI18n();
  const { coach } = useUI();
  const { markActual } = useWeek();
  const [askTiming, setAskTiming] = useState<PlanBlock | null>(null);
  const [moving, setMoving] = useState<PlanBlock | null>(null);
  const [editing, setEditing] = useState<PlanBlock | null>(null);
  const [fire, setFire] = useState(0);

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
    if (next === 'done') {
      setFire(value => value + 1);
      // one quiet question, so the coach learns how long things really take
      setAskTiming(coach.askTiming && !blockWasTimed(block) ? block : null);
    } else {
      setAskTiming(null);
    }
  };

  /** nothing to ask twice for the same block */
  function blockWasTimed(candidate: PlanBlock) {
    return Boolean(actuals[candidate.id]);
  }

  const answer = (block: PlanBlock, minutes: number) => {
    markActual(block.id, minutes);
    setAskTiming(null);
  };

  return (
    <div className="relative mx-auto grid w-full max-w-2xl gap-5 py-2">
      <Celebration fire={fire} />

      {askTiming ? (
        <section
          className="card anim-up border-brand bg-brand-soft/25"
          aria-label={t('today.timingTitle')}
        >
          <h2 className="text-base font-semibold">{t('today.timingTitle')}</h2>
          <p className="mt-1 text-sm text-muted">
            {askTiming.title} ·{' '}
            {t('today.timingPlanned', {
              minutes: durationMinutes(askTiming.start_time, askTiming.end_time),
            })}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(() => {
              const planned = durationMinutes(askTiming.start_time, askTiming.end_time);
              const choices = [
                { label: t('today.timingAsPlanned'), minutes: planned },
                {
                  label: t('today.timingPlus', { n: Math.round((planned * 0.25) / 5) * 5 }),
                  minutes: Math.round(planned * 1.25),
                },
                {
                  label: t('today.timingPlus', { n: Math.round((planned * 0.5) / 5) * 5 }),
                  minutes: Math.round(planned * 1.5),
                },
                { label: t('today.timingHalf'), minutes: Math.max(10, Math.round(planned / 2)) },
              ];
              return choices.map(choice => (
                <button
                  key={choice.label}
                  type="button"
                  className="btn btn-quiet btn-sm"
                  onClick={() => answer(askTiming, choice.minutes)}
                >
                  {choice.label}
                </button>
              ));
            })()}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setAskTiming(null)}
            >
              {t('common.skip')}
            </button>
          </div>
          <p className="mt-2 text-xs text-muted">{t('today.timingNote')}</p>
        </section>
      ) : null}

      <header className="card card-hero">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2">
              <Sunrise size={22} aria-hidden className="text-brand" />
              {t('today.title')}
            </h1>
            <p className="mt-1 text-sm text-muted">{dayLabel(today)}</p>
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

      <CoachCard limit={2} />

      {overdue.length > 0 ? (
        <section className="card">
          <h2 className="text-base font-semibold">{t('today.pastNote')}</h2>
          <ul className="mt-3 grid gap-2">
            {overdue.slice(0, 6).map(block => (
              <li key={block.id} className="list-row justify-between gap-2">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{block.title}</span>
                  <span className="text-sm text-muted">
                    {dayLabel(block.date)} · {block.start_time} ·{' '}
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
