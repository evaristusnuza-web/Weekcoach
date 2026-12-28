import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BellRing,
  CalendarDays,
  Check,
  Database,
  Download,
  Globe,
  Info,
  LogOut,
  Moon,
  Palette,
  RotateCcw,
  Save,
  Settings2,
  ShieldCheck,
  Smartphone,
  SlidersHorizontal,
  Sparkles,
  Sun,
  SunMoon,
  Trash2,
  TriangleAlert,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { ConfirmDialog } from '../components/Block';
import { DownloadPlanDialog } from '../components/DownloadPlan';
import { learnedFactors } from '../lib/coach';
import { NumberField, SwitchField, TextField, TimeField } from '../components/Field';
import { useAuth } from '../state/AuthContext';
import { useWeek } from '../state/WeekContext';
import { RULE_LIMITS, useUI, type ThemeChoice } from '../state/UIContext';
import { useI18n } from '../i18n';
import { repository } from '../lib/supabase';
import { hasCloud } from '../lib/env';
import { detectPlatform, useInstallPrompt } from '../lib/pwa';
import { formatDuration, durationMinutes } from '../lib/time';
import type { Language } from '../types';

/**
 * A row of pill buttons that behaves like one control (theme, language).
 * It is a real radiogroup, so a screen reader says which one is chosen.
 */
function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; icon?: LucideIcon }[];
  onChange(next: T): void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(option => {
        const active = option.value === value;
        const Icon = option.icon; // some choices need no icon, only a word
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={`btn min-h-12 flex-1 basis-28 px-4 ${active ? 'btn-brand' : 'btn-quiet'}`}
          >
            {Icon ? <Icon size={18} aria-hidden /> : null}
            {option.label}
            {active ? <Check size={14} aria-hidden className="opacity-70" /> : null}
          </button>
        );
      })}
    </div>
  );
}

/** One card with a heading and an icon, the shape every settings block uses. */
function Section({
  icon: Icon,
  title,
  help,
  children,
}: {
  icon: LucideIcon;
  title: string;
  help?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="card anim-up">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Icon size={20} aria-hidden className="text-brand" />
        {title}
      </h2>
      {help ? <p className="mt-1 text-sm text-muted">{help}</p> : null}
      <div className="mt-4 grid gap-3">{children}</div>
    </section>
  );
}

/** Where each kind of block is named in the dictionary. */
const BLOCK_KEYS = {
  obligation: 'plan.typeObligation',
  goal_task: 'plan.typeGoalTask',
  activity: 'plan.typeActivity',
} as const;

/**
 * Everything that used to sit on its own tab — profile, language, theme and the
 * planner's rules — now lives here, reached from the single Settings button.
 */
