/**
 * "How did it feel?" (version 3).
 *
 * Five buttons per day, all of them ordinary words, and one short reading of the
 * week. Nothing here is a diagnosis and nothing is a judgement: the app is looking
 * for a Thursday that keeps going badly, which is a planning problem, not a
 * character flaw.
 *
 * Answers are stored on this device only (see lib/ratings.ts), they can be taken
 * back one day at a time, and they never change a block on their own.
 */
import { Heart, Smile } from 'lucide-react';
import { useWeek } from '../state/WeekContext';
import { useI18n } from '../i18n';
import { RATING_FACES, RATING_KEYS, rateWeek, weakestWeekday, type Rating } from '../lib/ratings';
import { mondayOf } from '../lib/time';

/** The five levels, in the order they are offered. */
const LEVELS: Rating[] = [1, 2, 3, 4, 5];

/**
 * One question per day of the week that has already finished. A day still in front
 * of you is not asked about: there is nothing to answer yet.
 */
export function RatingsCard() {
  const { ratings, rateDay, today, dates } = useWeek();
  const { t, dayNames, dayLabel } = useI18n();

  // a day still in front of you is not asked about: there is nothing to answer yet
  const past = dates.filter(date => date <= today);
  const summary = rateWeek(ratings, dates);
  // how many Mondays of history this device has answers for, which is how the app
  // knows whether a pattern is a pattern or one bad day
  const weeksSeen = new Set(Object.keys(ratings).map(weekStart => mondayOf(weekStart))).size;
  const weak = weakestWeekday(ratings, Math.max(weeksSeen, 1));

  return (
    <section className="card anim-up">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Heart size={20} aria-hidden className="text-brand" />
        {t('ratings.title')}
      </h2>
      <p className="mt-1 text-sm text-muted">{t('ratings.intro')}</p>

      <div className="mt-4 grid gap-2">
        {past.map(date => (
          <RatingRow
            key={date}
            value={ratings[date]}
            isToday={date === today}
            label={dayLabel(date, today)}
            onPick={rating => rateDay(date, rating === ratings[date] ? null : rating)}
          />
        ))}
      </div>

      <div className="mt-4 border-t border-line pt-3 text-sm">
        {summary.average === null ? (
          <p className="text-muted">{t('ratings.noneYet')}</p>
        ) : (
          <>
            <p className="font-medium">
              {t(summary.wordKey ?? 'ratings.weekMixed')}{' '}
              {t('ratings.average', { rating: summary.average })}
            </p>
            <p className="mt-1 text-muted">
              {t('ratings.counted', { n: summary.counted, total: dates.length })}
              {summary.best
                ? ` · ${t('ratings.bestDay', { day: dayLabel(summary.best.date) })}`
                : ''}
              {summary.worst && summary.worst.rating !== summary.best?.rating
                ? ` · ${t('ratings.worstDay', { day: dayLabel(summary.worst.date) })}`
                : ''}
            </p>
            {weak ? (
              <p className="mt-2 flex items-start gap-2 text-muted">
                <Smile size={16} aria-hidden className="mt-0.5 shrink-0" />
                {t('ratings.dip', { day: dayNames.long[weak.weekday].toLowerCase() })}
              </p>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}

function RatingRow({
  value,
  label,
  isToday,
  onPick,
}: {
  value: Rating | undefined;
  label: string;
  isToday: boolean;
  onPick(rating: Rating): void;
}) {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="min-w-24 text-sm font-medium">
        {label}
        {isToday ? <span className="ml-1 text-xs text-muted">({t('goals.now')})</span> : null}
      </span>
      <div className="flex flex-wrap gap-1" role="group" aria-label={t('ratings.title')}>
        {LEVELS.map((rating, index) => {
          const active = value === rating;
          return (
            <button
              type="button"
              key={rating}
              onClick={() => onPick(rating)}
              aria-pressed={active}
              className={`btn btn-sm min-h-12 min-w-12 ${active ? 'btn-primary' : 'btn-quiet'}`}
              title={t(RATING_KEYS[index])}
            >
              <span aria-hidden>{RATING_FACES[rating]}</span>
              <span className="sr-only">{t(RATING_KEYS[index])}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
