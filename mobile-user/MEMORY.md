# mobile-user: project memory

Read this first when you work on the SMSPRO user app. Keep it current. No passwords, tokens or keys here: say which file holds a credential, never its value.

## 1. What the app is

The SMSPRO customer app for Android: a native Expo conversion of the customer web app (`Frontend/`, routes `/` and the module routes under it). It looks the same as the web app at phone width (360–412 px). It doesn't wrap the web app; the only web view is Razorpay's own checkout.

Modules: hub (`/`), login, profile, Food (delivery, dining, invoices), Groceries (`/quick`), Taxi, Porter, Home Services (`/services`), Construction, AMC, QR Security.

## 2. Discovered inputs

| Input | Value / source |
|---|---|
| Android package | `com.smspro.user` (`app.config.js`) |
| API base | `EXPO_PUBLIC_API_BASE_URL` in `mobile-user/.env` (live: `https://smsproventure.tech/api/v1`) |
| Socket | `EXPO_PUBLIC_SOCKET_URL` in `.env` (live: `https://smsproventure.tech`) |
| Google Maps key | `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` in `mobile-user/.env` (copied from `Backend/.env`; unrestricted, replace with an Android-only key). QR Security uses OpenStreetMap tiles and needs no key. |
| Firebase / push | `mobile-user/google-services.json` (git-ignored; from Firebase project `smspro-90d55`). EAS builds need it as the `GOOGLE_SERVICES_JSON` file variable. |
| Razorpay | public key comes from the server per order; no secret in the app |
| Test login | see `CONVERSION_CHECKLIST.md` → "Test account" |
| Icons / splash | `assets/icon.png`, `assets/android-icon-*.png`, `assets/splash-native.png` (from the web logo) |

## 3. Stack

Expo SDK 58 (React Native 0.88, React 19.3, New Architecture, Hermes), JavaScript only, Expo Router. axios, socket.io-client, lucide-react-native, expo-image, expo-linear-gradient, reanimated 4 + gesture-handler, react-native-svg, react-native-maps, react-native-razorpay, expo-notifications, expo-location, expo-camera (QR scanning), expo-keep-awake, expo-image-picker, expo-document-picker, expo-file-system, expo-print, expo-sharing, expo-clipboard, expo-video, @react-native-community/datetimepicker.

RN 0.88 has no `StyleSheet.absoluteFillObject`: use `StyleSheet.absoluteFill`.

## 4. Folder structure and conventions

- `src/app/` routes (Expo Router), one file per web route; route files only re-export screens.
- `src/screens/<module>/` screens; `src/components/<module>/` module parts; `src/components/ui` app-wide primitives (Text, Screen, BottomSheet, Dialog, toast, AppImage…); `src/components/kit` (useLoad, useAction, errorMessage, Page…).
- `src/api/` one file per backend area, all through `src/api/client.js`.
- Fonts: body Inter, headings Manrope (`<Text heading>`), Home Services headings Outfit (`FontScope family="outfit"`).
- Each module copies its web page's numbers (sizes, radii, colours); custom Tailwind radii on web: xl 14, 2xl 24, 3xl 32.
- Lint rules come from the React compiler: don't change values a hook returns, don't read or write refs during render (`useLatest` for callbacks).
- Pages stay mounted in the stack: reload on focus with `useFocusReload`.
- Android back: `useBackOverride` (latest-mounted wins); sheets are Modals and close first.

## 5. Auth

Phone + OTP (`/food/auth/user/request-otp`, `verify-otp`), `src/context/AuthContext.js`. Access and refresh tokens in SecureStore (`src/storage`), everything else in AsyncStorage. One refresh at a time on 401; a failed refresh logs out. `Protected` wraps module layouts and sends to `/login?from=…`.

## 6. API layer

`src/api/client.js`: axios instance with a 30 s timeout (uploads 5 min), `ApiError` with `.status`, `.data`, `.message`, `.isNetworkError` (use `err.data?.code`, never `err.response`). GETs retry on network errors; POST/PUT/PATCH/DELETE never retry. Uploads: `postMultipart("/uploads/image", …)` from `src/api/upload.js`. Responses are `{success,message,data}`; groceries use `{success,result,results}`.

Sockets: `src/lib/socket.js` (one shared connection; `subscribeToUserEvents`, `subscribeToOrder`, `subscribeToSecurityLink`), `src/lib/hsSocket.js` for Home Services.

## 7. Web → native decisions

- Leaflet map (QR Security) → `components/security/TileMap.js`: OpenStreetMap tiles with pan, pinch and double-tap zoom.
- Browser QR reader (jsQR) → expo-camera `CameraView` barcode scanning.
- Screen wake lock → expo-keep-awake. Driver location is sent over REST in batches (web: socket); points that fail are kept in AsyncStorage (`security:duty-buffer`) and flushed every 30 s and on reconnect; cleared at End duty and logout.
- PDF downloads (stickers, invoices) → downloaded to the cache, then the share sheet.
- canvas-confetti → `components/ui/Confetti`; sonner → `components/ui/Toast`.
- Pages the mobile web can't reach (listed in the checklist) are not ported.
- Screen changes have no animation (`animation: "none"` on every Stack), as on the web, and hidden screens are frozen (`freezeOnBlur: true`) so stacked pages don't re-render in the background. The branded launch splash stays 0.8 s (`BrandSplash` MIN_MS).
- Changes that differ from the web on purpose are listed in `CONVERSION_CHECKLIST.md` → "Differences from the web".

## 8. Backend changes

None. The backend is read-only for this app.

## 9. Commands

```
npm install
npx expo start                      # Metro for the dev build
npx expo run:android                # dev build on a device or emulator
npx eslint src                      # lint
npx expo-doctor
npx expo export --platform android  # bundle check
eas build --platform android --profile production   # release APK (EAS-managed keystore)
```

Low-memory local build (8 GB PC): from `android/`, `./gradlew :app:assembleDebug -PreactNativeArchitectures=x86_64 --max-workers=2 --no-daemon -Dorg.gradle.jvmargs="-Xmx1536m -XX:MaxMetaspaceSize=512m" -x lint`.

## 10. Known issues

- Push delivery fails on the live server: its Firebase service account doesn't parse as JSON. The app's token registration works.
- The emulator often boots with its network down (`ping` says unreachable, the debug app can't reach Metro at 10.0.2.2): toggle `adb shell svc wifi disable/enable` and `svc data disable/enable`.
- Live admin images saved as `http://localhost:5000/...` don't load (on the web either); the app shows a fallback.
- Zone-based modules (Food, Home Services, AMC) follow the phone's GPS: an emulator left at its default location (California) shows "not in your area". Set it with `adb emu geo fix 75.8577 22.7196` (Indore).
- A clean install hasn't been tested on a wiped device; installs were over an earlier build.
- SOS (`/security/sos`, phone-only, from the team's `main`): the `modules/sos-guard` Android (Kotlin) source isn't in git, so builds from this repo have no volume-button SOS; the JS side does nothing without it.

## 11. Assumptions

- The live server (`smsproventure.tech`) runs the backend of the team's `main` branch; the app follows that version of the web.
- Android only; light theme only, as the web.
- Package name `com.smspro.user`.
