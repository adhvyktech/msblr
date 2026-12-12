import { Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LangSwitch } from '@/components/ui/LangSwitch';
import { Link } from 'react-router-dom';
import { useLogo } from '@/app/theme';
import { APP_MODE } from '@/lib/appMode';
import { useIsD } from '@/app/theme';
import { Waves } from '@/components/ui/Motion';

/** Centered card layout for login / registration entry. */
export function AuthLayout() {
  const { t } = useTranslation('common');
  const logo = useLogo();
  const { t: tc, i18n } = useTranslation('common');
  const isD = useIsD();
  if (isD) {
    // Direction D: no coloured slab. The logo sits as a medallion in foil rims on ivory; the form is a card below.
    const other = i18n.getFixedT(i18n.language === 'hi' ? 'en' : 'hi', 'common');
    return (
      <div className="d-canvas flex min-h-screen flex-col items-center bg-bg px-5 pt-safe">
        <div className="flex w-full max-w-md justify-end py-3"><LangSwitch /></div>
        <header className="d-rise mt-3 flex flex-col items-center text-center">
          <span className="d-medallion relative h-[96px] w-[96px] rounded-[24%] sm:h-[108px] sm:w-[108px]">
            <span className="d-ring" /><span className="d-ring" /><Waves />
            <img src={logo} alt={t('appName')} width={108} height={108} className="relative h-full w-full rounded-[22%] object-cover" />
          </span>
          <h1 className="mt-8 text-[26px] leading-tight sm:text-[28px]">{tc('sabhaName')}</h1>
          <p className="mt-0.5 text-[15px] text-muted">{other('sabhaName')}</p>
          <p className="mt-3 flex items-center gap-2.5 text-[12px] font-semibold uppercase tracking-[0.16em] text-accent">
            <span aria-hidden className="d-rule-c w-7" />{t('tagline')}<span aria-hidden className="d-rule-c w-7" />
          </p>
        </header>
        <main className="ui-card d-rise d-rise-2 mt-7 w-full max-w-md rounded-theme border p-6 sm:p-8"><Outlet /></main>
        <p className="flex gap-5 py-6 pb-safe text-sm text-muted">
          <Link to="/privacy" className="underline decoration-gold underline-offset-4">{t('legalPrivacy')}</Link>
          <Link to="/terms" className="underline decoration-gold underline-offset-4">{t('legalTerms')}</Link>
        </p>
      </div>
    );
  }
  if (APP_MODE) {
    const other = i18n.getFixedT(i18n.language === 'hi' ? 'en' : 'hi', 'common');
    return (
      <div className="flex min-h-screen flex-col bg-gradient-to-b from-primary-2 to-primary text-on-primary pt-safe">
        <div className="flex justify-end px-4 pt-3"><LangSwitch /></div>
        <div className="flex flex-col items-center px-6 pb-6 pt-2 text-center">
          <img src={logo} alt={t('appName')} width={88} height={88} className="mb-3 h-[88px] w-[88px] rounded-[22%] bg-white p-1 shadow-pop" />
          <h1 className="text-xl font-bold">{tc('sabhaName')}</h1>
          <p className="text-sm opacity-90">{other('sabhaName')}</p>
        </div>
        <main className="flex flex-1 flex-col rounded-t-[28px] bg-bg px-5 pb-safe pt-6 text-ink">
          <div className="mx-auto w-full max-w-md flex-1"><Outlet /></div>
          <p className="mx-auto flex max-w-md gap-4 py-5 text-xs text-muted">
            <Link to="/privacy" className="underline">{t('legalPrivacy')}</Link>
            <Link to="/terms" className="underline">{t('legalTerms')}</Link>
          </p>
        </main>
      </div>
    );
  }
  return (
    <div className="relative flex min-h-screen flex-col items-center bg-bg px-4 pb-10 pt-safe">
      <div aria-hidden className="absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-primary/15 to-transparent" />
      <div className="relative flex w-full max-w-md items-center justify-end py-4"><LangSwitch /></div>
      <main className="relative flex w-full max-w-md flex-1 flex-col items-center">
        <img src={logo} alt={t('appName')} width={96} height={96} className="mb-4 h-24 w-24 rounded-[22%] shadow-pop" />
        <p className="mb-6 text-center text-sm font-medium text-muted">{t('tagline')}</p>
        <div className="w-full rounded-theme border border-line bg-surface p-6 shadow-pop sm:p-8"><Outlet /></div>
        <p className="mt-6 text-center text-xs text-muted">{t('sabhaName')}</p>
      </main>
    </div>
  );
}
