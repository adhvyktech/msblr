import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export type ThemeVariant = 'a' | 'b' | 'c' | 'd';
export interface PublicConfig {
  appName: string;
  tagline: string;
  theme: ThemeVariant;
  sabha: { name?: string; nameHi?: string; address?: string; phone?: string; email?: string };
  upi: { id: string | null; payeeName: string | null; qrUrl: string | null };
  subscription: { amount: number | null };
  languages: string[];
}

const isVariant = (v: unknown): v is ThemeVariant => v === 'a' || v === 'b' || v === 'c' || v === 'd';
function override(): ThemeVariant | null {
  try {
    const q = new URLSearchParams(window.location.search).get('theme');
    if (isVariant(q)) { sessionStorage.setItem('msblr_theme', q); return q; }
    const s = sessionStorage.getItem('msblr_theme');
    if (isVariant(s)) return s;
  } catch { /* ignore */ }
  return null;
}

const Ctx = createContext<{ variant: ThemeVariant; config: PublicConfig | undefined }>({ variant: 'd', config: undefined });

/** Loads /api/public/config and sets <html data-theme>. ?theme=a|b|c|d overrides for demos (?theme=c shows the previous UI). */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { data } = useQuery({ queryKey: ['public-config'], queryFn: () => api.get<PublicConfig>('/api/public/config'), staleTime: 5 * 60_000, retry: 1 });
  const variant: ThemeVariant = override() ?? (isVariant(data?.theme) ? data!.theme : 'd');
  useEffect(() => {
    document.documentElement.dataset.theme = variant;
    const meta = document.querySelector('meta[name="theme-color"]');
    const css = getComputedStyle(document.documentElement);
    meta?.setAttribute('content', (css.getPropertyValue('--chrome') || css.getPropertyValue('--primary')).trim() || '#C2501E');
  }, [variant]);
  const value = useMemo(() => ({ variant, config: data }), [variant, data]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** 'a' | 'b' | 'c' | 'd' — for the home layout and the few structural differences of D; everything else is token-driven. */
export const useThemeVariant = () => useContext(Ctx).variant;
/** True for Direction D "Nimantran" (2026-12 redesign). Use only where D needs different markup, not colours. */
export const useIsD = () => useContext(Ctx).variant === 'd';
export const usePublicConfig = () => useContext(Ctx).config;
/** Logo URL for the active direction (navy for B, orange otherwise). */
export function useLogo() {
  const v = useThemeVariant();
  return v === 'b' ? '/brand/logo-navy.png' : '/brand/logo-orange.png';
}
