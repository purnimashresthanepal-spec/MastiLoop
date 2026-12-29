# Google Play Store Release Guide — MastiLoop

This checklist covers how to build, sign, and publish **MastiLoop** (`app.mastiloop.social`) as a production Android App Bundle (`.aab`) on Google Play Console.

## 1. Pre-Release Config Already Completed
- `targetSdkVersion = 35` and `compileSdkVersion = 35` (`minSdkVersion = 23`).
- Release build optimization enabled (`debuggable false`, `minifyEnabled true`, `shrinkResources true`) with ProGuard/R8 rules for Capacitor, Firebase Messaging, and native call services.
- Debug and verbose Android logs stripped from release builds.
- HTTPS-only network policy (`network_security_config.xml`) trusting system certificates only.
- Cloud backup and device-to-device data extraction disabled (`data_extraction_rules.xml`, `allowBackup="false"`).
- `FileProvider` restricted to app-owned files, cache, and `Pictures/`.
- WebView hardened against cross-file access, mixed content, and remote debugging in release builds while keeping photo/video gallery picking working.
- Git ignores keystores, `keystore.properties`, and `google-services.json` so signing credentials are never committed.

## 2. Generate Your Upload Keystore (Run Locally Once)
Keep your keystore file and passwords safely backed up outside the project repo.

```bash
keytool -genkey -v \
  -keystore ~/mastiloop-upload.jks \
  -alias mastiloop-upload \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000
```

Create `android/keystore.properties` locally (already git-ignored):

```properties
storeFile=/absolute/path/to/mastiloop-upload.jks
storePassword=YOUR_STORE_PASSWORD
keyAlias=mastiloop-upload
keyPassword=YOUR_KEY_PASSWORD
```

## 3. Connect Firebase & Google Sign-In for Android
1. Open **Firebase Console → Project Settings → Your apps → Add app (Android)**.
2. Enter package name: `app.mastiloop.social`.
3. Add your **SHA-1** and **SHA-256** fingerprints from both:
   - Your local upload keystore (`keytool -list -v -keystore ~/mastiloop-upload.jks -alias mastiloop-upload`)
   - Google Play Console → **Setup → App signing** (after first upload)
4. Download `google-services.json` and place it at `android/app/google-services.json` (git-ignored).

## 4. Build & Sign the Release Bundle (`.aab`)
Whenever web code changes:

```bash
npm run build
npm run cap:sync
```

Then build the signed `.aab` in Android Studio (**Build → Generate Signed Bundle / APK → Android App Bundle**) or via command line:

```bash
cd android
./gradlew bundleRelease
```

Output file: `android/app/build/outputs/bundle/release/app-release.aab`.

Before every update upload to Play Console, increment `versionCode` (e.g. `1` → `2`) and update `versionName` in `android/app/build.gradle`.

## 5. Google Play Console Declarations
- **App Access / Content Rating**: Complete the IARC questionnaire (social/chat app with user-generated content and media sharing).
- **Data Safety**: Disclose collected data accurately:
  - Account info (name, email, profile photo via Google Sign-In)
  - User content (posts, reels, comments, chat messages, uploaded photos/videos, voice notes)
  - Audio & camera permissions (used only when recording media or joining voice/video calls)
  - Device push notification token (FCM / Web Push for calls and messages)
  - All data encrypted in transit (HTTPS/WSS). Provide your account deletion option URL/steps.
- **Permissions Justification**:
  - `USE_FULL_SCREEN_INTENT`: Incoming voice and video call alerts (required core feature declaration on Android 14+).
  - `CAMERA` & `RECORD_AUDIO`: Voice/video calls, voice notes, and photo/video capture.
  - `POST_NOTIFICATIONS`: Incoming call alerts and chat notifications.
- **Privacy Policy**: Host a public HTTPS Privacy Policy page matching your Data Safety disclosures and link it in Play Console.
- **Testing Track**: Upload to **Internal testing** first, verify Google Sign-In, photo/video upload, push notifications, and incoming calls on a physical Android device before promoting to Closed/Production testing.
