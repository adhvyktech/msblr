import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Bundled-app mode: the web build (`npm run build:app` -> dist-app) ships inside the app and calls the API at
 * VITE_API_BASE. CAP_APP_TEST=1 (USB testing via `adb reverse tcp:4000 tcp:4000`) switches to an http scheme.
 */
const test = process.env.CAP_APP_TEST === '1';
const config: CapacitorConfig = {
  appId: 'in.msblr.edirectory',
  appName: 'MSBLR',
  webDir: 'dist-app',
  server: {
    androidScheme: test ? 'http' : 'https',
    ...(test ? { cleartext: true } : {}),
  },
  android: { allowMixedContent: test },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: true,
      backgroundColor: '#C2501E',
      showSpinner: false,
    },
    // Capacitor keeps the WebView edge-to-edge and injects --safe-area-inset-* CSS vars with the real system-bar sizes
    // (Android WebView reports env(safe-area-inset-*) as 0 on many versions).
    SystemBars: { insetsHandling: 'css', initialViewportFitValueHint: 'cover' },
    StatusBar: { style: 'DARK' },
    PushNotifications: { presentationOptions: ['badge', 'sound', 'alert'] },
  },
};

export default config;
