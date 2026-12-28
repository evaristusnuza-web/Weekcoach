import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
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
  Sun,
  SunMoon,
  Trash2,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { ConfirmDialog } from '../components/Block';
import { DownloadPlanDialog } from '../components/DownloadPlan';
import { NumberField, TextField } from '../components/Field';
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

/**
 * Everything that used to sit on its own tab — profile, language, theme and the
 * planner's rules — now lives here, reached from the single Settings button.
 */
export function SettingsScreen() {
  const { user, signOut, mode, resetWelcome } = useAuth();
  const { profile, saveProfile, exportData, wipeEverything, obligations, goals, blocks, tasks } =
    useWeek();
  const { theme, setTheme, rules, setRules, resetRules, online } = useUI();
  const { t, lang, setLang } = useI18n();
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
