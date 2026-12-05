import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Bell, WifiOff } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui';
import { ConfirmDialog } from '@/components/ui/overlay';
import { adHref, type ServedAd } from '@/components/ui/AdSlot';
import { fileSrc } from '@/lib/api';
import { nativePlatform, openExternal, pushSupported, syncStatusBar } from '@/lib/native';
import { router } from '@/app/router';
import { useThemeVariant } from '@/app/theme';
import { APP_MODE } from '@/lib/appMode';

const TAB_ROOTS = ['/members', '/business', '/events', '/me', '/trusts', '/contacts'];
const PUSH_ASKED = 'msblr_push_notnow';
const WEEK = 7 * 24 * 3600 * 1000;
let pushWired = false;
let pushErrLogged = false;

/** Only rendered on native (see main.tsx). Hosts: loading ad overlay, offline banner, exit confirm, push explainer. */
export default function NativeShell() {
  const { t } = useTranslation('common');
  const variant = useThemeVariant();
  useEffect(() => { void syncStatusBar(); }, [variant]);
  useEffect(() => (APP_MODE ? router.subscribe(() => { void syncStatusBar(); }) : undefined), []);
  return (
    <>
      <LaunchOverlay />
      <OfflineBanner />
      <BackHandler label={{ title: t('native.exitTitle'), body: t('native.exitBody'), yes: t('native.exit'), no: t('native.stay') }} />
      <PushPrompt />
    </>
  );
}

