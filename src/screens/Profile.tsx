import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Download,
  Database,
  Globe,
  LogOut,
  Moon,
  Save,
  Settings2,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserRound,
} from 'lucide-react';
import { ConfirmDialog } from '../components/Block';
import { SelectField, TextField } from '../components/Field';
import { useAuth } from '../state/AuthContext';
import { useWeek } from '../state/WeekContext';
import { useUI, type ThemeChoice } from '../state/UIContext';
import { useI18n } from '../i18n';
import { repository } from '../lib/supabase';
import { hasCloud } from '../lib/env';
import { detectPlatform, useInstallPrompt } from '../lib/pwa';
import { formatDuration, durationMinutes } from '../lib/time';
import type { Language } from '../types';

export function ProfileScreen() {
  const { user, signOut, mode, resetWelcome } = useAuth();
  const { profile, saveProfile, exportData, wipeEverything, obligations, goals, blocks } =
    useWeek();
  const { theme, setTheme, online } = useUI();
  const { t, lang, setLang } = useI18n();
  const navigate = useNavigate();

  const [name, setName] = useState(profile?.name ?? user?.name ?? '');
  const [askDelete, setAskDelete] = useState(false);
  const { canInstall, installed, promptInstall } = useInstallPrompt();
  const platform = detectPlatform();

  const sleepLength = profile ? durationMinutes(profile.sleep_start, profile.sleep_end) : 0;

  const signOutNow = async () => {
    await signOut();
    navigate('/signin');
  };

  return (
    <div className="mx-auto grid w-full max-w-2xl gap-4 py-2">
      <header className="card">
        <h1 className="flex items-center gap-2">
          <UserRound size={22} aria-hidden className="text-brand" />
          {t('profile.title')}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {mode === 'local'
            ? t('profile.practiceMode')
            : t('profile.signedInAs', { email: user?.email ?? '' })}
        </p>
        <div className="mt-4 grid gap-3">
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
        </div>
      </header>

      {mode === 'local' ? (
        <section className="card flex items-start gap-3 border-brand bg-brand-soft/40">
          <ShieldCheck size={22} aria-hidden className="mt-0.5 shrink-0 text-brand" />
          <div>
            <h2 className="font-semibold">{t('profile.practiceMode')}</h2>
            <p className="text-sm text-muted">{t('profile.practiceModeHelp')}</p>
            {hasCloud ? null : <p className="mt-2 text-sm text-muted">{t('profile.needEnv')}</p>}
          </div>
        </section>
      ) : null}

      <section className="card grid gap-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <Settings2 size={18} aria-hidden className="text-brand" />
          {t('common.language')} · {t('common.theme')}
        </h2>
        <SelectField<Language>
          label={t('common.language')}
          value={lang}
          onChange={next => {
            setLang(next);
            void saveProfile({ language: next });
          }}
          options={[
            { value: 'en', label: 'English' },
            { value: 'fr', label: 'Français' },
          ]}
          hint={t('profile.languageNote')}
        />
        <SelectField<ThemeChoice>
          label={t('common.theme')}
          value={theme}
          onChange={setTheme}
          options={[
            { value: 'system', label: t('common.system') },
            { value: 'light', label: t('common.light') },
            { value: 'dark', label: t('common.dark') },
          ]}
          hint={t('profile.themeNote')}
        />
      </section>

      <section className="card grid gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <Globe size={18} aria-hidden className="text-brand" />
          {t('profile.weekTitle')}
        </h2>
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
            <span className="font-medium">
              {goals.length} · {blocks.length} {t('profile.blocksPlaced')}
            </span>
          </li>
        </ul>
        <button type="button" className="btn btn-quiet" onClick={() => navigate('/setup')}>
          {t('profile.editSetup')}
        </button>
      </section>

      <section className="card grid gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <Smartphone size={18} aria-hidden className="text-brand" />
          {t('profile.appTitle')}
        </h2>
        {installed ? (
          <p className="pill bg-success text-[#1E1B2E] self-start">
            <Moon size={14} aria-hidden />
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
      </section>

      <section className="card grid gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <Database size={18} aria-hidden className="text-brand" />
          {t('profile.dataTitle')}
        </h2>
        <p className="text-sm text-muted">
          {t('profile.storage')}:{' '}
          {repository.kind === 'local' ? t('profile.storageLocal') : t('profile.storageSupabase')}
        </p>
        <button type="button" className="btn btn-quiet" onClick={exportData}>
          <Download size={18} aria-hidden />
          {t('profile.export')}
        </button>
        <p className="text-sm text-muted">{t('profile.exportHelp')}</p>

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
      </section>

      <section className="card">
        <h2 className="font-semibold">{t('profile.about')}</h2>
        <p className="mt-1 text-sm text-muted">{t('profile.aboutText')}</p>
        <p className="mt-2 text-sm text-muted">{t('app.promise')}</p>
        <p className="mt-3 text-xs text-muted">
          {t('app.version')} · {t('profile.buildNote')}
        </p>
      </section>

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
