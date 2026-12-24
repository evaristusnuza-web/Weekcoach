import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Heart,
  Minus,
  Moon,
  Pencil,
  Plus,
  Sunrise,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { DayPicker, NumberField, TextField, TimeField, timeRangeError } from '../components/Field';
import { EmptyState, StepBar } from '../components/Feedback';
import { useWeek } from '../state/WeekContext';
import { useI18n } from '../i18n';
import { durationMinutes, formatDuration, friendlyDate, toMinutes } from '../lib/time';
import type { Activity, Obligation, Weekday } from '../types';

const TOTAL_STEPS = 3;

interface DutyDraft {
  id?: string;
  title: string;
  days: Weekday[];
  start_time: string;
  end_time: string;
}

interface EnjoyDraft {
  id?: string;
  title: string;
  times_per_week: number;
  duration_minutes: number;
}

/** Section 13: "Clashing obligations - warn the user and let them fix it." */
function useClashCheck(others: Obligation[]) {
  const { t, dayNames, months } = useI18n();
  return (draft: DutyDraft): string => {
    const start = toMinutes(draft.start_time);
    const end =
      toMinutes(draft.end_time) <= start
        ? toMinutes(draft.end_time) + 1440
        : toMinutes(draft.end_time);
    for (const other of others) {
      if (other.id === draft.id) continue;
      const shared = other.days.filter(day => draft.days.includes(day));
      if (shared.length === 0) continue;
      const oStart = toMinutes(other.start_time);
      const oEnd =
        toMinutes(other.end_time) <= oStart
          ? toMinutes(other.end_time) + 1440
          : toMinutes(other.end_time);
      if (start < oEnd && oStart < end) {
        return t('setup.clashWarn', {
          other: other.title,
          day:
            dayNames.long[shared[0]] ??
            friendlyDate(String(shared[0]), { shortDays: dayNames.short, months }),
        });
      }
    }
    return '';
  };
}

