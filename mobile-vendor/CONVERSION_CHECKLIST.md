# SMSPRO partner app: conversion checklist

Converts the web partner apps (picker at web `/all/vendorapps`) to one Expo Android app,
`com.smspro.vendor`. Each role signs in separately; tokens are stored per role.

Each row ends with one status:
- **Verified**: run and seen working on a device or emulator.
- **Built, not tested**: the code is written but hasn't been run yet.
- **To do** / **Blocked**: not built yet; the row says what is needed.

## Foundation

| Item | Status |
|---|---|
| API client: per-role tokens, 401 refresh via `/food/auth/refresh-token` (same router as web `/auth/refresh-token`); the service provider refreshes via `/home-service/vendors/auth/refresh-token` | Built, not tested |
| UI kit `src/components/kit.js` (Page, Card, lists, fields, toast, `useLoad`, `useAction`) | Built, not tested |
| Phone OTP login shared by all roles (`src/components/PhoneOtpLogin.js`) | Built, not tested |
| Razorpay (`react-native-razorpay`), location + point-in-zone helpers | Built, not tested |
| Firebase / FCM | **Blocked**: needs `google-services.json` for `com.smspro.vendor` |
| Icons / splash | **Blocked**: placeholders; need SMSPRO art |

## Roles

| Web route | App route | Status |
|---|---|---|
| Seller `/seller/*` | `src/app/seller/*`: login, onboarding (4 steps, photo uploads, onboarding fee), pending approval, dashboard, orders (accept / cancel with reason / re-notify riders), products (list, add / edit with up to 5 variants and photos, delete), inventory (adjust + history), returns (approve / reject / request pickup), earnings + withdrawals + transactions, coupons, notifications, profile, analytics, delivery tracking (list), support FAQs. Not ported: CSV bulk upload, map pin picker (uses device location), live rider map | Built, not tested (lint clean) |
| Restaurant `/food/restaurant/*` | `src/app/restaurant/*`: login, onboarding, pending review, orders (list / detail), menu items and categories, finance, coupons, feedback, plan / subscription, timings, refer, support, profile. Not ported: menu item variants and add-ons editor | Built, not tested (lint clean) |
| Service provider `/service-provider/*` (home service) | `src/app/service-provider/*`: 6-digit OTP login, registration (professions, referral, privacy-policy consent), document verification (profile photo, Aadhaar, PAN, GST, police verification self / admin), pending approval, dashboard (online switch, stats, live job requests over the `/home-service` socket with accept / decline), jobs list, job detail with the self-job flow (take job, start journey, arrival photos, visit OTP, minute timer, work-done photos, add-on cash, cash collection with payment OTP), reschedule accept / decline, cancellation request, wallet (transactions, withdrawals, dues settlement with UTR + screenshot, credit packs via Razorpay), ratings, notifications, profile with service address + location. Worker accounts get a message instead of a login. Not ported because the backend does not mount these routes yet (`Backend/src/modules/home-service/index.js`, phase 1): workers / assign worker, training videos and test, subscription plans, support tickets, painting consultations, booking bills. Also not ported: live map, offline schedule, my services / categories, passcode login | Built, not tested (lint clean, Android bundle builds) |
| Contractor `/contractor/*` | `src/app/contractor/*`: login, 7-step registration (draft saved each step, KYC / licence uploads), verification status, dashboard (online / work-type switches), site-visit requests (take / pass, start journey, OTP arrival, site report or AMC room measurements, contract confirm / decline), projects (stages: progress, submit with photos; customer messages), AMC visits, AMC membership jobs (offers, before / after photos, OTP start, add-ons, complete, cash to collect, zone change), earnings, trust score, notifications, profile. Not ported: project document vault, disputes, portfolio editing, route card map; base location uses the device position | Built, not tested (lint clean) |

## Lint

`npx eslint src`: 0 errors.
