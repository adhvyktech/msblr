/**
 * API client. Adds the Bearer token, refreshes once on 401 (httpOnly cookie), throws ApiError.
 *   api.get<T>(url, { params })   -> T                (unwraps { data })
 *   api.list<T>(url, params)      -> Paged<T>          ({ data, total, page, pageSize })
 *   api.post/put/patch/delete<T>(url, body?) -> T
 *   api.upload(file, { kind, visibility, onProgress }) -> { id, url }
 */
import { Capacitor } from '@capacitor/core';
import { APP_MODE } from './appMode';

const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '';

// ---- native app auth: refresh token lives in Capacitor Preferences (website uses the httpOnly cookie) ----
const RT_KEY = 'msblr_rt';
const appHeaders = (): Record<string, string> => (APP_MODE ? { 'X-Msblr-Client': 'app', 'X-Msblr-Platform': Capacitor.getPlatform() } : {});
export async function getStoredRt(): Promise<string | null> {
  if (!APP_MODE) return null;
  try { const { Preferences } = await import('@capacitor/preferences'); return (await Preferences.get({ key: RT_KEY })).value ?? null; } catch { return null; }
}
export async function setStoredRt(v: string | null): Promise<void> {
  if (!APP_MODE) return;
  try {
    const { Preferences } = await import('@capacitor/preferences');
    if (v) await Preferences.set({ key: RT_KEY, value: v }); else await Preferences.remove({ key: RT_KEY });
  } catch { /* storage unavailable */ }
}
/** App mode: make server-relative file URLs absolute (the bundled app is not served from the API origin). */
function absolutize<T>(v: T): T {
  if (typeof v === 'string') return (v.startsWith('/files/') ? BASE + v : v) as unknown as T;
  if (Array.isArray(v)) return v.map(absolutize) as unknown as T;
  if (v && typeof v === 'object') {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) o[k] = absolutize(x);
    return o as T;
  }
  return v;
}

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}
export interface Paged<T> { data: T[]; total: number; page: number; pageSize: number }

let accessToken: string | null = null;
let onAuthLost: (() => void) | null = null;
export const getAccessToken = () => accessToken;
export const setAccessToken = (t: string | null) => { accessToken = t; };
export const setAuthLostHandler = (fn: (() => void) | null) => { onAuthLost = fn; };

/** Appends the short-lived token so <img src>/<a href> to protected /files/:id work. */
export function fileSrc(url?: string | null): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('/files/')) url = BASE + url;
  else if (!(BASE && url.startsWith(BASE + '/files/'))) return url;
  if (!accessToken) return url;
  return `${url}${url.includes('?') ? '&' : '?'}t=${encodeURIComponent(accessToken)}`;
}

type Params = Record<string, string | number | boolean | null | undefined>;
const qs = (p?: Params) => {
  if (!p) return '';
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== null && v !== '') s.set(k, String(v));
  const out = s.toString();
  return out ? `?${out}` : '';
};

let refreshing: Promise<boolean> | null = null;
export function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const rt = await getStoredRt();
        if (APP_MODE && !rt) return false;
        const r = await fetch(`${BASE}/api/auth/refresh`, {
          method: 'POST', credentials: APP_MODE ? 'omit' : 'include',
          headers: { 'Content-Type': 'application/json', ...appHeaders() }, body: JSON.stringify(APP_MODE ? { refreshToken: rt } : {}),
        });
        if (!r.ok) { if (APP_MODE && r.status === 401) await setStoredRt(null); return false; }
        const j = await r.json();
        accessToken = j.data.accessToken as string;
        if (APP_MODE && j.data.refreshToken) await setStoredRt(j.data.refreshToken as string);
        return true;
      } catch {
        return false;
      } finally {
        setTimeout(() => { refreshing = null; }, 0);
      }
    })();
  }
  return refreshing;
}

