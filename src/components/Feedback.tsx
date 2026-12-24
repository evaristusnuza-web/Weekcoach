import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useI18n } from '../i18n';

/** A friendly screen for "nothing here yet" (section 7 and 15). */
export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="card flex flex-col items-center gap-3 py-8 text-center anim-up">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-brand-soft text-brand">
        {icon}
      </span>
      <h3 className="text-lg">{title}</h3>
      <p className="max-w-sm text-muted">{body}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

/** Setup runs in short steps with a progress bar (section 7). */
export function StepBar({ current, total }: { current: number; total: number }) {
  const { t } = useI18n();
  const percent = Math.round((current / total) * 100);
  return (
    <div>
      <p className="label" id={`step-${current}`}>
        {t('common.step', { n: current, total })}
      </p>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={current}
        aria-labelledby={`step-${current}`}
        className="h-2 w-full overflow-hidden rounded-full bg-surface-2"
      >
        <div
          className="h-full rounded-full bg-brand transition-all duration-300"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

/** Small celebration when a task is done (section 7). CSS hides it for reduced motion. */
export function Celebration({ fire }: { fire: number }) {
  const [visible, setVisible] = useState(false);
  const bits = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        id: i,
        left: 8 + Math.round(Math.random() * 84),
        delay: Math.round(Math.random() * 250),
        colour: ['#FF7A66', '#34D399', '#4338CA', '#F59E0B'][i % 4],
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fire],
  );

  useEffect(() => {
    if (!fire) return;
    setVisible(true);
    const timer = setTimeout(() => setVisible(false), 1100);
    return () => clearTimeout(timer);
  }, [fire]);

  if (!visible) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {bits.map((bit) => (
        <span
          key={bit.id}
          className="confetti-bit absolute bottom-6 block h-2 w-2 rounded-sm"
          style={{
            left: `${bit.left}%`,
            background: bit.colour,
            animationDelay: `${bit.delay}ms`,
          }}
        />
      ))}
    </div>
  );
}

/** One headline number with a short explanation - used on the progress screen. */
export function Stat({
  value,
  label,
  hint,
  icon,
  tone = 'brand',
}: {
  value: string;
  label: string;
  hint?: string;
  icon: ReactNode;
  tone?: 'brand' | 'success' | 'action';
}) {
  const ring = {
    brand: 'bg-brand-soft text-brand',
    success: 'bg-success-soft text-[#1E1B2E]',
    action: 'bg-action-soft text-[#1E1B2E]',
  }[tone];
  return (
    <div className="card">
      <span className={`mb-3 inline-grid h-10 w-10 place-items-center rounded-full ${ring}`}>
        {icon}
      </span>
      <p className="font-heading text-2xl font-semibold">{value}</p>
      <p className="text-sm font-medium">{label}</p>
      {hint ? <p className="mt-1 text-sm text-muted">{hint}</p> : null}
    </div>
  );
}
