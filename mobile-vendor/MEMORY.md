# SMSPRO Partner app: project memory

Read this first. Status of every screen and check: `CONVERSION_CHECKLIST.md`.

## 1. What this app is
Native Android app (Expo, JavaScript) for the web's partner side: the `/partners` picker and its four panels, Restaurant (`/food/restaurant`), Seller (`/seller`), Service Provider (`/service-provider`) and Contractor (`/contractor`). The web at phone width (360–412 px) is the spec: conversion, not redesign. Customer, admin and delivery screens are not part of it.

## 2. Inputs and where they came from
- Target: the web's partner picker `Frontend/src/modules/common/pages/VendorAppsScreen.jsx`.
- API `https://smsproventure.tech/api/v1`, socket `https://smsproventure.tech`: `mobile-user/eas.json` (same backend).
- Package `com.smspro.partner`: `google-services.json` (Firebase project smspro-90d55).
- Maps key: `.env` (not in git). Razorpay key: sent by the server with each order.
- Expo account: `amankuril`.

## 3. Stack
Expo SDK 58, React Native 0.88, React 19.3, Expo Router, JavaScript only, Android only. Native maps (`react-native-maps`), Razorpay SDK, FCM through `expo-notifications`, SecureStore for tokens, AsyncStorage for the rest.

## 4. Structure and conventions
- `src/app/`: routes. They use the web's own addresses, so links and push `link`s work unchanged. Each file is `screen(Page, { guard })`.
- `src/shell/`: what every screen gets. `screen.js` (safe areas, keyboard, scrolling, fixed-bar layer; a page is mounted only while on screen, like the web), `Start.js` (opens the signed-in panel), `NetworkGate.js`, splash, error screen.
- `src/modules`, `src/core`, `src/shared`, `src/services`: the web's screens and logic, same folders and names as `Frontend/src`.
- `src/dom/`: native elements with the web's vocabulary (`Div`, `Button`, `Input`, ...). They render React Native views; there is no WebView. `tw.js` turns class names into styles using the one theme file `src/theme/theme.js`. Rules:
  - Clashing classes resolve in Tailwind's own order, not last-one-wins. `!` wins over everything.
  - A web-only check needs its native form: not `blob:` but `isLocalUrl()`; not `URL.createObjectURL` but `objectUrl()`; `confirm` is `await confirmAsync()`.
  - Never render a plain tag name (`"button"`); use `byTag("button")`.
  - Links and `<a>` flow inside text. A painted `fixed` bar blocks touches behind it; an unpainted one lets them through.
  - Any element with touch handling inside a sheet must claim the touch on touch-down, or the sheet takes it.
  - The photo crop uses the photo's real size (`photoSize`), not the size `expo-image` reports.
  - The port script drops `data-[state=...]` classes; put them back by hand.
  - After editing `src/dom/` or the theme, restart the app before judging; hot reload leaves old state.
- Themes: `base`; `partner` (restaurant panel); `seller` (seller panel: orange, larger small text, 44px buttons); `partner-auth` and `seller-auth` (their pages outside the panel); `provider` (15px root, Outfit headings fixed at weight 600); `contractor`. `ThemeScope` sets the theme in `src/shell/RoleStack.js` and each panel file. Panel page colours: restaurant `#F5F5F5`, seller `#E2E8F0`.
- `scripts/port/port.mjs` ports a web file: `node scripts/port/port.mjs modules/Food/pages/restaurant/Feedback.jsx`. Files starting with `// @native` are finished by hand and are never overwritten (unless `--force`). `icons.mjs` regenerates the icon files; `prune.mjs` and `unused-api.mjs` (`--write`) remove unused API code.
- Import alias `@/` = `src/`.

## 5. Auth
Each role signs in by phone code and keeps its own tokens, so one phone can hold several logins.

| Role | Login | Access token key | Refresh |
|---|---|---|---|
| Restaurant | `/food/auth/restaurant/*-otp` | `restaurant_accessToken` | `/food/auth/refresh-token` |
| Seller | `/seller/auth/*-otp` | `auth_seller` | `/auth/refresh-token` |
| Contractor | `/construction/contractor/auth/*-otp` | `auth_contractor` | `/auth/refresh-token` |
| Provider | `/home-service/vendors/auth/*` | `vendorAccessToken` | `/home-service/vendors/auth/refresh-token` |

