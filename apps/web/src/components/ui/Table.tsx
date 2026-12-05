import { isValidElement, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { Skeleton } from './States';

export interface Column<T> {
  key: string;
  header: ReactNode;
  render?: (row: T) => ReactNode;
  sortable?: boolean;
  className?: string;
  /** hide below the lg breakpoint */
  hideOnMobile?: boolean;
  align?: 'left' | 'right' | 'center';
  /** How this column renders in the phone card layout (< sm). Default: first = title, action-like key = actions, rest = field. */
  mobile?: 'title' | 'subtitle' | 'badge' | 'field' | 'body' | 'actions' | 'hidden';
  /** Only exists in the phone card (skipped by the desktop table). Handy for a card-specific summary. */
  mobileOnly?: boolean;
  /** Label shown beside the value in the phone card (defaults to a string header). */
  mobileLabel?: string;
}
export interface SortState { key: string; dir: 'asc' | 'desc' }

export function Table<T>({ columns: allColumns, rows, rowKey, sort, onSort, loading, emptyText, onRowClick, caption, className }: {
  columns: Column<T>[]; rows: T[]; rowKey: (r: T) => string | number; sort?: SortState | null; onSort?: (s: SortState) => void;
  loading?: boolean; emptyText?: ReactNode; onRowClick?: (r: T) => void; caption?: string; className?: string;
}) {
  const { t } = useTranslation('common');
  const columns = allColumns.filter((c) => !c.mobileOnly);
  const next = (key: string) => onSort?.({ key, dir: sort?.key === key && sort.dir === 'asc' ? 'desc' : 'asc' });
  return (
    <>
    <MobileCards columns={allColumns} rows={rows} rowKey={rowKey} loading={loading} emptyText={emptyText} onRowClick={onRowClick} caption={caption} className={className} />
    <div className={cn('hidden overflow-x-auto rounded-theme border border-line bg-surface sm:block', className)}>
      <table className="w-full border-collapse text-left text-[15px]">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr>
            {columns.map((c) => {
              const active = sort?.key === c.key;
              return (
                <th
                  key={c.key} scope="col" aria-sort={active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  className={cn('border-b border-line bg-bg px-3 py-3 text-xs font-semibold uppercase tracking-wide text-muted', c.hideOnMobile && 'hidden lg:table-cell',
                    c.align === 'right' && 'text-right', c.align === 'center' && 'text-center', c.className)}
                >
                  {c.sortable ? (
                    <button type="button" onClick={() => next(c.key)} className="inline-flex min-h-[32px] items-center gap-1 uppercase hover:text-ink">
                      {c.header}
                      {active ? (sort!.dir === 'asc' ? <ArrowUp size={14} aria-hidden /> : <ArrowDown size={14} aria-hidden />) : <ChevronsUpDown size={14} aria-hidden className="opacity-50" />}
                    </button>
                  ) : c.header}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {loading
            ? Array.from({ length: 5 }).map((_, i) => (
                <tr key={`s${i}`}>{columns.map((c) => <td key={c.key} className={cn('border-b border-line px-3 py-3', c.hideOnMobile && 'hidden lg:table-cell')}><Skeleton className="h-4 w-full" /></td>)}</tr>
              ))
            : rows.length === 0
              ? <tr><td colSpan={columns.length} className="px-3 py-10 text-center text-muted">{emptyText ?? t('table.rowsEmpty')}</td></tr>
              : rows.map((r) => (
                  <tr
                    key={rowKey(r)} onClick={onRowClick ? () => onRowClick(r) : undefined}
                    className={cn('border-b border-line last:border-0', onRowClick && 'cursor-pointer hover:bg-accent-soft/60')}
                  >
                    {columns.map((c) => (
                      <td key={c.key} className={cn('px-3 py-3 align-middle', c.hideOnMobile && 'hidden lg:table-cell', c.align === 'right' && 'text-right', c.align === 'center' && 'text-center', c.className)}>
                        {c.render ? c.render(r) : String((r as Record<string, unknown>)[c.key] ?? '—')}
                      </td>
                    ))}
                  </tr>
                ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

const ACTION_KEY = /^(actions?|act|ops|menu|buttons|add|edit|open|view|more)$/i;
const isEmpty = (v: ReactNode) => v === null || v === undefined || v === false || v === '';

function roleOf<T>(c: Column<T>, i: number): NonNullable<Column<T>['mobile']> {
  if (c.mobile) return c.mobile;
  if (i === 0) return 'title';
  if (ACTION_KEY.test(c.key)) return 'actions';
  return 'field';
}

/** Phone layout: every row becomes a card. Hidden at sm and above. */
function MobileCards<T>({ columns, rows, rowKey, loading, emptyText, onRowClick, caption, className }: {
  columns: Column<T>[]; rows: T[]; rowKey: (r: T) => string | number; loading?: boolean; emptyText?: ReactNode; onRowClick?: (r: T) => void; caption?: string; className?: string;
}) {
  const { t } = useTranslation('common');
  const cell = (c: Column<T>, r: T): ReactNode => (c.render ? c.render(r) : String((r as Record<string, unknown>)[c.key] ?? '—'));
  const roles = columns.map((c, i) => ({ c, role: roleOf(c, i) }));
  // when no column is flagged title, the first visible one is
  const hasTitle = roles.some((x) => x.role === 'title');
  if (!hasTitle) { const f = roles.find((x) => x.role === 'field'); if (f) f.role = 'title'; }
  const labelOf = (c: Column<T>) => c.mobileLabel ?? (typeof c.header === 'string' ? c.header : isValidElement(c.header) ? '' : '');

  if (loading) {
    return (
      <div className={cn('space-y-3 sm:hidden', className)} aria-busy="true">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-theme border border-line bg-surface p-4"><Skeleton className="mb-2 h-5 w-2/3" /><Skeleton className="mb-2 h-4 w-1/2" /><Skeleton className="h-4 w-full" /></div>
        ))}
      </div>
    );
  }
  if (rows.length === 0) return <div className={cn('rounded-theme border border-line bg-surface px-3 py-10 text-center text-muted sm:hidden', className)}>{emptyText ?? t('table.rowsEmpty')}</div>;

  return (
    <ul className={cn('space-y-3 sm:hidden', className)} aria-label={caption}>
      {rows.map((r) => {
        const pick = (role: string) => roles.filter((x) => x.role === role);
        const title = pick('title').map((x) => cell(x.c, r)).filter((v) => !isEmpty(v));
        const subtitle = pick('subtitle').map((x) => cell(x.c, r)).filter((v) => !isEmpty(v));
        const badges = pick('badge').map((x) => ({ x, v: cell(x.c, r) })).filter((b) => !isEmpty(b.v));
        const body = pick('body').map((x) => cell(x.c, r)).filter((v) => !isEmpty(v));
        const fields = pick('field').map((x) => ({ x, v: cell(x.c, r) })).filter((f) => !isEmpty(f.v));
        const actions = pick('actions').map((x) => ({ x, v: cell(x.c, r) })).filter((a) => !isEmpty(a.v));
        const clickable = !!onRowClick;
        return (
          <li
            key={rowKey(r)}
            onClick={clickable ? () => onRowClick!(r) : undefined}
            onKeyDown={clickable ? (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); onRowClick!(r); } } : undefined}
            role={clickable ? 'button' : undefined} tabIndex={clickable ? 0 : undefined}
            className={cn('rounded-theme border border-line bg-surface p-4 shadow-card', clickable && 'cursor-pointer active:bg-accent-soft/60')}
          >
            {title.length ? <div className="min-w-0 break-words font-semibold text-ink [overflow-wrap:anywhere]">{title.map((v, i) => <div key={i}>{v}</div>)}</div> : null}
            {subtitle.length ? <div className="mt-0.5 min-w-0 break-words text-sm text-muted [overflow-wrap:anywhere]">{subtitle.map((v, i) => <div key={i}>{v}</div>)}</div> : null}
            {badges.length ? <div className="mt-2 flex flex-wrap items-center gap-1.5">{badges.map((b) => <span key={b.x.c.key} className="inline-flex max-w-full">{b.v}</span>)}</div> : null}
            {fields.length ? (
              <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 border-t border-line pt-3 text-sm">
                {fields.map((f) => (
                  <div key={f.x.c.key} className="contents">
                    <dt className="text-xs uppercase tracking-wide text-muted">{labelOf(f.x.c)}</dt>
                    <dd className="min-w-0 break-words text-right [overflow-wrap:anywhere]">{f.v}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {body.length ? <div className="mt-3 min-w-0 break-words text-sm [overflow-wrap:anywhere]">{body.map((v, i) => <div key={i}>{v}</div>)}</div> : null}
            {actions.length ? (
              <div
                className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3 [&_button]:min-h-[44px] [&_a]:inline-flex [&_a]:min-h-[44px] [&_a]:items-center"
                onClick={clickable ? (e) => e.stopPropagation() : undefined} onKeyDown={clickable ? (e) => e.stopPropagation() : undefined}
              >
                {actions.map((a) => <div key={a.x.c.key} className="flex flex-wrap items-center justify-end gap-2">{a.v}</div>)}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export function Pagination({ page, pageSize, total, onPage, className }: { page: number; pageSize: number; total: number; onPage: (p: number) => void; className?: string }) {
  const { t } = useTranslation('common');
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return total ? <p className={cn('text-sm text-muted', className)}>{t('table.total', { count: total })}</p> : null;
  const btn = 'inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-theme-sm border border-line bg-surface px-3 font-semibold hover:bg-ink/5 disabled:opacity-40';
  return (
    <nav aria-label="Pagination" className={cn('flex flex-wrap items-center justify-between gap-3', className)}>
      <p className="text-sm text-muted">{t('table.total', { count: total })} · {t('table.page', { page, pages })}</p>
      <div className="flex gap-2">
        <button type="button" className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={t('table.prev')}><ChevronLeft size={18} aria-hidden /><span className="hidden sm:inline">{t('table.prev')}</span></button>
        <button type="button" className={btn} disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={t('table.next')}><span className="hidden sm:inline">{t('table.next')}</span><ChevronRight size={18} aria-hidden /></button>
      </div>
    </nav>
  );
}
