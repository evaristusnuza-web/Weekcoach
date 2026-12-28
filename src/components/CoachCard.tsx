import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Lightbulb, PartyPopper, Sparkles, TriangleAlert, X } from 'lucide-react';
import { coachSuggestions, type CoachAction, type CoachSuggestion } from '../lib/coach';
import { durationMinutes, toHHMM, toMinutes, weekdayIndex } from '../lib/time';
import { useWeek } from '../state/WeekContext';
import { useUI } from '../state/UIContext';
import { useI18n } from '../i18n';

const ICONS = {
  info: Lightbulb,
  success: PartyPopper,
  warn: TriangleAlert,
} as const;

/** The block a proposal points at, when it points at one. */
function blockIdOf(action: CoachAction): string | undefined {
  return 'blockId' in action ? action.blockId : undefined;
}

/** Written out, so Tailwind can see the class names it must keep. */
const TONE_COLOUR = { info: 'text-brand', success: 'text-success', warn: 'text-warn' } as const;

/**
 * The coach on screen (version 2). It only proposes: nothing moves until a person
 * presses Accept, and every change it makes can be undone from the toast.
 */
export function CoachCard({ limit = 3 }: { limit?: number }) {
  const {
    blocks,
    tasks,
    goals,
    activities,
    obligations,
    dates,
    weekStart,
    today,
    profile,
    planReport,
    actuals,
    moveBlock,
    setBlockTimes,
    removeBlock,
    saveTask,
    generatePlan,
  } = useWeek();
  const { t, dayNames } = useI18n();
  const { toast, rules, coach } = useUI();
  const blockNames = {
    obligation: t('plan.typeObligation'),
    goal_task: t('plan.typeGoalTask'),
    activity: t('plan.typeActivity'),
  };
  const [dismissed, setDismissed] = useState<string[]>([]);

  const suggestions = useMemo<CoachSuggestion[]>(() => {
    if (!coach.suggestions || !profile) return [];
    return coachSuggestions({
      today,
      weekStart,
      dates,
      blocks,
      tasks,
      goals,
      activities,
      obligations,
      unplaced: planReport?.unplaced ?? [],
      actuals,
      dailyRest: rules.dailyRest,
      sleep: { start: profile.sleep_start, end: profile.sleep_end },
      dayNames: dayNames.short,
      typeNames: blockNames,
      limit,
      dismissed,
    });
  }, [
    coach.suggestions,
    profile,
    today,
    weekStart,
    dates,
    blocks,
    tasks,
    goals,
    activities,
    obligations,
    planReport,
    actuals,
    rules.dailyRest,
    dayNames.short,
    blockNames,
    limit,
    dismissed,
  ]);

  if (!coach.suggestions || blocks.length === 0 || suggestions.length === 0) return null;

  /** Do what a proposal asked for, then offer the way back. */
  const accept = (item: CoachSuggestion) => {
    const action: CoachAction = item.action;
    const block = blocks.find(candidate => candidate.id === blockIdOf(action));

    if (action.type === 'move' && block) {
      const from = block.date;
      void moveBlock(action.blockId, action.to).then(() =>
        toast({
          message: t('coach.movedToast', {
            to: dayNames.short[weekdayIndex(action.to)] ?? action.to,
          }),
          tone: 'success',
          actionLabel: t('common.undo'),
          onAction: () => void moveBlock(action.blockId, from),
        }),
      );
      return;
    }

    if (action.type === 'shorten_block' && block) {
      const start = block.start_time;
      const before = block.end_time;
      const end = toHHMM(Math.min(24 * 60 - 1, toMinutes(start) + action.minutes));
      void setBlockTimes(action.blockId, start, end).then(() =>
        toast({
          message: t('coach.lengthToast', { minutes: action.minutes }),
          tone: 'success',
          actionLabel: t('common.undo'),
          onAction: () => void setBlockTimes(action.blockId, start, before),
        }),
      );
      return;
    }

    if (action.type === 'drop_block' && block) {
      void removeBlock(action.blockId); // removeBlock already offers Undo
      return;
    }

    if (action.type === 'extend_task') {
      const task = tasks.find(candidate => candidate.id === action.taskId);
      if (!task) return;
      const before = task.duration_minutes;
      void saveTask({
        id: task.id,
        goal_id: task.goal_id,
        title: task.title,
        duration_minutes: action.minutes,
      }).then(() => {
        void generatePlan();
        toast({
          message: t('coach.taskToast', { minutes: action.minutes }),
          tone: 'success',
          actionLabel: t('common.undo'),
          onAction: () =>
            void saveTask({
              id: task.id,
              goal_id: task.goal_id,
              title: task.title,
              duration_minutes: before,
            }).then(() => void generatePlan()),
        });
      });
      return;
    }

    if (action.type === 'replan') {
      void generatePlan();
      return;
    }

    toast({ message: t('coach.noted'), tone: 'info' });
  };

  return (
    <section className="card anim-up border-brand bg-brand-soft/25" aria-label={t('coach.title')}>
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <Sparkles size={18} aria-hidden className="text-brand" />
        {t('coach.title')}
      </h2>
      <p className="mt-1 text-sm text-muted">{t('coach.intro')}</p>

      <ul className="mt-3 grid gap-2">
        {suggestions.map(item => {
          const Icon = ICONS[item.tone];
          const canAct = item.action.type !== 'none';
          const block = blocks.find(candidate => candidate.id === blockIdOf(item.action));
          return (
            <li key={item.fingerprint} className="rounded-xl border border-line bg-surface p-3">
              <p className="flex items-start gap-2 font-medium">
                <Icon size={16} aria-hidden className={`mt-1 shrink-0 ${TONE_COLOUR[item.tone]}`} />
                <span className="min-w-0">{t(item.key, item.vars)}</span>
              </p>
              <p className="mt-1 pl-6 text-sm text-muted">{t(item.whyKey, item.whyVars)}</p>
              <div className="mt-2 flex flex-wrap gap-2 pl-6">
                {canAct ? (
                  <button
                    type="button"
                    className="btn btn-brand btn-sm"
                    onClick={() => accept(item)}
                  >
                    <Check size={16} aria-hidden />
                    {t('coach.accept')}
                  </button>
                ) : (
                  <Link to="/progress" className="btn btn-quiet btn-sm">
                    {t('coach.seeProgress')}
                  </Link>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setDismissed(list => [...list, item.fingerprint])}
                >
                  <X size={16} aria-hidden />
                  {t('coach.notNow')}
                </button>
                {block ? (
                  <span className="pill bg-surface-2 text-muted self-center">
                    {durationMinutes(block.start_time, block.end_time)} min
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      <p className="mt-3 text-xs text-muted">
        {t('coach.privacy')}{' '}
        <Link to="/settings" className="underline">
          {t('coach.turnOff')}
        </Link>
      </p>
    </section>
  );
}
