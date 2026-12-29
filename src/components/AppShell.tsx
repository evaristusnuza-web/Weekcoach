import { NavLink } from 'react-router-dom';
import {
  Brain,
  CalendarDays,
  Info,
  LayoutDashboard,
  Settings2,
  ShieldCheck,
  Sun,
  Target,
  TrendingUp,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { useUI } from '../state/UIContext';
import { useAuth } from '../state/AuthContext';
import { useWeek } from '../state/WeekContext';
import { repository } from '../lib/supabase';
import { addDays, dateFromISO } from '../lib/time';

interface NavItem {
  to: string;
  labelKey: string;
  icon: LucideIcon;
}

/**
 * The menu. Today, the week, goals, the rules that protect your time, what the
 * app learned about you, and your numbers. Profile, language and theme live
 * inside Settings (the gear), so they do not need a place here.
 */
const NAV: NavItem[] = [
  { to: '/today', labelKey: 'nav.today', icon: Sun },
  { to: '/week', labelKey: 'nav.week', icon: CalendarDays },
  { to: '/goals', labelKey: 'nav.goals', icon: Target },
  { to: '/rules', labelKey: 'nav.rules', icon: ShieldCheck },
  { to: '/ai', labelKey: 'nav.ai', icon: Brain },
  { to: '/progress', labelKey: 'nav.progress', icon: TrendingUp },
];

/** "22 Dec – 28 Dec" in the language on screen. */
function useWeekRange(): string {
  const { weekStart } = useWeek();
  const { months } = useI18n();
  const from = dateFromISO(weekStart);
  const to = dateFromISO(addDays(weekStart, 6));
  return `${from.getDate()} ${months[from.getMonth()]} – ${to.getDate()} ${months[to.getMonth()]}`;
}

const sideLink =
  'flex min-h-12 items-center gap-3 rounded-2xl px-3 font-medium transition ' +
  '[&.active]:bg-brand [&.active]:text-brand-ink [&:not(.active)]:text-ink hover:bg-surface-2';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const { online } = useUI();
  const { user } = useAuth();
  const range = useWeekRange();

  return (
    <div className="min-h-dvh bg-canvas md:flex">
      {/* Side menu on computers */}
      <aside className="hidden shrink-0 flex-col gap-6 border-r border-line bg-surface p-6 md:flex md:w-64">
        <div className="rounded-2xl bg-brand-soft/50 px-4 py-3">
          <p className="font-heading text-xl font-semibold text-brand">{t('app.name')}</p>
          <p className="mt-1 text-sm text-muted">{t('app.promise')}</p>
          <p className="mt-1 text-xs text-muted">{range}</p>
        </div>

        <nav aria-label={t('app.name')} className="flex flex-col gap-1">
          {NAV.map(item => (
            <NavLink key={item.to} to={item.to} className={sideLink}>
              <item.icon size={20} aria-hidden />
              {t(item.labelKey)}
            </NavLink>
          ))}
          <NavLink to="/setup" className={sideLink}>
            <LayoutDashboard size={20} aria-hidden />
            {t('setup.title')}
          </NavLink>
        </nav>

        <div className="mt-auto grid gap-2">
          <p className="flex items-center gap-2 text-sm text-muted">
            <Info size={16} aria-hidden className="shrink-0" />
            <span className="truncate">
              {repository.kind === 'local' ? t('profile.practiceMode') : user?.email}
            </span>
          </p>
          <NavLink to="/settings" className="btn btn-quiet btn-sm justify-start">
            <Settings2 size={16} aria-hidden />
            {t('settings.title')}
          </NavLink>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Phone header: name, the week on screen, and one settings button */}
        <header className="sticky top-0 z-30 border-b border-line bg-canvas/95 px-4 py-3 backdrop-blur md:hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-heading text-lg font-semibold leading-tight text-brand">
                {t('app.name')}
              </p>
              <p className="truncate text-xs text-muted">
                {range} · {t('app.promise')}
              </p>
            </div>
            <NavLink
              to="/settings"
              className="icon-btn"
              aria-label={t('nav.settings')}
              title={t('settings.title')}
            >
              <Settings2 size={20} aria-hidden />
            </NavLink>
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
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur md:hidden"
        >
          <ul className="flex list-none items-stretch px-1 pb-safe pt-1.5">
            {NAV.map(item => (
              <li key={item.to} className="flex-1">
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    `flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl px-1 py-1 text-[11px] font-semibold transition ${
                      isActive ? 'text-brand' : 'text-muted'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={`grid h-8 w-14 place-items-center rounded-full transition ${
                          isActive ? 'bg-brand-soft' : ''
                        }`}
                      >
                        <item.icon size={20} aria-hidden />
                      </span>
                      <span className="truncate">{t(item.labelKey)}</span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
