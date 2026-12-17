# SMSPRO user app: conversion checklist

Converts the SMSPRO customer web app (web route `/`) to an Expo Android app, following the CityFood `mobile-user` pattern.

Each row ends with one status:
- **Verified**: run and seen working on a device or emulator.
- **Built, not tested**: the code is written but hasn't been run yet.
- **Blocked**: can't be finished yet; the row says what is needed.

## Inputs

| Item | Value |
|---|---|
| Android package | `com.smspro.user` |
| API base URL | `https://smsproventure.tech/api/v1` (`/health` returns UP) |
| Socket URL | `https://smsproventure.tech` |
| OTP | Backend OTP, 4 digits (`Backend/src/core/otp/otp.service.js`). Override with `EXPO_PUBLIC_OTP_LENGTH`. |
| Firebase / FCM | **Blocked**: needs `google-services.json` for `com.smspro.user` |
| Icons / splash | **Blocked**: placeholders copied from CityFood; need SMSPRO art |

## Foundation

| Item | Status |
|---|---|
| API client: role tokens, 401 refresh (`src/api/client.js`) | Built, not tested |
| SecureStore / AsyncStorage (`src/storage`) | Built, not tested |
| AuthContext (`src/context/AuthContext.js`) | Built, not tested |
| Socket client (`src/lib/socket.js`) | Built, not tested |

## Screens

| Web route | App route | Status |
|---|---|---|
| `/` (ModuleSelectionScreen) | `src/app/index.js` | Built, not tested |
| `/user/auth/login` (phone → OTP → name) | `src/app/login.js` | Built, not tested |
| `/profile` | `src/app/profile/index.js` (basic: name, phone, logout) | Built, not tested |
| `/food/user/*` | `src/app/food/*` | Built, not tested |
| `/porter/*` | `src/app/porter/*` | Built, not tested |
| `/construction/*` | `src/app/construction/*` | Built, not tested |
| `/amc/*` | `src/app/amc/*` | Built, not tested |
| `/security/*` | `src/app/security/*` | Built, not tested |
| Food cart (home header cart icon) | `src/app/food/cart.js` | Built, not tested |
| Profile sub-pages | `src/app/profile/*` | Built, not tested |
| Address picker, notifications, wallet, support | `src/app/*.js` | Built, not tested |
| `/services/*` (Home Services) stage 1 | `src/app/services/*`: home, category, cart + checkout, bookings, booking detail (bids, pay, cancel) | Built, not tested |
| Home Services stage 2 | service detail (variants), reschedule, rating, live tracking (`/home-service` socket + polling), checkout promo code / loyalty points / wallet / instant + small-cart charges / penalty, brand page, my ratings, refer & earn | Built, not tested (lint clean) |
| Home Services: web pages not routed on web | painting consultation, premium / interior pages, plans, shop / scrap, support tickets exist in `Frontend/src/modules/homeService/modules/user/pages` but no live web route reaches them, so they are not ported | Skipped (dead code on web) |
| `/quick/*` (Groceries) | `src/app/quick/*`: home, categories, category, search, product (variants, wishlist heart), wishlist, cart with coupon code, checkout (online / wallet / COD), orders, order detail (OTP, cancel, rating), returns (wallet / UPI / bank refund). Web has no time-slot picker (always "now") and its LiveTrackingMap is not used by any page | Built, not tested (lint clean) |
| `/taxi/*` | `src/app/taxi/*`: book (pickup / drop search, fare per vehicle, promo code, cash), live ride view (status poll, driver, PIN, map, cancel, pay online / wallet, SOS + support shortcuts), my rides. Not ported: in-ride chat, surge preview, route line | Built, not tested (lint clean) |

## New in the app (not on web)

| Feature | Where | Status |
|---|---|---|
| SOS: hold Volume Up + Volume Down for 3 s (app closed / screen locked too), 5 s countdown with Cancel, alert to every active family link both ways, live location until "I'm safe" | native `modules/sos-guard` (Android foreground service + media-session volume listener), `src/screens/security/SosScreens.js` (`/security/sos`, `/security/sos/[id]`), backend `security/services/sos.service.js` | Built, not tested. Needs a real device; Expo Go has no volume-button SOS. Family alert when their app is closed needs FCM (`google-services.json`) or the SOS SMS / WhatsApp templates |

## Lint

`npx eslint src`: 0 errors (warnings remain, mostly the existing latest-ref pattern).

## Not built yet

- Firebase phone OTP. When the server runs with `FIREBASE_OTP_ENABLED=true`, verify needs a Firebase ID token (`firebaseToken`) and a 6-digit code, so `@react-native-firebase/auth` would be required.
- FCM token on login (`fcmToken`, `platform: "mobile"`).
