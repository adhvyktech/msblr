/**
 * Native (Capacitor) glue. Everything here is a no-op on the website: only @capacitor/core is imported
 * statically; plugin packages are lazy-imported inside native-only code paths.
 */
import { Capacitor } from '@capacitor/core';

export const isNative = Capacitor.isNativePlatform();
export const nativePlatform = Capacitor.getPlatform() as 'android' | 'ios' | 'web';

const OWN_HOST = /^(www\.)?msblr\.com$/i;
/** Schemes/hosts handed to other apps by the OS (Capacitor's bridge launches an intent for these). */
const SYSTEM_SCHEMES = ['tel:', 'mailto:', 'sms:', 'upi:', 'geo:', 'whatsapp:', 'intent:'];
const SYSTEM_HOSTS = /^(wa\.me|api\.whatsapp\.com|maps\.google\.com|(www\.)?google\.[a-z.]+\/maps|maps\.app\.goo\.gl)$/i;

type Kind = 'internal' | 'system' | 'browser';
export function classifyUrl(href: string): Kind {
  let u: URL;
  try { u = new URL(href, window.location.href); } catch { return 'internal'; }
  if (SYSTEM_SCHEMES.includes(u.protocol)) return 'system';
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return 'internal';
  if (OWN_HOST.test(u.hostname)) return 'internal';
  if (SYSTEM_HOSTS.test(u.hostname) || (/^(www\.)?google\.[a-z.]+$/i.test(u.hostname) && u.pathname.startsWith('/maps'))) return 'system';
  return 'browser';
}

export async function openExternal(href: string): Promise<void> {
  const kind = classifyUrl(href);
  if (kind === 'internal') { window.location.href = href; return; }
  if (kind === 'system') {
    // Not an allowed navigation host => the native bridge opens it in the matching system app.
    window.location.href = href;
    return;
  }
  try {
    const { Browser } = await import('@capacitor/browser');
    await Browser.open({ url: href });
  } catch (e) { console.warn('[native] browser open failed', e); }
}

let interceptorsOn = false;
function installLinkInterceptors() {
  if (interceptorsOn) return;
  interceptorsOn = true;
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented) return;
    const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!a || a.hasAttribute('download')) return;
    const href = a.href;
    if (classifyUrl(href) === 'internal') return;
    e.preventDefault();
    e.stopPropagation();
    void openExternal(href);
  }, true);
  const orig = window.open.bind(window);
  window.open = ((url?: string | URL, ...rest: unknown[]) => {
    const href = url ? String(url) : '';
    if (href && classifyUrl(href) !== 'internal') { void openExternal(href); return null; }
    return (orig as (...a: unknown[]) => Window | null)(url, ...rest);
  }) as typeof window.open;
}

/** Status bar follows the theme primary colour. Safe to call repeatedly. */
export async function syncStatusBar(): Promise<void> {
  if (!isNative) return;
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    const c = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || '#C2501E';
    await StatusBar.setStyle({ style: Style.Dark }); // light icons on the orange header
    if (nativePlatform === 'android') await StatusBar.setBackgroundColor({ color: c });
  } catch { /* plugin unavailable */ }
}

/** Call once at startup. */
export function initNative(): void {
  if (!isNative) return;
  installLinkInterceptors();
  void syncStatusBar();
  void import('@capacitor/splash-screen').then(({ SplashScreen }) => SplashScreen.hide()).catch(() => undefined);
}

/** Native share sheet; resolves false when not native (caller falls back to the web path). */
export async function nativeShare(opts: { title?: string; text?: string; url?: string }): Promise<boolean> {
  if (!isNative) return false;
  try {
    const { Share } = await import('@capacitor/share');
    await Share.share({ ...opts, dialogTitle: opts.title });
  } catch (e) {
    if (!/cancel/i.test(String((e as Error)?.message))) console.warn('[native] share failed', e);
  }
  return true;
}

/** Android build only: true when google-services.json was bundled (see MainActivity). iOS: always true. */
export function pushSupported(): boolean {
  if (!isNative) return false;
  if (nativePlatform === 'ios') return true;
  const b = (window as unknown as { MSBLRNative?: { pushAvailable?: () => boolean } }).MSBLRNative;
  return !!b?.pushAvailable?.();
}
