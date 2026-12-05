import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Ban, Check, Copy, KeyRound, Mail, Plus, X } from 'lucide-react';
import { Badge, Button, ConfirmDialog, ErrorState, Input, Modal, PageHeader, Select, Table, useToast, type Column } from '@/components/ui';
import { api } from '@/lib/api';
import { useT } from '@/lib/useT';
import { fmtDateTime, formatMobile } from '@/lib/format';
import { useAuth } from '@/lib/auth';
import { useRoles, useStaff, useZones, type PickUser, type StaffRole, type StaffUser } from '../api';
import { UserPicker } from './UserPicker';

export function StaffTab() {
  const { t, tc } = useT('roles');
  const toast = useToast();
  const qc = useQueryClient();
  const staff = useStaff();
  const roles = useRoles();
  const zones = useZones();
  const [assign, setAssign] = useState<{ user: PickUser | null } | null>(null);
  const [roleName, setRoleName] = useState('');
  const [zoneId, setZoneId] = useState('');
  const [remove, setRemove] = useState<{ user: StaffUser; role: StaffRole } | null>(null);
  const { me } = useAuth();
  const [acct, setAcct] = useState<{ name: string; email: string; roleName: string; zoneId: string; mobile: string } | null>(null);
  const [acctErr, setAcctErr] = useState('');
  const [secret, setSecret] = useState<{ email: string; password: string; reset: boolean } | null>(null);
  const [resetFor, setResetFor] = useState<StaffUser | null>(null);
  const [toggleFor, setToggleFor] = useState<StaffUser | null>(null);

  const refresh = () => { void qc.invalidateQueries({ queryKey: ['roles'] }); void qc.invalidateQueries({ queryKey: ['approvals'] }); };
  const save = useMutation({
    mutationFn: () => api.post('/api/roles/assign', { userId: assign!.user!.id, roleName, zoneId: zoneId ? Number(zoneId) : null }),
    onSuccess: () => { toast.success(t('staff.assigned')); setAssign(null); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const del = useMutation({
    mutationFn: () => api.delete(`/api/roles/assign/${remove!.role.userRoleId}`),
    onSuccess: () => { toast.success(t('staff.removed')); setRemove(null); refresh(); },
    onError: (e: Error) => { toast.error(e.message); setRemove(null); },
  });

  const createAcct = useMutation({
    mutationFn: () => api.post<{ user: { email: string }; password: string }>('/api/roles/staff-accounts', {
      name: acct!.name.trim(), email: acct!.email.trim(), roleName: acct!.roleName, zoneId: acct!.zoneId ? Number(acct!.zoneId) : null, mobile: acct!.mobile.trim() || undefined,
    }),
    onSuccess: (r) => { setSecret({ email: r.user.email, password: r.password, reset: false }); setAcct(null); refresh(); },
    onError: (e: Error) => setAcctErr(e.message),
  });
  const reset = useMutation({
    mutationFn: () => api.post<{ email: string; password: string }>(`/api/roles/staff-accounts/${resetFor!.userId}/reset-password`),
    onSuccess: (r) => { setSecret({ email: r.email, password: r.password, reset: true }); setResetFor(null); refresh(); },
    onError: (e: Error) => { toast.error(e.message); setResetFor(null); },
  });
  const toggle = useMutation({
    mutationFn: () => api.patch(`/api/roles/staff-accounts/${toggleFor!.userId}`, { status: toggleFor!.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE' }),
    onSuccess: () => { toast.success(toggleFor!.status === 'ACTIVE' ? t('acct.disabledOk') : t('acct.enabledOk')); setToggleFor(null); refresh(); },
    onError: (e: Error) => { toast.error(e.message); setToggleFor(null); },
  });
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); toast.success(t('acct.copied')); } catch { toast.error(t('acct.copyFailed')); }
  };

  const open = (user: StaffUser | null) => {
    setAssign({ user: user ? { id: user.userId, name: user.name, mobile: user.mobile, email: user.email, membershipNo: user.membershipNo } : null });
    setRoleName('');
    setZoneId('');
  };

  const cols: Column<StaffUser>[] = [
    {
      key: 'name', header: t('staff.person'), mobile: 'title',
      render: (u) => (<div><div className="font-semibold">{u.name}</div><div className="text-xs text-muted">{u.email ?? (u.mobile ? formatMobile(u.mobile) : '')}{u.email && u.mobile ? ` · ${formatMobile(u.mobile)}` : ''}{u.membershipNo ? ` · ${u.membershipNo}` : ''}</div></div>),
    },
    {
      key: 'login', header: t('acct.loginMethod'), mobile: 'badge',
      render: (u) => (<div className="flex flex-wrap gap-1.5">{u.hasPassword ? <Badge tone="info" icon={<Mail size={12} aria-hidden />}>{t('acct.emailLogin')}</Badge> : null}{u.mobile ? <Badge tone="neutral">{t('acct.otp')}</Badge> : null}{u.status !== 'ACTIVE' ? <Badge tone="danger">{t('acct.disabled')}</Badge> : null}</div>),
    },
    {
      key: 'roles', header: t('staff.roles'), mobile: 'body',
      render: (u) => (
        <div className="flex flex-wrap gap-1.5">
          {u.roles.map((r) => (
            <Badge key={r.userRoleId} tone="accent" className="pr-1">
              {r.label}{r.zoneName ? ` · ${r.zoneName}` : ''}
              <button type="button" onClick={() => setRemove({ user: u, role: r })} aria-label={t('staff.removeRole', { role: r.label, name: u.name })} className="ml-0.5 grid h-6 w-6 place-items-center rounded-full hover:bg-ink/10"><X size={13} aria-hidden /></button>
            </Badge>
          ))}
        </div>
      ),
    },
    { key: 'last', mobile: 'field', header: t('staff.lastLogin'), hideOnMobile: true, render: (u) => <span className="whitespace-nowrap text-sm text-muted">{fmtDateTime(u.lastLoginAt)}</span> },
    {
      key: 'add', mobile: 'actions', header: <span className="sr-only">{t('staff.addRole')}</span>, align: 'right',
      render: (u) => (
        <div className="flex flex-wrap justify-end gap-2">
          <Button size="sm" variant="outline" icon={Plus} onClick={() => open(u)}>{t('staff.addRole')}</Button>
          {u.email ? <Button size="sm" variant="outline" icon={KeyRound} onClick={() => setResetFor(u)}>{t('acct.reset')}</Button> : null}
          {u.userId !== me?.user.id ? <Button size="sm" variant="outline" icon={u.status === 'ACTIVE' ? Ban : Check} onClick={() => setToggleFor(u)}>{u.status === 'ACTIVE' ? t('acct.disable') : t('acct.enable')}</Button> : null}
        </div>
      ),
    },
  ];

  if (staff.isError) return <ErrorState onRetry={() => void staff.refetch()} />;
  const staffRoles = (roles.data?.roles ?? []).filter((r) => r.isStaff);
  const needsZone = roleName === 'content';

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted">{t('staff.intro')}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" icon={Plus} onClick={() => open(null)}>{t('staff.assign')}</Button>
          <Button icon={Mail} onClick={() => { setAcctErr(''); setAcct({ name: '', email: '', roleName: '', zoneId: '', mobile: '' }); }}>{t('acct.add')}</Button>
        </div>
      </div>
      <Table columns={cols} rows={staff.data ?? []} rowKey={(u) => u.userId} loading={staff.isLoading} caption={t('tabs.staff')} />

      <Modal
        open={!!assign} onClose={() => setAssign(null)} title={t('staff.assign')}
        footer={<><Button variant="ghost" onClick={() => setAssign(null)}>{tc('actions.cancel')}</Button><Button loading={save.isPending} disabled={!assign?.user || !roleName} onClick={() => save.mutate()}>{t('staff.assignBtn')}</Button></>}
      >
        {assign ? (
          <div className="space-y-4">
            <UserPicker label={t('staff.person')} value={assign.user} onChange={(u) => setAssign({ user: u })} />
            <Select label={t('staff.role')} required value={roleName} onChange={(e) => setRoleName(e.target.value)} placeholder={t('staff.chooseRole')} options={staffRoles.map((r) => ({ value: r.name, label: r.label }))} />
            {needsZone ? (
              <Select label={t('staff.zone')} hint={t('staff.zoneHint')} value={zoneId} onChange={(e) => setZoneId(e.target.value)} placeholder={t('staff.allZones')} options={(zones.data ?? []).map((z) => ({ value: z.id, label: z.name }))} />
            ) : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={!!acct} onClose={() => setAcct(null)} title={t('acct.add')} dismissible={!createAcct.isPending}
        footer={<><Button variant="ghost" onClick={() => setAcct(null)}>{tc('actions.cancel')}</Button><Button loading={createAcct.isPending} disabled={!acct?.name.trim() || !acct?.email.trim() || !acct?.roleName} onClick={() => { setAcctErr(''); createAcct.mutate(); }}>{t('acct.create')}</Button></>}
      >
        {acct ? (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); }} noValidate>
            <p className="text-sm text-muted">{t('acct.hint')}</p>
            <Input label={t('acct.name')} required value={acct.name} onChange={(e) => setAcct({ ...acct, name: e.target.value })} />
            <Input label={t('acct.email')} required type="email" inputMode="email" autoCapitalize="none" value={acct.email} onChange={(e) => setAcct({ ...acct, email: e.target.value })} />
            <Select label={t('staff.role')} required value={acct.roleName} onChange={(e) => setAcct({ ...acct, roleName: e.target.value, zoneId: '' })} placeholder={t('staff.chooseRole')} options={staffRoles.map((r) => ({ value: r.name, label: r.label }))} />
            {acct.roleName === 'content' ? (
              <Select label={t('staff.zone')} hint={t('staff.zoneHint')} value={acct.zoneId} onChange={(e) => setAcct({ ...acct, zoneId: e.target.value })} placeholder={t('staff.allZones')} options={(zones.data ?? []).map((z) => ({ value: z.id, label: z.name }))} />
            ) : null}
            <Input label={t('acct.mobile')} hint={t('acct.mobileHint')} inputMode="numeric" value={acct.mobile} onChange={(e) => setAcct({ ...acct, mobile: e.target.value })} />
            {acctErr ? <p role="alert" className="text-sm text-danger">{acctErr}</p> : null}
          </form>
        ) : null}
      </Modal>

      <Modal
        open={!!secret} onClose={() => setSecret(null)} dismissible={false} title={secret?.reset ? t('acct.resetDone') : t('acct.created')}
        footer={<Button onClick={() => setSecret(null)}>{t('acct.done')}</Button>}
      >
        {secret ? (
          <div className="space-y-4">
            <div>
              <p className="text-xs uppercase tracking-wide text-muted">{t('acct.email')}</p>
              <div className="flex items-center gap-2"><code className="min-w-0 flex-1 break-all rounded-theme-sm bg-bg px-3 py-2 text-sm">{secret.email}</code><Button size="sm" variant="outline" icon={Copy} onClick={() => void copy(secret.email)}>{t('acct.copy')}</Button></div>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted">{t('acct.password')}</p>
              <div className="flex items-center gap-2"><code className="min-w-0 flex-1 break-all rounded-theme-sm bg-bg px-3 py-2 font-mono text-sm">{secret.password}</code><Button size="sm" variant="outline" icon={Copy} onClick={() => void copy(secret.password)}>{t('acct.copy')}</Button></div>
            </div>
            <p className="rounded-theme-sm bg-accent-soft px-3 py-2 text-sm">{t('acct.shareNote')}</p>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={!!resetFor} onClose={() => setResetFor(null)} onConfirm={() => reset.mutate()} loading={reset.isPending}
        title={t('acct.resetTitle')} message={resetFor ? t('acct.resetMsg', { name: resetFor.name }) : null} confirmLabel={t('acct.reset')}
      />
      <ConfirmDialog
        open={!!toggleFor} onClose={() => setToggleFor(null)} onConfirm={() => toggle.mutate()} loading={toggle.isPending} danger={toggleFor?.status === 'ACTIVE'}
        title={toggleFor?.status === 'ACTIVE' ? t('acct.disableTitle') : t('acct.enableTitle')}
        message={toggleFor ? t(toggleFor.status === 'ACTIVE' ? 'acct.disableMsg' : 'acct.enableMsg', { name: toggleFor.name }) : null}
        confirmLabel={toggleFor?.status === 'ACTIVE' ? t('acct.disable') : t('acct.enable')}
      />

      <ConfirmDialog
        open={!!remove} onClose={() => setRemove(null)} onConfirm={() => del.mutate()} loading={del.isPending} danger
        title={t('staff.removeTitle')} message={remove ? t('staff.removeMsg', { role: remove.role.label, name: remove.user.name }) : null} confirmLabel={tc('actions.remove')}
      />
    </div>
  );
}
