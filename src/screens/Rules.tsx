/**
 * Rules & Review — version 2's screen.
 *
 * Three halves: the promises you protect your week with, what this week actually
 * asks for against the hours you really get, and a timetable you already have.
 *
 * The rules feed straight into the planner (see lib/planner.ts), so switching one
 * on changes the next plan you make and nothing else. Nothing here is a command:
 * a duty you typed yourself is never deleted by a rule, the plan keeps it and
 * tells you it clashed.
 */
import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  Clock,
  FileUp,
  Heart,
  Moon,
  Sunrise,
  Target,
  Trash2,
  TrendingDown,
  X,
} from 'lucide-react';
import { DayPicker, NumberField, SwitchField, TimeField } from '../components/Field';
import { CoachReview } from '../components/CoachReview';
import { useI18n } from '../i18n';
import { factorTable } from '../lib/coach';
import { loadFixes, planQuality, weekLoad, type LoadInput } from '../lib/estimate';
import { dutiesFromEvents, parseTimetableFile, type ImportedEvent } from '../lib/ics';
import { DEFAULT_PROTECT, describeProtect, type ProtectSettings } from '../lib/rules';
import { durationMinutes, formatDuration, toMinutes } from '../lib/time';
import { useWeek } from '../state/WeekContext';
import { useUI } from '../state/UIContext';
import type { Weekday } from '../types';

/** The five rules, with the icon the screen shows for each one. */
const RULE_ICON = { evening: Moon, morning: Sunrise, dayOff: Heart, maxItems: Target } as const;

