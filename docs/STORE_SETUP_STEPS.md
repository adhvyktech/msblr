# Firebase, Google Play and App Store: click-by-click setup

App ID / bundle ID for every store and Firebase: **`in.msblr.edirectory`** · App name: **MSBLR**.
Use the Sabha's main Gmail (`mahsabblr@gmail.com`) as the owner for all three, so the Sabha owns the accounts. Add Adhvyk as a team member instead of sharing passwords.

---

## 0. D-U-N-S number (start first: both stores need it)

A D-U-N-S number is a free 9-digit ID issued by Dun & Bradstreet (D&B). Apple and Google use it to confirm the Sabha is a real organisation.
- **Cost:** free. Don't pay any agent or website that offers to "get D-U-N-S fast for a fee".
- **Time:** D&B says up to 5 working days; Google says it can take up to 30 days. Apple then needs up to 2 more working days to see the number.

**Keep ready before you start**
- The Sabha's **legal name**, exactly as on the Society/Trust registration certificate. Use the full registered name, not a short name like "MSBLR".
- The **registered address**, exactly as on the certificate. A mailing address too, if it is different.
- The registration certificate and PAN of the Sabha, as PDF or photo. D&B may ask for them.
- One contact person (the President or Secretary) with their name, designation, mobile and email (`mahsabblr@gmail.com`).
- Website `https://msblr.com`, the year the Sabha was established, and the approximate number of staff/volunteers.

