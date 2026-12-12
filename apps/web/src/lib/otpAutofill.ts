import { useEffect, useRef } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';

/**
 * Reads the login OTP from the incoming SMS and hands it to the form, so members don't have to type it.
 * - Android app: Google SMS User Consent API (native `SmsConsent` plugin) — Android asks "Allow MSBLR to read this
 *   message?" once, no SMS permission needed.
 * - Android Chrome / mobile web: WebOTP (`navigator.credentials.get({ otp })`) — needs the SMS to end with
 *   "@msblr.com #<code>" (see apps/api/src/lib/sms.ts → otpMessage).
 * - iPhone (Safari and the app): the field's autocomplete="one-time-code" offers the code above the keyboard.
 * Silently does nothing where none of these exist.
 */
interface SmsConsentPlugin {
  start(options: Record<string, never>, callback: (res: { code?: string } | null, err?: unknown) => void): Promise<string>;
  stop(): Promise<void>;
}
const SmsConsent = registerPlugin<SmsConsentPlugin>('SmsConsent');

export function useOtpAutofill(active: boolean, onCode: (code: string) => void, restartKey: unknown = 0) {
  const cb = useRef(onCode);
  cb.current = onCode;

  useEffect(() => {
    if (!active) return;
    let done = false;
    const deliver = (code: string | undefined) => {
      const c = code?.replace(/\D/g, '').slice(0, 6);
      if (!done && c && c.length === 6) { done = true; cb.current(c); }
    };

    if (Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('SmsConsent')) {
      SmsConsent.start({}, (res) => deliver(res?.code)).catch(() => {});
      return () => { done = true; SmsConsent.stop().catch(() => {}); };
    }
    if (typeof window !== 'undefined' && 'OTPCredential' in window && navigator.credentials) {
      const ac = new AbortController();
      navigator.credentials
        .get({ otp: { transport: ['sms'] }, signal: ac.signal } as CredentialRequestOptions)
        .then((c) => deliver((c as unknown as { code?: string } | null)?.code))
        .catch(() => {});
      return () => { done = true; ac.abort(); };
    }
    return undefined;
  }, [active, restartKey]);
}
