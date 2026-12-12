import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Briefcase, CalendarDays, ChevronRight, Landmark, Megaphone, Phone, Pin, Users, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/lib/auth';
import { useT } from '@/lib/useT';
import { cn } from '@/lib/cn';
import { fmtNumber } from '@/lib/format';
import { AdSlot, Avatar, Carousel, CountUp, ImageWithFallback, Waves } from '@/components/ui';
import type { Announcement, EventItem, HighlightItem } from '@/features/events/api';
import type { HomeBirthday, HomeData } from '../api';
import { useIsDesktop } from '../useMedia';
import { useSlides } from './pieces';

/*
 * Direction D "Nimantran" home. Colour lives in type, foil rules and ring icons — no filled tiles.
 * Reuses the same /api/home data as A/B/C.
 */

function Kicker({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn('flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.16em] text-accent', className)}>
      <span className="d-diamond" aria-hidden />{children}
    </p>
  );
}

function Head({ title, to, action }: { title: string; to?: string; action?: string }) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <h2 className="ui-section-title text-[20px] leading-none">{title}</h2>
      <span aria-hidden className="d-rule flex-1" />
      {to && action ? <Link to={to} className="inline-flex min-h-[40px] items-center gap-0.5 text-[15px] font-semibold text-primary">{action}<ChevronRight size={16} aria-hidden /></Link> : null}
    </div>
  );
}