**Steps (Apple's free route, recommended)**
1. Sign in at https://developer.apple.com/enroll/duns-lookup/ with the Sabha's Apple ID (create one first, see section 3, step 1).
2. **Look up** the Sabha: enter the legal name, address and country **India**, then search.
   - **If the Sabha is found:** check that the name and address are exactly right, then note the 9-digit number. Skip to step 6.
   - **If it is not found:** click to **submit your information to D&B**. This is the free request.
3. Fill the request form with the legal entity name, headquarters address, mailing address, and the contact person's work details. Submit it.
4. **Answer D&B's call or email.** A D&B representative may phone or email the contact person to confirm the organisation type and size, and may ask for the registration certificate and PAN. Reply quickly, or the request stalls.
5. D&B emails the D-U-N-S number when it is issued. Save that email.
6. **Wait 2 working days**, then enrol with Apple (section 3) and Google Play (section 2) using this number.

**Alternative route:** apply directly at https://www.dnb.com/duns/get-a-duns.html (Google links to this page). Choose the free option, country India, and fill the same details.

**If it gets stuck**
- No number after 2 weeks: write to D&B support at https://support.dnb.com/?CUST=APPLEDEV with the request reference.
- Apple says **"Your organization is not listed as a legal entity"**: D&B has recorded the Sabha with the wrong status or hasn't verified it yet. Send D&B the registration certificate and ask them to record it as a registered society/non-profit.
- Name or address mismatch: Apple, Google Play and the Google payments profile must show the **same** legal name and address as the D&B record. Fix it at D&B first, before you enrol.

> India note: I couldn't open D&B India's own site (dnb.co.in) while preparing this, so the India-specific form may look slightly different. The details asked for are the same.

---

## 1. Firebase (push notifications): free, about 15 minutes

You can do this today. It doesn't need D-U-N-S.

1. Go to https://console.firebase.google.com and sign in with the Sabha Gmail.
2. Click **Create a project**. Name it `MSBLR E-Directory`. Turn **Google Analytics off** (we don't need it), then click **Create**.
3. **Add the Android app:** on the project home click the **Android** icon.
   - Android package name: `in.msblr.edirectory`
   - App nickname: `MSBLR Android`
   - Leave SHA-1 empty and click **Register app**.
   - Click **Download google-services.json**, then click Next → Next → **Continue to console** and skip the SDK steps (they're already done in the code).
4. **Create the server key**, so the server can send notifications:
   - Go to ⚙ **Project settings** → **Service accounts** tab → **Generate new private key** → **Generate key**.
   - A `.json` file downloads. **This is a secret.** Don't email it or paste it in chat.
5. **Add the iOS app** (do this later, once the Apple account exists):
   - Click **Add app** → **iOS**, bundle ID `in.msblr.edirectory`, then **Register**, then download **GoogleService-Info.plist**.
   - In Apple Developer, go to **Keys → +** → tick **Apple Push Notifications service (APNs)** → download the `.p8` key and note the Key ID and Team ID.
   - Back in Firebase, go to **Project settings → Cloud Messaging → Apple app configuration** → upload the `.p8` key with its Key ID and Team ID.
6. **Invite Adhvyk:** ⚙ **Users and permissions** → **Add member** → Adhvyk's email, role **Editor**.
7. **Hand-over:** put the two files here on this computer, and tell me "Firebase done":
   - `G:\Work 4\Maheswari Sabha bengaluru Shubham\firebase\google-services.json`
   - `G:\Work 4\Maheswari Sabha bengaluru Shubham\firebase\service-account.json`

   This folder is outside the git repo. Then I will:
   - build a new APK with push enabled;
   - add the server key to the production server, without printing it, and restart the API;
   - send a test notification to your phone.

---

## 2. Google Play Console (Android): US$25 one-time

**Before you start:** the Sabha's D-U-N-S number (see section 0).

1. Go to https://play.google.com/console/signup and sign in with the Sabha Gmail.
2. Choose **An organisation** (not "Yourself"). This avoids the 20-tester / 14-day testing rule.
3. Enter the D-U-N-S number. Organisation name and address must match D-U-N-S exactly.
4. Fill in the details:
   - website `https://msblr.com`
   - developer email `mahsabblr@gmail.com`
   - contact phone of an office-bearer
5. Pay **US$25** by card. Google then verifies the organisation, which takes 2–7 days. You may be asked for the registration certificate and to verify by phone and email.
6. After approval, go to **Users and permissions** → **Invite new users** → Adhvyk's email → **Admin** → **Invite**.
7. Tell me when that's done. I will then:
   - create the app;
   - upload the signed release (AAB);
   - fill in the store listing (EN + HI), screenshots, privacy policy (`msblr.com/privacy`), content rating and data-safety form;
   - submit to the **Internal testing** track first, then Production.

**What the Sabha must decide:** short description (80 characters), category (we suggest **Social**), and support email and phone shown on the store page.

---

## 3. Apple App Store (iPhone): US$99 per year

**Before you start:** the same D-U-N-S number, plus an iPhone with Face ID or passcode on the Apple ID's phone number (needed for 2-factor sign-in).

1. Create the Apple ID: https://account.apple.com → **Create your Apple Account** with `mahsabblr@gmail.com`. Turn on two-factor authentication with an office-bearer's mobile.
2. Enrol: https://developer.apple.com/programs/enroll → **Start your enrollment** → sign in.
   - Entity type: **Company / Organisation**. If the Sabha is a registered non-profit, you can ask for a **fee waiver** instead.
   - Legal entity name: exactly as in D-U-N-S, then the D-U-N-S number.
   - Website `https://msblr.com`. The work email should be on the Sabha's own domain if possible.
3. Apple calls the contact person to confirm their authority. Pay **US$99** once Apple approves (usually 2–7 days after D-U-N-S is visible to Apple).
4. Invite Adhvyk: https://appstoreconnect.apple.com → **Users and Access** → **+** → Adhvyk's email → role **Admin** → **Invite**.
5. Also create an **App Store Connect API key** (Users and Access → Integrations → **App Store Connect API** → **+**, access **App Manager**). Codemagic uses it to upload builds.
6. Do Firebase step 5 (APNs key) once this account exists.
7. Tell me when that's done. I will:
   - build the iOS app on Codemagic (iOS builds need a Mac; Codemagic rents one per build);
   - send it to **TestFlight** for the committee to test, then submit for App Store review.

---

## 4. If D-U-N-S takes too long

We can publish the first version under Adhvyk Tech Solution's developer accounts and **transfer** the apps to the Sabha's accounts later. Both stores support this. This needs the Sabha's written approval.

## Cost summary (approximate, including 18% GST where charged)

| Item | Amount |
|---|---|
| Firebase | Free |
| Google Play | US$25 one-time (about ₹2,100–2,500 with card charges) |
| Apple Developer | US$99 per year (about ₹8,500–9,900; waiver possible for registered non-profits) |
| D-U-N-S | Free (paid expedite optional) |