`src/dom/storage.js` is a synchronous store loaded before the first screen; keys with "token" or starting `auth_` go to SecureStore. Logout always lands on `/partners`. The app saves the seller refresh token at sign-in (the web does not). `src/shell/Start.js` opens the panel used last.

## 6. API layer
Three axios clients, as on the web: `services/api/axios.js` (restaurant), `core/api/axios.js` (seller, contractor), `modules/homeService/services/api.js` (provider). All have timeouts and refresh once on 401; writes are not retried.

## 7. Web to native decisions
- Screens are ported by script so text, validation and states stay the web's.
- Browser globals (`window`, `document`, `navigator`, `Audio`) are small native modules in `src/dom/browser.js`.
- Google's old Places/Directions are off for this key, so `src/dom/google.js` uses Places API (New), Routes API and the backend's `/location/*`.
- Phone codes come from the backend; the web's Firebase SMS path needs a browser reCAPTCHA and is switched off there too.
- Provider language switch: text is translated as it is drawn (`src/dom/translate.js`, `/public/translate`).
- Provider live location: socket event plus a REST write to the Realtime Database (`trackings/<bookingId>`), same data as the web.
- Pages load when shown and unload when left, like the web; scroll position is kept. No screen animation.
- Push: one channel `default`. `onDeviceToken` ignores the event caused by reading the token, otherwise it saves the token forever.
- Booking ring: the web points to `/booking-alert.mp3`, which does not exist; the app uses the restaurant alert sound.

## 8. Backend changes
None.

## 9. Commands
- `npm ci`, `npx expo start`, `npx expo run:android`, `npx eslint src`, `npx expo-doctor`
- Bundle check: `npx expo export --platform android`
- Release APK: `npx eas-cli build --platform android --profile production --non-interactive`

### Test rig (outside the repo, this computer only)
`~/.cache/smspro-test`: copy of the backend (`be/`, port 5050, pictures on 5051), local MongoDB (27777), web screenshots (`web/`), shell helpers.
- Start: `bash ~/.cache/smspro-test/up.sh`, then the emulator `w2c_pixel6`, then `. ~/.cache/smspro-test/env.sh` and `metro`.
- Helpers in `env.sh`: `app`, `go <path>`, `walk <paths>`, `grid`, `tap`, `fill`, `texts`, `shot`, `errs`, `clearotp`. Path lists: `paths.sh`.
- Fresh orders: `node newfood.mjs <n>` (restaurant), `node neworder.mjs <n>` (seller), in `be/`. They expire after 4 minutes.
- Provider booking alert: `node newbook2.mjs` in `be/` copies HS-T4002 into a new "searching" booking with a pending request for the test provider; restart the app (`app`) so the socket replays it. Visit and payment codes: `visitOtp` and `paymentOtp` on the booking. The local test provider has `training.status: completed` and `isSubscriptionActive: true`, or it cannot go online.
- Emulator GPS: `adb emu geo fix 75.8930 22.7530` (near the test job in Indore). Camera: `KEYCODE_CAMERA`, then the Done button.
- `texts` reads the window behind a popup on some screens; trust a screenshot.
- The settlement screenshot uploads straight to Cloudinary, which `stub.cjs` cannot catch: it fails with 401 locally.
- The computer has 7 GB of memory: never run web screenshots and the emulator together.
- `tap` cannot read the screen while a countdown moves; tap by position.
- Test phones are in the checklist, section 13.

## 10. Known issues
- `src/app/_layout.js` has a line marked TEMP; remove it before release. Console logs are not stripped from release builds yet.
- Live push delivery is blocked by the server's Firebase setting.
- Provider language switch is blocked: the backend never mounts `/public/translate` (404 on live too).
- Not yet done: EAS project id, EAS variables (maps key, `GOOGLE_SERVICES_JSON`), production APK.
- Website bugs and the rest: checklist, section 12.

## 11. Assumptions
- "Partner" is the `/partners` picker and its four panels.
- The earlier draft screens in this folder were replaced; they are in git history.
- Bottom tabs replace each other. Back on a panel's home leaves the app and never signs out.
- Code shrinking stays off in release builds: it breaks Firebase and Razorpay.
- Full list: checklist, section 11.
