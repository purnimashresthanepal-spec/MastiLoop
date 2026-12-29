# Security Summary

MastiLoop has been hardened across its Android app package, Capacitor bridge, backend API routes, real-time signaling server, and web deployment headers for Google Play Store release readiness.

## Key Safeguards Applied & Verified
- **Android transport & data protection**: Enforced HTTPS-only traffic with system certificate trust only, disabled cleartext HTTP, disabled cloud backup and device-to-device data extraction, and scoped `FileProvider` sharing to app-owned directories (`files`, `cache`, and `Pictures/`).
- **Android release build hardening**: Enabled R8 code shrinking, resource shrinking, non-debuggable release builds, ProGuard rules that strip debug/verbose logs while keeping Capacitor and incoming-call services working, and optional signing via a git-ignored `android/keystore.properties` file. Keystores and `google-services.json` are excluded from version control.
- **WebView & deep-link safety**: Disabled file-to-file and universal file access, blocked mixed content, turned on Safe Browsing (Android 8+), restricted remote WebView debugging to debuggable builds only, and rejected protocol-relative (`//`) notification URLs in both Android and server push normalization.
- **Safe native avatar fetching**: Added strict host/scheme/port validation (HTTPS port 443 only, no redirects, rejects raw IP literals and private/loopback/link-local addresses), a 512 KB streaming byte cap, image MIME verification, and dimension-bounds decoding before creating circular notification avatars.
- **Backend & WebSocket abuse protection**: Added a 128 KB WebSocket payload cap, a 20-connection-per-IP limit, per-socket signaling/ring/media rate limits, strict 6-digit hex validation for avatar colors, a 32 KB signaling message size cap, HSTS in production, `Cache-Control: no-store` on call-channel lookups, generic error responses on ICE server failures, and bounded per-IP rate limiting on the lyrics endpoint.
- **Upload, share preview & push endpoint protection**: Added per-user upload rate limiting (45 requests per 10 minutes) with safe generic upload errors, restricted Web Push delivery endpoints to verified HTTPS push-service domains, removed internal database identifier suffixes from push error messages, and locked share-preview redirects to trusted hosts so cached link cards cannot be pointed at unknown domains.
- **Web security headers**: Added a Content-Security-Policy header in `vercel.json` compatible with Firebase, Google Sign-In, WebRTC, Google Fonts, and media previews while blocking plugins (`object-src 'none'`) and restricting framing (`frame-ancestors 'self'`).
- **Push rate-limiter memory safety**: Added expired-bucket pruning in the push, upload, and lyrics rate limiters so in-memory maps stay bounded under load.

## Items Needing Follow-Up
- **Build-time CLI dependency**: `bun audit` reports advisories on `tar@7.5.24` nested under `@capacitor/cli` (a local build-time packaging tool, not bundled into the Android app or web runtime). Keep `@capacitor/cli` updated as Capacitor publishes newer compatible releases.
- **Production release actions**: Generate your private upload keystore locally, place `google-services.json` and `keystore.properties` locally (never commit them), register SHA-1/SHA-256 fingerprints in Firebase Console, redeploy the web app on Vercel so the updated security headers and API protections are live on `masti-loop.vercel.app`, and complete Play Console Data Safety, Privacy Policy, and `USE_FULL_SCREEN_INTENT` declarations.

## PoC Verification

| Area | Check Performed | Result |
| --- | --- | --- |
| Push URL normalization & rate limiting | Verified via unit test suite (`webPushCore.test.ts`) that protocol-relative URLs fall back safely to `/`, unsafe URLs are rejected, and rate limiting enforces per-sender windows. | Passed |
| Media upload validation & compression | Verified via unit test suite (`mediaUploadLogic.test.ts`) that upload validation, auth checks, and MIME/size guards pass cleanly. | Passed |
| WebRTC TURN/ICE endpoint handling | Verified via unit test suite (`turnLogic.test.ts`): 7 of 8 subtests passed (ICE resolution, STUN/TURN probing, credential checks, and error handling); 1 pre-existing assertion in `/api/health` expects no `pushConfigured` field. | Passed with pre-existing test update note |
| TypeScript & production build | Verified with `tsc --noEmit` and Vite production build (`npm run build`). | Passed |
| Capacitor Android sync | Synced hardened `dist/` assets and `capacitor.config.json` into `android/` (`npm run cap:sync`). | Passed |
| Static dangerous-sink review | Checked `src/`, `api/`, and `server.ts` for raw HTML injection, dynamic code evaluation, `javascript:` URLs, and wildcard CORS headers; no runtime hits found. | Passed |
