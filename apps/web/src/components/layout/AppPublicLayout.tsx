import { Outlet, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import { LangSwitch } from '@/components/ui/LangSwitch';

/** App-build shell for the few public in-app pages (register, privacy, terms): back bar, no website chrome. */
export function AppPublicLayout() {
  const { t } = useTranslation('common');
  const nav = useNavigate();
  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur pt-safe">
        <div className="flex h-14 items-center justify-between px-2">
          <button type="button" onClick={() => (window.history.length > 1 ? nav(-1) : nav('/login', { replace: true }))} className="inline-flex min-h-[44px] items-center gap-1 px-3 font-semibold text-primary">
            <ArrowLeft size={20} aria-hidden />{t('back')}
          </button>
          <LangSwitch />
        </div>
      </header>
      <main className="flex-1 pb-safe"><Outlet /></main>
    </div>
  );
}
