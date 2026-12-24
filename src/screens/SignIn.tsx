import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { TextField } from '../components/Field';
import { useAuth, type AuthIssue } from '../state/AuthContext';
import { useI18n } from '../i18n';
import { hasCloud } from '../lib/env';

const issueKey: Record<AuthIssue, string> = {
  network: 'signIn.errorNetwork',
  invalid: 'signIn.errorGeneric',
  weak: 'signIn.weakPassword',
  taken: 'signIn.emailTaken',
  confirm: 'signIn.confirmEmail',
  unknown: 'signIn.errorGeneric',
};

const EMAIL_RE = /^[^@\s]+@[^@\s.]+\.[^@\s]+$/;

export function SignInScreen() {
  const { signIn, signUp, resetPassword, recovering, setNewPassword, markWelcomed } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'create' | 'signin'>('create');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [resetSent, setResetSent] = useState(false);

  const emailError = email && !EMAIL_RE.test(email) ? t('common.invalidEmail') : '';
  const passwordError =
    password && password.length < 8 ? t('common.min8') : '';
  const confirmError =
    tab === 'create' && confirm && confirm !== password ? t('signIn.passwordsDiffer') : '';

  const finish = (issue: AuthIssue | null, successText?: string) => {
    if (issue) {
      setMessage({ tone: 'error', text: t(issueKey[issue]) });
      return false;
    }
    if (successText) {
      setMessage({ tone: 'success', text: successText });
      return true;
    }
    markWelcomed(); // signed-in people go straight to their week
    navigate('/today');
    return true;
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setMessage(null);
    if (emailError || passwordError) {
      setMessage({ tone: 'error', text: t('common.required') });
      return;
    }
    setBusy(true);
    try {
      if (recovering) {
        if (password !== confirm) {
          setMessage({ tone: 'error', text: t('signIn.passwordsDiffer') });
          return;
        }
        finish(await setNewPassword(password), t('signIn.passwordUpdated'));
        return;
      }
      if (tab === 'create') {
        if (!name.trim()) {
          setMessage({ tone: 'error', text: t('common.required') });
          return;
        }
        const issue = await signUp(email, password, name);
        if (issue === 'confirm') {
          setMessage({ tone: 'success', text: t(issueKey.confirm) });
          return;
        }
        finish(issue);
      } else {
        finish(await signIn(email, password));
      }
    } finally {
      setBusy(false);
    }
  };

  const sendReset = async () => {
    setBusy(true);
    const issue = await resetPassword(email);
    setBusy(false);
    if (issue) setMessage({ tone: 'error', text: t(issueKey[issue]) });
    else setResetSent(true);
  };

  const startPractice = () => {
    markWelcomed();
    navigate('/welcome');
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-10">
      <header className="text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-brand text-brand-ink shadow-lg">
          <Sparkles size={30} aria-hidden />
        </span>
        <h1 className="mt-4 text-2xl">{t('app.name')}</h1>
        <p className="mt-1 text-muted">{t('app.tagline')}</p>
      </header>

      <form className="card grid gap-4" onSubmit={submit}>
        {recovering ? (
          <h2 className="text-xl">{t('signIn.recoveryTitle')}</h2>
        ) : (
          <div role="tablist" aria-label={t('signIn.title')} className="grid grid-cols-2 gap-2">
            {(['create', 'signin'] as const).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => {
                  setTab(key);
                  setMessage(null);
                }}
                className={`min-h-12 rounded-full border px-4 text-sm font-semibold transition ${
                  tab === key
                    ? 'border-brand bg-brand text-brand-ink'
                    : 'border-line bg-surface text-ink hover:bg-surface-2'
                }`}
              >
                {key === 'create' ? t('signIn.create') : t('signIn.signIn')}
              </button>
            ))}
          </div>
        )}

        {tab === 'create' && !recovering ? (
          <TextField
            label={t('signIn.name')}
            value={name}
            onChange={setName}
            autoComplete="given-name"
            placeholder="Amina"
          />
        ) : null}

        {!recovering ? (
          <TextField
            label={t('signIn.email')}
            value={email}
            onChange={setEmail}
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            error={emailError}
          />
        ) : null}

        <TextField
          label={recovering ? t('signIn.newPassword') : t('signIn.password')}
          value={password}
          onChange={setPassword}
          autoComplete={recovering || tab === 'create' ? 'new-password' : 'current-password'}
          hint={t('signIn.passwordHelp')}
          error={passwordError}
        />

        {recovering || tab === 'create' ? (
          <TextField
            label={t('signIn.confirmPassword')}
            value={confirm}
            onChange={setConfirm}
            autoComplete="new-password"
            error={confirmError}
          />
        ) : null}

        {message ? (
          <p
            role="status"
            className={`flex items-start gap-2 rounded-xl px-3 py-2 text-sm font-medium ${
              message.tone === 'success'
                ? 'bg-success-soft text-ink'
                : 'bg-danger-soft text-ink'
            }`}
          >
            <CheckCircle2 size={18} aria-hidden className="mt-0.5 shrink-0" />
            {message.text}
          </p>
        ) : null}

        <button
          type="submit"
          className="btn btn-primary w-full"
          disabled={busy || Boolean(emailError) || Boolean(passwordError) || Boolean(confirmError)}
        >
          {busy
            ? t('app.loading')
            : recovering
              ? t('signIn.saveNewPassword')
              : tab === 'create'
                ? t('signIn.create')
                : t('signIn.signIn')}
        </button>

        {!recovering && tab === 'signin' ? (
          <div className="grid gap-2">
            <button type="button" className="btn btn-quiet" onClick={sendReset} disabled={busy}>
              <Mail size={18} aria-hidden />
              {t('signIn.sendReset')}
            </button>
            {resetSent ? (
              <p className="text-sm text-muted">{t('signIn.resetSent')}</p>
            ) : null}
          </div>
        ) : null}

        {!recovering ? (
          <button
            type="button"
            className="text-sm font-medium text-brand underline underline-offset-4"
            onClick={() => setTab(tab === 'create' ? 'signin' : 'create')}
          >
            {tab === 'create' ? t('signIn.haveAccount') : t('signIn.noAccount')}
          </button>
        ) : null}
      </form>

      {!hasCloud ? (
        <div className="card flex items-start gap-3 border-brand bg-brand-soft/50">
          <ShieldCheck size={22} aria-hidden className="mt-0.5 shrink-0 text-brand" />
          <div>
            <p className="font-semibold">{t('signIn.practice')}</p>
            <p className="text-sm text-muted">{t('signIn.practiceNote')}</p>
            <button type="button" className="btn btn-brand btn-sm mt-3" onClick={startPractice}>
              {t('common.start')}
            </button>
          </div>
        </div>
      ) : (
        <p className="text-center text-sm text-muted">{t('signIn.secureNote')}</p>
      )}
    </div>
  );
}
