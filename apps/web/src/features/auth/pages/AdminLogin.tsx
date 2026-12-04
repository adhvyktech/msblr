import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { setMemberView } from '@/lib/viewMode';
import { Button } from '@/components/ui/Button';
import { Input, Toggle } from '@/components/ui/forms';
import { PasswordInput } from '../components/PasswordInput';

/** Hidden staff sign-in (email + password). Not linked from anywhere. */
export default function AdminLogin() {
  const { t } = useTranslation('auth');
  const { status, passwordLogin } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [trust, setTrust] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ code: string; message: string } | null>(null);

  if (status === 'authed') return <Navigate to="/admin" replace />;

  const submit = async () => {
    if (!email.trim() || !password) { setProblem({ code: 'EMPTY', message: t('admin.errors.empty') }); return; }
    setBusy(true);
    setProblem(null);
    try {
      const me = await passwordLogin(email.trim(), password, trust);
      if (!me.isStaff) { setProblem({ code: 'INVALID_CREDENTIALS', message: t('admin.errors.invalid') }); return; }
      setMemberView(false);
      nav('/admin', { replace: true });
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.code === 'INVALID_CREDENTIALS') setProblem({ code: e.code, message: t('admin.errors.invalid') });
        else if (e.code === 'ACCOUNT_LOCKED') {
          const mins = (e.details as { retryAfterMin?: number } | undefined)?.retryAfterMin ?? 15;
          setProblem({ code: e.code, message: t('admin.errors.locked', { count: mins }) });
        } else if (e.status === 429 || e.code === 'RATE_LIMITED') setProblem({ code: 'RATE_LIMITED', message: t('admin.errors.rate') });
        else setProblem({ code: e.code, message: t('errors.generic') });
      } else setProblem({ code: 'ERROR', message: t('errors.generic') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); void submit(); }} noValidate>
      <h1 className="text-2xl">{t('admin.title')}</h1>
      <p className="mb-6 mt-1 text-muted">{t('admin.help')}</p>
      {problem ? (
        <div role="alert" className="mb-5 flex gap-3 rounded-theme-sm border border-danger/30 bg-danger-soft p-3.5 text-sm text-danger">
          {problem.code === 'ACCOUNT_LOCKED' || problem.code === 'RATE_LIMITED' ? <ShieldAlert size={20} className="mt-0.5 shrink-0" aria-hidden /> : null}
          <span>{problem.message}</span>
        </div>
      ) : null}
      <div className="space-y-4">
        <Input label={t('admin.email')} type="email" name="email" autoComplete="username" inputMode="email" autoCapitalize="none" autoFocus required
          value={email} onChange={(e) => setEmail(e.target.value)} />
        <PasswordInput label={t('admin.password')} name="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <div className="mt-3 rounded-theme-sm bg-bg px-3 py-1">
        <Toggle checked={trust} onChange={setTrust} label={t('admin.keepSignedIn')} description={t('admin.keepSignedInHint')} />
      </div>
      <Button type="submit" size="lg" fullWidth className="mt-5" loading={busy}>{t('admin.signIn')}</Button>
    </form>
  );
}
