import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Download,
  Heart,
  Target,
  UserRound,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../state/AuthContext';
import { useI18n } from '../i18n';
import { detectPlatform, useInstallPrompt } from '../lib/pwa';

/**
 * Welcome: one sentence, a Start button, and how to add the app to the home
 * screen (section 5).
 */
export function WelcomeScreen() {
  const { t } = useI18n();
  const { markWelcomed, user } = useAuth();
  const navigate = useNavigate();
  const platform = detectPlatform();
  const { canInstall, installed, promptInstall } = useInstallPrompt();

  const begin = () => {
    markWelcomed();
    navigate('/setup');
  };

  const skipToWeek = () => {
    markWelcomed();
    navigate('/today');
  };

  const installLine =
    platform === 'ios'
      ? t('welcome.installIos')
      : platform === 'android'
        ? t('welcome.installAndroid')
        : t('welcome.installComputer');

  const steps = [
    { icon: CalendarCheck, title: t('setup.dutyTitle'), body: t('setup.dutyHelp') },
    { icon: Target, title: t('goals.title'), body: t('goals.intro') },
    { icon: Heart, title: t('setup.enjoyTitle'), body: t('setup.enjoyHelp') },
  ];

  return (
    <div className="mx-auto grid w-full max-w-2xl gap-6 py-6">
      <header className="card bg-brand text-brand-ink">
        <p className="pill bg-white/15 text-white">
          <UserRound size={14} aria-hidden /> {user?.email ?? t('profile.practiceMode')}
        </p>
        <h1 className="mt-3 text-3xl">{t('welcome.title')}</h1>
        <p className="mt-3 text-lg leading-relaxed">{t('welcome.oneSentence')}</p>
        <p className="mt-4 font-heading text-lg font-semibold">{t('app.promise')}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" className="btn btn-primary" onClick={begin}>
            {t('welcome.start')}
            <ArrowRight size={20} aria-hidden />
          </button>
          <button
            type="button"
            className="btn min-h-12 border border-white/40 text-white hover:bg-white/10"
            onClick={skipToWeek}
          >
            {t('welcome.skip')}
          </button>
        </div>
      </header>

      <section aria-label={t('welcome.howItWorks')} className="grid gap-3 sm:grid-cols-3">
        {steps.map((step, index) => (
          <div key={step.title} className="card">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-brand-soft text-brand">
              <step.icon size={20} aria-hidden />
            </span>
            <h2 className="mt-3 text-base font-semibold">
              {index + 1}. {step.title}
            </h2>
            <p className="mt-1 text-sm text-muted">{step.body}</p>
          </div>
        ))}
      </section>

      <section className="card">
        <h2 className="flex items-center gap-2 text-lg">
          <Download size={20} aria-hidden className="text-brand" />
          {t('welcome.installTitle')}
        </h2>
        <p className="mt-2 text-muted">{installLine}</p>
        {canInstall && !installed ? (
          <button type="button" className="btn btn-quiet mt-4" onClick={() => void promptInstall()}>
            {t('profile.install')}
          </button>
        ) : null}
        {installed ? (
          <p className="pill mt-4 bg-success text-[#1E1B2E]">
            <CheckCircle2 size={14} aria-hidden /> {t('profile.installDone')}
          </p>
        ) : null}
        <p className="mt-4 flex items-start gap-2 text-sm text-muted">
          <WifiOff size={16} aria-hidden className="mt-0.5 shrink-0" />
          {t('welcome.offlineNote')}
        </p>
      </section>
    </div>
  );
}
