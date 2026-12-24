# SMSPRO user app: conversion checklist

Native Android (Expo) version of the customer web app in `Frontend/`. Statuses:

- **Verified**: opened on the Android emulator against the live server and compared with the web page at phone width.
- **Verified (sample data)**: the page needs data the test account can't create without a real order, booking or message; it was checked with sample responses, compared with the web page given the same data.
- **Built, not tested**: written and lint-clean, not run.
- **Blocked**: can't work until the item named is supplied.

## Test account

Live server, phone `5550001234`, OTP `1234` (the server accepts `1234` for any number while `USE_DEFAULT_OTP` is on). Name "App Test". Its data: one personal QR "App" (QRS-000019, under review). Never put these in app code.

## Inputs

| Input | Source | Status |
|---|---|---|
| API base URL | `mobile-user/.env` `EXPO_PUBLIC_API_BASE_URL` (web: `Frontend/.env` `VITE_API_BASE_URL`) | Verified |
| Socket URL | `mobile-user/.env` `EXPO_PUBLIC_SOCKET_URL` | Verified |
| Google Maps key | `mobile-user/.env` `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` (same key as `Backend/.env`; unrestricted, should become an Android-only key) | Verified (Taxi, Porter, Construction maps on the emulator, debug build) |
| Firebase for push | `mobile-user/google-services.json` (project `smspro-90d55`, same as the backend; git-ignored; on EAS via the `GOOGLE_SERVICES_JSON` file variable) | Verified: app registers its FCM token. Sending is Blocked on the server: its Firebase service account fails to parse ("Expected property name or '}' in JSON") |
| Razorpay key | sent by the server with each order | Built, not tested (no real payment made) |
| App name, logo, icon, splash | web logo `Frontend/public` → `assets/` | Verified |
| Package / scheme | `app.config.js`: `com.smspro.user`, `smspro://` | Verified |
| Fonts | web Tailwind config: Inter, Manrope, Outfit | Verified |

## Foundation

