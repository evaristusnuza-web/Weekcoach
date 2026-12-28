import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { Toaster } from './components/Toaster';
import { SignInScreen } from './screens/SignIn';
import { WelcomeScreen } from './screens/Welcome';
import { SetupScreen } from './screens/Setup';
import { GoalsScreen } from './screens/Goals';
import { PlanScreen } from './screens/Plan';
import { TodayScreen } from './screens/Today';
import { ProgressScreen } from './screens/Progress';
import { RulesScreen } from './screens/Rules';
import { AIProfileScreen } from './screens/AIProfile';
import { SettingsScreen } from './screens/Settings';
import { useAuth } from './state/AuthContext';
import { useWeek } from './state/WeekContext';
import { useI18n } from './i18n';

function Splash({ label }: { label: string }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-6 text-center">
      <div>
        <p className="font-heading text-2xl font-semibold text-brand">WeekCoach</p>
        <p className="mt-2 text-muted">{label}</p>
        <div className="mx-auto mt-4 h-1.5 w-32 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-brand" />
        </div>
      </div>
    </div>
  );
}

/** The five tabs (Today, Week, Goals, Progress, Settings) inside the shell. */
function Shell() {
  const { welcomed } = useAuth();
  if (!welcomed) {
    return <Navigate to="/welcome" replace />;
  }
  return (
    <AppShell>
      <Body />
    </AppShell>
  );
}

/** Show a simple message while the first load runs, instead of empty screens. */
function Body() {
  const { loading, ready } = useWeek();
  const { t } = useI18n();
  if (loading && !ready) return <p className="py-10 text-center text-muted">{t('app.loading')}</p>;
  return <Outlet />;
}

export default function App() {
  const { user, loading } = useAuth();
  const { t } = useI18n();

  if (loading) return <Splash label={t('app.loading')} />;

  if (!user) {
    return (
      <>
        <Routes>
          <Route path="*" element={<SignInScreen />} />
        </Routes>
        <Toaster />
      </>
    );
  }

  return (
    <>
      <Routes>
        <Route path="/welcome" element={<WelcomeScreen />} />
        <Route path="/" element={<Shell />}>
          <Route index element={<Navigate to="/today" replace />} />
          <Route path="today" element={<TodayScreen />} />
          <Route path="week" element={<PlanScreen />} />
          <Route path="goals" element={<GoalsScreen />} />
          <Route path="progress" element={<ProgressScreen />} />
          {/* version 2: protected rules, the workload detector, timetable import */}
          <Route path="rules" element={<RulesScreen />} />
          {/* version 3: what the app learned, and the controls over it */}
          <Route path="ai" element={<AIProfileScreen />} />
          <Route path="settings" element={<SettingsScreen />} />
          {/* Profile used to be its own tab; it lives inside Settings now. */}
          <Route path="profile" element={<Navigate to="/settings" replace />} />
          <Route path="setup" element={<SetupScreen />} />
        </Route>
        <Route path="*" element={<Navigate to="/today" replace />} />
      </Routes>
      <Toaster />
    </>
  );
}