function DutyDialog({
  draft,
  onClose,
  onSave,
  others,
}: {
  draft: DutyDraft | null;
  onClose(): void;
  onSave(next: DutyDraft): Promise<boolean>;
  others: Obligation[];
}) {
  const { t } = useI18n();
  const [form, setForm] = useState<DutyDraft>(
    draft ?? { title: '', days: [0, 2, 4], start_time: '08:00', end_time: '09:30' },
  );
  const [busy, setBusy] = useState(false);
  const checkClash = useClashCheck(others);

  const timeError = timeRangeError(form.start_time, form.end_time, t);
  const titleError = !form.title.trim() ? t('common.required') : '';
  const daysError = form.days.length === 0 ? t('setup.pickDay') : '';
  const clash = titleError || daysError || timeError ? '' : checkClash(form);
  const night =
    !timeError && toMinutes(form.end_time) <= toMinutes(form.start_time)
      ? t('setup.nightNote')
      : undefined;

  return (
    <Modal
      open={Boolean(draft)}
      title={form.id ? t('setup.editDuty') : t('setup.addDuty')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-quiet flex-1" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn btn-brand flex-1"
            disabled={Boolean(titleError || daysError || timeError) || busy}
            onClick={async () => {
              setBusy(true);
              const ok = await onSave(form);
              setBusy(false);
              if (ok) onClose();
            }}
          >
            {busy ? t('app.loading') : t('common.save')}
          </button>
        </>
      }
    >
      <div className="grid gap-4">
        <TextField
          label={t('setup.dutyName')}
          value={form.title}
          onChange={title => setForm({ ...form, title })}
          placeholder={t('setup.dutyNameExample')}
          error={titleError}
        />
        <DayPicker
          label={t('setup.dutyDays')}
          selected={form.days}
          onChange={days => setForm({ ...form, days })}
          error={daysError}
        />
        <div className="grid grid-cols-2 gap-3">
          <TimeField
            label={t('setup.dutyStart')}
            value={form.start_time}
            onChange={start_time => setForm({ ...form, start_time })}
          />
          <TimeField
            label={t('setup.dutyEnd')}
            value={form.end_time}
            onChange={end_time => setForm({ ...form, end_time })}
            error={timeError}
            hint={night}
          />
        </div>
        {clash ? (
          <p className="flex items-start gap-2 rounded-xl bg-warn-soft px-3 py-2 text-sm font-medium">
            <TriangleAlert size={18} aria-hidden className="mt-0.5 shrink-0" />
            {clash}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

function EnjoyDialog({
  draft,
  onClose,
  onSave,
}: {
  draft: EnjoyDraft | null;
  onClose(): void;
  onSave(next: EnjoyDraft): Promise<boolean>;
}) {
  const { t } = useI18n();
  const [form, setForm] = useState<EnjoyDraft>(
    draft ?? { title: '', times_per_week: 2, duration_minutes: 60 },
  );
  const [busy, setBusy] = useState(false);
  const titleError = !form.title.trim() ? t('common.required') : '';
  const timesError =
    !Number.isFinite(form.times_per_week) || form.times_per_week < 1 || form.times_per_week > 7
      ? t('setup.timesHelp')
      : '';
  const durationError =
    !Number.isFinite(form.duration_minutes) || form.duration_minutes < 5
      ? t('setup.durationHelp')
      : '';

  return (
    <Modal
      open={Boolean(draft)}
      title={form.id ? t('setup.editEnjoy') : t('setup.addEnjoy')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-quiet flex-1" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn btn-brand flex-1"
            disabled={Boolean(titleError || timesError || durationError) || busy}
            onClick={async () => {
              setBusy(true);
              const ok = await onSave(form);
              setBusy(false);
              if (ok) onClose();
            }}
          >
            {busy ? t('app.loading') : t('common.save')}
          </button>
        </>
      }
    >
      <div className="grid gap-4">
        <TextField
          label={t('setup.enjoyName')}
          value={form.title}
          onChange={title => setForm({ ...form, title })}
          placeholder={t('setup.enjoyNameExample')}
          error={titleError}
        />
        <div className="grid grid-cols-2 gap-3">
          <NumberField
            label={t('setup.enjoyTimes')}
            value={form.times_per_week}
            onChange={times_per_week => setForm({ ...form, times_per_week })}
            min={1}
            max={7}
            hint={t('setup.timesHelp')}
            error={timesError}
          />
          <NumberField
            label={t('setup.enjoyDuration')}
            value={form.duration_minutes}
            onChange={duration_minutes => setForm({ ...form, duration_minutes })}
            min={5}
            max={600}
            step={5}
            error={durationError}
          />
        </div>
        <p className="text-sm text-muted">{t('setup.enjoyHelp')}</p>
      </div>
    </Modal>
  );
}

const STUDENT_DUTIES: DutyDraft[] = [
  { title: 'Classes', days: [0, 1, 2, 3, 4], start_time: '08:00', end_time: '13:00' },
  { title: 'Library', days: [1, 3], start_time: '14:00', end_time: '16:00' },
];
const STUDENT_ENJOY: EnjoyDraft[] = [
  { title: 'Football with friends', times_per_week: 2, duration_minutes: 60 },
  { title: 'Music', times_per_week: 3, duration_minutes: 30 },
];
const WORKER_DUTIES: DutyDraft[] = [
  { title: 'Work', days: [0, 1, 2, 3, 4], start_time: '08:30', end_time: '17:00' },
  { title: 'Family time', days: [2, 5], start_time: '18:00', end_time: '20:00' },
];
const WORKER_ENJOY: EnjoyDraft[] = [
  { title: 'Walking', times_per_week: 4, duration_minutes: 30 },
  { title: 'Reading', times_per_week: 3, duration_minutes: 45 },
];

export function SetupScreen() {
  const {
    profile,
    obligations,
    activities,
    saveProfile,
    saveObligation,
    removeObligation,
    saveActivity,
    removeActivity,
  } = useWeek();
  const { t, dayNames } = useI18n();
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [sleepStart, setSleepStart] = useState(profile?.sleep_start ?? '23:00');
  const [sleepEnd, setSleepEnd] = useState(profile?.sleep_end ?? '06:30');
  const [dutyDraft, setDutyDraft] = useState<DutyDraft | null>(null);
  const [enjoyDraft, setEnjoyDraft] = useState<EnjoyDraft | null>(null);

  const sleepMinutes = useMemo(() => {
    const s = toMinutes(sleepStart);
    const e = toMinutes(sleepEnd);
    if (Number.isNaN(s) || Number.isNaN(e) || s === e) return 0;
    return durationMinutes(sleepStart, sleepEnd);
  }, [sleepStart, sleepEnd]);

  const stepTitles = [t('setup.sleepTitle'), t('setup.dutyTitle'), t('setup.enjoyTitle')];
  const stepHelp = [t('setup.sleepHelp'), t('setup.dutyHelp'), t('setup.enjoyHelp')];

  return (
    <div className="mx-auto grid w-full max-w-2xl gap-5 py-2">
      <header>
        <h1>{t('setup.title')}</h1>
        <p className="mt-1 text-muted">{t('setup.intro')}</p>
        <div className="mt-4">
          <StepBar current={step + 1} total={TOTAL_STEPS} />
        </div>
      </header>

      <section className="card">
        <h2 className="flex items-center gap-2 text-lg">
          {step === 0 ? (
            <Moon size={20} aria-hidden className="text-brand" />
          ) : step === 1 ? (
            <Sunrise size={20} aria-hidden className="text-brand" />
          ) : (
            <Heart size={20} aria-hidden className="text-brand" />
          )}
          {stepTitles[step]}
        </h2>
        <p className="mt-1 text-sm text-muted">{stepHelp[step]}</p>

        {step === 0 ? (
          <div className="mt-4 grid gap-4">
            <div className="grid grid-cols-2 gap-3">
              <TimeField
                label={t('setup.sleepStart')}
                value={sleepStart}
                onChange={setSleepStart}
              />
              <TimeField label={t('setup.sleepEnd')} value={sleepEnd} onChange={setSleepEnd} />
            </div>
            <p className="text-sm text-muted">
              {formatDuration(sleepMinutes)} {t('setup.sleepTotal')}
            </p>
            <button
              type="button"
              className="btn btn-brand"
              onClick={async () => {
                await saveProfile({ sleep_start: sleepStart, sleep_end: sleepEnd });
                setStep(1);
              }}
            >
              {t('common.save')} · {t('setup.dutyTitle')}
            </button>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="mt-4 grid gap-3">
            {obligations.length === 0 ? (
              <EmptyState
                icon={<Sunrise size={22} aria-hidden />}
                title={t('setup.noDuties')}
                body={t('setup.dutyHelp')}
                action={
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() =>
                      setDutyDraft({ title: '', days: [0], start_time: '08:00', end_time: '09:00' })
                    }
                  >
                    <Plus size={20} aria-hidden />
                    {t('setup.addDuty')}
                  </button>
                }
              />
            ) : (
              <ul className="grid gap-2">
                {obligations.map(item => (
                  <li key={item.id} className="list-row justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{item.title}</p>
                      <p className="text-sm text-muted">
                        {item.days.map(day => dayNames.short[day]).join(' · ')} · {item.start_time}–
                        {item.end_time}
                      </p>
                    </div>
                    <div className="flex shrink-0">
                      <button
                        type="button"
                        aria-label={t('common.edit')}
                        className="btn btn-ghost min-h-10 w-10 rounded-lg p-0"
                        onClick={() =>
                          setDutyDraft({
                            id: item.id,
                            title: item.title,
                            days: item.days,
                            start_time: item.start_time,
                            end_time: item.end_time,
                          })
                        }
                      >
                        <Pencil size={18} aria-hidden />
                      </button>
                      <button
                        type="button"
                        aria-label={t('common.delete')}
                        className="btn btn-ghost min-h-10 w-10 rounded-lg p-0 text-danger"
                        onClick={() => void removeObligation(item.id)}
                      >
                        <Trash2 size={18} aria-hidden />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap gap-2">
              {obligations.length > 0 ? (
                <button
                  type="button"
                  className="btn btn-brand"
                  onClick={() =>
                    setDutyDraft({ title: '', days: [0], start_time: '08:00', end_time: '09:00' })
                  }
                >
                  <Plus size={20} aria-hidden />
                  {t('setup.addDuty')}
                </button>
              ) : null}
              <button
                type="button"
                className="btn btn-quiet"
                onClick={async () => {
                  for (const example of STUDENT_DUTIES) {
                    if (!obligations.some(item => item.title === example.title)) {
                      await saveObligation(example);
                    }
                  }
                }}
              >
                {t('setup.exampleStudent')}
              </button>
              <button
                type="button"
                className="btn btn-quiet"
                onClick={async () => {
                  for (const example of WORKER_DUTIES) {
                    if (!obligations.some(item => item.title === example.title)) {
                      await saveObligation(example);
                    }
                  }
                }}
              >
                {t('setup.exampleWorker')}
              </button>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="mt-4 grid gap-3">
            {activities.length === 0 ? (
              <EmptyState
                icon={<Heart size={22} aria-hidden />}
                title={t('setup.noEnjoy')}
                body={t('setup.enjoyHelp')}
                action={
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() =>
                      setEnjoyDraft({ title: '', times_per_week: 2, duration_minutes: 60 })
                    }
                  >
                    <Plus size={20} aria-hidden />
                    {t('setup.addEnjoy')}
                  </button>
                }
              />
            ) : (
              <ul className="grid gap-2">
                {activities.map((item: Activity) => (
                  <li key={item.id} className="list-row justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{item.title}</p>
                      <p className="text-sm text-muted">
                        {item.times_per_week} × {formatDuration(item.duration_minutes)}{' '}
                        {t('common.perWeek')}
                      </p>
                    </div>
                    <div className="flex shrink-0">
                      <button
                        type="button"
                        aria-label={t('common.edit')}
                        className="btn btn-ghost min-h-10 w-10 rounded-lg p-0"
                        onClick={() =>
                          setEnjoyDraft({
                            id: item.id,
                            title: item.title,
                            times_per_week: item.times_per_week,
                            duration_minutes: item.duration_minutes,
                          })
                        }
                      >
                        <Pencil size={18} aria-hidden />
                      </button>
                      <button
                        type="button"
                        aria-label={t('common.delete')}
                        className="btn btn-ghost min-h-10 w-10 rounded-lg p-0 text-danger"
                        onClick={() => void removeActivity(item.id)}
                      >
                        <Trash2 size={18} aria-hidden />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap gap-2">
              {activities.length > 0 ? (
                <button
                  type="button"
                  className="btn btn-brand"
                  onClick={() =>
                    setEnjoyDraft({ title: '', times_per_week: 2, duration_minutes: 60 })
                  }
                >
                  <Plus size={20} aria-hidden />
                  {t('setup.addEnjoy')}
                </button>
              ) : null}
              <button
                type="button"
                className="btn btn-quiet"
                onClick={async () => {
                  for (const example of [...STUDENT_ENJOY, ...WORKER_ENJOY]) {
                    if (!activities.some(item => item.title === example.title)) {
                      await saveActivity(example);
                    }
                  }
                }}
              >
                {t('setup.exampleStudent')}
              </button>
            </div>
          </div>
        ) : null}
      </section>

      <nav className="flex items-center justify-between gap-3" aria-label={t('setup.title')}>
        <button
          type="button"
          className="btn btn-quiet"
          onClick={() => (step === 0 ? navigate('/today') : setStep(step - 1))}
        >
          <ArrowLeft size={20} aria-hidden />
          {t('common.back')}
        </button>
        <button type="button" className="btn btn-quiet" onClick={() => navigate('/week')}>
          <Minus size={20} aria-hidden />
          {t('common.skip')}
        </button>
        {step < TOTAL_STEPS - 1 ? (
          <button type="button" className="btn btn-primary" onClick={() => setStep(step + 1)}>
            {t('common.next')}
            <ArrowRight size={20} aria-hidden />
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={() => navigate('/goals')}>
            <Check size={20} aria-hidden />
            {t('setup.finish')}
          </button>
        )}
      </nav>

      {dutyDraft ? (
        <DutyDialog
          key={dutyDraft.id ?? 'new-duty'}
          draft={dutyDraft}
          others={obligations}
          onClose={() => setDutyDraft(null)}
          onSave={async next => {
            const ok = await saveObligation(next);
            if (ok) {
              await saveProfile({ sleep_start: sleepStart, sleep_end: sleepEnd });
            }
            return ok;
          }}
        />
      ) : null}

      {enjoyDraft ? (
        <EnjoyDialog
          key={enjoyDraft.id ?? 'new-enjoy'}
          draft={enjoyDraft}
          onClose={() => setEnjoyDraft(null)}
          onSave={async next => saveActivity(next)}
        />
      ) : null}
    </div>
  );
}
