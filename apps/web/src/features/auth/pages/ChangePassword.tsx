import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Card, PageHeader } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import { PasswordInput } from '../components/PasswordInput';

const policyOk = (p: string) => p.length >= 12 && p.length <= 128 && /[A-Za-z]/.test(p) && /\d/.test(p);

export default function ChangePassword() {
  const { t } = useTranslation('auth');
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [errs, setErrs] = useState<{ current?: string; next?: string; confirm?: string }>({});

  const submit = async () => {
    const e: typeof errs = {};
    if (!current) e.current = t('change.errors.currentRequired');
    if (!policyOk(next)) e.next = t('change.errors.policy');
    else if (next === current) e.next = t('change.errors.same');
    if (confirm !== next) e.confirm = t('change.errors.mismatch');
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await api.post('/api/auth/password/change', { currentPassword: current, newPassword: next });
      toast.success(t('change.success'));
      setCurrent(''); setNext(''); setConfirm('');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'WRONG_PASSWORD') setErrs({ current: t('change.errors.wrongCurrent') });
      else if (err instanceof ApiError && err.code === 'WEAK_PASSWORD') setErrs({ next: t('change.errors.policy') });
      else toast.error(t('errors.generic'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg">
      <PageHeader title={t('change.title')} />
      <Card>
        <form onSubmit={(ev) => { ev.preventDefault(); void submit(); }} noValidate className="space-y-4">
          <PasswordInput label={t('change.current')} autoComplete="current-password" required value={current} error={errs.current} onChange={(ev) => setCurrent(ev.target.value)} />
          <PasswordInput label={t('change.new')} autoComplete="new-password" required value={next} error={errs.next} hint={t('change.policy')} onChange={(ev) => setNext(ev.target.value)} />
          <PasswordInput label={t('change.confirm')} autoComplete="new-password" required value={confirm} error={errs.confirm} onChange={(ev) => setConfirm(ev.target.value)} />
          <p className="text-sm text-muted">{t('change.otherSessions')}</p>
          <Button type="submit" size="lg" loading={busy}>{t('change.submit')}</Button>
        </form>
      </Card>
    </div>
  );
}