function Greeting({ name }: { name: string }) {
  const { t, i18n } = useTranslation('home');
  const today = new Intl.DateTimeFormat(i18n.language === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  return (
    <header className="d-rise">
      <Kicker>{today}</Kicker>
      <h1 className="mt-2 text-[30px] leading-[1.1] sm:text-[36px]">{t('greeting', { name })}</h1>
      <p className="mt-1 text-[15px] text-muted">{t('sabhaLine')}</p>
    </header>
  );
}

function Notices({ items }: { items: Announcement[] }) {
  const { t } = useT('home');
  const { me } = useAuth();
  const due = !!me?.family && me.family.subscriptionStatus !== 'ACTIVE';
  if (!items.length && !due) return null;
  return (
    <section aria-label={t('announcements')} className="grid gap-2.5">
      {due ? (
        <Link to="/me/subscription" className="ui-card relative flex items-center gap-3 overflow-hidden rounded-theme border py-3.5 pl-5 pr-4">
          <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-warning" />
          <AlertTriangle className="shrink-0 text-warning" aria-hidden />
          <span className="flex-1 text-[15px]">{t('subscriptionDue')}</span>
          <span className="font-semibold text-primary">{t('payNow')}</span>
        </Link>
      ) : null}
      {items.map((a) => (
        <div key={a.id} className="ui-card relative flex items-start gap-3 overflow-hidden rounded-theme border py-3.5 pl-5 pr-4">
          <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-[image:var(--foil)]" />
          {a.pinned ? <Pin size={18} className="mt-0.5 shrink-0 text-accent" aria-hidden /> : <Megaphone size={18} className="mt-0.5 shrink-0 text-accent" aria-hidden />}
          <div className="min-w-0"><div className="font-semibold">{a.title}</div>{a.body ? <div className="text-[15px] text-ink/80">{a.body}</div> : null}</div>
        </div>
      ))}
    </section>
  );
}

/** Ring-icon quick links: an icon in a foil circle, label, and a small count. */
function QuickLinks({ d, withContacts }: { d: HomeData; withContacts?: boolean }) {
  const { t } = useT('home');
  const items: { to: string; icon: LucideIcon; label: string; sub: string }[] = [
    { to: '/members', icon: Users, label: t('members'), sub: t('familiesN', { count: d.stats.activeFamilies }) },
    { to: '/business', icon: Briefcase, label: t('business'), sub: t('listings', { count: d.stats.businesses }) },
    { to: '/events', icon: CalendarDays, label: t('events'), sub: t('upcomingN', { count: d.upcomingEventCount }) },
    { to: '/trusts', icon: Landmark, label: t('trusts'), sub: t('trustsN', { count: d.trusts.length }) },
  ];
  if (withContacts) items.push({ to: '/contacts', icon: Phone, label: t('contacts'), sub: t('contactsSub') });
  return (
    <nav aria-label={t('carousel')} className={cn('grid gap-x-1 gap-y-4', withContacts ? 'grid-cols-5' : 'grid-cols-4')}>
      {items.map(({ to, icon: Icon, label, sub }) => (
        <Link key={to} to={to} className="flex min-w-0 flex-col items-center gap-2 rounded-theme-sm py-1 text-center">
          <span className="d-ringicon relative h-[62px] w-[62px] sm:h-[70px] sm:w-[70px]"><span aria-hidden className="d-ripple" /><Icon size={26} strokeWidth={1.8} aria-hidden /></span>
          <span className="w-full truncate text-[15px] font-semibold leading-tight">{label}</span>
          <span className="-mt-1.5 w-full truncate text-[12px] text-muted">{sub}</span>
        </Link>
      ))}
    </nav>
  );
}

/** Community numbers between two foil rules, like the footer of an invitation. */
function Ribbon({ d, vertical }: { d: HomeData; vertical?: boolean }) {
  const { t } = useT('home');
  const stats = [[d.stats.activeFamilies, t('activeFamiliesShort'), '/members'], [d.stats.members, t('membersShort'), '/members'], [d.stats.businesses, t('businessesShort'), '/business']] as const;
  return (
    <section aria-label={t('activeFamilies')}>
      <div aria-hidden className="d-rule-c" />
      <dl className={cn('grid py-4', vertical ? 'grid-cols-3 gap-2' : 'grid-cols-3')}>
        {stats.map(([v, l, to], i) => (
          <Link key={l} to={to} className={cn('flex flex-col items-center text-center', i > 0 && 'border-l border-[color:var(--hair)]')}>
            <dd className="d-foil-text font-head text-[30px] leading-none sm:text-[34px]"><CountUp value={v} format={fmtNumber} /></dd>
            <dt className="mt-1.5 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">{l}</dt>
          </Link>
        ))}
      </dl>
      <div aria-hidden className="d-rule-c" />
    </section>
  );
}

function Birthdays({ people }: { people: HomeBirthday[] }) {
  const { t } = useT('home');
  return (
    <section>
      <Head title={t('birthdays')} />
      {people.length === 0 ? <p className="text-[15px] text-muted">{t('noBirthdays')}</p> : (
        <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none lg:mx-0 lg:flex-wrap lg:px-0">
          {people.map((p) => (
            <li key={p.id} className="flex w-[78px] shrink-0 flex-col items-center gap-1.5 text-center">
              <span className="relative inline-flex rounded-full"><Waves soft /><span className="d-avatar-rim is-live"><Avatar name={p.name} src={p.photoUrl} size={60} /></span></span>
              <span className="w-full truncate text-[14px] font-semibold">{p.name.split(' ')[0]}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** 0 = today, 1 = tomorrow, otherwise null — for the live marker on the nearest events. */
function dayOffset(iso: string): 0 | 1 | null {
  const d = new Date(iso); const now = new Date();
  const a = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); const b = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((a - b) / 86_400_000);
  return diff === 0 ? 0 : diff === 1 ? 1 : null;
}

function DateMark({ iso }: { iso: string }) {
  const { i18n } = useTranslation();
  const d = new Date(iso);
  const loc = i18n.language === 'hi' ? 'hi-IN' : 'en-IN';
  return (
    <span className="flex w-14 shrink-0 flex-col items-center border-r border-[color:var(--hair)] pr-3">
      <span className="font-head text-[28px] leading-none text-primary">{d.getDate()}</span>
      <span className="mt-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">{new Intl.DateTimeFormat(loc, { month: 'short' }).format(d)}</span>
    </span>
  );
}

function Events({ events }: { events: EventItem[] }) {
  const { t } = useT('home');
  return (
    <section>
      <Head title={t('upcoming')} to="/events" action={t('viewAll')} />
      {events.length === 0 ? <p className="text-[15px] text-muted">{t('noEvents')}</p> : (
        <ul className="ui-card divide-y divide-[color:var(--line)] rounded-theme border">
          {events.slice(0, 3).map((e) => (
            <li key={e.id}>
              <Link to={`/events/${e.id}`} className="flex items-center gap-3 px-4 py-3.5">
                <DateMark iso={e.startsAt} />
                <span className="min-w-0 flex-1">
                  {dayOffset(e.startsAt) !== null ? (
                    <span className="mb-0.5 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-primary"><span className="d-live" aria-hidden />{t(dayOffset(e.startsAt) === 0 ? 'today' : 'tomorrow')}</span>
                  ) : null}
                  <span className="block truncate text-[16px] font-semibold">{e.title}</span>
                  {e.venue ? <span className="block truncate text-[14px] text-muted">{e.venue}</span> : null}
                </span>
                <ChevronRight size={18} className="shrink-0 text-gold" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Highlights({ items, cols }: { items: HighlightItem[]; cols?: boolean }) {
  const { t } = useT('home');
  return (
    <section>
      <Head title={t('recentHighlights')} to="/highlights" action={t('viewAll')} />
      {items.length === 0 ? <p className="text-[15px] text-muted">{t('noHighlights')}</p> : (
        <div className={cn(cols ? 'grid grid-cols-2 gap-4' : '-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 scrollbar-none')}>
          {items.slice(0, cols ? 2 : 4).map((h) => (
            <Link key={h.id} to={`/highlights/${h.id}`} className={cn('ui-card group snap-start overflow-hidden rounded-theme border', !cols && 'w-[78%] max-w-[320px] shrink-0')}>
              <div className="d-frame relative h-40 overflow-hidden lg:h-48">
                <ImageWithFallback src={h.coverUrl ?? undefined} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
              </div>
              <div className="p-4">
                <div className="line-clamp-2 font-head text-[18px] leading-snug">{h.title}</div>
                {h.summary ? <div className="mt-1 line-clamp-2 text-[14px] text-muted">{h.summary}</div> : null}
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

function Trusts({ trusts }: { trusts: HomeData['trusts'] }) {
  const { t } = useT('home');
  return (
    <section>
      <Head title={t('trusts')} to="/trusts" action={t('viewAll')} />
      {trusts.length === 0 ? <p className="text-[15px] text-muted">{t('noTrusts')}</p> : (
        <ul className="ui-card divide-y divide-[color:var(--line)] rounded-theme border">
          {trusts.slice(0, 4).map((x) => (
            <li key={x.id}><Link to="/trusts" className="flex min-h-[52px] items-center gap-3 px-4 py-2.5 text-[15px]">
              <Landmark size={18} className="shrink-0 text-accent" aria-hidden /><span className="min-w-0 flex-1 truncate">{x.name}</span><ChevronRight size={16} className="shrink-0 text-gold" aria-hidden />
            </Link></li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function VariantD({ d }: { d: HomeData }) {
  const { t } = useT('home');
  const desktop = useIsDesktop();
  const slides = useSlides(d.banners);
  if (desktop) {
    return (
      <div className="grid grid-cols-[minmax(0,1fr)_360px] gap-8">
        <div className="grid min-w-0 content-start gap-7">
          <Greeting name={d.greetingName} />
          <Notices items={d.announcements} />
          <div className="d-rise d-rise-2 min-w-0"><Carousel items={slides} height="auto" className="aspect-[8/3] w-full" label={t('carousel')} /></div>
          <div className="d-rise d-rise-3"><QuickLinks d={d} withContacts /></div>
          <Highlights items={d.highlights} cols />
        </div>
        <aside className="grid content-start gap-7 pt-2">
          <Ribbon d={d} vertical />
          <Birthdays people={d.todaysBirthdays} />
          <Events events={d.upcomingEvents} />
          <Trusts trusts={d.trusts} />
          <AdSlot placement="WEB_SIDE" />
        </aside>
      </div>
    );
  }
  return (
    <div className="grid gap-6">
      <Greeting name={d.greetingName} />
      <Notices items={d.announcements} />
      <div className="d-rise d-rise-2 min-w-0"><Carousel items={slides} height="auto" className="aspect-[8/3] w-full" label={t('carousel')} /></div>
      <div className="d-rise d-rise-3"><QuickLinks d={d} /></div>
      <Ribbon d={d} />
      <Birthdays people={d.todaysBirthdays} />
      <Events events={d.upcomingEvents} />
      <Highlights items={d.highlights} />
      <AdSlot placement="APP_CARD" />
    </div>
  );
}