export function SettingsScreen() {
  const { user, signOut, mode, resetWelcome } = useAuth();
  const {
    profile,
    saveProfile,
    exportData,
    wipeEverything,
    obligations,
    goals,
    blocks,
    tasks,
    activities,
    dates,
    weekStart,
    today,
    planReport,
    actuals,
    clearActuals,
  } = useWeek();
  const {
    theme,
    setTheme,
    rules,
    setRules,
    resetRules,
    coach,
    setCoach,
    reminder,
    setReminder,
    online,
    toast,
  } = useUI();
  const { t, lang, setLang, dayNames } = useI18n();
  const [permission, setPermission] = useState<string>(
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  );
  const notifierMissing = typeof Notification === 'undefined';

  /**
   * Ask the browser for permission. This only ever happens when the person presses
   * the switch or the button, which is the whole point: a website must not be able
   * to talk to them unprompted.
   */
  const askForPermission = () => {
    if (notifierMissing) {
      setReminder({ asked: true });
      return;
    }
    void Notification.requestPermission()
      .then(next => {
        setPermission(next);
        setReminder({ asked: true });
      })
      .catch(() => {
        setReminder({ asked: true });
      });
  };
  const navigate = useNavigate();

  const [name, setName] = useState(profile?.name ?? user?.name ?? '');
  const [askDelete, setAskDelete] = useState(false);
  const [askDownload, setAskDownload] = useState(false);
  const { canInstall, installed, promptInstall } = useInstallPrompt();
  const platform = detectPlatform();

  const sleepLength = profile ? durationMinutes(profile.sleep_start, profile.sleep_end) : 0;

  const pickLanguage = (next: Language) => {
    setLang(next);
    void saveProfile({ language: next });
  };

  const signOutNow = async () => {
    await signOut();
    navigate('/signin');
  };

  return (
    <div className="mx-auto grid w-full max-w-2xl gap-4 py-2">
      <header className="card card-hero">
        <h1 className="flex items-center gap-2">
          <Settings2 size={22} aria-hidden className="text-brand" />
          {t('settings.title')}
        </h1>
        <p className="mt-1 text-sm text-muted">{t('settings.intro')}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="chip">
            {theme === 'dark' ? <Moon size={14} aria-hidden /> : <Sun size={14} aria-hidden />}
            {t(`common.${theme}`)}
          </span>
          <span className="chip">
            <Globe size={14} aria-hidden />
            {lang === 'fr' ? 'Français' : 'English'}
          </span>
          <span className="chip">
            <SlidersHorizontal size={14} aria-hidden />
            {t('settings.gapChip', { n: rules.minGap })} ·{' '}
            {t('settings.restChip', { n: rules.dailyRest })}
          </span>
          <span className="chip">
            {mode === 'local' ? (
              <>
                <ShieldCheck size={14} aria-hidden />
                {t('profile.practiceMode')}
              </>
            ) : (
              <>
                <UserRound size={14} aria-hidden />
                {user?.email}
              </>
            )}
          </span>
        </div>
      </header>

      <Section icon={Palette} title={t('settings.appearance')} help={t('profile.themeNote')}>
        <Segmented<ThemeChoice>
          label={t('common.theme')}
          value={theme}
          onChange={setTheme}
          options={[
            { value: 'system', label: t('common.system'), icon: SunMoon },
            { value: 'light', label: t('common.light'), icon: Sun },
            { value: 'dark', label: t('common.dark'), icon: Moon },
          ]}
        />
      </Section>

      <Section icon={Globe} title={t('settings.language')} help={t('profile.languageNote')}>
        <Segmented<Language>
          label={t('common.language')}
          value={lang}
          onChange={pickLanguage}
          options={[
            { value: 'en', label: 'English' },
            { value: 'fr', label: 'Français' },
          ]}
        />
      </Section>

      <Section icon={SlidersHorizontal} title={t('settings.rules')} help={t('settings.rulesHelp')}>
        <NumberField
          label={t('settings.gapLabel')}
          value={rules.minGap}
          min={RULE_LIMITS.minGap.min}
          max={RULE_LIMITS.minGap.max}
          step={5}
          onChange={value => setRules({ minGap: value })}
          hint={t('settings.gapHint', {
            min: RULE_LIMITS.minGap.min,
            max: RULE_LIMITS.minGap.max,
          })}
        />
        <NumberField
          label={t('settings.dailyRestLabel')}
          value={rules.dailyRest}
          min={RULE_LIMITS.dailyRest.min}
          max={RULE_LIMITS.dailyRest.max}
          step={15}
          onChange={value => setRules({ dailyRest: value })}
          hint={t('settings.dailyRestHint', {
            min: RULE_LIMITS.dailyRest.min,
            max: RULE_LIMITS.dailyRest.max,
          })}
        />
        <p className="rounded-xl bg-surface-2 px-3 py-2 text-sm text-muted">
          {t('settings.rulesNow', { gap: rules.minGap, rest: rules.dailyRest })}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-quiet btn-sm"
            onClick={resetRules}
            disabled={rules.minGap === 15 && rules.dailyRest === 60}
          >
            <RotateCcw size={16} aria-hidden />
            {t('settings.rulesReset')}
          </button>
          <button type="button" className="btn btn-brand btn-sm" onClick={() => navigate('/week')}>
            <CalendarDays size={16} aria-hidden />
            {t('settings.rulesApply')}
          </button>
        </div>
      </Section>

      <Section icon={Sparkles} title={t('coach.title')} help={t('coach.settingsHelp')}>
        <SwitchField
          label={t('coach.suggestSwitch')}
          help={t('coach.suggestHelp')}
          checked={coach.suggestions}
          onChange={next => setCoach({ suggestions: next })}
          onLabel={t('common.on')}
          offLabel={t('common.off')}
        />
        <SwitchField
          label={t('coach.timingSwitch')}
          help={t('coach.timingHelp')}
          checked={coach.askTiming}
          onChange={next => setCoach({ askTiming: next })}
          onLabel={t('common.on')}
          offLabel={t('common.off')}
        />
        {profile ? (
          <div className="rounded-xl bg-surface-2 px-3 py-2 text-sm">
            <p className="font-medium">{t('coach.learnedTitle')}</p>
            {learnedFactors({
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
              typeNames: {
                obligation: t('plan.typeObligation'),
                goal_task: t('plan.typeGoalTask'),
                activity: t('plan.typeActivity'),
              },
            }).map(entry => (
              <p key={entry.type} className="mt-1 text-muted">
                {t(BLOCK_KEYS[entry.type])}{' '}
                {t('coach.learnedLine', {
                  factor: Math.round(entry.factor * 100),
                  n: entry.samples,
                })}
              </p>
            ))}
            {Object.keys(actuals).length === 0 ? (
              <p className="mt-1 text-muted">{t('coach.learnedNone')}</p>
            ) : null}
          </div>
        ) : null}
        {Object.keys(actuals).length > 0 ? (
          <button
            type="button"
            className="btn btn-quiet btn-sm self-start"
            onClick={() => {
              clearActuals();
              toast({ message: t('coach.forgot'), tone: 'info' });
            }}
          >
            <RotateCcw size={16} aria-hidden />
            {t('coach.forget')}
          </button>
        ) : null}
        <p className="text-sm text-muted">{t('coach.whereDataGoes')}</p>
      </Section>

      {/* version 2: a daily nudge, local only, asked for out loud */}
      <Section icon={BellRing} title={t('reminders.title')} help={t('reminders.intro')}>
        <SwitchField
          label={t('reminders.switchLabel')}
          help={t('reminders.support')}
          checked={reminder.on}
          onLabel={t('common.on')}
          offLabel={t('common.off')}
          onChange={on => {
            setReminder({ on });
            if (on && !reminder.asked) askForPermission();
          }}
        />
        {reminder.on ? (
          <>
            <TimeField
              label={t('reminders.time')}
              value={reminder.at}
              onChange={at => setReminder({ at })}
            />
            <div className="text-sm text-muted">
              {notifierMissing ? (
                <p className="flex items-center gap-2">
                  <TriangleAlert size={16} aria-hidden className="text-warn" />
                  {t('reminders.missing')}
                </p>
              ) : permission === 'denied' ? (
                <p className="flex items-center gap-2">
                  <TriangleAlert size={16} aria-hidden className="text-warn" />
                  {t('reminders.blocked')}
                </p>
              ) : permission === 'granted' ? (
                <p className="flex items-center gap-2">
                  <Check size={16} aria-hidden className="text-success" />
                  {t('reminders.asked')}
                </p>
              ) : (
                <button
                  type="button"
                  onClick={askForPermission}
                  className="btn btn-quiet btn-sm min-h-12"
                >
                  {t('reminders.ask')}
                </button>
              )}
              {reminder.lastFired === today ? <p className="mt-2">{t('reminders.fired')}</p> : null}
            </div>
          </>
        ) : null}
      </Section>

      <Section icon={Download} title={t('download.title')} help={t('download.intro')}>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setAskDownload(true)}
          disabled={blocks.length === 0}
        >
          <Download size={18} aria-hidden />
          {t('settings.downloadButton')}
        </button>
        {blocks.length === 0 ? (
          <p className="text-sm text-muted">{t('download.empty')}</p>
        ) : (
          <p className="text-sm text-muted">{t('download.count', { n: blocks.length })}</p>
        )}
        <button type="button" className="btn btn-quiet" onClick={exportData}>
          <Database size={18} aria-hidden />
          {t('profile.export')}
        </button>
        <p className="text-sm text-muted">{t('profile.exportHelp')}</p>
      </Section>

      <Section icon={CalendarDays} title={t('profile.weekTitle')}>
        <ul className="grid gap-2 text-sm">
          <li className="flex justify-between gap-3">
            <span className="text-muted">{t('setup.sleepTitle')}</span>
            <span className="font-medium">
              {profile?.sleep_start} – {profile?.sleep_end} · {formatDuration(sleepLength)}
            </span>
          </li>
          <li className="flex justify-between gap-3">
            <span className="text-muted">{t('setup.dutyTitle')}</span>
            <span className="font-medium">{obligations.length}</span>
          </li>
          <li className="flex justify-between gap-3">
            <span className="text-muted">{t('goals.title')}</span>
            <span className="font-medium">{goals.length}</span>
          </li>
          <li className="flex justify-between gap-3">
            <span className="text-muted">{t('goals.taskTitle')}</span>
            <span className="font-medium">{tasks.length}</span>
          </li>
          <li className="flex justify-between gap-3">
            <span className="text-muted">{t('plan.title')}</span>
            <span className="font-medium">
              {blocks.length} {t('profile.blocksPlaced')}
            </span>
          </li>
        </ul>
        <button type="button" className="btn btn-quiet" onClick={() => navigate('/setup')}>
          {t('profile.editSetup')}
        </button>
      </Section>

      <Section icon={UserRound} title={t('profile.account')}>
        <TextField
          label={t('profile.yourName')}
          value={name}
          onChange={setName}
          autoComplete="given-name"
        />
        <button
          type="button"
          className="btn btn-brand"
          disabled={name === (profile?.name ?? '')}
          onClick={() => void saveProfile({ name: name.trim() })}
        >
          <Save size={18} aria-hidden />
          {t('common.save')}
        </button>
        <p className="text-sm text-muted">
          {mode === 'local'
            ? t('profile.practiceModeHelp')
            : t('profile.signedInAs', { email: user?.email ?? '' })}
        </p>
        {mode === 'local' && !hasCloud ? (
          <p className="flex items-start gap-2 text-sm text-muted">
            <Info size={16} aria-hidden className="mt-0.5 shrink-0" />
            {t('profile.needEnv')}
          </p>
        ) : null}
        {mode === 'cloud' ? (
          <button type="button" className="btn btn-quiet" onClick={() => void signOutNow()}>
            <LogOut size={18} aria-hidden />
            {t('common.signOut')}
          </button>
        ) : null}
        <button type="button" className="btn btn-danger" onClick={() => setAskDelete(true)}>
          <Trash2 size={18} aria-hidden />
          {t('profile.deleteAccount')}
        </button>
      </Section>

      <Section icon={Smartphone} title={t('profile.appTitle')}>
        {installed ? (
          <p className="pill bg-success text-[#1E1B2E] self-start">
            <Check size={14} aria-hidden />
            {t('profile.installDone')}
          </p>
        ) : (
          <>
            <p className="text-sm text-muted">{t('profile.installHint')}</p>
            {canInstall ? (
              <button type="button" className="btn btn-brand" onClick={() => void promptInstall()}>
                <Download size={18} aria-hidden />
                {t('profile.install')}
              </button>
            ) : (
              <p className="text-sm text-muted">
                {platform === 'ios' ? t('welcome.installIos') : t('welcome.installAndroid')}
              </p>
            )}
          </>
        )}
        <p className="text-sm text-muted">
          {online ? t('profile.onlineNow') : t('profile.offlineBanner')}
        </p>
        <p className="text-sm text-muted">
          {t('profile.storage')}:{' '}
          {repository.kind === 'local' ? t('profile.storageLocal') : t('profile.storageSupabase')}
        </p>
      </Section>

      <Section icon={Info} title={t('profile.about')}>
        <p className="text-sm text-muted">{t('profile.aboutText')}</p>
        <p className="rounded-xl bg-surface-2 px-3 py-2 text-sm text-muted">
          {t('settings.noPayments')}
        </p>
        <p className="text-sm text-muted">{t('app.promise')}</p>
        <p className="text-xs text-muted">
          {t('app.version')} · {t('profile.buildNote')}
        </p>
      </Section>

      <DownloadPlanDialog open={askDownload} onClose={() => setAskDownload(false)} />

      <ConfirmDialog
        open={askDelete}
        title={t('profile.deleteAccount')}
        body={t('profile.deleteConfirm')}
        confirmLabel={t('profile.deleteYes')}
        onClose={() => setAskDelete(false)}
        onConfirm={async () => {
          await wipeEverything();
          await signOut();
          resetWelcome();
          navigate(mode === 'cloud' ? '/signin' : '/welcome');
        }}
      />
    </div>
  );
}
