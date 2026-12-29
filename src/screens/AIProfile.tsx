/**
 * AI Profile — version 3's screen.
 *
 * The honest answer to "what does this app think it knows about me?". Everything
 * on this page came from the person's own weeks, on this device: the size things
 * really take, which days fall apart, the words they typed about their own life.
 *
 * Three promises the layout makes visible:
 *  - every fact says where it came from and how many measurements back it up;
 *  - every fact can be switched off or deleted, one at a time;
 *  - learning can be paused, and the whole memory can be erased.
 */
import { useState } from 'react';
import { Brain, Download, Eye, EyeOff, Plus, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import { SelectField, SwitchField, TextField } from '../components/Field';
import { useI18n } from '../i18n';
import { factorTable } from '../lib/coach';
import { profileTags, LIFE_ROLES, type LifeRole } from '../lib/memory';
import { formatDuration, toMinutes } from '../lib/time';
import { useWeek } from '../state/WeekContext';
import { useUI } from '../state/UIContext';

export function AIProfileScreen() {
  const { t, dayNames } = useI18n();
  const week = useWeek();
  const { toast, rules, coach, setCoach } = useUI();
  const { ai, setAI, addStatedFact, toggleFact, removeFact, studyWeek, resetAI } = week;

  const [role, setRole] = useState<LifeRole | ''>(ai.role);
  const [about, setAbout] = useState(ai.about);
  const [newFact, setNewFact] = useState('');

  const typeNames = {
    obligation: t('plan.typeObligation'),
    goal_task: t('plan.typeGoalTask'),
    activity: t('plan.typeActivity'),
  };
  const factors = factorTable(week.blocks, week.actuals);
  const tags = profileTags(ai, {
    blocks: week.blocks,
    actuals: week.actuals,
    sleepStart: week.profile?.sleep_start ?? '23:00',
    sleepEnd: week.profile?.sleep_end ?? '06:30',
    factors,
    typeNames,
  });

  /* the day that finishes least of what it was given, from this week's blocks */
  const perDay = dayNames.short.map((name, index) => {
    const mine = week.blocks.filter(block => weekdayIndexOf(block.date) === index);
    const done = mine.filter(block => block.status === 'done').length;
    return {
      name,
      index,
      planned: mine.length,
      done,
      percent: mine.length ? Math.round((done / mine.length) * 100) : 0,
    };
  });
  const weakest = perDay.filter(day => day.planned >= 2).sort((a, b) => a.percent - b.percent)[0];
  const busiestHour = busiestStartHour(week.blocks);

  /** Download the memory as a file, so a person can read it in another program. */
  const exportJSON = () => {
    const payload = {
      app: 'WeekCoach',
      what: 'AI profile',
      note: t('ai.exportNote'),
      stored_on: 'this device only',
      exported_at: new Date().toISOString(),
      profile: ai,
      learned_sizes: factors,
      protected_rules: rules.protect,
    };
    try {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'weekcoach-ai-profile.json';
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      toast({ message: t('ai.exportFailed'), tone: 'error' });
    }
  };

  return (
    <div className="grid gap-4">
      <header className="card card-hero">
        <h1 className="font-heading text-2xl font-semibold text-brand">{t('ai.title')}</h1>
        <p className="mt-1 text-base text-muted">{t('ai.intro')}</p>
        <p className="mt-2 flex items-center gap-2 text-sm font-medium">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${
              ai.learning ? 'bg-success/20 text-ink' : 'bg-surface-2 text-muted'
            }`}
          >
            {ai.learning ? <Sparkles size={14} aria-hidden /> : <EyeOff size={14} aria-hidden />}
            {ai.learning ? t('ai.active') : t('ai.paused')}
          </span>
          <span className="text-muted">
            {t('ai.weeksStudied', { n: ai.weeksStudied })} · {t('ai.deviceOnly')}
          </span>
        </p>
      </header>

      {/* ------------------------------------------------ your own words first */}
      <section className="card" aria-labelledby="ai-about">
        <h2 id="ai-about" className="font-heading text-lg font-semibold">
          {t('ai.aboutYou')}
        </h2>
        <p className="mt-1 text-sm text-muted">{t('ai.aboutYouHelp')}</p>

        <div className="mt-3 grid gap-3">
          <SelectField<LifeRole | ''>
            label={t('ai.role')}
            value={role}
            onChange={setRole}
            options={[
              { value: '' as const, label: t('ai.roleChoose') },
              ...LIFE_ROLES.map(item => ({ value: item, label: t(`ai.roles.${item}`) })),
            ]}
          />
          <TextField
            label={t('ai.notes')}
            value={about}
            onChange={setAbout}
            maxLength={600}
            placeholder={t('ai.notesPlaceholder')}
            hint={t('ai.notesHint')}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-primary btn-sm min-h-12"
              onClick={() => {
                setAI({ role, about: about.trim(), savedAt: todayStamp() });
                studyWeek();
                toast({ message: t('ai.saved'), tone: 'success', duration: 6000 });
              }}
            >
              {t('ai.saveAndStudy')}
            </button>
            <button
              type="button"
              className="btn btn-quiet btn-sm min-h-12"
              onClick={() => {
                setAI({ role, about: about.trim(), savedAt: todayStamp() });
                studyWeek();
                toast({ message: t('ai.applied'), tone: 'success', duration: 6000 });
              }}
            >
              {t('ai.applyToPlan')}
            </button>
          </div>
        </div>

        <form
          className="mt-4 grid gap-2"
          onSubmit={event => {
            event.preventDefault();
            if (!newFact.trim()) return;
            addStatedFact(newFact);
            setNewFact('');
            toast({ message: t('ai.factAdded'), tone: 'success', duration: 5000 });
          }}
        >
          <TextField
            label={t('ai.tellItSomething')}
            value={newFact}
            onChange={setNewFact}
            maxLength={300}
            placeholder={t('ai.factPlaceholder')}
          />
          <button type="submit" className="btn btn-quiet btn-sm min-h-12 justify-self-start">
            <Plus size={16} aria-hidden />
            {t('ai.addFact')}
          </button>
        </form>
      </section>

      {/* ------------------------------------------------------- learned model */}
      <section className="card" aria-labelledby="ai-model">
        <h2 id="ai-model" className="font-heading text-lg font-semibold">
          {t('ai.learnedModel')}
        </h2>
        <p className="mt-1 text-sm text-muted">{t('ai.learnedModelHelp')}</p>

        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {factors.length ? (
            factors.map(entry => (
              <ModelTile
                key={entry.type}
                title={t('ai.durationFactor', { type: typeNames[entry.type] })}
                value={`×${entry.factor.toFixed(2)}`}
                note={t('ai.fromAnswers', { n: entry.samples })}
              />
            ))
          ) : (
            <p className="text-sm text-muted">{t('ai.noSizesYet')}</p>
          )}

          {weakest ? (
            <ModelTile
              title={t('ai.weakestDay')}
              value={`${weakest.name} ${weakest.percent}%`}
              note={t('ai.ofPlannedDone', { n: weakest.done, total: weakest.planned })}
            />
          ) : null}

          {busiestHour ? (
            <ModelTile
              title={t('ai.peakWindow')}
              value={busiestHour}
              note={t('ai.whenWorkGetsDone')}
            />
          ) : null}

          <ModelTile
            title={t('ai.restKept')}
            value={formatDuration(rules.dailyRest)}
            note={t('ai.restKeptHelp')}
          />
        </div>

        {tags.length ? (
          <ul className="mt-3 flex flex-wrap gap-2" aria-label={t('ai.tags')}>
            {tags.map(tag => (
              <li
                key={tag}
                className="rounded-full border border-line bg-surface-2 px-3 py-1.5 text-sm font-medium"
              >
                {t(`ai.tagsList.${tag}`)}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {/* --------------------------------------------------------- the memory */}
      <section className="card" aria-labelledby="ai-memory">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="ai-memory" className="font-heading text-lg font-semibold">
            {t('ai.memoryTitle')}
          </h2>
          <p className="text-sm text-muted">
            {t('ai.memoryCount', { n: ai.facts.length, max: 40 })}
          </p>
        </div>
        <p className="mt-1 text-sm text-muted">{t('ai.memoryHelp')}</p>

        {ai.facts.length ? (
          <ul className="mt-3 grid gap-2">
            {ai.facts.map(fact => (
              <li
                key={fact.id}
                className={`rounded-2xl border border-line p-3 ${fact.on ? 'bg-surface' : 'bg-surface-2/60'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand">
                        {fact.source === 'stated' ? t('ai.userStated') : t('ai.learned')}
                      </span>
                      <span className="text-xs text-muted">{fact.addedAt}</span>
                    </p>
                    <p className="mt-1 break-words font-medium">
                      {fact.source === 'stated' && fact.text
                        ? fact.text
                        : t(fact.key, speakVars(fact.vars, dayNames.long))}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={fact.on ? t('ai.switchOff') : t('ai.switchOn')}
                      title={fact.on ? t('ai.switchOff') : t('ai.switchOn')}
                      onClick={() => toggleFact(fact.id)}
                    >
                      {fact.on ? <Eye size={18} aria-hidden /> : <EyeOff size={18} aria-hidden />}
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={t('ai.forgetFact')}
                      title={t('ai.forgetFact')}
                      onClick={() => removeFact(fact.id)}
                    >
                      <Trash2 size={18} aria-hidden />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 rounded-xl bg-surface-2 px-3 py-2 text-sm text-muted">
            {t('ai.memoryEmpty')}
          </p>
        )}

        <button
          type="button"
          className="btn btn-quiet btn-sm mt-3 inline-flex min-h-12"
          onClick={studyWeek}
        >
          <Brain size={16} aria-hidden />
          {t('ai.studyNow')}
        </button>
      </section>

      {/* ------------------------------------------------- what it does to plans */}
      <section className="card" aria-labelledby="ai-impact">
        <h2 id="ai-impact" className="font-heading text-lg font-semibold">
          {t('ai.impactTitle')}
        </h2>
        <ul className="mt-2 grid gap-1 text-base">
          {coach.askTiming && factors.length ? (
            <li className="flex gap-2">
              <span aria-hidden>·</span>
              <span>
                {t('ai.impactSizes', {
                  list: factors
                    .map(entry => `${typeNames[entry.type]} ×${entry.factor.toFixed(2)}`)
                    .join(', '),
                })}
              </span>
            </li>
          ) : (
            <li className="flex gap-2">
              <span aria-hidden>·</span>
              <span>{t('ai.impactSizesOff')}</span>
            </li>
          )}
          <li className="flex gap-2">
            <span aria-hidden>·</span>
            <span>
              {t('ai.impactRules', {
                list: describeRules(rules.protect, t, dayNames.short),
              })}
            </span>
          </li>
          <li className="flex gap-2">
            <span aria-hidden>·</span>
            <span>{t('ai.impactNever')}</span>
          </li>
        </ul>
      </section>

      {/* -------------------------------------------------------- your controls */}
      <section className="card" aria-labelledby="ai-controls">
        <h2 id="ai-controls" className="font-heading text-lg font-semibold">
          {t('ai.controls')}
        </h2>
        <div className="mt-3 grid gap-3">
          <SwitchField
            label={t('ai.pauseLearning')}
            help={t('ai.pauseLearningHelp')}
            checked={ai.learning && coach.suggestions}
            onLabel={t('common.on')}
            offLabel={t('common.off')}
            onChange={on => {
              setAI({ learning: on });
              setCoach({ suggestions: on, askTiming: on });
            }}
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-quiet btn-sm min-h-12" onClick={exportJSON}>
              <Download size={16} aria-hidden />
              {t('ai.export')}
            </button>
            <button
              type="button"
              className="btn btn-quiet btn-sm min-h-12"
              onClick={() => {
                resetAI();
                setRole('');
                setAbout('');
                toast({ message: t('ai.resetDone'), tone: 'info', duration: 6000 });
              }}
            >
              <RotateCcw size={16} aria-hidden />
              {t('ai.resetDefaults')}
            </button>
          </div>
          <p className="text-sm text-muted">{t('ai.privacy')}</p>
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ pieces */

function ModelTile({ title, value, note }: { title: string; value: string; note: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface-2/60 p-3">
      <p className="text-sm text-muted">{title}</p>
      <p className="mt-1 font-heading text-xl font-semibold text-brand">{value}</p>
      <p className="mt-1 text-sm text-muted">{note}</p>
    </div>
  );
}

/* ----------------------------------------------------------------- helpers */

/** Monday first, from a date. */
function weekdayIndexOf(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  const stamp = new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  return (stamp.getDay() + 6) % 7;
}

/** The hour band most finished work sits in, e.g. "09:00". */
function busiestStartHour(blocks: { start_time: string; status: string }[]): string | null {
  const done = blocks.filter(block => block.status === 'done');
  if (done.length < 2) return null;
  const counts = new Map<number, number>();
  for (const block of done) {
    const hour = Math.floor(toMinutes(block.start_time) / 60);
    if (!Number.isFinite(hour)) continue;
    counts.set(hour, (counts.get(hour) ?? 0) + 1);
  }
  let bestHour = -1;
  let bestCount = 0;
  for (const [hour, count] of counts) {
    if (count > bestCount) {
      bestHour = hour;
      bestCount = count;
    }
  }
  if (bestHour < 0) return null;
  return `${String(bestHour).padStart(2, '0')}:00`;
}

/** A one-line description of the protected rules, in plain words. */
function describeRules(
  protect: {
    evening: { on: boolean; time: string };
    morning: { on: boolean; time: string };
    dayOff: { on: boolean; days: number[] };
    maxItems: { on: boolean; count: number };
    peak: { on: boolean; start: string; end: string };
  },
  t: (key: string, vars?: Record<string, string | number>) => string,
  dayNames: string[],
): string {
  const list: string[] = [];
  if (protect.evening.on) list.push(t('rules.eveningSentence', { time: protect.evening.time }));
  if (protect.morning.on) list.push(t('rules.morningSentence', { time: protect.morning.time }));
  if (protect.dayOff.on)
    list.push(
      t('rules.dayOffSentence', { days: protect.dayOff.days.map(d => dayNames[d]).join(', ') }),
    );
  if (protect.maxItems.on) list.push(t('rules.maxItemsSentence', { n: protect.maxItems.count }));
  if (protect.peak.on)
    list.push(t('rules.peakSentence', { from: protect.peak.start, to: protect.peak.end }));
  return list.length ? list.join(' · ') : t('rules.noneYet');
}

/**
 * A learned fact stores a weekday as a number, because numbers are what the
 * week gives us. People read names, so it becomes "Friday" here.
 */
function speakVars(
  vars: Record<string, string | number>,
  longNames: string[],
): Record<string, string | number> {
  const next: Record<string, string | number> = { ...vars };
  if (typeof next.weekday === 'number') {
    next.weekday = longNames[next.weekday] ?? String(next.weekday);
  }
  return next;
}

/** A date stamp for "when this was saved". */
function todayStamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
