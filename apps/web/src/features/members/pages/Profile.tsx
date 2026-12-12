import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Briefcase, Cake, Heart, Home, Mail, MapPin, MessageCircle, Navigation, Phone, Tag, User, type LucideIcon } from 'lucide-react';
import { Avatar, Badge, Card, ErrorState, LockedField, Section, Skeleton } from '@/components/ui';
import { cn } from '@/lib/cn';
import { fmtDate, fmtDayMonth, formatMobile, whatsappLink } from '@/lib/format';
import { useLang } from '../useLang';
import { relationKey } from '@/features/family/PersonForm';
import { ActionLink } from '../ActionLink';
import { useFamilyDetail } from '../api';
import { useIsD } from '@/app/theme';
import { Waves } from '@/components/ui/Motion';

function Row({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <li className="d-row flex items-start gap-3 border-b border-line px-4 py-3 last:border-0">
      <Icon size={19} className="mt-0.5 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0 flex-1"><p className="d-row-label text-xs text-muted">{label}</p><div className="break-words text-[15px] font-medium">{children}</div></div>
    </li>
  );
}

export default function Profile() {
  const { t } = useTranslation('members');
  const { t: tf } = useTranslation('family');
  const lang = useLang();
  const id = Number(useParams().familyId);
  const q = useFamilyDetail(id);
  const [pid, setPid] = useState<number | null>(null);
  const isD = useIsD();

  if (q.isLoading) return <div className="mx-auto max-w-2xl space-y-4"><Skeleton className="h-44" /><Skeleton className="h-60" /></div>;
  if (q.isError || !q.data) return <div className="mx-auto max-w-2xl"><ErrorState title={t('profile.notFound')} description={t('profile.notFoundBody')} onRetry={() => void q.refetch()} /></div>;
  const { family, persons, businesses } = q.data;
  const p = persons.find((x) => x.id === pid) ?? persons.find((x) => x.isHead) ?? persons[0];
  if (!p) return <ErrorState />;
  const locked = (f: string) => p.hidden.includes(f);
  const field = (f: string, value: string | null | undefined, render?: (v: string) => ReactNode) =>
    locked(f) ? <LockedField /> : value ? (render ? render(value) : value) : <span className="text-muted">—</span>;
  const dobShown = (p.dobDay && p.dobMonth) ? fmtDayMonth(p.dobDay, p.dobMonth) : null;
  const annShown = (p.anniversaryDay && p.anniversaryMonth) ? fmtDayMonth(p.anniversaryDay, p.anniversaryMonth) : null;
  const mapsUrl = p.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.address)}` : null;

  return (
    <div className="mx-auto max-w-2xl">
      <Link to="/members" className="mb-3 inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-primary"><ArrowLeft size={18} aria-hidden />{t('profile.back')}</Link>
      {isD ? (
        <Card className="d-cover relative overflow-hidden !p-0 text-center">
          <div className="relative px-4 pb-6 pt-8 sm:px-6">
            <span className="d-rise relative mx-auto inline-flex rounded-full"><Waves soft /><span className="d-avatar-rim is-live"><Avatar name={p.name} src={p.photoUrl} size={104} /></span></span>
            <h1 className="d-rise d-rise-2 mt-4 break-words text-[26px] leading-tight sm:text-[30px]">{p.title ? `${p.title} ` : ''}{p.name}</h1>
            <p className="d-rise d-rise-2 mt-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[12px] font-semibold uppercase tracking-[0.12em] text-accent">
              <span>{family.membershipNo}</span>
              {p.memberType ? <><span className="d-diamond !h-[5px] !w-[5px]" aria-hidden /><span>{t(`memberType.${p.memberType}`)}</span></> : null}
              <span className="d-diamond !h-[5px] !w-[5px]" aria-hidden /><span>{p.isHead ? t('profile.head') : tf(relationKey(p.relation))}</span>
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {family.status === 'ACTIVE' ? <Badge tone="success">{t('profile.active')}</Badge> : <Badge tone="warning">{family.status}</Badge>}
              {family.zone ? <Badge tone="accent" icon={<Tag size={11} aria-hidden />}>{family.zone}</Badge> : null}
              {family.isOwn ? <Badge tone="info">{t('profile.you')}</Badge> : null}
            </div>
            <div className="mx-auto mt-5 flex max-w-md gap-2">
              {p.mobile ? <ActionLink size="md" href={`tel:+91${p.mobile}`} icon={Phone}>{t('call')}</ActionLink> : null}
              {p.whatsapp ? <ActionLink size="md" variant="success" href={whatsappLink(p.whatsapp)} target="_blank" rel="noreferrer" icon={MessageCircle}>{t('whatsapp')}</ActionLink> : null}
              {mapsUrl ? <ActionLink size="md" variant="outline" href={mapsUrl} target="_blank" rel="noreferrer" icon={Navigation} aria-label={t('directions')} className="!flex-none"><span className="hidden sm:inline">{t('directions')}</span></ActionLink> : null}
            </div>
          </div>
        </Card>
      ) : (
      <Card className="relative overflow-hidden !p-0">
        <div className="h-20 bg-primary" aria-hidden />
        <div className="-mt-10 px-4 pb-5 sm:px-6">
          <div className="flex items-start gap-4">
            <Avatar name={p.name} src={p.photoUrl} size={80} className="ring-4 ring-surface" />
            <div className="mt-11 min-w-0 flex-1">
              <h1 className="break-words text-xl leading-tight sm:text-2xl">{p.title ? `${p.title} ` : ''}{p.name}</h1>
              <p className="text-sm text-muted">{family.membershipNo}{p.memberType ? ` · ${t(`memberType.${p.memberType}`)}` : ''} · {p.isHead ? t('profile.head') : tf(relationKey(p.relation))}</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {family.status === 'ACTIVE' ? <Badge tone="success">{t('profile.active')}</Badge> : <Badge tone="warning">{family.status}</Badge>}
            {family.zone ? <Badge tone="accent" icon={<Tag size={11} aria-hidden />}>{family.zone}</Badge> : null}
            {family.isOwn ? <Badge tone="info">{t('profile.you')}</Badge> : null}
          </div>
          <div className="mt-4 flex gap-2">
            {p.mobile ? <ActionLink size="md" href={`tel:+91${p.mobile}`} icon={Phone}>{t('call')}</ActionLink> : null}
            {p.whatsapp ? <ActionLink size="md" variant="success" href={whatsappLink(p.whatsapp)} target="_blank" rel="noreferrer" icon={MessageCircle}>{t('whatsapp')}</ActionLink> : null}
            {mapsUrl ? <ActionLink size="md" variant="outline" href={mapsUrl} target="_blank" rel="noreferrer" icon={Navigation} aria-label={t('directions')} className="!flex-none"><span className="hidden sm:inline">{t('directions')}</span></ActionLink> : null}
          </div>
        </div>
      </Card>
      )}

      {isD ? (
        <Section title={t('profile.family', { count: persons.length })} className="mt-6">
          <ul className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 scrollbar-none sm:mx-0 sm:flex-wrap sm:px-0">
            {persons.map((x) => {
              const on = x.id === p.id;
              return (
                <li key={x.id}>
                  <button type="button" onClick={() => setPid(x.id)} aria-pressed={on} className="group flex w-[88px] flex-col items-center gap-1.5 rounded-theme-sm px-1 py-2">
                    <span className={cn('rounded-full p-[2px] transition-transform group-hover:-translate-y-0.5', on ? 'd-avatar-rim is-live' : 'ring-1 ring-line')}><Avatar name={x.name} src={x.photoUrl} size={58} className="ring-2 ring-surface" /></span>
                    <span className={cn('w-full truncate text-center text-[14px] font-semibold', on && 'text-primary')}>{x.name.split(' ')[0]}</span>
                    <span className="w-full truncate text-center text-[12px] text-muted">{x.isHead ? t('profile.head') : tf(relationKey(x.relation))}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Section>
      ) : null}

      <Card padded={false} className="mt-4">
        <ul>
          <Row icon={Phone} label={t('profile.mobile')}>{field('mobile', p.mobile, (v) => formatMobile(v))}</Row>
          {p.altMobile ? <Row icon={Phone} label={t('profile.altMobile')}>{formatMobile(p.altMobile)}</Row> : null}
          {p.residencePhone ? <Row icon={Phone} label={t('profile.residencePhone')}>{p.residencePhone}</Row> : null}
          <Row icon={Mail} label={t('profile.email')}>{field('email', p.email)}</Row>
          <Row icon={MapPin} label={t('profile.address')}>{field('address', p.address)}</Row>
          <Row icon={Cake} label={t('profile.dob')}>{field('dob', p.dob ?? dobShown, (v) => (p.dob ? fmtDate(v) : v))}</Row>
          <Row icon={Heart} label={t('profile.anniversary')}>{p.anniversary || annShown || locked('anniversary') ? field('anniversary', p.anniversary ?? annShown, (v) => (p.anniversary ? fmtDate(v) : v)) : <span className="text-muted">—</span>}</Row>
          {p.fatherOrHusbandName ? <Row icon={User} label={t(p.gender === 'FEMALE' ? 'profile.husbandName' : 'profile.fatherName')}>{p.fatherOrHusbandName}</Row> : null}
          {p.nativePlace ? <Row icon={Home} label={t('profile.nativePlace')}>{p.nativePlace}</Row> : null}
          {p.occupation ? <Row icon={Briefcase} label={t('profile.occupation')}>{p.occupation}</Row> : null}
          {p.professionCategory || p.professionSegment || p.professionSubCategory ? <Row icon={Briefcase} label={t('profile.profession')}>{[p.professionCategory, p.professionSegment, p.professionSubCategory].filter(Boolean).join(' › ')}</Row> : null}
          {p.isHead ? (
            <Row icon={Briefcase} label={t('profile.business')}>
              {locked('business') ? <LockedField /> : businesses.length
                ? <ul className="space-y-0.5">{businesses.map((b) => <li key={b.id}>{b.name}{b.category ? <span className="text-muted"> · {lang === 'hi' && b.category.nameHi ? b.category.nameHi : b.category.nameEn}</span> : null}</li>)}</ul>
                : <span className="text-muted">—</span>}
            </Row>
          ) : null}
        </ul>
      </Card>

      {isD ? null : <Section title={t('profile.family', { count: persons.length })} className="mt-6">
        <ul className="flex flex-wrap gap-3">
          {persons.map((x) => (
            <li key={x.id}>
              <button
                type="button" onClick={() => setPid(x.id)} aria-pressed={x.id === p.id}
                className={cn('flex w-24 flex-col items-center gap-1 rounded-theme-sm border-2 p-2 transition-colors', x.id === p.id ? 'border-primary bg-accent-soft' : 'border-transparent hover:bg-ink/5')}
              >
                <Avatar name={x.name} src={x.photoUrl} size={52} />
                <span className="w-full truncate text-center text-xs font-semibold">{x.name.split(' ')[0]}</span>
                <span className="w-full truncate text-center text-[11px] text-muted">{x.isHead ? t('profile.head') : tf(relationKey(x.relation))}</span>
              </button>
            </li>
          ))}
        </ul>
      </Section>}
    </div>
  );
}