| Item | Where | Status |
|---|---|---|
| One API client, 30 s timeout, GET-only retry, `ApiError` | `src/api/client.js` | Verified |
| Uploads (multipart, 5 min timeout) | `src/api/upload.js` | Built, not tested (no real upload made) |
| Login by phone + OTP, tokens in SecureStore | `src/context/AuthContext.js`, `src/storage` | Verified |
| Token refresh on 401 (one at a time), logout on failed refresh | `src/api/client.js` | Built, not tested |
| Route guard → `/login?from=` and back | `src/navigation/Protected.js` | Verified |
| Android back: sheets close first, never logs out | `src/hooks/useBackOverride.js`, BottomSheet | Verified |
| Keyboard never covers inputs | `Screen`, sheets, `SecPage` footer | Verified |
| Error boundary | `src/app/_layout.js` | Built, not tested |
| No-network message + retry on every list | `components/kit` `useLoad` / ErrorState | Verified |
| Permissions asked at first use (location, camera, photos) | per feature | Verified |
| Sockets (orders, rides, security links) | `src/lib/socket.js`, `src/lib/hsSocket.js` | Built, not tested (no live event received) |
| Push notifications | `src/api/push.js` | Token saved: Verified. Delivery Blocked (live server's Firebase service account is invalid JSON) |
| No tokens, OTPs or personal data in logs | `console.` only behind `__DEV__` | Verified (code search) |
| Release APK, EAS-managed keystore | `eas.json` production `buildType: apk` | see "Build" |

## New in the app (not on web)

| Feature | Where | Status |
|---|---|---|
| SOS: hold Volume Up + Volume Down for 3 s (app closed / screen locked too), 5 s countdown with Cancel, alert to every active family link both ways, live location until "I'm safe" | native `modules/sos-guard` (Android foreground service + media-session volume listener), `src/screens/security/SosScreens.js` (`/security/sos`, `/security/sos/[id]`), backend `security/services/sos.service.js` | Blocked: the module's Android (Kotlin) source isn't in git, only its JS wrapper, so builds from this repo have no volume-button SOS (the in-app screens still load). Needs a real device. Family alert when their app is closed needs FCM (`google-services.json`) or the SOS SMS / WhatsApp templates |

## Routes

Guard: **login** = signed-in users only (sends to login and back); **public** = open without login, actions ask for login when needed.

| Route | Guard | Status |
|---|---|---|
| `/` | public | Verified |
| `/address-selector` | public | Verified |
| `/amc` | login | Verified |
| `/amc/book/[packageId]` | login | Verified |
| `/amc/c/[categorySlug]` | login | Verified |
| `/amc/c/[categorySlug]/[serviceSlug]` | login | Verified |
| `/amc/m/[id]` | login | Verified |
| `/amc/m/[id]/buy` | login | Verified |
| `/amc/m/[id]/s/[serviceId]` | login | Verified |
| `/amc/my-plans` | login | Verified |
| `/amc/my-plans/[id]` | login | Verified (sample data) |
| `/amc/notifications` | login | Verified |
| `/amc/plan/[id]/book` | login | Verified |
| `/amc/profile` | login | Verified |
| `/amc/projects` | login | Verified |
| `/amc/projects/[id]` | login | Verified (sample data) |
| `/amc/quotes` | login | Verified |
| `/amc/quotes/[id]` | login | Verified (sample data) |
| `/amc/visits` | login | Verified |
| `/amc/visits/[id]` | login | Verified (sample data) |
| `/construction` | login | Verified |
| `/construction/budget-friendly` | login | Verified |
| `/construction/budget-friendly/book/[serviceId]` | login | Verified (estimate checked, not sent) |
| `/construction/end-to-end` | login | Verified |
| `/construction/end-to-end/select-package` | login | Verified |
| `/construction/end-to-end/select-package/[packageId]` | login | Verified |
| `/construction/material-requests` | login | Verified |
| `/construction/material-requests/[id]` | login | Verified (sample data) |
| `/construction/materials` | login | Verified |
| `/construction/materials/checkout` | login | Verified (filled in, not sent) |
| `/construction/notifications` | login | Verified |
| `/construction/profile` | login | Verified |
| `/construction/projects` | login | Verified |
| `/construction/projects/[id]` | login | Verified (sample data) |
| `/construction/quotations` | login | Verified |
| `/construction/quotations/visit/[id]` | login | Verified (sample data) |
| `/construction/site-visits` | login | Verified |
| `/construction/site-visits/[id]` | login | Verified (sample data) |
| `/food` | public | Verified |
| `/food/bookings` | public | Verified |
| `/food/cart` | public | Verified |
| `/food/categories` | public | Verified |
| `/food/category/[category]` | public | Verified |
| `/food/collections` | public | Verified |
| `/food/collections/[id]` | public | Verified |
| `/food/complaints/submit/[orderId]` | login | Verified (sample data) |
| `/food/dining` | public | Verified |
| `/food/dining/[category]` | public | Verified |
| `/food/dining/[diningType]/[slug]` | public | Verified |
| `/food/dining/book-confirmation` | public | Verified (sample data) |
| `/food/dining/book-success` | public | Verified (sample data) |
| `/food/dining/book/[slug]` | public | Verified |
| `/food/gourmet` | public | Verified |
| `/food/help` | public | Verified |
| `/food/offers` | public | Verified |
| `/food/orders` | login | Verified |
| `/food/orders/[orderId]` | public | Verified (sample data) |
| `/food/orders/[orderId]/details` | public | Verified (sample data) |
| `/food/orders/[orderId]/invoice` | public | Verified (sample data) |
| `/food/profile` | public | Verified |
| `/food/restaurants` | public | Verified |
| `/food/restaurants/[slug]` | public | Verified |
| `/food/search` | public | Verified |
| `/food/under-250` | public | Verified |
| `/login` | guest | Verified |
| `/notifications` | login | Verified |
| `/porter` | public | Verified |
| `/porter/book` | public | Verified |
| `/porter/cancel` | login | Verified (sample data) |
| `/porter/drop` | public | Verified |
| `/porter/emergency-contacts` | login | Verified |
| `/porter/fare-estimate` | login | Verified |
| `/porter/finding-partner` | login | Verified (sample data) |
| `/porter/invoice/[id]` | login | Verified (sample data) |
| `/porter/partner-assigned` | login | Verified (sample data) |
| `/porter/payment` | login | Verified (sample data) |
| `/porter/pickup` | public | Verified |
| `/porter/profile` | public | Verified |
| `/porter/promo` | public | Verified |
| `/porter/shipment/[id]` | login | Verified (sample data) |
| `/porter/shipments` | login | Verified |
| `/porter/sos` | login | Verified |
| `/porter/tracking` | login | Verified (sample data) |
| `/porter/vehicle` | login | Verified |
| `/profile` | login | Verified |
| `/profile/about` | login | Verified |
| `/profile/cancellation` | public | Verified |
| `/profile/coupons` | login | Verified |
| `/profile/dining-bookings` | public | Verified |
| `/profile/edit` | login | Verified |
| `/profile/favorites` | login | Verified |
| `/profile/privacy` | public | Verified |
| `/profile/refer-earn` | login | Verified |
| `/profile/refund` | public | Verified |
| `/profile/report-safety-emergency` | login | Verified |
| `/profile/shipping` | public | Verified |
| `/profile/support` | login | Verified |
| `/profile/terms` | public | Verified |
| `/quick` | public | Verified |
| `/quick/about` | public | Verified |
| `/quick/addresses` | public | Verified |
| `/quick/cart` | public | Verified |
| `/quick/categories` | public | Verified |
| `/quick/categories/[id]` | public | Verified |
| `/quick/checkout` | login | Verified |
| `/quick/orders` | login | Verified |
| `/quick/orders/[id]` | login | Verified (sample data) |
| `/quick/orders/[id]/return` | login | Verified (sample data) |
| `/quick/privacy` | public | Verified |
| `/quick/product/[id]` | public | Verified |
| `/quick/profile` | public | Verified |
| `/quick/search` | public | Verified |
| `/quick/sellers` | public | Verified |
| `/quick/store/[id]` | public | Verified |
| `/quick/terms` | public | Verified |
| `/quick/transactions` | login | Verified |
| `/quick/wallet` | login | Verified |
| `/quick/wishlist` | login | Verified |
| `/security` | login | Verified |
| `/security/alerts` | login | Verified |
| `/security/driver` | login | Verified |
| `/security/driver/pass/[linkId]` | login | Verified (sample data) |
| `/security/drivers` | login | Verified |
| `/security/drivers/[linkId]` | login | Verified (sample data) |
| `/security/family` | login | Verified |
| `/security/family/[linkId]` | login | Verified (sample data) |
| `/security/office` | login | Verified |
| `/security/office/[linkId]` | login | Verified (sample data) |
| `/security/profile` | login | Verified |
| `/security/school` | login | Verified |
| `/security/school/[linkId]` | login | Verified (sample data) |
| `/security/tags` | login | Verified |
| `/security/tags/[id]` | login | Verified |
| `/security/tags/new` | login | Verified |
| `/services` | public | Verified |
| `/services/booking/[id]` | login | Verified (sample data) |
| `/services/bookings` | login | Verified |
| `/services/brand/[slug]` | public | Verified |
| `/services/cancellation-policy` | public | Verified |
| `/services/cart` | login | Verified |
| `/services/categories` | public | Verified |
| `/services/category/[slug]` | public | Verified |
| `/services/help-support` | public | Verified |
| `/services/manage-addresses` | login | Verified |
| `/services/my-rating` | login | Verified |
| `/services/notifications` | login | Verified |
| `/services/profile` | public | Verified |
| `/services/reschedule/[id]` | login | Verified (sample data) |
| `/services/rewards` | login | Verified |
| `/services/service/[id]` | public | Verified |
| `/services/settings` | login | Verified |
| `/services/track/[id]` | login | Verified (sample data) |
| `/support` | public | Verified |
| `/taxi` | public | Verified |
| `/taxi/profile` | public | Verified |
| `/taxi/rides` | login | Verified |
| `/taxi/support` | public | Verified |
| `/taxi/support/call` | public | Verified |
| `/taxi/support/contact` | public | Verified |
| `/taxi/support/email` | public | Verified |
| `/taxi/support/faqs` | public | Verified |
| `/taxi/support/help-center` | public | Verified |
| `/taxi/support/sos` | public | Verified |
| `/taxi/support/topics/[slug]` | public | Verified |
| `/wallet` | login | Verified |

## Flows that write data

Not run on the live server: they would place real orders, take money or notify real people. All are Built, not tested.

- Food: place order, pay (Razorpay / wallet / cash), cancel, complaint, rate; dining table booking.
- Groceries: checkout, pay, return request, wishlist add/remove.
- Taxi: book a ride, cancel, SOS.
- Porter: book, pay, cancel, rate.
- Home Services: book, pay, reschedule, cancel, rate. Add to cart and remove were run on the test account: Verified (cart left empty).
- Construction: site visit, budget-friendly booking, material order, quotation accept.
- AMC: buy plan, book visit, accept quote.
- QR Security: link a tag, edit, lost mode, pause, sticker download, replace, remove; family / driver requests; driver duty tracking; alert photo upload; camera QR scan (emulator camera is black; typed codes Verified).
- Wallet top-up.
- Profile edit with photo upload.

## Web-only libraries and their replacements

| Web | Native |
|---|---|
| react-router | Expo Router |
| Leaflet / OpenStreetMap (Security) | `components/security/TileMap.js` (OSM tiles via expo-image) |
| Google Maps JS (Taxi, Porter, address) | react-native-maps (needs the Maps key) |
| jsQR camera reader | expo-camera barcode scanner |
| Wake Lock API | expo-keep-awake |
| canvas-confetti | `components/ui/Confetti` |
| sonner toasts | `components/ui/Toast` |
| Razorpay checkout.js | react-native-razorpay (`src/lib/razorpay.js`) |
| window.print / blob download | expo-print, expo-file-system + expo-sharing |
| localStorage | AsyncStorage (`src/storage`); tokens in SecureStore |
| Redux / Context (web) | React Context (Auth, Cart, Location, Theme) |

## Left out on purpose

- Pages the mobile web can't reach (no link at phone width): full lists of services, food, security, dining and grocery listing pages.
- QR Security: the public scan page `/s/:code` (opened in the browser from "See what people see") and the old one-time driver invites (the web no longer creates them).
- Taxi profile extras and Porter pages with no data behind them (fake promo codes are not shown).

## Differences from the web

- Food: brand "Tastizo" shown as the company name; invoices show ₹ instead of "$".
- Taxi SOS dials 112/108 and shares the location (the web button does nothing).
- Porter cancel calls the server (the web only changes the page).
- Construction: a block the web shows twice is shown once.
- AMC: broken images show the service icon.
- QR Security: driver locations are sent in batches over HTTP and kept on the phone when offline.
- The floating service switcher can be dragged anywhere; it snaps to the nearer side and remembers the spot (`shell:switcher-offset`). On the web it stays bottom-right.
- Every service's bottom bar starts with a "Services" tab back to the hub (the web service layouts don't have one).