async function raw<T>(method: string, url: string, body?: unknown, retry = true): Promise<T> {
  const headers: Record<string, string> = { ...appHeaders() };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let payload: BodyInit | undefined;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  let res: Response;
  try {
    res = await fetch(`${BASE}${url}`, { method, headers, body: payload, credentials: APP_MODE ? 'omit' : 'include' });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Network problem. Please check your connection and try again.');
  }
  if (res.status === 401 && retry && !url.startsWith('/api/auth/')) {
    if (await refreshSession()) return raw<T>(method, url, body, false);
    accessToken = null;
    onAuthLost?.();
  }
  const text = await res.text();
  let json: unknown = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON */ }
  if (!res.ok) {
    const e = (json as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error;
    throw new ApiError(res.status, e?.code ?? 'ERROR', e?.message ?? `Request failed (${res.status})`, e?.details);
  }
  return (APP_MODE ? absolutize(json) : json) as T;
}

export const api = {
  async get<T>(url: string, o?: { params?: Params }): Promise<T> {
    return (await raw<{ data: T }>('GET', url + qs(o?.params))).data;
  },
  list<T>(url: string, params?: Params): Promise<Paged<T>> {
    return raw<Paged<T>>('GET', url + qs(params));
  },
  async post<T = unknown>(url: string, body?: unknown): Promise<T> {
    return (await raw<{ data: T }>('POST', url, body ?? {})).data;
  },
  async put<T = unknown>(url: string, body?: unknown): Promise<T> {
    return (await raw<{ data: T }>('PUT', url, body ?? {})).data;
  },
  async patch<T = unknown>(url: string, body?: unknown): Promise<T> {
    return (await raw<{ data: T }>('PATCH', url, body ?? {})).data;
  },
  async delete<T = unknown>(url: string, body?: unknown): Promise<T> {
    return (await raw<{ data: T }>('DELETE', url, body)).data;
  },
  /** Raw blob download (receipts, exports). */
  async blob(url: string): Promise<Blob> {
    const res = await fetch(url.startsWith('http') ? url : `${BASE}${url}`, { headers: { ...appHeaders(), ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) }, credentials: APP_MODE ? 'omit' : 'include' });
    if (!res.ok) throw new ApiError(res.status, 'ERROR', `Download failed (${res.status})`);
    return res.blob();
  },
  /** multipart upload with progress. Works before login for photo/document kinds (registration). */
  upload(file: File, o: { kind: string; visibility?: 'PUBLIC' | 'MEMBERS' | 'PRIVATE'; onProgress?: (pct: number) => void }): Promise<UploadedFile> {
    return new Promise((resolve, reject) => {
      const fd = new FormData();
      fd.append('kind', o.kind);
      fd.append('visibility', o.visibility ?? 'PRIVATE');
      fd.append('file', file);
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${BASE}/api/files`);
      if (accessToken) xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
      xhr.withCredentials = !APP_MODE;
      for (const [k, v] of Object.entries(appHeaders())) xhr.setRequestHeader(k, v);
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) o.onProgress?.(Math.round((e.loaded / e.total) * 100)); };
      xhr.onerror = () => reject(new ApiError(0, 'NETWORK', 'Network problem. Please try again.'));
      xhr.onload = () => {
        let j: { data?: UploadedFile; error?: { code?: string; message?: string } } = {};
        try { j = JSON.parse(xhr.responseText); } catch { /* ignore */ }
        if (xhr.status >= 200 && xhr.status < 300 && j.data) resolve(j.data);
        else reject(new ApiError(xhr.status, j.error?.code ?? 'ERROR', j.error?.message ?? 'Upload failed'));
      };
      xhr.send(fd);
    });
  },
};

export interface UploadedFile { id: number; url: string; mime?: string; size?: number; kind?: string; visibility?: string }

/** Authenticated download helper: fetches the blob and triggers a browser save. */
export async function downloadFile(url: string, filename: string) {
  const blob = await api.blob(url);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
