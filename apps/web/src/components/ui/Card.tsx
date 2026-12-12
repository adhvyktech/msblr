import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useIsD } from '@/app/theme';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  padded?: boolean;
  tone?: 'default' | 'accent' | 'accent-soft' | 'primary';
}
export function Card({ padded = true, tone = 'default', className, ...rest }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-theme border',
        tone === 'default' && 'ui-card border-line bg-surface shadow-card',
        (tone === 'primary' || tone === 'accent') && 'ui-card--fill d-keep',
        tone === 'accent-soft' && 'ui-card--soft',
        tone === 'accent' && 'border-transparent bg-accent text-on-primary',
        tone === 'accent-soft' && 'border-transparent bg-accent-soft',
        tone === 'primary' && 'border-transparent bg-primary text-on-primary',
        padded && 'p-4 sm:p-5',
        className,
      )}
      {...rest}
    />
  );
}

/**
 * `actions` are always inline (keep to one primary button). `moreActions` are secondary (Export, Import, ...):
 * inline on sm+, collapsed behind a "More" menu on phones. They stay mounted so their own dialogs/inputs keep working.
 */
export function PageHeader({ title, subtitle, actions, moreActions, back, className }: {
  title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; moreActions?: ReactNode; back?: ReactNode; className?: string;
}) {
  const { t } = useTranslation('common');
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: Event) => { if (wrap.current && !wrap.current.contains(e.target as Node) && !(e.target as HTMLElement).closest?.('[role="dialog"]')) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key); };
  }, [open]);
  return (
    <header className={cn('mb-5 flex flex-wrap items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        {back}
        <h1 className="ui-page-title text-2xl sm:text-3xl">{title}</h1>
        {subtitle ? <p className="mt-1 text-muted">{subtitle}</p> : null}
      </div>
      {actions || moreActions ? (
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
          {actions}
          {moreActions ? (
            <div ref={wrap} className="relative sm:contents">
              <button
                type="button" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen((v) => !v)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-theme-sm border border-line bg-surface px-3 font-semibold hover:bg-ink/5 sm:hidden"
              >
                <MoreHorizontal size={20} aria-hidden />{t('actions.more')}
              </button>
              <div
                role="group" aria-label={t('actions.more')}
                className={cn(
                  open ? 'flex' : 'hidden',
                  'absolute right-0 top-full z-30 mt-2 w-64 max-w-[85vw] flex-col gap-2 rounded-theme border border-line bg-surface p-2 shadow-pop [&>*]:w-full [&_button]:w-full [&_button]:min-h-[44px] [&_a]:w-full [&_a]:min-h-[44px]',
                  'sm:static sm:mt-0 sm:flex sm:w-auto sm:max-w-none sm:flex-row sm:flex-wrap sm:items-center sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none sm:[&>*]:w-auto sm:[&_button]:w-auto sm:[&_a]:w-auto',
                )}
              >
                {moreActions}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </header>
  );
}

export function Section({ title, action, children, className }: {
  title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={cn('mb-6', className)}>
      {title || action ? (
        <div className="mb-3 flex items-baseline justify-between gap-3">
          {title ? <h2 className="ui-section-title text-lg sm:text-xl">{title}</h2> : <span />}
          {action ? <div className="text-sm font-semibold text-primary">{action}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function StatCard({ label, value, icon: Icon, hint, tone = 'default', to, className }: {
  label: string; value: ReactNode; icon?: LucideIcon; hint?: ReactNode; to?: string;
  tone?: 'default' | 'accent' | 'accent-soft' | 'primary'; className?: string;
}) {
  const isD = useIsD();
  const inner = (
    <Card tone={tone} className={cn('flex h-full flex-col justify-between gap-4', to && 'transition-shadow hover:shadow-pop', className)}>
      {Icon ? (
        <div className={cn('grid h-11 w-11 place-items-center rounded-2xl', isD ? 'd-ringicon relative h-12 w-12 rounded-full' : tone === 'default' || tone === 'accent-soft' ? 'bg-surface text-accent' : 'bg-white/20')}>
          {isD ? <span aria-hidden className="d-ripple" /> : null}
          <Icon size={22} aria-hidden />
        </div>
      ) : null}
      <div>
        <div className={cn('font-head text-3xl leading-none', isD && 'd-foil-text text-[34px]')} style={{ fontWeight: 'var(--hw)' }}>{value}</div>
        <div className={cn('mt-1 text-sm', tone === 'default' || tone === 'accent-soft' ? 'text-muted' : 'opacity-90')}>{label}</div>
        {hint ? <div className="mt-1 text-xs opacity-80">{hint}</div> : null}
      </div>
    </Card>
  );
  return to ? <Link to={to} className="block rounded-theme">{inner}</Link> : inner;
}
