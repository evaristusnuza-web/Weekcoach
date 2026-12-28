import { useMemo } from 'react';
import { CheckCircle2, Lightbulb, PartyPopper } from 'lucide-react';
import { weekReview } from '../lib/coach';
import { currentStreak, doneDatesOf } from '../lib/stats';
import { useWeek } from '../state/WeekContext';
import { useI18n } from '../i18n';
import { useUI } from '../state/UIContext';

/**
 * The weekly review (version 2): what happened, said plainly, and one thing to try.
 * Every sentence comes from numbers the app already holds, so it is never a guess
 * and it never needs the internet.
 */
export function CoachReview() {
  const {
    blocks,
    allBlocks,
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
  } = useWeek();
  const { t, dayNames } = useI18n();
  const { rules, coach } = useUI();
  const blockNames = {
    obligation: t('plan.typeObligation'),
    goal_task: t('plan.typeGoalTask'),
    activity: t('plan.typeActivity'),
  };

  const review = useMemo(() => {
    if (!profile) return null;
    return weekReview(
      {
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
      },
      currentStreak(doneDatesOf(allBlocks), today),
    );
  }, [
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
    allBlocks,
  ]);

  if (!coach.suggestions || !review) return null;

  return (
    <section className="card anim-up" aria-label={t('coach.reviewTitle')}>
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <PartyPopper size={18} aria-hidden className="text-brand" />
        {t('coach.reviewTitle')}
      </h2>
      <p className="mt-1 text-sm text-muted">{t('coach.reviewIntro')}</p>

      {review.worked.length > 0 ? (
        <ul className="mt-3 grid gap-2">
          {review.worked.map(item => (
            <li key={item.key} className="flex items-start gap-2 text-sm">
              <CheckCircle2 size={16} aria-hidden className="mt-0.5 shrink-0 text-success" />
              <span>{t(item.key, item.vars)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted">{t('coach.reviewNothingYet')}</p>
      )}

      {review.tryNext ? (
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm">
          <Lightbulb size={16} aria-hidden className="mt-0.5 shrink-0 text-brand" />
          <span>
            <span className="font-semibold">{t('coach.reviewTry')}</span>{' '}
            {t(review.tryNext.key, review.tryNext.vars)}
          </span>
        </p>
      ) : null}
    </section>
  );
}
