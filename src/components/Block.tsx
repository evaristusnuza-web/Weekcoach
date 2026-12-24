import { useState } from 'react';
import {
  ArrowUpDown,
  CalendarClock,
  Check,
  Heart,
  MoveRight,
  Pencil,
  Target,
  TriangleAlert,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { Modal } from './Modal';
import { TimeField, timeRangeError } from './Field';
import { useI18n } from '../i18n';
import { durationMinutes, formatDuration, friendlyDate, toMinutes, weekDates } from '../lib/time';
import type { BlockType, ISODate, PlanBlock } from '../types';

/**
 * Each type of block has its own icon, never only a colour (section 7).
 */
export const blockMeta: Record<
  BlockType,
  { icon: LucideIcon; labelKey: string; pill: string; rail: string }
> = {
  obligation: {
    icon: CalendarClock,
    labelKey: 'plan.typeObligation',
    pill: 'bg-brand-soft text-brand',
    rail: 'bg-brand',
  },
  goal_task: {
    icon: Target,
    labelKey: 'plan.typeGoalTask',
    pill: 'bg-action-soft text-[#1E1B2E]',
    rail: 'bg-action',
  },
  activity: {
    icon: Heart,
    labelKey: 'plan.typeActivity',
    pill: 'bg-success-soft text-[#1E1B2E]',
    rail: 'bg-success',
  },
};

export function TypeBadge({ type }: { type: BlockType }) {
  const { t } = useI18n();
  const meta = blockMeta[type];
  const Icon = meta.icon;
  return (
    <span className={`pill ${meta.pill}`}>
      <Icon size={14} aria-hidden />
      {t(meta.labelKey)}
    </span>
  );
}

export function BlockCard({
  block,
  onToggleDone,
  onMove,
  onEdit,
  onDelete,
  showDate,
}: {
  block: PlanBlock;
  onToggleDone?(): void;
  onMove?(): void;
  onEdit?(): void;
  onDelete?(): void;
  showDate?: boolean;
}) {
  const { t, dayNames, months } = useI18n();
  const done = block.status === 'done';
  const meta = blockMeta[block.type];
  const Icon = meta.icon;
  const minutes = durationMinutes(block.start_time, block.end_time);

  return (
    <div
      className={`card relative flex items-stretch gap-0 overflow-hidden p-0 ${
        done ? 'border-success bg-success-soft/50' : ''
      }`}
    >
      <span aria-hidden className={`w-1.5 shrink-0 ${meta.rail}`} />
      <div className="flex min-w-0 flex-1 items-start gap-3 p-3">
        <button
          type="button"
          disabled={!onToggleDone}
          onClick={onToggleDone}
          aria-pressed={done}
          aria-label={done ? t('today.markUndone') : t('today.markDone')}
          className={`mt-0.5 grid min-h-10 w-10 shrink-0 place-items-center rounded-full border-2 transition ${
            done
              ? 'border-success bg-success text-[#1E1B2E]'
              : 'border-line bg-surface text-muted hover:border-brand hover:text-brand'
          } disabled:opacity-70`}
        >
          {done ? <Check size={20} aria-hidden /> : <Icon size={18} aria-hidden />}
        </button>

        <button
          type="button"
          onClick={onToggleDone}
          disabled={!onToggleDone}
          className="min-w-0 flex-1 text-left disabled:cursor-default"
        >
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-heading text-base font-semibold leading-snug">
              {block.start_time} – {block.end_time}
            </span>
            <span className="text-sm text-muted">{formatDuration(minutes)}</span>
            {showDate ? (
              <span className="text-sm text-muted">
                {friendlyDate(block.date, { shortDays: dayNames.short, months })}
              </span>
            ) : null}
          </span>
          <span className={`mt-0.5 block text-base ${done ? 'line-through opacity-70' : ''}`}>
            {block.title}
          </span>
          <span className="mt-2 flex flex-wrap items-center gap-2">
            <TypeBadge type={block.type} />
            {done ? (
              <span className="pill bg-success text-[#1E1B2E]">
                <Check size={14} aria-hidden />
                {t('common.done')}
              </span>
            ) : null}
            {block.moved ? (
              <span className="pill bg-surface-2 text-muted">
                <ArrowUpDown size={14} aria-hidden />
                {t('plan.movedBlock')}
              </span>
            ) : null}
          </span>
        </button>

        {(onMove || onEdit || onDelete) && (
          <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
            {onMove ? (
              <button
                type="button"
                onClick={onMove}
                aria-label={t('plan.move')}
                className="btn btn-ghost min-h-10 w-10 rounded-lg p-0"
              >
                <MoveRight size={18} aria-hidden />
              </button>
            ) : null}
            {onEdit ? (
              <button
                type="button"
                onClick={onEdit}
                aria-label={t('plan.editBlock')}
                className="btn btn-ghost min-h-10 w-10 rounded-lg p-0"
              >
                <Pencil size={18} aria-hidden />
              </button>
            ) : null}
            {onDelete ? (
              <button
                type="button"
                onClick={onDelete}
                aria-label={t('common.delete')}
                className="btn btn-ghost min-h-10 w-10 rounded-lg p-0 text-danger"
              >
                <Trash2 size={18} aria-hidden />
              </button>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

/** Move a block to another day of the week (section 5). */
export function MoveBlockDialog({
  block,
  weekStart,
  today,
  onPick,
  onClose,
}: {
  block: PlanBlock | null;
  weekStart: ISODate;
  today: ISODate;
  onPick(date: ISODate): void;
  onClose(): void;
}) {
  const { t, dayNames, months } = useI18n();
  const names = { shortDays: dayNames.short, months };
  return (
    <Modal open={Boolean(block)} title={t('plan.moveTo')} onClose={onClose}>
      <div className="grid gap-2">
        {weekDates(weekStart).map((date, index) => (
          <button
            key={date}
            type="button"
            className="list-row justify-between text-left hover:bg-surface-2"
            onClick={() => {
              onPick(date);
              onClose();
            }}
            disabled={date === block?.date}
          >
            <span>
              <span className="font-semibold">{dayNames.long[index]}</span>
              <span className="ml-2 text-sm text-muted">
                {friendlyDate(date, names, today)}
              </span>
            </span>
            {date === block?.date ? <span className="text-sm text-muted">{t('common.done')}</span> : null}
          </button>
        ))}
      </div>
    </Modal>
  );
}

/** Edit the times of one block. End may pass midnight (section 13). */
export function EditBlockDialog({
  block,
  onSave,
  onClose,
}: {
  block: PlanBlock | null;
  onSave(start: string, end: string): Promise<void>;
  onClose(): void;
}) {
  const { t } = useI18n();
  const [start, setStart] = useState(block?.start_time ?? '09:00');
  const [end, setEnd] = useState(block?.end_time ?? '10:00');
  const [busy, setBusy] = useState(false);
  const error = block ? timeRangeError(start, end, t) : '';
  const night =
    !error && toMinutes(end) <= toMinutes(start) ? t('setup.nightNote') : undefined;

  return (
    <Modal
      open={Boolean(block)}
      title={t('plan.editBlock')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-quiet flex-1" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn btn-brand flex-1"
            disabled={Boolean(error) || busy}
            onClick={async () => {
              setBusy(true);
              await onSave(start, end);
              setBusy(false);
              onClose();
            }}
          >
            {busy ? t('app.loading') : t('common.save')}
          </button>
        </>
      }
    >
      <div className="grid gap-4">
        <p className="font-semibold">{block?.title}</p>
        <div className="grid grid-cols-2 gap-3">
          <TimeField label={t('plan.blockStart')} value={start} onChange={setStart} />
          <TimeField
            label={t('plan.blockEnd')}
            value={end}
            onChange={setEnd}
            error={error}
            hint={night}
          />
        </div>
        <p className="flex items-start gap-2 text-sm text-muted">
          <TriangleAlert size={16} aria-hidden className="mt-0.5 shrink-0" />
          {t('plan.keptNote')}
        </p>
      </div>
    </Modal>
  );
}

/** Yes/no question for something that cannot be undone. */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm(): void;
  onClose(): void;
}) {
  const { t } = useI18n();
  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-quiet flex-1" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn btn-danger flex-1"
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className="text-base">{body}</p>
    </Modal>
  );
}