function LaunchOverlay() {
  const { t } = useTranslation('common');
  const [open, setOpen] = useState(() => { try { return !sessionStorage.getItem('msblr_launched'); } catch { return true; } });
  const [adMs, setAdMs] = useState(1000);
  const { data: ad, isFetched } = useQuery({
    queryKey: ['ad', 'APP_LOADING'],
    enabled: open,
    queryFn: async () => {
      const d = await api.get<ServedAd | ServedAd[] | null>('/api/ads/serve', { params: { placement: 'APP_LOADING' } });
      return Array.isArray(d) ? d[0] ?? null : d;
    },
    retry: false, staleTime: 60_000,
  });
  const close = useCallback(() => { try { sessionStorage.setItem('msblr_launched', '1'); } catch { /* ignore */ } setOpen(false); }, []);
  const counted = useRef(false);
  useEffect(() => {
    if (!open) return;
    try { sessionStorage.setItem('msblr_launched', '1'); } catch { /* ignore */ }
  }, [open]);
  useEffect(() => {
    if (!open || !isFetched) return;
    const ms = ad ? 2000 : 1000;
    setAdMs(ms);
    const id = window.setTimeout(close, ms);
    if (ad && !counted.current) { counted.current = true; void api.post(`/api/ads/${ad.id}/impression`).catch(() => undefined); }
    return () => window.clearTimeout(id);
  }, [open, isFetched, ad, close]);
  // Safety: never block the app if the ad request hangs.
  useEffect(() => { if (!open) return; const id = window.setTimeout(close, 4000); return () => window.clearTimeout(id); }, [open, close]);
  if (!open) return null;
  const href = ad ? adHref(ad) : null;
  const creative = ad?.creativeUrl
    ? <img src={fileSrc(ad.creativeUrl)} alt={ad.title ?? 'Advertisement'} className="h-full w-full object-cover" />
    : <div className="flex h-full w-full items-center justify-center p-3 text-center text-sm font-semibold">{ad?.textLine ?? ad?.title}</div>;
  void adMs;
  return (
    <div className="fixed inset-0 z-[300] flex flex-col bg-gradient-to-b from-primary-2 to-primary text-on-primary pt-safe pb-safe" role="dialog" aria-label="MSBLR">
      <button type="button" onClick={close} className="absolute right-3 top-3 z-10 min-h-[44px] rounded-theme-sm bg-black/25 px-4 text-sm font-semibold pt-safe">{t('native.skip')}</button>
      <div className="flex flex-1 items-center justify-center">
        <img src="/brand/logo-orange.png" alt="MSBLR E-Directory" className="h-40 w-40 rounded-theme object-contain" />
      </div>
      {ad ? (
        <div className="px-4 pb-4">
          {href ? (
            <a href={href} className="relative block h-24 overflow-hidden rounded-theme border border-white/30 bg-surface text-ink" onClick={() => { void api.post(`/api/ads/${ad.id}/click`, { type: ad.clickType }).catch(() => undefined); }}>
              <span className="absolute right-2 top-2 z-10 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-white">{t('ad')}</span>{creative}
            </a>
          ) : (
            <div className="relative block h-24 overflow-hidden rounded-theme border border-white/30 bg-surface text-ink">
              <span className="absolute right-2 top-2 z-10 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-white">{t('ad')}</span>{creative}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

function OfflineBanner() {
  const { t } = useTranslation('common');
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    let off: (() => void) | undefined;
    let dead = false;
    void import('@capacitor/network').then(async ({ Network }) => {
      const s = await Network.getStatus();
      if (!dead) setOffline(!s.connected);
      const h = await Network.addListener('networkStatusChange', (st) => setOffline(!st.connected));
      off = () => void h.remove();
    }).catch(() => undefined);
    return () => { dead = true; off?.(); };
  }, []);
  if (!offline) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[250] flex items-center justify-center gap-2 bg-warning px-3 py-1.5 text-xs font-semibold text-on-primary pt-safe">
      <WifiOff size={14} aria-hidden />{t('native.offline')}
    </div>
  );
}

function BackHandler({ label }: { label: { title: string; body: string; yes: string; no: string } }) {
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (nativePlatform !== 'android') return;
    let remove: (() => void) | undefined;
    let dead = false;
    void import('@capacitor/app').then(async ({ App }) => {
      const h = await App.addListener('backButton', ({ canGoBack }) => {
        const path = router.state.location.pathname;
        const root = path === '/' || (APP_MODE && ['/login', '/admin-login'].includes(path.replace(/\/$/, '')));
        if (APP_MODE && TAB_ROOTS.includes(path)) void router.navigate('/', { replace: true });
        else if (!root && canGoBack) window.history.back();
        else if (!root) void router.navigate('/', { replace: true });
        else setConfirm(true);
      });
      if (dead) void h.remove(); else remove = () => void h.remove();
    }).catch(() => undefined);
    return () => { dead = true; remove?.(); };
  }, []);
  return (
    <ConfirmDialog
      open={confirm} onClose={() => setConfirm(false)} title={label.title} message={label.body}
      confirmLabel={label.yes} cancelLabel={label.no}
      onConfirm={() => { setConfirm(false); void import('@capacitor/app').then(({ App }) => App.exitApp()); }}
    />
  );
}

async function postToken(token: string) {
  try { await api.post('/api/me/device-tokens', { token, platform: nativePlatform === 'ios' ? 'ios' : 'android' }); }
  catch (e) { console.warn('[push] token upload failed', e); }
}

async function wirePush() {
  if (pushWired) return;
  pushWired = true;
  const { PushNotifications } = await import('@capacitor/push-notifications');
  await PushNotifications.addListener('registration', (tk) => { void postToken(tk.value); }); // fires again on token refresh
  await PushNotifications.addListener('registrationError', (err) => {
    if (!pushErrLogged) { pushErrLogged = true; console.warn('[push] registration error (Firebase not configured?)', err); }
  });
  await PushNotifications.addListener('pushNotificationActionPerformed', (a) => {
    const p = (a.notification.data as { path?: unknown } | undefined)?.path;
    void router.navigate(typeof p === 'string' && p.startsWith('/') ? p : '/notifications');
  });
}

async function enablePush(): Promise<void> {
  try {
    await wirePush();
    const { PushNotifications } = await import('@capacitor/push-notifications');
    const r = await PushNotifications.requestPermissions();
    if (r.receive === 'granted') await PushNotifications.register();
  } catch (e) {
    if (!pushErrLogged) { pushErrLogged = true; console.warn('[push] unavailable', e); }
  }
}

function PushPrompt() {
  const { t } = useTranslation('common');
  const { status, me } = useAuth();
  const [show, setShow] = useState(false);
  const userId = me?.user?.id;
  useEffect(() => {
    if (status !== 'authed' || !userId || !pushSupported()) return;
    let dead = false;
    void (async () => {
      try {
        const { PushNotifications } = await import('@capacitor/push-notifications');
        const { Preferences } = await import('@capacitor/preferences');
        const p = await PushNotifications.checkPermissions();
        if (p.receive === 'granted') { await wirePush(); await PushNotifications.register(); return; }
        if (p.receive !== 'prompt' && p.receive !== 'prompt-with-rationale') return;
        const last = Number((await Preferences.get({ key: PUSH_ASKED })).value ?? 0);
        if (!dead && Date.now() - last > WEEK) setShow(true);
      } catch (e) { if (!pushErrLogged) { pushErrLogged = true; console.warn('[push] check failed', e); } }
    })();
    return () => { dead = true; };
  }, [status, userId]);
  if (!show) return null;
  const later = async () => {
    setShow(false);
    try { const { Preferences } = await import('@capacitor/preferences'); await Preferences.set({ key: PUSH_ASKED, value: String(Date.now()) }); } catch { /* ignore */ }
  };
  return (
    <div className="fixed inset-x-3 bottom-3 z-[260] rounded-theme border border-line bg-surface p-4 shadow-lg pb-safe" role="dialog" aria-label={t('native.pushTitle')}>
      <div className="flex items-start gap-3">
        <Bell className="mt-0.5 shrink-0 text-primary" size={22} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{t('native.pushTitle')}</p>
          <p className="mt-0.5 text-sm text-muted">{t('native.pushBody')}</p>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <Button className="flex-1" onClick={() => { setShow(false); void enablePush(); }}>{t('native.allow')}</Button>
        <Button className="flex-1" variant="outline" onClick={() => void later()}>{t('native.notNow')}</Button>
      </div>
    </div>
  );
}

export { openExternal };