export function RulesScreen() {
  const { t, dayNames } = useI18n();
  const { rules, setRules, resetRules } = useUI();
  const protect = rules.protect;

  /** Change one rule without touching the others. */
  const patch = (next: Partial<ProtectSettings>) =>
    setRules({ protect: { ...DEFAULT_PROTECT, ...protect, ...next } });

  /** The chips under the title, built from the rules by lib/rules.ts. */
  const summary = useMemo(
    () =>
      describeProtect(protect, {
        evening: t('rules.eveningSentence'),
        morning: t('rules.morningSentence'),
        dayOff: t('rules.dayOffSentence'),
        maxItems: t('rules.maxItemsSentence'),
        peak: t('rules.peakSentence'),
        dayNames: dayNames.short,
      }),
    [protect, t, dayNames],
  );

  return (
    <div className="grid gap-4">
      <header className="card card-hero">
        <h1 className="font-heading text-2xl font-semibold text-brand">{t('rules.title')}</h1>
        <p className="mt-1 text-base text-muted">{t('rules.intro')}</p>
        {summary.length ? (
          <ul className="mt-3 flex flex-wrap gap-2">
            {summary.map(line => (
              <li
                key={line}
                className="flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3 py-1.5 text-sm font-medium"
              >
                <Check size={14} aria-hidden className="text-success" />
                {line}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 rounded-xl bg-surface-2 px-3 py-2 text-sm text-muted">
            {t('rules.noneYet')}
          </p>
        )}
      </header>

      {/* ---------------------------------------------------- the five rules */}
      <section className="card" aria-labelledby="rules-protected">
        <h2 id="rules-protected" className="font-heading text-lg font-semibold">
          {t('rules.protected')}
        </h2>
        <p className="mt-1 text-sm text-muted">{t('rules.protectedHelp')}</p>

        <div className="mt-3 grid gap-3">
          <TimeRule
            icon={RULE_ICON.evening}
            settings={protect.evening}
            onLabel={t('rules.evening')}
            help={t('rules.eveningHelp')}
            timeLabel={t('rules.fromTime')}
            dayLabel={t('rules.onTheseDays')}
            onChange={evening => patch({ evening })}
          />

          <TimeRule
            icon={RULE_ICON.morning}
            settings={protect.morning}
            onLabel={t('rules.morning')}
            help={t('rules.morningHelp')}
            timeLabel={t('rules.untilTime')}
            dayLabel={t('rules.onTheseDays')}
            onChange={morning => patch({ morning })}
          />

          <div className="rounded-2xl border border-line bg-surface-2/60 p-3">
            <SwitchField
              label={t('rules.dayOff')}
              help={t('rules.dayOffHelp')}
              checked={protect.dayOff.on}
              onLabel={t('common.on')}
              offLabel={t('common.off')}
              onChange={on => patch({ dayOff: { ...protect.dayOff, on } })}
            />
            {protect.dayOff.on ? (
              <div className="mt-3">
                <DayPicker
                  label={t('rules.whichDays')}
                  selected={protect.dayOff.days as Weekday[]}
                  onChange={days => patch({ dayOff: { ...protect.dayOff, days } })}
                />
              </div>
            ) : null}
          </div>

          <div className="rounded-2xl border border-line bg-surface-2/60 p-3">
            <SwitchField
              label={t('rules.maxItems')}
              help={t('rules.maxItemsHelp')}
              checked={protect.maxItems.on}
              onLabel={t('common.on')}
              offLabel={t('common.off')}
              onChange={on => patch({ maxItems: { ...protect.maxItems, on } })}
            />
            {protect.maxItems.on ? (
              <div className="mt-3">
                <NumberField
                  label={t('rules.howMany')}
                  value={protect.maxItems.count}
                  min={1}
                  max={10}
                  onChange={count => patch({ maxItems: { on: true, count } })}
                  hint={t('rules.maxItemsHelp')}
                />
              </div>
            ) : null}
          </div>

          <div className="rounded-2xl border border-line bg-surface-2/60 p-3">
            <SwitchField
              label={t('rules.peak')}
              help={t('rules.peakHelp')}
              checked={protect.peak.on}
              onLabel={t('common.on')}
              offLabel={t('common.off')}
              onChange={on => patch({ peak: { ...protect.peak, on } })}
            />
            {protect.peak.on ? (
              <div className="mt-3 grid gap-3">
                <div className="grid grid-cols-2 gap-3">
                  <TimeField
                    label={t('rules.fromTime')}
                    value={protect.peak.start}
                    onChange={start => patch({ peak: { ...protect.peak, start } })}
                  />
                  <TimeField
                    label={t('rules.untilTime')}
                    value={protect.peak.end}
                    onChange={end => patch({ peak: { ...protect.peak, end } })}
                  />
                </div>
                <DayPicker
                  label={t('rules.onTheseDays')}
                  selected={protect.peak.days as Weekday[]}
                  onChange={days => patch({ peak: { ...protect.peak, days } })}
                />
              </div>
            ) : null}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-quiet btn-sm" onClick={resetRules}>
            {t('rules.reset')}
          </button>
          <p className="text-sm text-muted">{t('rules.applyNote')}</p>
        </div>
      </section>

      <WorkloadCard />
      <QualityCard />

      {/* -------------------------------------------------- planned vs actual */}
      <section className="card" aria-labelledby="rules-review">
        <h2 id="rules-review" className="font-heading text-lg font-semibold">
          {t('rules.reviewTitle')}
        </h2>
        <p className="mt-1 text-sm text-muted">{t('rules.reviewIntro')}</p>
        <div className="mt-3">
          <CoachReview />
        </div>
        <Link to="/progress" className="btn btn-quiet btn-sm mt-3 inline-flex">
          {t('rules.allNumbers')}
        </Link>
      </section>

      <ImportCard />
    </div>
  );
}

/* ------------------------------------------------------------------ pieces */

/** A switch plus, once it is on, the time and the days it applies to. */
function TimeRule({
  icon: Icon,
  settings,
  onLabel,
  help,
  onChange,
  timeLabel,
  dayLabel,
}: {
  icon: typeof Moon;
  settings: { on: boolean; time: string; days: number[] };
  onLabel: string;
  help: string;
  onChange(next: { on: boolean; time: string; days: number[] }): void;
  timeLabel: string;
  dayLabel: string;
}) {
  const { t } = useI18n();
  return (
    <div className="rounded-2xl border border-line bg-surface-2/60 p-3">
      <SwitchField
        label={onLabel}
        help={help}
        checked={settings.on}
        onLabel={t('common.on')}
        offLabel={t('common.off')}
        onChange={on => onChange({ ...settings, on })}
      />
      {settings.on ? (
        <div className="mt-3 grid gap-3">
          <div className="flex items-start gap-3">
            <Icon size={20} aria-hidden className="mt-6 shrink-0 text-muted" />
            <div className="min-w-0 flex-1">
              <TimeField
                label={timeLabel}
                value={settings.time}
                onChange={time => onChange({ ...settings, time })}
              />
            </div>
          </div>
          <DayPicker
            label={dayLabel}
            selected={settings.days as Weekday[]}
            onChange={days => onChange({ ...settings, days })}
          />
        </div>
      ) : null}
    </div>
  );
}

/**
 * The numbers this screen shows, in one place, so the workload card and the
 * quality card can never disagree about what the week looks like.
 */
function useWeekNumbers(): { load: ReturnType<typeof weekLoad>; input: LoadInput } {
  const { rules } = useUI();
  const week = useWeek();
  const factors = factorTable(week.blocks, week.actuals);
  const input: LoadInput = {
    weekStart: week.weekStart,
    sleep: {
      start: week.profile?.sleep_start ?? '23:00',
      end: week.profile?.sleep_end ?? '06:30',
    },
    obligations: week.obligations,
    tasks: week.tasks,
    goals: week.goals,
    activities: week.activities,
    blocks: week.blocks,
    dailyRest: rules.dailyRest,
    protect: rules.protect,
    factors: Object.fromEntries(factors.map(entry => [entry.type, entry.factor])),
  };
  return { load: weekLoad(input), input };
}

/**
 * The workload detector: what you asked for against the hours you really have,
 * with the ways out. Every button can be undone from the toast it raises.
 */
function WorkloadCard() {
  const { t, dayNames } = useI18n();
  const { setRules, toast } = useUI();
  const week = useWeek();
  const { load, input } = useWeekNumbers();
  const fixes = loadFixes(load, input);
  const typeNames = {
    obligation: t('plan.typeObligation'),
    goal_task: t('plan.typeGoalTask'),
    activity: t('plan.typeActivity'),
  };
  const statusWords: Record<string, string> = {
    roomy: t('estimate.roomy'),
    balanced: t('estimate.balanced'),
    tight: t('estimate.tight'),
    over: t('estimate.over'),
  };

  const applyFix = async (fix: (typeof fixes)[number]) => {
    if (fix.action === 'move' && fix.blockId && fix.date) {
      const from = week.blocks.find(block => block.id === fix.blockId);
      await week.moveBlock(fix.blockId, fix.date);
      toast({
        message: t('estimate.movedToast', {
          title: from?.title ?? '',
          day: dayNames.short[dayIndexOf(fix.date)] ?? fix.date,
        }),
        tone: 'success',
        actionLabel: t('common.undo'),
        onAction: () => void (from ? week.moveBlock(from.id, from.date) : null),
        duration: 8000,
      });
      return;
    }

    if (fix.action === 'split' && fix.blockId) {
      const block = week.blocks.find(item => item.id === fix.blockId);
      if (!block) return;
      const minutes = durationMinutes(block.start_time, block.end_time);
      const half = Math.max(25, Math.floor(minutes / 2 / 5) * 5);
      await week.setBlockTimes(block.id, block.start_time, addClock(block.start_time, half));
      toast({
        message: t('estimate.splitToast', { minutes: half }),
        tone: 'success',
        actionLabel: t('common.undo'),
        onAction: () => void week.setBlockTimes(block.id, block.start_time, block.end_time),
        duration: 8000,
      });
      return;
    }

    if (fix.action === 'drop' && fix.taskId) {
      const task = week.tasks.find(item => item.id === fix.taskId);
      await week.removeTask(fix.taskId);
      toast({
        message: t('estimate.droppedToast', { title: task?.title ?? '' }),
        tone: 'info',
        duration: 8000,
      });
      return;
    }

    if (fix.action === 'rest') {
      const next = Math.min(240, input.dailyRest + 30);
      setRules({ dailyRest: next });
      toast({
        message: t('estimate.restToast', { minutes: next }),
        tone: 'success',
        actionLabel: t('common.undo'),
        onAction: () => setRules({ dailyRest: input.dailyRest }),
        duration: 8000,
      });
    }
  };

  return (
    <section className="card" aria-labelledby="rules-load">
      <h2 id="rules-load" className="font-heading text-lg font-semibold">
        {t('estimate.title')}
      </h2>
      <p className="mt-1 text-sm text-muted">{t('estimate.intro')}</p>

      <div className="mt-3 grid gap-2">
        <LoadBar
          label={t('estimate.demand')}
          minutes={load.demand}
          against={Math.max(load.capacity, load.demand)}
          tone="brand"
        />
        <LoadBar
          label={t('estimate.capacity')}
          minutes={load.capacity}
          against={Math.max(load.capacity, load.demand)}
          tone="quiet"
        />
      </div>

      <p
        className={`mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold ${
          load.status === 'over' ? 'bg-danger/15 text-danger' : 'bg-surface-2 text-ink'
        }`}
      >
        {load.status === 'over' ? (
          <AlertTriangle size={16} aria-hidden />
        ) : (
          <Check size={16} aria-hidden />
        )}
        {statusWords[load.status]}
        {load.status === 'over'
          ? ` · ${t('estimate.overBy', { time: formatDuration(load.over) })}`
          : ` · ${t('estimate.left', { time: formatDuration(Math.max(0, load.slack)) })}`}
      </p>

      <ul className="mt-3 grid gap-1 text-sm text-muted">
        {load.byType.map(entry => (
          <li key={entry.type} className="flex items-center justify-between gap-2">
            <span>{typeNames[entry.type]}</span>
            <span>
              {formatDuration(entry.asked)}
              {/* the arrow is the learned size, and it is a word, not a colour */}
              {entry.expected !== entry.asked ? ` → ${formatDuration(entry.expected)}` : ''}
            </span>
          </li>
        ))}
      </ul>

      {fixes.length ? (
        <div className="mt-4">
          <p className="text-sm font-semibold">{t('estimate.waysOut')}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {fixes.map(fix => (
              <button
                key={`${fix.key}-${fix.action}-${fix.blockId ?? fix.taskId ?? 'day'}`}
                type="button"
                className="btn btn-quiet btn-sm min-h-12"
                onClick={() => void applyFix(fix)}
              >
                {fix.action === 'drop' ? (
                  <Trash2 size={16} aria-hidden />
                ) : fix.action === 'split' ? (
                  <TrendingDown size={16} aria-hidden />
                ) : (
                  <Clock size={16} aria-hidden />
                )}
                {t(fix.key, { time: formatDuration(fix.minutes), minutes: fix.minutes })}
              </button>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted">{t('estimate.reversible')}</p>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted">{t('estimate.fits')}</p>
      )}
    </section>
  );
}

/** One bar: minutes asked for, against the wider of the two numbers. */
function LoadBar({
  label,
  minutes,
  against,
  tone,
}: {
  label: string;
  minutes: number;
  against: number;
  tone: 'brand' | 'quiet';
}) {
  const percent = against > 0 ? Math.min(100, Math.round((minutes / against) * 100)) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-sm text-muted">{formatDuration(minutes)}</span>
      </div>
      <div className="mt-1 h-3 overflow-hidden rounded-full bg-surface-2" role="presentation">
        <div
          className={`h-full rounded-full ${tone === 'brand' ? 'bg-brand' : 'bg-line'}`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

/** The plan-quality score, with every reason written out. */
function QualityCard() {
  const { t } = useI18n();
  const { load, input } = useWeekNumbers();
  const quality = planQuality(load, input);
  return (
    <section className="card" aria-labelledby="rules-quality">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="rules-quality" className="font-heading text-lg font-semibold">
          {t('estimate.qualityTitle')}
        </h2>
        <p className="flex items-baseline gap-1">
          <span className="font-heading text-3xl font-semibold text-brand">{quality.score}</span>
          <span className="text-sm text-muted">{t('estimate.qualityOfHundred')}</span>
        </p>
      </div>
      <ul className="mt-2 grid gap-1 text-sm">
        {quality.notes.map(note => (
          <li key={note.key} className="flex items-start gap-2">
            {note.good ? (
              <Check size={16} aria-hidden className="mt-0.5 shrink-0 text-success" />
            ) : (
              <X size={16} aria-hidden className="mt-0.5 shrink-0 text-danger" />
            )}
            <span>{t(note.key)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-muted">{t('estimate.qualityHelp')}</p>
    </section>
  );
}

/** Choosing a calendar file, and turning the events you pick into duties. */
function ImportCard() {
  const { t, dayNames } = useI18n();
  const week = useWeek();
  const { toast } = useUI();
  const picker = useRef<HTMLInputElement | null>(null);
  const [events, setEvents] = useState<ImportedEvent[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const openFile = async (file: File) => {
    setBusy(true);
    try {
      const report = parseTimetableFile(await file.text());
      setEvents(report.events);
      setPicked(new Set(report.events.map(eventKey)));
      setProblems(
        report.problems.map(problem =>
          problem.detail ? `${t(problem.key, { detail: problem.detail })}` : t(problem.key),
        ),
      );
      if (!report.events.length) toast({ message: t('import.noneFound'), tone: 'info' });
    } catch {
      setEvents([]);
      setProblems([t('import.cannotRead')]);
    } finally {
      setBusy(false);
    }
  };

  const doImport = async () => {
    const chosen = (events ?? []).filter(event => picked.has(eventKey(event)));
    const duties = dutiesFromEvents(chosen);
    if (!duties.length) return;
    setBusy(true);
    let added = 0;
    for (const duty of duties) {
      const ok = await week.saveObligation({
        title: duty.title,
        days: duty.days,
        start_time: duty.start_time,
        end_time: duty.end_time,
      });
      if (ok) added += 1;
    }
    setBusy(false);
    setEvents(null);
    toast({
      message: t('import.done', { n: added }),
      tone: added > 0 ? 'success' : 'error',
      duration: 7000,
    });
    if (added > 0) void week.generatePlan();
  };

  return (
    <section className="card" aria-labelledby="rules-import">
      <h2 id="rules-import" className="font-heading text-lg font-semibold">
        {t('import.title')}
      </h2>
      <p className="mt-1 text-sm text-muted">{t('import.intro')}</p>

      <input
        ref={picker}
        type="file"
        accept=".ics,.csv,text/calendar,text/csv"
        className="sr-only"
        onChange={event => {
          const file = event.target.files?.[0];
          if (file) void openFile(file);
          event.target.value = '';
        }}
      />
      <button
        type="button"
        className="btn btn-quiet btn-sm mt-3 inline-flex min-h-12"
        onClick={() => picker.current?.click()}
        disabled={busy}
      >
        <FileUp size={16} aria-hidden />
        {t('import.choose')}
      </button>

      {problems.length ? (
        <ul className="mt-3 grid gap-1 text-sm text-muted" role="status">
          {problems.slice(0, 5).map(line => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : null}

      {events && events.length ? (
        <div className="mt-3 grid gap-2">
          <p className="text-sm font-medium">{t('import.found', { n: events.length })}</p>
          <ul className="grid gap-1">
            {events.slice(0, 40).map(event => {
              const key = eventKey(event);
              const on = picked.has(key);
              return (
                <li key={key}>
                  <button
                    type="button"
                    aria-pressed={on}
                    className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-line bg-surface px-3 text-left [&:not([aria-pressed=true])]:opacity-60"
                    onClick={() =>
                      setPicked(current => {
                        const next = new Set(current);
                        if (next.has(key)) next.delete(key);
                        else next.add(key);
                        return next;
                      })
                    }
                  >
                    <span className="shrink-0">
                      {on ? (
                        <Check size={18} aria-hidden className="text-success" />
                      ) : (
                        <X size={18} aria-hidden className="text-muted" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{event.title}</span>
                      <span className="block text-sm text-muted">
                        {event.repeats
                          ? event.repeats.map(day => dayNames.short[day]).join(' · ')
                          : dayNames.short[dayIndexOf(event.date)]}{' '}
                        · {event.start}–{event.end}
                        {event.allDay ? ` · ${t('import.allDay')}` : ''}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-primary btn-sm min-h-12"
              onClick={() => void doImport()}
              disabled={busy || !picked.size}
            >
              {t('import.button', { n: picked.size })}
            </button>
            <button
              type="button"
              className="btn btn-quiet btn-sm min-h-12"
              onClick={() => setEvents(null)}
            >
              {t('common.cancel')}
            </button>
          </div>
          <p className="text-sm text-muted">{t('import.weeklyNote')}</p>
        </div>
      ) : null}
    </section>
  );
}

/* ----------------------------------------------------------------- helpers */

const eventKey = (event: ImportedEvent) =>
  `${event.title}|${event.date}|${event.start}|${event.end}`;

/** Which weekday a date falls on, Monday first (0 = Monday). */
function dayIndexOf(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  const stamp = new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  return (stamp.getDay() + 6) % 7;
}

/** "08:00" plus 90 minutes is "09:30", and it never leaves the day. */
function addClock(from: string, minutes: number): string {
  const total = Math.min(1439, toMinutes(from) + minutes);
  const h = String(Math.floor(total / 60)).padStart(2, '0');
  const m = String(total % 60).padStart(2, '0');
  return `${h}:${m}`;
}
