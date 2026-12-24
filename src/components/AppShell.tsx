import { NavLink } from 'react-router-dom';
import {
  CalendarDays,
  Globe,
  LayoutDashboard,
  Moon,
  Sun,
  SunMoon,
  Target,
  TrendingUp,
  User,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { useUI } from '../state/UIContext';
import { useAuth } from '../state/AuthContext';
import { repository } from '../lib/supabase';
import type { Language } from '../types';

interface NavItem {
  to: string;
  labelKey: string;
  icon: LucideIcon;
}

/** Section 5: Today, Week, Goals, Progress, Profile. */
const NAV: NavItem[] = [
  { to: '/today', labelKey: 'nav.today', icon: Sun },
  { to: '/week', labelKey: 'nav.week', icon: CalendarDays },
  { to: '/goals', labelKey: 'nav.goals', icon: Target },
  { to: '/progress', labelKey: 'nav.progress', icon: TrendingUp },
  { to: '/profile', labelKey: 'nav.profile', icon: User },
];

function ThemeButton() {
  const { theme, setTheme } = useUI();
  const { t } = useI18n();
  const next = theme === 'system' ? 'light' : theme === 'light' ? 'dark' : 'system';
  const Icon = theme === 'light' ? Sun : theme === 'dark' ? Moon : SunMoon;
  return (
    <button
      type="button"
      className="btn btn-quiet btn-sm"
      onClick={() => setTheme(next)}
      aria-label={`${t('common.theme')}: ${t(`common.${theme}`)}`}
      title={t('common.theme')}
    >
      <Icon size={18} aria-hidden />
      {t(`common.${theme}`)}
    </button>
  );
}

function LanguageButton() {
  const { lang, setLang } = useI18n();
  const { t } = useI18n();
  const next: Language = lang === 'en' ? 'fr' : 'en';
  return (
    <button
      type="button"
      className="btn btn-quiet btn-sm"
      onClick={() => setLang(next)}
      aria-label={`${t('common.language')}: ${lang}`}
      title={t('common.language')}
    >
      <Globe size={18} aria-hidden />
      {lang.toUpperCase()}
    </button>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const { online } = useUI();
  const { user } = useAuth();

  return (
    <div className="min-h-dvh md:flex">
      {/* Side menu on computers */}
      <aside className="hidden shrink-0 flex-col gap-6 border-r border-line bg-surface p-6 md:flex md:w-64">
        <div>
          <p className="font-heading text-xl font-semibold text-brand">{t('app.name')}</p>
          <p className="mt-1 text-sm text-muted">{t('app.promise')}</p>
        </div>
        <nav aria-label={t('app.name')} className="flex flex-col gap-1">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex min-h-12 items-center gap-3 rounded-xl px-3 font-medium transition ${
                  isActive ? 'bg-brand text-brand-ink' : 'text-ink hover:bg-surface-2'
                }`
              }
            >
              <item.icon size={20} aria-hidden />
              {t(item.labelKey)}
            </NavLink>
          ))}
          <NavLink
            to="/setup"
            className={({ isActive }) =>
              `flex min-h-12 items-center gap-3 rounded-xl px-3 font-medium transition ${
                isActive ? 'bg-brand text-brand-ink' : 'text-ink hover:bg-surface-2'
              }`
            }
          >
            <LayoutDashboard size={20} aria-hidden />
            {t('setup.title')}
          </NavLink>
        </nav>
        <div className="mt-auto flex flex-col gap-2">
          <p className="text-sm text-muted">
            {repository.kind === 'local' ? t('profile.practiceMode') : user?.email}
          </p>
          <div className="flex gap-2">
            <ThemeButton />
            <LanguageButton />
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Phone header */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-canvas/95 px-4 py-3 backdrop-blur md:hidden">
          <p className="font-heading text-lg font-semibold text-brand">{t('app.name')}</p>
          <div className="flex gap-2">
            <ThemeButton />
            <LanguageButton />
          </div>
        </header>

        {!online ? (
          <div
            role="status"
            className="flex items-center gap-2 bg-warn px-4 py-2 text-sm font-medium text-[#1E1B2E] anim-fade"
          >
            <WifiOff size={16} aria-hidden />
            {t('profile.offlineBanner')}
          </div>
        ) : null}

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-4 md:px-8 md:pb-12">
          {children}
        </main>

        {/* Bottom navigation on phones */}
        <nav
          aria-label={t('app.name')}
          className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface/95 pb-safe backdrop-blur md:hidden"
        >
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-xs font-semibold transition ${
                  isActive ? 'text-brand' : 'text-muted'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`grid h-8 w-14 place-items-center rounded-full ${
                      isActive ? 'bg-brand-soft' : ''
                    }`}
                  >
                    <item.icon size={20} aria-hidden />
                  </span>
                  <span>{t(item.labelKey)}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}
