# MastiLoop Android APK Setup (Native Call Pop-up & Phone Ringtone)

This repo is already configured with **Capacitor Android** (`app.mastiloop.social`) and a native incoming-call service (`MastiLoopCallService.java`) that displays **WhatsApp-style `CallStyle` heads-up pop-ups** (circular photo, red **Decline**, green **Answer/Join**) and loops the user’s **own mobile default ringtone** (`FLAG_INSISTENT` + `USAGE_NOTIFICATION_RINGTONE`) even when the app is completely closed.

Users do **not** need to touch any Chrome or Samsung notification settings — they only tap **Allow notifications** once.

## One-time setup (about 10 minutes)

### 1. Register the Android app in Firebase Console
1. Open [Firebase Console](https://console.firebase.google.com/) and select project **`optimum-minutia-fc43l`**.
2. Click **Project Settings → Your apps → Add app → Android**.
3. Enter package name: **`app.mastiloop.social`** (exact match).
4. Download **`google-services.json`**.
5. Put it at:
   ```
   android/app/google-services.json
   ```

### 2. Enable server-side FCM HTTP v1 push (Vercel)
1. In Firebase Console: **Project Settings → Service accounts → Generate new private key**.
2. Convert that downloaded JSON file to a **single line** and add it as a **secret server environment variable** in Vercel (and `.env` locally if testing):
   - Key: `FIREBASE_SERVICE_ACCOUNT_JSON`
   - Value: *(entire single-line JSON contents — never prefix with `VITE_`)*
3. Also set when building the APK so `/api/push` calls your live server:
   - `VITE_API_BASE_URL=https://masti-loop.vercel.app`
4. Redeploy on Vercel.

### 3. Build the APK in Android Studio
On your computer (with Node 20/22 + Android Studio installed):
```bash
npm install
npm run cap:sync
npm run cap:open
```
In Android Studio:
1. Wait for Gradle Sync to finish.
2. **Build → Build Bundle(s) / APK(s) → Build APK(s)** (for direct install/testing), or **Generate Signed App Bundle (AAB)** for Google Play Store.
