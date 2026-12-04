import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Remote-URL shell: the native app loads the live site, so web fixes reach the app without a store release.
 * `cap-www/index.html` is only the offline fallback (shown via server.errorPath).
 */
const config: CapacitorConfig = {
  appId: 'in.msblr.edirectory',
  appName: 'MSBLR',
  webDir: 'cap-www',
  server: {
    url: 'https://msblr.com',
    cleartext: false,
    errorPath: 'index.html',
    allowNavigation: ['msblr.com', 'www.msblr.com'],
  },
  android: { allowMixedContent: false },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: true,
      backgroundColor: '#C2501E',
      showSpinner: false,
    },
    StatusBar: { style: 'DARK', backgroundColor: '#C2501E' },
    PushNotifications: { presentationOptions: ['badge', 'sound', 'alert'] },
  },
};

export default config;
