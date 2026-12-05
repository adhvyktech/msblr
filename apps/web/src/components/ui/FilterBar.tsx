import { useState, type ReactNode } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { useMedia } from '@/features/home/useMedia';
import { Button } from './Button';
import { Modal } from './overlay';

/**
 * Search stays visible; on phones every other filter moves into a bottom sheet behind a "Filters" button
 * (with an active-count badge). On sm+ the filters sit inline beside the search box.
 * Filters apply live; the sheet's buttons are "Clear" and "Show results".
 */
export function FilterBar({ search, children, activeCount = 0, onClear, trailing, className, desktopClassName }: {
  search?: ReactNode; children?: ReactNode; activeCount?: number; onClear?: () => void; trailing?: ReactNode; className?: string;
  /** replaces the default inline flex layout on sm+ (e.g. a card with a grid) */
  desktopClassName?: string;
}) {
  const { t } = useTranslation('common');
  const [open, setOpen] = useState(false);
  const wide = useMedia('(min-width: 640px)');
  if (wide) {
    return (
      <div className={cn('mb-4', desktopClassName ?? 'flex flex-wrap items-end gap-3 [&>*]:min-w-[170px] [&>form]:min-w-[260px] [&>form]:flex-1', className)}>
        {search}
        {children}
        {trailing}
      </div>
    );
  }
  return (
    <div className={cn('mb-4', className)}>
      <div className="flex items-stretch gap-2">
        <div className="min-w-0 flex-1 [&>*]:w-full">{search}</div>
        {children ? (
          <button
            type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
            className="relative inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-theme-sm border border-line bg-surface px-3 font-semibold hover:bg-ink/5"
          >
            <SlidersHorizontal size={18} aria-hidden />
            {t('actions.filters')}
            {activeCount > 0 ? <span className="ml-0.5 grid h-5 min-w-[20px] place-items-center rounded-full bg-primary px-1 text-xs text-on-primary">{activeCount}</span> : null}
          </button>
        ) : null}
      </div>
      {trailing ? <div className="mt-2">{trailing}</div> : null}
      <Modal
        open={open} onClose={() => setOpen(false)} title={t('actions.filters')}
        footer={<>
          {onClear ? <Button variant="ghost" onClick={onClear} disabled={activeCount === 0}>{t('actions.clear')}</Button> : null}
          <Button onClick={() => setOpen(false)}>{t('actions.showResults')}</Button>
        </>}
      >
        <div className="flex flex-col gap-4 [&>*]:w-full [&_input]:w-full [&_select]:w-full">{children}</div>
      </Modal>
    </div>
  );
}