## Web changes ported after the first release

- `9692a04` (QR scan paths): QR codes now accept `.../scan/CODE` (new stickers), `.../s/CODE` (older ones) and links with an extra segment such as `/:5173/s/CODE`, as the web's QrScanner does (`codeFromQrText` in `src/api/security.js`). Verified (parser checked against all of these).
- `f3989dd` (admin batch and tag deletion), `6332750` (account deletion and deactivation on the server): admin panel and backend only; nothing to change in the app.

## Device test list

| Check | Status |
|---|---|
| Login with OTP, then back to the page that asked for it | Verified (emulator) |
| Logout (confirm dialog; Back closes it) | Verified (emulator) |
| Session expiry (refresh token rejected → login) | Built, not tested |
| No network: pages show "No internet connection" and Retry | Verified (emulator) |
| Opening the app with no network | Verified (local release APK: offline screen, recovers when the network returns) |
| Uploads (profile photo, alert photo) | Built, not tested |
| Downloads (invoice PDF, QR sticker) | Built, not tested |
| Back button: closes sheets first, never logs out | Verified (emulator) |
| APK install | Verified (debug and local release APK, emulator; install over the old build) |
| Icon and splash | Verified (emulator) |
| Reopen: still logged in | Verified (emulator, app force-stopped and reinstalled) |
| Background / foreground: same page on return | Verified (emulator) |
| Location sharing while in background | Built, not tested |
| Real device (not emulator) | Not done |

## Checks

| Check | Result |
|---|---|
| `npx eslint src` | 0 errors |
| `npx expo-doctor` | 20/20 checks passed (after `npx expo install --fix`) |
| `npx expo export --platform android` | Passed (12 MB Hermes bundle, 92 assets) |
| API GET checks with the test login | 82 endpoints the app reads: all 200 (two need a `categoryId`, as the app sends) |
| Local debug build (`./gradlew :app:assembleDebug`) | Passed |
| Local release build (`./gradlew :app:assembleRelease`, x86_64) | Passed; 9 modules opened, no crash, no tokens/OTPs in logcat |
| Nav bar clearance (6 module pages scrolled to the end) | Verified |
| Unused dependencies / permissions | None to remove (mic = voice search, camera = QR, location = tracking) |
