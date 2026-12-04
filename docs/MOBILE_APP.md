# MSBLR mobile app (Capacitor shell)

## Architecture
- `apps/web` hosts a Capacitor project (`android/`, `ios/`, `capacitor.config.ts`). appId `in.msblr.edirectory`, name `MSBLR`.
- **Remote-URL mode**: `server.url = https://msblr.com`. The native app is a thin shell around the live site, so web fixes reach the app without a store release, and same-origin cookies/auth work unchanged. `allowNavigation` is limited to `msblr.com` / `www.msblr.com`; any other host (and `tel:`, `mailto:`, `upi:`, `wa.me`, Maps) is opened by the OS in the matching app or in-app browser.
- `cap-www/index.html` is the offline fallback (`server.errorPath`), branded, en + hi, with a "Try again" button.
- Native-only web code (inactive on the website): `src/lib/native.ts` (link interception, status bar, share) and `src/components/native/NativeShell.tsx` (launch/ad overlay, offline banner, Android back button + exit confirm, push explainer and token upload to `POST /api/me/device-tokens`). It is lazy-loaded only when `Capacitor.isNativePlatform()`.
- Because the plugin JS comes from the live site, **adding a new native plugin or changing native config requires a new store build**; ordinary web changes do not.
- Android push is only attempted if `google-services.json` was bundled (`MainActivity` exposes `MSBLRNative.pushAvailable()`), so a build without Firebase never crashes.

## Run locally
```
cd apps/web
npx cap sync android          # copies config + plugins
npx cap open android          # Android Studio, or:
cd android && ./gradlew assembleDebug   # needs ANDROID_HOME / ANDROID_SDK_ROOT and Java 21 (Capacitor 9; Android Studio JBR works)
# APK: apps/web/android/app/build/outputs/apk/debug/app-debug.apk
```
Icons/splash: edit `apps/web/assets/*.png`, then `cd apps/web && npx capacitor-assets generate --iconBackgroundColor '#C2501E' --iconBackgroundColorDark '#C2501E' --splashBackgroundColor '#C2501E' --splashBackgroundColorDark '#C2501E'` (delete the `icons/` folder and `public/manifest.webmanifest` it also emits).
iOS can only be built on macOS / Codemagic. Capacitor 9 iOS uses Swift Package Manager (no Podfile / `pod install`).

## Codemagic setup (`codemagic.yaml`)
1. Add the repo in Codemagic; it detects `codemagic.yaml`.
2. Android: Teams > Code signing identities > Android keystores > generate a keystore, reference name `msblr_upload_keystore`. **Back it up** - losing the upload key blocks updates (Play App Signing can reset it).
3. Env groups: `firebase` with secure vars `GOOGLE_SERVICES_JSON` and `GOOGLE_SERVICE_INFO_PLIST` (base64 of the files: `base64 -w0 google-services.json`). Optional group `google_play` with `GCLOUD_SERVICE_ACCOUNT_CREDENTIALS`; uncomment `publishing.google_play`.
4. iOS: Teams > Integrations > App Store Connect: add an API key named `msblr_asc`. Create the app record (bundle id `in.msblr.edirectory`) in App Store Connect. Set `APP_STORE_APPLE_ID` var (numeric app id) for build-number bumping.
5. iOS push: enable the Push Notifications capability on the App ID (entitlement placeholder: `ios/App/App/App.entitlements`, `aps-environment=production`).

## Pending from the Sabha
- Firebase project -> `google-services.json` (Android) + `GoogleService-Info.plist` (iOS) + APNs auth key (.p8) uploaded to Firebase. Server-side FCM sending must also be configured. Note: without the Firebase iOS SDK the iOS plugin returns a raw APNs token, not an FCM token; add Firebase to the iOS project before relying on push.
- Google Play Console account and Apple Developer Program account (privacy policy URL, store listing, screenshots).

## Versioning rule
Every store upload needs a higher build number: bump `versionCode` in `android/app/build.gradle` (and `versionName`), and `CURRENT_PROJECT_VERSION` / `MARKETING_VERSION` in `ios/App/App.xcodeproj/project.pbxproj` (Codemagic auto-increments the iOS build number from TestFlight). Current: versionCode 1 / 1.0.0.
