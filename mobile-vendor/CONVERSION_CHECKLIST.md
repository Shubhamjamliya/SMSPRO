# SMSPRO Partner app: conversion checklist

Web partner side (`/partners` picker and its four panels) to one native Android app, `com.smspro.partner`.
Updated 21 Dec 2026.

**Status words**
- **Verified**: ran on the Android emulator (debug build) and worked. Unless a row says otherwise this was against the **local test backend** (a copy of `Backend/` with a local database and a stand-in image store), not the live server.
- **Built, not tested**: the code is there; nobody has run it in the app yet.
- **Blocked**: cannot work yet; the row says what is needed.

## 1. Discovered inputs

| Input | Value | Found in |
|---|---|---|
| Target | partner picker and its four panels | `Frontend/src/modules/common/pages/VendorAppsScreen.jsx` |
| API | `https://smsproventure.tech/api/v1` | `mobile-user/eas.json` |
| Socket | `https://smsproventure.tech` | `mobile-user/eas.json` |
| Package | `com.smspro.partner` | `google-services.json` (Firebase project `smspro-90d55`) |
| Live tracking database | `https://smspro-90d55-default-rtdb.firebaseio.com` | `eas.json` |
| Maps key | not written here | `mobile-vendor/.env` (git-ignored) |
| Razorpay key id | sent by the server with each payment order | `/common/onboarding-fees/public/create-order` |
| Expo account | `amankuril` | `app.config.js` |
| Icons and splash | SMSPRO art | `mobile-user/assets` |

## 2. Preconditions

| Needed | State |
|---|---|
| Web and backend source in the repo | Yes |
| Deployed HTTPS backend that answers | Yes: live `/health` returned 200. No partner screen has been run against it yet |
| Login for every role | Yes on the local test backend (section 13). Live: none used yet |
| `google-services.json` for the package | Yes, local file; must also be added to the EAS project |
| Maps key in the EAS project | Done, with `GOOGLE_SERVICES_JSON` (same values as the user app) |
| EAS project id | Done: `@amankuril/smspro-partner` |

## 3. Routes

The app uses the website's own addresses, so links and push `link`s work unchanged.

### Start

| Address (same on web and app) | Page | Who may open it | Status |
|---|---|---|---|
| `/(any unknown address)` | Start | anyone | Built, not tested |
| `/` | Start | anyone | Verified |
| `/partners` | VendorAppsScreen | anyone | Verified |

### Restaurant

| Address (same on web and app) | Page | Who may open it | Status |
|---|---|---|---|
| `/food/restaurant/[...rest]` | redirect to `/food/restaurant` | restaurant signed in | Built, not tested |
| `/food/restaurant/account` | AccountSettings | restaurant signed in | Verified |
| `/food/restaurant/business-plan` | redirect to `/food/restaurant` | restaurant signed in | Verified |
| `/food/restaurant/coupon/[id]/edit` | EditCouponPage | restaurant signed in | Built, not tested |
| `/food/restaurant/coupon/new` | EditCouponPage | restaurant signed in | Verified |
| `/food/restaurant/create-coupons` | CreateCouponsPage | restaurant signed in | Verified |
| `/food/restaurant/delivery-settings` | redirect to `/food/restaurant/outlet-operations?tab=delivery` | restaurant signed in | Built, not tested |
| `/food/restaurant/dish-ratings` | DishRatings | restaurant signed in | Verified |
| `/food/restaurant/download-report` | DownloadReport | restaurant signed in | Verified |
| `/food/restaurant/edit-address` | EditRestaurantAddress | restaurant signed in | Verified |
| `/food/restaurant/edit-owner` | redirect to `/food/restaurant/account?tab=owner` | restaurant signed in | Built, not tested |
| `/food/restaurant/explore` | ExploreMore | restaurant signed in | Verified |
| `/food/restaurant/feedback` | Feedback | restaurant signed in | Verified |
| `/food/restaurant/finance-details` | FinanceDetailsPage | restaurant signed in | Verified |
| `/food/restaurant/fssai` | redirect to `/food/restaurant/account?tab=fssai` | restaurant signed in | Verified |
| `/food/restaurant/fssai/update` | FssaiUpdate | restaurant signed in | Verified |
| `/food/restaurant/help-centre/support` | RestaurantSupport | restaurant signed in | Verified |
| `/food/restaurant/hub-finance` | HubFinance | restaurant signed in | Verified |
| `/food/restaurant/hub-menu/item/[id]` | ItemDetailsPage | restaurant signed in | Verified (new and edit, with photo) |
| `/food/restaurant/hyperpure` | Hyperpure | restaurant signed in | Built, not tested |
| `/food/restaurant` | Dashboard | restaurant signed in | Verified |
| `/food/restaurant/inventory` | Inventory | restaurant signed in | Verified |
| `/food/restaurant/live-orders` | OrdersMain | restaurant signed in | Verified |
| `/food/restaurant/manage-outlets` | ManageOutlets | restaurant signed in | Verified |
| `/food/restaurant/menu-categories` | MenuCategoriesPage | restaurant signed in | Verified |
| `/food/restaurant/more` | PartnerMorePage | restaurant signed in | Verified |
| `/food/restaurant/notifications` | Notifications | restaurant signed in | Verified |
| `/food/restaurant/orders/[orderId]` | OrderDetails | restaurant signed in | Verified |
| `/food/restaurant/orders/all` | AllOrdersPage | restaurant signed in | Verified |
| `/food/restaurant/outlet-info` | OutletInfo | restaurant signed in | Verified |
| `/food/restaurant/outlet-operations` | OutletOperations | restaurant signed in | Verified |
| `/food/restaurant/outlet-timings/[day]` | DaySlots | restaurant signed in | Verified |
| `/food/restaurant/outlet-timings` | redirect to `/food/restaurant/outlet-operations?tab=timings` | restaurant signed in | Verified |
| `/food/restaurant/profile` | redirect to `/food/restaurant/account?tab=profile` | restaurant signed in | Verified |
| `/food/restaurant/ratings-reviews` | RatingsReviews | restaurant signed in | Verified (opened; the web page itself crashes) |
| `/food/restaurant/refer-earn` | redirect to `/food/restaurant/account?tab=refer` | restaurant signed in | Verified |
| `/food/restaurant/reservations` | DiningReservations | restaurant signed in | Verified |
| `/food/restaurant/rush-hour` | redirect to `/food/restaurant/outlet-operations?tab=rush` | restaurant signed in | Built, not tested |
| `/food/restaurant/share-feedback` | ShareFeedback | restaurant signed in | Verified |
| `/food/restaurant/status` | RestaurantStatus | restaurant signed in | Verified |
| `/food/restaurant/update-bank-details` | UpdateBankDetails | restaurant signed in | Verified |
| `/food/restaurant/wallet` | redirect to `/food/restaurant` | restaurant signed in | Verified |
| `/food/restaurant/withdrawal-history` | WithdrawalHistoryPage | restaurant signed in | Verified |
| `/food/restaurant/zone-setup` | ZoneSetup | restaurant signed in | Verified (opened; no web shot to compare) |
| `/food/restaurant/auth/sign-in` | Login | signed out only | Built, not tested |
| `/food/restaurant/cancellation` | CancellationPolicyPage | anyone | Built, not tested |
| `/food/restaurant/forgot-password` | ForgotPassword | signed out only | Built, not tested |
| `/food/restaurant/login` | Login | signed out only | Verified |
| `/food/restaurant/onboarding` | Onboarding | anyone | Built, not tested |
| `/food/restaurant/otp` | OTP | signed out only | Verified |
| `/food/restaurant/pending-verification` | VerificationPending | anyone | Built, not tested |
| `/food/restaurant/privacy` | PrivacyPolicyPage | anyone | Built, not tested |
| `/food/restaurant/refund` | RefundPolicyPage | anyone | Built, not tested |
| `/food/restaurant/shipping` | ShippingPolicyPage | anyone | Built, not tested |
| `/food/restaurant/signup` | Signup | signed out only | Built, not tested |
| `/food/restaurant/terms` | TermsAndConditionsPage | anyone | Verified (opened; no web shot to compare) |
| `/food/restaurant/welcome` | Welcome | signed out only | Built, not tested |

### Seller

| Address (same on web and app) | Page | Who may open it | Status |
|---|---|---|---|
| `/seller/[...rest]` | redirect to `/seller` | approved seller | Built, not tested |
| `/seller/analytics` | Analytics | approved seller | Verified |
| `/seller/coupons` | Coupons | approved seller | Verified |
| `/seller/earnings` | Earnings | approved seller | Verified |
| `/seller` | Dashboard | approved seller | Verified |
| `/seller/inventory` | StockManagement | approved seller | Verified |
| `/seller/more` | PartnerMorePage | approved seller | Verified |
| `/seller/notifications` | Notifications | approved seller | Verified |
| `/seller/orders` | Orders | approved seller | Verified |
| `/seller/products/add` | AddProduct | approved seller | Verified |
| `/seller/products` | ProductManagement | approved seller | Verified |
| `/seller/profile` | Profile | approved seller | Verified |
| `/seller/returns` | Returns | approved seller | Verified |
| `/seller/support` | SellerSupportPage | approved seller | Verified |
| `/seller/tracking` | DeliveryTracking | approved seller | Verified |
| `/seller/transactions` | Transactions | approved seller | Verified |
| `/seller/withdrawals` | Withdrawals | approved seller | Verified |
| `/seller/auth` | Auth | signed out only | Verified |
| `/seller/onboarding` | Onboarding | seller signed in, not approved | Built, not tested |
| `/seller/pending` | PendingApproval | seller signed in, form submitted | Built, not tested |

### Contractor

| Address (same on web and app) | Page | Who may open it | Status |
|---|---|---|---|
| `/contractor/[...rest]` | redirect to `/contractor/login` | anyone | Built, not tested |
| `/contractor/amc-jobs` | AmcJobs | contractor signed in and approved | Verified |
| `/contractor/amc-visits` | AmcVisits | contractor signed in and approved | Verified |
| `/contractor/dashboard` | Dashboard | contractor signed in and approved | Verified |
| `/contractor/earnings` | Earnings | contractor signed in and approved | Verified |
| `/contractor` | redirect to `/contractor/login` | anyone | Verified |
| `/contractor/login` | Login | anyone | Verified |
| `/contractor/package-requests/[id]` | PackageRequestDetail | contractor signed in and approved | Verified |
| `/contractor/package-requests` | PackageRequests | contractor signed in and approved | Verified |
| `/contractor/profile` | Profile | contractor signed in and approved | Verified |
| `/contractor/projects/[id]/[section]` | ProjectWorkspace | contractor signed in and approved | Verified |
| `/contractor/projects/[id]` | ProjectWorkspace | contractor signed in and approved | Verified |
| `/contractor/projects` | Projects | contractor signed in and approved | Verified |
| `/contractor/quotations` | Quotations | contractor signed in and approved | Verified |
| `/contractor/register` | Register | contractor signed in, registration open | Built, not tested |
| `/contractor/score` | TrustScore | contractor signed in and approved | Verified |
| `/contractor/status` | Status | contractor signed in, waiting | Built, not tested |
| `/contractor/visits` | Visits | contractor signed in and approved | Verified |

### Service provider

| Address (same on web and app) | Page | Who may open it | Status |
|---|---|---|---|
| `/service-provider/[...rest]` | redirect to `/service-provider/dashboard` | provider signed in | Built, not tested |
| `/service-provider/about-sms-pro` | AboutCleaningExpert | provider signed in (unapproved: pending page) | Verified |
| `/service-provider/address-management` | AddressManagement | provider signed in (unapproved: pending page) | Verified |
| `/service-provider/booking-alerts` | BookingAlerts | provider signed in (unapproved: pending page) | Verified |
| `/service-provider/booking/[id]` | BookingDetails | provider signed in (unapproved: pending page) | Verified |
| `/service-provider/booking/[id]/timeline` | BookingTimeline | provider signed in (unapproved: pending page) | Verified |
| `/service-provider/categories/[categoryId]` | CategoryDetail | provider signed in (unapproved: pending page) | Verified |
| `/service-provider/categories` | Categories | provider signed in (unapproved: pending page) | Verified |
| `/service-provider/dashboard` | Dashboard | provider signed in (unapproved: pending page) | Verified |
| `/service-provider/earnings` | Earnings | provider signed in (unapproved: pending page) | Verified |
| `/service-provider` | redirect to `/service-provider/dashboard` | provider signed in | Verified |
| `/service-provider/jobs` | ActiveJobs | provider signed in (unapproved: pending page) | Verified |
| `/service-provider/my-ratings` | MyRatings | provider signed in (unapproved: pending page) | Verified |
| `/service-provider/my-services` | MyServices | provider signed in (unapproved: pending page) | Verified |
| `/service-provider/notifications` | Notifications | provider signed in (unapproved: pending page) | Verified |
| `/service-provider/offline-schedule` | OfflineSchedule | provider signed in (unapproved: pending page) | Verified |
| `/service-provider/profile/details` | ProfileDetails | provider signed in (unapproved: pending page) | Verified |
| `/service-provider/profile/edit` | EditProfile | provider signed in (unapproved: pending page) | Verified |
| `/service-provider/profile` | Profile | provider signed in (unapproved: pending page) | Verified |
| `/service-provider/settings` | Settings | provider signed in (unapproved: pending page) | Verified |
| `/service-provider/wallet` | Wallet | provider signed in (unapproved: pending page) | Verified |
| `/service-provider/wallet/settle` | SettlementRequest | provider signed in (unapproved: pending page) | Verified |
| `/service-provider/wallet/settlements` | SettlementHistory | provider signed in (unapproved: pending page) | Verified |
| `/service-provider/wallet/withdraw` | WithdrawalRequest | provider signed in (unapproved: pending page) | Verified |
| `/service-provider/booking-alert/[id]` | BookingAlert | provider signed in (unapproved: pending page) | Built, not tested |
| `/service-provider/booking/[id]/map` | BookingMap | provider signed in (unapproved: pending page) | Verified |
| `/service-provider/login` | Login | signed out only | Verified |
| `/service-provider/pending-approval` | PendingApproval | anyone | Built, not tested |
| `/service-provider/policy-consent` | PrivacyPolicyConsent | anyone | Built, not tested |
| `/service-provider/privacy-policy` | PrivacyPolicy | signed out only | Built, not tested |
| `/service-provider/signup` | Signup | signed out only | Built, not tested |
| `/service-provider/terms-and-conditions` | TermsAndConditions | signed out only | Built, not tested |
| `/service-provider/verification` | VerificationPage | provider signed in (unapproved: pending page) | Built, not tested |

How the panels were checked:
- **Restaurant**: every panel screen was compared side by side with the website. No web picture exists for Zone Setup and Terms; the web Ratings & Reviews page crashes.
- **Seller**: all 16 panel screens compared side by side.
- **Contractor**: all panel and detail screens compared side by side, before later changes to the shared style code. A quick second look is due.
- **Service provider**: only the login has been checked. The panel comparison is pending.

## 4. Flows

| Panel | Flow | Status |
|---|---|---|
| Restaurant | Sign in with phone code (typed fast or pasted) | Verified |
| Restaurant | New-order popup with countdown; order expires by itself after 4 minutes | Verified |
| Restaurant | Slide to accept, in the popup and in Live Orders | Verified |
| Restaurant | Decline with a reason | Verified |
| Restaurant | Mark ready | Verified |
| Restaurant | Swipe between order tabs | Verified |
| Restaurant | Create a coupon (dates, limits), shown in the list | Verified |
| Restaurant | Add a menu item; edit it with a gallery photo, crop and upload | Verified |
| Restaurant | Edit and delete a coupon; delete a menu item; add-ons; categories | Built, not tested |
| Restaurant | Outlet timings, outlet info and pictures, bank details, zone on the map | Built, not tested (screens open; saving not confirmed) |
| Restaurant | Withdrawal, report download, invoice and receipt PDF, reservations, support ticket | Built, not tested |
| Restaurant | Registration, pending approval, logout, delete account | Built, not tested |
| Seller | Sign in; stays signed in after the access token expires and after a restart | Verified |
| Seller | New-order popup and Accept | Verified |
| Seller | Order details | Verified |
| Seller | Add a product: 3 steps, restored draft, categories, gallery photo | Verified |
| Seller | CSV export to the share sheet | Verified |
| Seller | Logout to the partner picker | Verified |
| Seller | Edit and delete a product, bulk upload, stock change, coupons, returns | Built, not tested |
| Seller | Withdrawal | Built, not tested (the form opens) |
| Seller | Registration with map pin and Razorpay fee, pending approval | Built, not tested |
| Contractor | Sign in, session after restart, sign out | Verified |
| Contractor | Project messages: send | Verified |
| Contractor | Work location on the map | Built, not tested (picker opens; saving not confirmed) |
| Contractor | Take a visit, start journey, arrival code, site report | Built, not tested (buttons pressed; result not confirmed) |
| Contractor | Stage progress and photos, project documents, disputes, AMC jobs and visits | Built, not tested |
| Contractor | 7-step registration, verification status | Built, not tested |
| Service provider | Sign in with phone code | Verified |
| Service provider | Online switch, new booking alert, accept and decline | Verified (the backend only lets a provider go online after training and with an active subscription; section 12) |
| Service provider | Self job: journey, map, arrival photos, visit code, timer, work done, cash collection | Verified, except the timer (not looked at) |
| Service provider | Wallet: withdrawal, settlement with screenshot | Built, not tested: both forms open and COD dues update after a cash job. The screenshot goes straight to Cloudinary, which the local backend cannot stand in for: test on the live server |
| Service provider | Profile edit, address, offline schedule, categories request | Built, not tested (screens open; saving not confirmed) |
| Service provider | Language switch | **Blocked**: the backend never mounts `/public/translate` (404, also on the live server), so the web's switch does nothing either (section 12) |
| Service provider | Registration, documents, privacy consent, pending approval | Built, not tested |

## 5. API calls (281)

Answers come as `{ success, message, data }`. The "returns" column is a short summary; query values are not listed.
Paths start at the API address in section 1. A provider screen that was opened without being checked is still marked not tested.

### Shared (11)

| Method | Path | Sends | Returns in `data` | Called from | Status |
|---|---|---|---|---|---|
| POST | `/auth/refresh-token` | `{ refreshToken }` | new access token (and refresh token) | `core/api/axios.js` | Verified |
| GET | `/common/onboarding-fees/public` | – | fee amount and on/off | `services/api/index.js` | Built, not tested |
| POST | `/common/onboarding-fees/public/create-order` | form fields | Razorpay order (id, amount, public key) | `services/api/index.js` | Built, not tested |
| GET | `/common/settings/public` | – | public settings | `modules/common/utils/businessSettings.js` | Verified |
| POST | `/fcm-tokens/mobile/save` | `{ token, platform: "mobile" }` | message | `modules/Food/utils/firebaseMessaging.js` | Verified |
| GET | `/location/geocode` | `address` | address or places | `dom/google.js` | Built, not tested |
| GET | `/location/reverse-geocode` | `lat`, `lng` | address or places | `dom/google.js` | Built, not tested |
| GET | `/media/shared` | `{ params }` | shared pictures | `services/api/index.js` | Built, not tested |
| POST | `/public/translate` | texts, target language | translated texts | `dom/translate.js` | Built, not tested |
| POST | `/uploads/image` | multipart form | image URL | `services/api/index.js` | Verified |
| POST | `/uploads/media` | multipart form | image URL | `services/api/index.js` | Built, not tested |

### Restaurant (70)

| Method | Path | Sends | Returns in `data` | Called from | Status |
|---|---|---|---|---|---|
| GET | `/food/admin/business-settings/public` | – | public settings | `core/context/SettingsContext.js` | Verified |
| POST | `/food/auth/delivery/request-otp` | `{ phone: normalized }` | message; code sent | `services/api/auth.js` | Not used by a partner screen |
| POST | `/food/auth/delivery/verify-otp` | `{ phone: normalized, otp or Firebase token, ...(fcmToken ? { fcmToken, platform } : {}), }` | access and refresh token, profile | `services/api/auth.js` | Not used by a partner screen |
| POST | `/food/auth/logout` | form fields | message | `services/api/auth.js` | Built, not tested |
| POST | `/food/auth/logout-all` | form fields | message | `services/api/auth.js` | Built, not tested |
| GET | `/food/auth/me` | – | profile | `services/api/auth.js` | Built, not tested |
| POST | `/food/auth/refresh-token` | `{ refreshToken }` | new access token (and refresh token) | `services/api/auth.js` +1 | Built, not tested |
| POST | `/food/auth/restaurant/request-otp` | `{ phone: normalized }` | message; code sent | `services/api/auth.js` | Verified |
| POST | `/food/auth/restaurant/verify-otp` | `{ phone: normalized, otp or Firebase token, ...(fcmToken ? { fcmToken, platform } : {}), }` | access and refresh token, profile | `services/api/auth.js` | Verified |
| POST | `/food/auth/user/request-otp` | `{ phone: normalized }` or `{ phone: trimmed }` | message; code sent | `services/api/auth.js` | Not used by a partner screen |
| POST | `/food/auth/user/verify-otp` | `{ phone: normalized, otp or Firebase token, ...extras }` or `{ phone: normalized, otp: otpStr, ...extras }` | access and refresh token, profile | `services/api/auth.js` | Not used by a partner screen |
| GET | `/food/dining/categories/public` | `{ params }` | category or brand list | `services/api/index.js` | Built, not tested |
| GET | `/food/dining/restaurants/public` | `{ params: normalizedParams, }` | restaurant list | `services/api/index.js` | Built, not tested |
| GET | `/food/fee-settings/public` | – | public settings | `services/api/index.js` | Verified |
| DELETE | `/food/notifications/:id` | – | notifications, unread count | `services/api/index.js` | Built, not tested |
| PATCH | `/food/notifications/:id/read` | – | message | `services/api/index.js` | Built, not tested |
| GET | `/food/notifications/inbox` | `{ params, ...config, }` | notifications, unread count | `services/api/index.js` | Verified |
| DELETE | `/food/notifications/inbox/all` | – | message | `services/api/index.js` | Built, not tested |
| GET | `/food/pages/cancellation` | – | page content | `modules/Food/pages/restaurant/CancellationPolicyPage.js` | Built, not tested |
| GET | `/food/pages/privacy` | – | page content | `modules/Food/pages/restaurant/PrivacyPolicyPage.js` | Built, not tested |
| GET | `/food/pages/refund` | – | page content | `modules/Food/pages/restaurant/RefundPolicyPage.js` | Built, not tested |
| GET | `/food/pages/shipping` | – | page content | `modules/Food/pages/restaurant/ShippingPolicyPage.js` | Built, not tested |
| GET | `/food/pages/terms` | – | page content | `modules/Food/pages/restaurant/TermsAndConditionsPage.js` | Verified |
| GET | `/food/restaurant/addons` | `{ params }` | add-ons | `services/api/index.js` | Built, not tested |
| POST | `/food/restaurant/addons` | form fields | add-ons | `services/api/index.js` | Built, not tested |
| PATCH | `/food/restaurant/addons/:id` | form fields | add-ons | `services/api/index.js` | Built, not tested |
| PATCH | `/food/restaurant/availability` | `{ isAcceptingOrders: isAcceptingOrders }` | new state | `services/api/index.js` | Built, not tested |
| GET | `/food/restaurant/categories` | `{ params }` | category or brand list | `services/api/index.js` | Verified |
| POST | `/food/restaurant/categories` | form fields | category or brand list | `services/api/index.js` | Built, not tested |
| DELETE | `/food/restaurant/categories/:id` | – | category or brand list | `services/api/index.js` | Built, not tested |
| PATCH | `/food/restaurant/categories/:id` | form fields | category or brand list | `services/api/index.js` | Built, not tested |
| GET | `/food/restaurant/complaints` | `{ params }` | complaints | `services/api/index.js` | Built, not tested |
| GET | `/food/restaurant/coupons` | – | coupon list or coupon | `services/api/index.js` | Verified |
| POST | `/food/restaurant/coupons` | form fields | coupon list or coupon | `services/api/index.js` | Verified |
| DELETE | `/food/restaurant/coupons/:id` | – | coupon list or coupon | `services/api/index.js` | Built, not tested |
| PUT | `/food/restaurant/coupons/:id` | form fields | coupon list or coupon | `services/api/index.js` | Built, not tested |
| GET | `/food/restaurant/current` | – | profile | `services/api/index.js` | Verified |
| DELETE | `/food/restaurant/delete-account` | – | message | `services/api/index.js` | Built, not tested |
| PATCH | `/food/restaurant/dining-settings` | form fields | dining settings or list | `services/api/index.js` | Built, not tested |
| POST | `/food/restaurant/feedback-experience` | `{ rating: Math.ceil(rating / 2) \|\| 1, module: "restaurant", … }` | saved feedback | `modules/Food/pages/restaurant/ShareFeedback.js` | Built, not tested |
| GET | `/food/restaurant/finance` | `{ params }` | current cycle, past cycles | `services/api/index.js` | Verified |
| POST | `/food/restaurant/foods` | form fields | menu item | `services/api/index.js` | Verified |
| PATCH | `/food/restaurant/foods/:id` | form fields | menu item | `services/api/index.js` | Verified |
| GET | `/food/restaurant/menu` | `{ params }` | menu sections with items | `services/api/index.js` | Verified |
| POST | `/food/restaurant/onboarding/activate-session` | `{ phone: phone.replace(/\D/g, "").slice(-15), … }` | tokens | `services/api/index.js` | Built, not tested |
| GET | `/food/restaurant/onboarding/draft` | `{ params: { phone: digits }, }` | saved registration draft | `modules/Food/pages/restaurant/auth/VerificationPending.js` +1 | Built, not tested |
| POST | `/food/restaurant/onboarding/step/:step` | multipart form | saved step | `services/api/index.js` | Built, not tested |
| GET | `/food/restaurant/orders` | `{ params }` | orders, page info | `services/api/index.js` | Verified |
| GET | `/food/restaurant/orders/:id` | – | order | `services/api/index.js` | Verified |
| PATCH | `/food/restaurant/orders/:id/preparation-time` | `{ preparationTime: preparationTime }` | order | `services/api/index.js` | Built, not tested |
| POST | `/food/restaurant/orders/:id/resend-notification` | – | couriers notified | `services/api/index.js` | Built, not tested |
| PATCH | `/food/restaurant/orders/:id/status` | `{ orderStatus, note }` | order | `services/api/index.js` | Verified |
| GET | `/food/restaurant/outlet-timings` | – | timings per day | `services/api/index.js` | Verified |
| PUT | `/food/restaurant/outlet-timings` | `{ outletTimings: outletTimings \|\| {} }` | timings per day | `services/api/index.js` | Built, not tested |
| PATCH | `/food/restaurant/profile` | form fields | profile | `services/api/index.js` | Built, not tested |
| POST | `/food/restaurant/profile/cover-images` | multipart form | image URL | `services/api/index.js` | Built, not tested |
| POST | `/food/restaurant/profile/menu-image` | multipart form | image URL | `services/api/index.js` | Built, not tested |
| POST | `/food/restaurant/profile/menu-images` | multipart form | image URL | `services/api/index.js` | Built, not tested |
| POST | `/food/restaurant/profile/profile-image` | multipart form | image URL | `services/api/index.js` | Built, not tested |
| GET | `/food/restaurant/referral-details` | – | referral totals or list | `services/api/index.js` | Verified |
| GET | `/food/restaurant/referral-stats` | – | counts and totals | `services/api/index.js` | Verified |
| POST | `/food/restaurant/register` | multipart form | created account, awaiting approval | `services/api/index.js` | Built, not tested |
| GET | `/food/restaurant/restaurants` | `{ params: { limit: PUBLIC_RESTAURANTS_LIMIT, ...normalizedParams }, ...axiosConfig, … }` | restaurant list | `services/api/index.js` | Built, not tested |
| GET | `/food/restaurant/support/tickets` | `{ params }` | ticket or ticket list | `services/api/index.js` | Verified |
| POST | `/food/restaurant/support/tickets` | form fields | ticket or ticket list | `services/api/index.js` | Built, not tested |
| POST | `/food/restaurant/withdraw` | `{ amount: amount }` | withdrawal, or withdrawal list | `services/api/index.js` | Built, not tested |
| GET | `/food/restaurant/withdrawals` | – | withdrawal, or withdrawal list | `services/api/index.js` | Verified |
| GET | `/food/sync` | `{ params }` | changed orders since a sequence number | `core/sync/orderSync.js` | Built, not tested |
| GET | `/food/zones/public` | `{ params: params ?? {}, ...config }` | zones, or request saved | `services/api/index.js` | Verified |
| GET | `/restaurant/onboarding` | – | onboarding state | `modules/Food/utils/onboardingUtils.js` | Built, not tested |

### Seller (32)

| Method | Path | Sends | Returns in `data` | Called from | Status |
|---|---|---|---|---|---|
| GET | `/quick-commerce/public/faqs` | `{ params: { audience: 'seller' }, }` | questions and answers | `modules/seller/pages/SellerSupportPage.js` | Verified |
| POST | `/seller/auth/request-otp` | `{ phone }` | message; code sent | `modules/seller/services/sellerApi.js` | Verified |
| POST | `/seller/auth/verify-otp` | `{ phone, ...proof }` | access and refresh token, profile | `modules/seller/services/sellerApi.js` | Verified |
| GET | `/seller/categories/tree` | – | category or brand list | `modules/seller/services/sellerApi.js` | Verified |
| GET | `/seller/coupons` | – | coupon list or coupon | `modules/seller/services/sellerApi.js` | Verified |
| POST | `/seller/coupons` | form fields | coupon list or coupon | `modules/seller/services/sellerApi.js` | Built, not tested |
| DELETE | `/seller/coupons/:id` | – | coupon list or coupon | `modules/seller/services/sellerApi.js` | Built, not tested |
| PUT | `/seller/coupons/:id` | form fields | coupon list or coupon | `modules/seller/services/sellerApi.js` | Built, not tested |
| GET | `/seller/earnings` | – | totals and chart points | `modules/seller/services/sellerApi.js` | Verified |
| GET | `/seller/notifications` | – | notifications, unread count | `modules/seller/services/sellerApi.js` | Verified |
| PUT | `/seller/notifications/:id/read` | – | message | `modules/seller/services/sellerApi.js` | Built, not tested |
| PUT | `/seller/notifications/mark-all-read` | – | message | `modules/seller/services/sellerApi.js` | Built, not tested |
| GET | `/seller/orders` | `{ params }` | orders, page info | `modules/seller/services/sellerApi.js` | Verified |
| POST | `/seller/orders/:id/resend-dispatch` | – | couriers notified | `modules/seller/services/sellerApi.js` | Built, not tested |
| PUT | `/seller/orders/:id/status` | form fields | order | `modules/seller/services/sellerApi.js` | Verified |
| GET | `/seller/products` | `{ params }` | product or product list | `modules/seller/services/sellerApi.js` | Verified |
| POST | `/seller/products` | multipart form | product or product list | `modules/seller/services/sellerApi.js` | Verified |
| DELETE | `/seller/products/:id` | – | product or product list | `modules/seller/services/sellerApi.js` | Built, not tested |
| PUT | `/seller/products/:id` | multipart form | product or product list | `modules/seller/services/sellerApi.js` | Built, not tested |
| POST | `/seller/products/bulk` | multipart form | imported and failed rows | `modules/seller/services/sellerApi.js` | Built, not tested |
| DELETE | `/seller/profile` | – | profile | `modules/seller/services/sellerApi.js` | Built, not tested |
| GET | `/seller/profile` | – | profile | `modules/seller/services/sellerApi.js` | Verified |
| PUT | `/seller/profile` | form fields | profile | `modules/seller/services/sellerApi.js` | Built, not tested |
| GET | `/seller/returns` | – | return or return list | `modules/seller/services/sellerApi.js` | Verified |
| PUT | `/seller/returns/:id/approve` | form fields | return or return list | `modules/seller/services/sellerApi.js` | Built, not tested |
| PUT | `/seller/returns/:id/reject` | form fields | return or return list | `modules/seller/services/sellerApi.js` | Built, not tested |
| POST | `/seller/returns/:id/request-pickup` | – | return or return list | `modules/seller/services/sellerApi.js` | Built, not tested |
| GET | `/seller/stats` | `{ params: { range } }` | counts and totals | `modules/seller/services/sellerApi.js` | Verified |
| POST | `/seller/stock-adjustments` | form fields | stock movement or history | `modules/seller/services/sellerApi.js` | Built, not tested |
| GET | `/seller/stock-history` | – | stock movement or history | `modules/seller/services/sellerApi.js` | Verified |
| POST | `/seller/withdrawals` | form fields | withdrawal, or withdrawal list | `modules/seller/services/sellerApi.js` | Built, not tested |
| GET | `/seller/zones` | – | zones, or request saved | `modules/seller/services/sellerApi.js` | Built, not tested |

### Contractor (61)

| Method | Path | Sends | Returns in `data` | Called from | Status |
|---|---|---|---|---|---|
| GET | `/amc/contractor/cash-requests` | – | cash requests | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| POST | `/amc/contractor/cash-requests/:id/confirm` | `{ otp }` | cash requests | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| GET | `/amc/contractor/membership/jobs` | – | visit, job or list | `modules/construction/contractor/services/contractorApi.js` | Verified |
| POST | `/amc/contractor/membership/offers/:id/:id/accept` | – | visit, job or list | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| POST | `/amc/contractor/membership/offers/:id/:id/reject` | – | visit, job or list | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| GET | `/amc/contractor/membership/visits/:id/addons` | – | add-ons | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| POST | `/amc/contractor/membership/visits/:id/complete` | `{ note, addons, needsOffice }` | visit, job or list | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| POST | `/amc/contractor/membership/visits/:id/photos` | multipart form | visit, job or list | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| POST | `/amc/contractor/membership/visits/:id/start` | `{ otp }` | visit, job or list | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| POST | `/amc/contractor/membership/zone-request` | `{ zoneId, reason }` | zones, or request saved | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| GET | `/amc/contractor/package-requests/:id/quote` | – | quote | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| PUT | `/amc/contractor/package-requests/:id/quote` | form fields | quote | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| GET | `/amc/contractor/visits` | `{ params }` | visit, job or list | `modules/construction/contractor/services/contractorApi.js` | Verified |
| POST | `/amc/contractor/visits/:id/complete` | form fields | visit, job or list | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| PATCH | `/amc/contractor/visits/:id/progress` | form fields | visit, job or list | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| POST | `/amc/contractor/visits/:id/start` | `{ otp }` | visit, job or list | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| GET | `/construction/contractor/auth/me` | – | profile | `modules/construction/contractor/services/contractorApi.js` | Verified |
| POST | `/construction/contractor/auth/request-otp` | `{ phone }` | message; code sent | `modules/construction/contractor/services/contractorApi.js` | Verified |
| POST | `/construction/contractor/auth/verify-otp` | form fields | access and refresh token, profile | `modules/construction/contractor/services/contractorApi.js` | Verified |
| PATCH | `/construction/contractor/availability` | form fields | new state | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| POST | `/construction/contractor/disputes/:id/comments` | `{ note }` | dispute | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| POST | `/construction/contractor/disputes/:id/withdraw` | `{ reason }` | withdrawal, or withdrawal list | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| GET | `/construction/contractor/documents` | – | document or document list | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| POST | `/construction/contractor/documents` | form fields | document or document list | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| DELETE | `/construction/contractor/documents/:id` | – | document or document list | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| GET | `/construction/contractor/earnings` | – | totals and chart points | `modules/construction/contractor/services/contractorApi.js` | Verified |
| DELETE | `/construction/contractor/notifications` | – | notifications, unread count | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| GET | `/construction/contractor/notifications` | – | notifications, unread count | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| POST | `/construction/contractor/notifications/read` | id ? { id } : {} | message | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| GET | `/construction/contractor/onboarding/draft` | – | saved registration draft | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| PATCH | `/construction/contractor/onboarding/draft` | patch | saved registration draft | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| POST | `/construction/contractor/onboarding/submit` | form fields | contractor, status submitted | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| GET | `/construction/contractor/package-requests` | `{ params }` | request or request list | `modules/construction/contractor/services/contractorApi.js` | Verified |
| GET | `/construction/contractor/package-requests/:id` | – | request or request list | `modules/construction/contractor/services/contractorApi.js` | Verified |
| POST | `/construction/contractor/package-requests/:id/accept` | – | request or request list | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| POST | `/construction/contractor/package-requests/:id/contract/confirm` | – | request or request list | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| POST | `/construction/contractor/package-requests/:id/contract/decline` | `{ note }` | request or request list | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| POST | `/construction/contractor/package-requests/:id/decline` | form fields | request or request list | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| PUT | `/construction/contractor/package-requests/:id/report` | `{ report, submit }` | request or request list | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| GET | `/construction/contractor/package-requests/:id/route` | `{ params }` | route line, distance, time | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| POST | `/construction/contractor/package-requests/:id/start-journey` | `{ location }` | request or request list | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| POST | `/construction/contractor/package-requests/:id/verify-otp` | `{ otp, location }` | access and refresh token, profile | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| GET | `/construction/contractor/package-visits` | – | visit, job or list | `modules/construction/contractor/services/contractorApi.js` | Verified |
| GET | `/construction/contractor/portfolio` | – | portfolio | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| PATCH | `/construction/contractor/profile` | form fields | profile | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| GET | `/construction/contractor/projects` | `{ params }` | project or project list | `modules/construction/contractor/services/contractorApi.js` | Verified |
| GET | `/construction/contractor/projects/:id` | – | project or project list | `modules/construction/contractor/services/contractorApi.js` | Verified |
| GET | `/construction/contractor/projects/:id/disputes` | – | dispute | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| POST | `/construction/contractor/projects/:id/disputes` | form fields | dispute | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| GET | `/construction/contractor/projects/:id/documents` | `{ params }` | document or document list | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| POST | `/construction/contractor/projects/:id/documents` | form fields | document or document list | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| GET | `/construction/contractor/projects/:id/documents/:id/history` | – | document or document list | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| POST | `/construction/contractor/projects/:id/documents/:id/revoke` | `{ reason }` | document or document list | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| GET | `/construction/contractor/projects/:id/messages` | `{ params }` | message or thread | `modules/construction/contractor/services/contractorApi.js` | Verified |
| POST | `/construction/contractor/projects/:id/messages` | form fields | message or thread | `modules/construction/contractor/services/contractorApi.js` | Verified |
| POST | `/construction/contractor/projects/:id/messages/:id/retract` | – | message or thread | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| POST | `/construction/contractor/projects/:id/messages/read` | – | message | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| GET | `/construction/contractor/projects/:id/messages/unread` | – | unread count | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| GET | `/construction/contractor/score` | – | trust score and parts | `modules/construction/contractor/services/contractorApi.js` | Verified |
| PATCH | `/construction/contractor/stages/:id/progress` | form fields | stage | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |
| POST | `/construction/contractor/stages/:id/submit` | form fields | stage | `modules/construction/contractor/services/contractorApi.js` | Built, not tested |

### Service provider (107)

| Method | Path | Sends | Returns in `data` | Called from | Status |
|---|---|---|---|---|---|
| POST | `/home-service/bids/submit` | `{ bookingId, price, note }` | bid | `modules/homeService/modules/vendor/services/bookingService.js` | Built, not tested |
| POST | `/home-service/bookings/cash/:id/confirm` | `{ amount, otp, extraItems }` | payment state | `modules/homeService/services/vendorWalletService.js` | Built, not tested |
| POST | `/home-service/bookings/cash/:id/initiate` | `{ totalAmount, extraItems }` | payment state | `modules/homeService/services/vendorWalletService.js` | Built, not tested |
| POST | `/home-service/bookings/cash/:id/initiate-online` | `{ totalAmount, extraItems }` | payment state | `modules/homeService/services/vendorWalletService.js` | Built, not tested |
| POST | `/home-service/image/upload` | multipart form | image URL | `modules/homeService/modules/vendor/pages/Profile/EditProfile.js` | Built, not tested |
| DELETE | `/home-service/notifications/:id` | – | notifications, unread count | `modules/homeService/modules/vendor/services/notificationService.js` | Built, not tested |
| PUT | `/home-service/notifications/:id/read` | – | message | `modules/homeService/modules/vendor/services/notificationService.js` | Built, not tested |
| DELETE | `/home-service/notifications/delete-all` | – | message | `modules/homeService/modules/vendor/services/notificationService.js` | Built, not tested |
| PUT | `/home-service/notifications/read-all` | – | message | `modules/homeService/modules/vendor/services/notificationService.js` | Built, not tested |
| GET | `/home-service/notifications/vendor` | – | notifications, unread count | `modules/homeService/modules/vendor/services/notificationService.js` | Built, not tested |
| GET | `/home-service/public/brands` | – | category or brand list | `modules/homeService/services/catalogService.js` | Built, not tested |
| GET | `/home-service/public/categories` | – | category or brand list | `modules/homeService/services/catalogService.js` | Built, not tested |
| GET | `/home-service/public/config` | – | public settings | `modules/homeService/modules/vendor/pages/BookingDetails/index.js` +3 | Built, not tested |
| GET | `/home-service/public/consultant-page` | `{ params: { categoryId, zoneId: zoneId \|\| undefined } }` | catalogue content | `modules/homeService/modules/vendor/components/bookings/ConsultantProductRecommendation.js` | Built, not tested |
| GET | `/home-service/public/home-data` | – | catalogue content | `modules/homeService/services/catalogService.js` | Built, not tested |
| GET | `/home-service/public/professions` | – | professions | `modules/homeService/modules/vendor/pages/signup.js` | Built, not tested |
| GET | `/home-service/public/services` | – | service list | `modules/homeService/services/catalogService.js` | Built, not tested |
| GET | `/home-service/public/subcategories` | – | category or brand list | `modules/homeService/services/catalogService.js` | Built, not tested |
| GET | `/home-service/public/time` | `{ params: { _: t0 } }` | server time | `modules/homeService/modules/vendor/components/common/MinuteTimerCard.js` | Built, not tested |
| GET | `/home-service/public/vendor-privacy-policy` | – | page content | `modules/homeService/modules/vendor/pages/PrivacyPolicyConsent/index.js` +1 | Built, not tested |
| GET | `/home-service/upload/sign-signature` | – | signed upload data | `modules/homeService/utils/cloudinaryUpload.js` | Built, not tested |
| POST | `/home-service/vendors/auth/accept-privacy-policy` | `{ version: policy.version }` | message | `modules/homeService/modules/vendor/pages/PrivacyPolicyConsent/index.js` | Built, not tested |
| POST | `/home-service/vendors/auth/check-status` | `{ phone }` | account state for this phone | `modules/homeService/modules/vendor/services/authService.js` +1 | Built, not tested |
| POST | `/home-service/vendors/auth/login` | credentials or loginData | access and refresh token, profile | `modules/homeService/modules/vendor/services/authService.js` +1 | Built, not tested |
| POST | `/home-service/vendors/auth/login-with-passcode` | form fields | access and refresh token, profile | `modules/homeService/modules/vendor/services/authService.js` +1 | Built, not tested |
| POST | `/home-service/vendors/auth/logout` | `{ platform: getPlatformType() }` | message | `modules/homeService/modules/vendor/services/authService.js` +1 | Built, not tested |
| POST | `/home-service/vendors/auth/refresh-token` | `{ refreshToken }` | new access token (and refresh token) | `modules/homeService/services/api.js` | Built, not tested |
| POST | `/home-service/vendors/auth/register` | form fields or vendorData | created account, awaiting approval | `modules/homeService/modules/vendor/services/authService.js` +1 | Built, not tested |
| POST | `/home-service/vendors/auth/register/send-otp` | `{ phone }` | message; code sent | `modules/homeService/modules/vendor/services/authService.js` | Built, not tested |
| POST | `/home-service/vendors/auth/register/verify-otp` | `{ phone, otp }` | access and refresh token, profile | `modules/homeService/modules/vendor/services/authService.js` | Built, not tested |
| GET | `/home-service/vendors/auth/registration-status/:id` | – | approval state | `modules/homeService/modules/vendor/services/authService.js` | Built, not tested |
| POST | `/home-service/vendors/auth/send-otp` | `{ phone }` or `{ phone, email }` | message; code sent | `modules/homeService/modules/vendor/services/authService.js` +1 | Verified |
| POST | `/home-service/vendors/auth/set-passcode` | form fields | message | `modules/homeService/modules/vendor/services/authService.js` +1 | Built, not tested |
| POST | `/home-service/vendors/auth/verify-login` | form fields | access and refresh token, profile | `modules/homeService/modules/vendor/services/authService.js` +1 | Verified |
| GET | `/home-service/vendors/bookings` | `{ params: filters }` | booking or booking list | `modules/homeService/modules/vendor/services/bookingService.js` | Built, not tested |
| GET | `/home-service/vendors/bookings/:id` | – | booking or booking list | `modules/homeService/modules/vendor/services/bookingService.js` | Built, not tested |
| POST | `/home-service/vendors/bookings/:id/accept` | – | booking or booking list | `modules/homeService/modules/vendor/services/bookingService.js` | Built, not tested |
| POST | `/home-service/vendors/bookings/:id/approve-work` | – | booking or booking list | `modules/homeService/modules/vendor/services/bookingService.js` | Built, not tested |
| POST | `/home-service/vendors/bookings/:id/assign-worker` | `{ workerId }` | booking or booking list | `modules/homeService/modules/vendor/services/bookingService.js` | Built, not tested |
| GET | `/home-service/vendors/bookings/:id/bill` | – | bill or price list | `modules/homeService/services/vendorBillService.js` | Built, not tested |
| POST | `/home-service/vendors/bookings/:id/bill` | billData | bill or price list | `modules/homeService/services/vendorBillService.js` | Built, not tested |
| POST | `/home-service/vendors/bookings/:id/cancel-accepted` | – | booking or booking list | `modules/homeService/modules/vendor/services/bookingService.js` | Built, not tested |
| POST | `/home-service/vendors/bookings/:id/consultant-products` | `{ items: [], note, completeWithoutProducts: true }` or `{ items: chosen.map((p) => ({ isSet: p.isSet === true, … }` | booking or booking list | `modules/homeService/modules/vendor/components/bookings/ConsultantProductRecommendation.js` | Built, not tested |
| POST | `/home-service/vendors/bookings/:id/pay-worker` | – | booking or booking list | `modules/homeService/modules/vendor/services/bookingService.js` | Built, not tested |
| PUT | `/home-service/vendors/bookings/:id/product-order/status` | `{ status }` | new state | `modules/homeService/modules/vendor/components/bookings/ConsultantProductRecommendation.js` | Built, not tested |
| POST | `/home-service/vendors/bookings/:id/reject` | `{ reason }` | booking or booking list | `modules/homeService/modules/vendor/services/bookingService.js` | Built, not tested |
| POST | `/home-service/vendors/bookings/:id/reject-work` | `{ reason }` | booking or booking list | `modules/homeService/modules/vendor/services/bookingService.js` | Built, not tested |
| POST | `/home-service/vendors/bookings/:id/request-cancel` | `{ reason }` | booking or booking list | `modules/homeService/modules/vendor/services/bookingService.js` | Built, not tested |
| POST | `/home-service/vendors/bookings/:id/reschedule/accept` | – | booking or booking list | `modules/homeService/modules/vendor/components/common/GlobalBookingAlert.js` +1 | Built, not tested |
| POST | `/home-service/vendors/bookings/:id/reschedule/reject` | – | booking or booking list | `modules/homeService/modules/vendor/components/common/GlobalBookingAlert.js` +1 | Built, not tested |
| POST | `/home-service/vendors/bookings/:id/self/addon-payment/collect-cash` | – | add-ons | `modules/homeService/modules/vendor/services/bookingService.js` | Built, not tested |
| POST | `/home-service/vendors/bookings/:id/self/complete` | form fields | booking or booking list | `modules/homeService/modules/vendor/services/bookingService.js` | Built, not tested |
| POST | `/home-service/vendors/bookings/:id/self/minute-timer/end` | – | booking or booking list | `modules/homeService/modules/vendor/services/bookingService.js` | Built, not tested |
| POST | `/home-service/vendors/bookings/:id/self/minute-timer/start` | – | booking or booking list | `modules/homeService/modules/vendor/services/bookingService.js` | Built, not tested |
| POST | `/home-service/vendors/bookings/:id/self/payment/collect` | `{ otp, amount }` | booking or booking list | `modules/homeService/modules/vendor/services/bookingService.js` | Built, not tested |
| POST | `/home-service/vendors/bookings/:id/self/reached` | `{ reachedPhotos }` | booking or booking list | `modules/homeService/modules/vendor/services/bookingService.js` | Built, not tested |
| POST | `/home-service/vendors/bookings/:id/self/start` | – | booking or booking list | `modules/homeService/modules/vendor/services/bookingService.js` | Built, not tested |
| POST | `/home-service/vendors/bookings/:id/self/visit/verify` | `{ otp, location }` | booking or booking list | `modules/homeService/modules/vendor/services/bookingService.js` | Built, not tested |
| PUT | `/home-service/vendors/bookings/:id/status` | `{ status, ...data }` | new state | `modules/homeService/modules/vendor/services/bookingService.js` | Built, not tested |
| GET | `/home-service/vendors/bookings/pending` | – | orders, page info | `modules/homeService/modules/vendor/services/bookingService.js` | Built, not tested |
| GET | `/home-service/vendors/bookings/ratings` | `{ params }` | ratings | `modules/homeService/modules/vendor/services/bookingService.js` | Built, not tested |
| GET | `/home-service/vendors/catalog/parts` | – | bill or price list | `modules/homeService/services/vendorBillService.js` | Built, not tested |
| GET | `/home-service/vendors/catalog/services` | – | bill or price list | `modules/homeService/services/vendorBillService.js` | Built, not tested |
| GET | `/home-service/vendors/categories` | – | category or brand list | `modules/homeService/modules/vendor/services/vendorCategoryService.js` | Built, not tested |
| GET | `/home-service/vendors/categories/:id/brands` | – | category or brand list | `modules/homeService/modules/vendor/services/vendorCategoryService.js` | Built, not tested |
| GET | `/home-service/vendors/categories/:id/brands/:id/services` | – | category or brand list | `modules/homeService/modules/vendor/services/vendorCategoryService.js` | Built, not tested |
| GET | `/home-service/vendors/category-requests` | `{ params }` | category request | `modules/homeService/modules/vendor/services/vendorCategoryRequestService.js` | Built, not tested |
| POST | `/home-service/vendors/category-requests` | `{ categoryName, reason }` | category request | `modules/homeService/modules/vendor/services/vendorCategoryRequestService.js` | Built, not tested |
| GET | `/home-service/vendors/credits/history` | – | balance, entries | `modules/homeService/modules/vendor/pages/Wallet/index.js` | Built, not tested |
| GET | `/home-service/vendors/dashboard/banners` | – | counts and totals | `modules/homeService/modules/vendor/services/dashboardService.js` | Built, not tested |
| GET | `/home-service/vendors/dashboard/revenue` | – | totals and chart points | `modules/homeService/modules/vendor/services/dashboardService.js` +1 | Built, not tested |
| GET | `/home-service/vendors/dashboard/stats` | – | counts and totals | `modules/homeService/modules/vendor/services/dashboardService.js` +1 | Built, not tested |
| GET | `/home-service/vendors/dashboard/workers` | – | counts and totals | `modules/homeService/modules/vendor/services/dashboardService.js` | Built, not tested |
| GET | `/home-service/vendors/earnings/analytics` | `{ params }` or `{ params: filters }` | totals and chart points | `modules/homeService/modules/vendor/services/earningsService.js` +1 | Built, not tested |
| DELETE | `/home-service/vendors/fcm-tokens/remove` | `{ data: { token, platform: "mobile" } }` | message | `modules/homeService/services/pushNotificationService.js` | Built, not tested |
| POST | `/home-service/vendors/fcm-tokens/save` | `{ token, platform: "mobile" }` | message | `modules/homeService/services/pushNotificationService.js` | Verified |
| GET | `/home-service/vendors/my-services` | – | service list | `modules/homeService/modules/vendor/services/vendorService.js` | Built, not tested |
| GET | `/home-service/vendors/offline-requests` | – | offline slots | `modules/homeService/modules/vendor/services/offlineRequestService.js` | Built, not tested |
| POST | `/home-service/vendors/offline-requests` | form fields | offline slots | `modules/homeService/modules/vendor/services/offlineRequestService.js` | Built, not tested |
| DELETE | `/home-service/vendors/offline-requests/:id` | – | offline slots | `modules/homeService/modules/vendor/services/offlineRequestService.js` | Built, not tested |
| POST | `/home-service/vendors/offline-requests/batch` | form fields | offline slots | `modules/homeService/modules/vendor/services/offlineRequestService.js` | Built, not tested |
| PUT | `/home-service/vendors/painting-consultations/:id/accept` | – | consultation | `modules/homeService/modules/vendor/services/paintingConsultationService.js` | Built, not tested |
| PUT | `/home-service/vendors/painting-consultations/:id/decline` | – | consultation | `modules/homeService/modules/vendor/services/paintingConsultationService.js` | Built, not tested |
| DELETE | `/home-service/vendors/profile` | – | profile | `modules/homeService/services/authService.js` | Built, not tested |
| GET | `/home-service/vendors/profile` | – | profile | `modules/homeService/modules/vendor/pages/VerificationPage.js` +2 | Built, not tested |
| PUT | `/home-service/vendors/profile` | `{ profilePhoto, aadharName: (aadharName \|\| '').trim(), aadharNumber, … }` or form fields | profile | `modules/homeService/modules/vendor/pages/VerificationPage.js` +2 | Built, not tested |
| PUT | `/home-service/vendors/status` | `{ isOnline }` | new state | `modules/homeService/modules/vendor/services/authService.js` +1 | Built, not tested |
| GET | `/home-service/vendors/transactions` | `{ params }` or `{ params: filters }` | balance, entries | `modules/homeService/modules/vendor/services/walletService.js` +1 | Built, not tested |
| POST | `/home-service/vendors/verification/police` | `{ documentUrl: policeDoc }` | message | `modules/homeService/modules/vendor/pages/VerificationPage.js` | Built, not tested |
| GET | `/home-service/vendors/wallet` | – | balance, entries | `modules/homeService/modules/vendor/services/walletService.js` +1 | Built, not tested |
| POST | `/home-service/vendors/wallet/pay-worker` | `{ bookingId, amount, notes, transactionId, screenshot, paymentMethod }` | balance, entries | `modules/homeService/services/vendorWalletService.js` | Built, not tested |
| POST | `/home-service/vendors/wallet/settlement` | form fields | balance, entries | `modules/homeService/services/vendorWalletService.js` | Built, not tested |
| GET | `/home-service/vendors/wallet/settlements` | `{ params }` | balance, entries | `modules/homeService/services/vendorWalletService.js` | Built, not tested |
| POST | `/home-service/vendors/wallet/withdrawal` | form fields | withdrawal, or withdrawal list | `modules/homeService/services/vendorWalletService.js` | Built, not tested |
| GET | `/home-service/vendors/wallet/withdrawals` | `{ params: filters }` | withdrawal, or withdrawal list | `modules/homeService/modules/vendor/services/walletService.js` | Built, not tested |
| POST | `/home-service/vendors/withdraw` | withdrawalData | withdrawal, or withdrawal list | `modules/homeService/modules/vendor/services/walletService.js` | Built, not tested |
| GET | `/home-service/vendors/workers/:id/performance` | – | worker data | `modules/homeService/modules/vendor/services/workerService.js` | Built, not tested |
| POST | `/home-service/vendors/workers/withdrawals/:id/approve` | form fields | withdrawal | `modules/homeService/modules/vendor/services/workerService.js` | Built, not tested |
| POST | `/home-service/vendors/workers/withdrawals/:id/reject` | `{ reason }` | withdrawal | `modules/homeService/modules/vendor/services/workerService.js` | Built, not tested |
| POST | `/home-service/workers/auth/login` | loginData | access and refresh token, profile | `modules/homeService/services/authService.js` | Built, not tested (worker accounts only) |
| POST | `/home-service/workers/auth/logout` | `{ platform: getPlatformType() }` | message | `modules/homeService/services/authService.js` | Built, not tested (worker accounts only) |
| POST | `/home-service/workers/auth/register` | form fields | created account, awaiting approval | `modules/homeService/services/authService.js` | Built, not tested (worker accounts only) |
| POST | `/home-service/workers/auth/send-otp` | `{ phone, email }` | message; code sent | `modules/homeService/services/authService.js` | Built, not tested (worker accounts only) |
| POST | `/home-service/workers/auth/verify-login` | form fields | access and refresh token, profile | `modules/homeService/services/authService.js` | Built, not tested (worker accounts only) |
| DELETE | `/home-service/workers/profile` | – | profile | `modules/homeService/services/authService.js` | Built, not tested (worker accounts only) |
| GET | `/home-service/workers/profile` | – | profile | `modules/homeService/services/authService.js` | Built, not tested (worker accounts only) |
| PUT | `/home-service/workers/profile` | form fields | profile | `modules/homeService/services/authService.js` | Built, not tested (worker accounts only) |

### Socket events

| Panel | Sends | Receives | Status |
|---|---|---|---|
| Restaurant | `join-restaurant` | `restaurant-room-joined`, `new_order`, `order_status_update`, `order_deleted`, `preparation_time_update`, `play_notification_sound`, `restaurant_notification`, `admin_notification` | Built, not tested (the popup was seen from the first load and polling) |
| Service provider | `join_tracking`, `update_location` | `notification`, `booking_taken`, `booking_cancelled`, `booking_updated`, `payment_success`, `reschedule_request`, `work_approved`, `work_rejected`, `work_done_submitted` | Built, not tested |

### Called directly, not through the API

| Service | Used for | Status |
|---|---|---|
| Google Places API (New) | address suggestions and place details | Built, not tested |
| Google Routes API | route line on the booking map | Built, not tested |
| Firebase Realtime Database | provider position, `trackings/<bookingId>` | Built, not tested |
| Cloudinary | provider document uploads, signed by the server | Built, not tested |

## 6. Sign-in

| Role | Sign-in calls | Access token key | Refresh | Status |
|---|---|---|---|---|
| Restaurant | `/food/auth/restaurant/*-otp` | `restaurant_accessToken` | `/food/auth/refresh-token` | Sign-in Verified; refresh Built, not tested |
| Seller | `/seller/auth/*-otp` | `auth_seller` | `/auth/refresh-token` | Verified, refresh included |
| Contractor | `/construction/contractor/auth/*-otp` | `auth_contractor` | `/auth/refresh-token` | Sign-in and restart Verified; refresh Built, not tested |
| Service provider | `/home-service/vendors/auth/*` | `vendorAccessToken` | `/home-service/vendors/auth/refresh-token` | Sign-in Verified; refresh Built, not tested |

Each role keeps its own session, so one phone can be signed in to several panels. Tokens are in SecureStore. On a 401 the app refreshes once, then goes to that role's login. Logout lands on `/partners`.

## 7. Shared parts

| Part | Where | Status |
|---|---|---|
| Theme: one file, 7 named themes | `src/theme/theme.js`, fonts in `src/theme/fonts.js` | Verified for partner, seller and contractor; provider pending |
| Native elements used by every screen | `src/dom/` | Verified through the screens above |
| Screen frame: safe areas, keyboard, scrolling, fixed bars | `src/shell/screen.js` | Verified |
| Partner shell: top bar, menu, bottom tabs | `src/shared/layout/` | Verified |
| Buttons, cards, dialogs, modals, tables | `src/shared/components/ui/`, `src/components/ui/`, `src/modules/Food/components/ui/` | Verified through the screens above |
| Photo field, map picker | `src/shared/components/` | Photo field Verified; map picker Built, not tested |
| Splash, no-network screen, error screen | `src/shell/` | Built, not tested |
| Icon, adaptive icon, splash, notification icon | `assets/` | Built, not tested (release build) |
| Sounds: order alert, chime | `assets/sounds/` | Built, not tested (emulator ran without sound) |

## 8. What the web wrapper did, now native

| Web wrapper / browser feature | Native | Status |
|---|---|---|
| Wrapper camera and gallery bridge | `expo-image-picker` | Gallery Verified; camera Built, not tested |
| File input for documents | `expo-document-picker` | Built, not tested |
| Image crop and resize on a canvas | `expo-image-manipulator`, own crop screen | Verified |
| Web push and service worker | `expo-notifications` (FCM) | Permission and token saving Verified; receiving is **Blocked** on the live server (section 12) |
| Geolocation | `expo-location`, only while the app is open | Built, not tested |
| Google Maps JavaScript | `react-native-maps` | Maps shown: Verified (restaurant, contractor) |
| Old Places and Directions | Places API (New), Routes API, backend `/location/*` | Built, not tested |
| Razorpay web checkout | `react-native-razorpay` | Built, not tested (no real payment may be made) |
| `window.print`, jsPDF, html2canvas | `expo-print` with the share sheet | Built, not tested |
| Download link | file plus share sheet | Verified for CSV |
| Audio element, vibration | `expo-audio`, `Vibration`, `expo-haptics` | Built, not tested |
| localStorage, sessionStorage, cookies | `src/dom/storage.js` over SecureStore and AsyncStorage | Verified |
| `alert`, `confirm`, `prompt` | native dialogs | Verified (confirm) |
| Date and time inputs | system pickers | Date Verified; time Built, not tested |
| Recharts | SVG charts in `src/dom/charts.js` | Verified |
| framer-motion, gsap, lenis | `src/dom/motion.js`, `gsap.js`, `lenis.js` on React Native Animated | Verified |
| `tel:`, `mailto:`, share, clipboard | Linking, Share, `expo-clipboard` | Built, not tested |
| Google page translation (provider languages) | `/public/translate`, applied as text is drawn | Built, not tested |
| Firebase SMS code (needs a browser reCAPTCHA) | not used; the backend sends the code | Off, as on the web |

## 9. State and data

- React state and contexts as on the web; `zustand` only for the shared login store.
- Three API clients as on the web: `src/services/api/axios.js` (restaurant), `src/core/api/axios.js` (seller, contractor), `src/modules/homeService/services/api.js` (provider).
- Every request has a timeout. Reads are cached briefly where the web caches them. Create, update and delete calls are never repeated automatically, apart from the one repeat after a token refresh.
- A page is loaded when it is on screen and unloaded when it is left, like on the web, so coming back shows fresh data. The scroll position is kept.

## 10. Left out, and why

| Left out | Why |
|---|---|
| Customer, admin and delivery screens | other apps |
| Provider workers, training, subscription, support, painting, level and zone pages | the web has files for them but no provider address opens them; the backend does not offer those services yet |
| Worker accounts | the web sends them to `/worker/*`, which is not part of the partner picker |
| Admin mode of the booking page | partners cannot reach it |
| Moving light on the shimmer button | decoration only |

## 11. Assumptions and decisions

1. "Partner" means the `/partners` picker and its four panels.
2. The earlier draft screens in this folder were replaced by a direct port of the web screens. The old files are in git history.
3. Firebase phone codes stay off; the backend code is used.
4. The seller refresh token is saved at sign-in. The web does not save it, so web sellers are signed out when the short token ends.
5. One notification channel, `default`, because the backend sends to that name.
6. Bottom tabs replace each other; Back on a panel's home screen leaves the app and never signs out.
7. Background blur needs Android 12 or newer; older phones get a plain colour.
8. The provider booking ring uses the restaurant alert sound, because the web's sound file is missing.
9. Release code shrinking (R8) is off: it removes classes that Firebase and Razorpay load by name.
10. The web's check whether a provider module is switched on is not carried over.
11. No backend and no web file was changed.

## 12. Known issues

**Needs action outside the app**

| Issue | Status |
|---|---|
| Push delivery from the live server: its Firebase service-account setting cannot be read | **Blocked**: the backend owner must fix that setting |
| Old Google Places and Directions are off for the Maps key | Worked around |
| Maps on the release build need the release signing SHA-1 `AC:4F:12:D1:32:FE:3C:C2:33:F3:B7:8E:34:8F:C9:7B:E5:46:DA:C7` added in Google Cloud and Firebase | **To do** |
| Provider language switch: `Backend/src/modules/home-service/routes/public-routes/translate.routes.js` exists but is not mounted, so `POST /api/v1/public/translate` is 404 on the live server | **Blocked**: the backend owner must mount it. Web and app both send the request |
| A new provider cannot go online until `training.status` is `completed` and `isSubscriptionActive` is true. The training and subscription pages are not in the partner app or the web's provider addresses | Backend rule; the app shows the server's message, as the web does |

**Open in the app**
- `src/app/_layout.js` has one line marked TEMP (hides log boxes while testing). Remove it before release.
- Console logs are not stripped from release builds yet.
- `src/services/api/auth.js` still has customer and delivery sign-in functions that no partner screen calls.

**Bugs found on the website (not changed)**
- Ratings & Reviews crashes; it uses an undefined `goBack`.
- `partner-theme.css`: a broken comment stops the card styles from applying.
- Seller "Withdraw Funds" button is white on white.
- Seller refresh token is not saved at sign-in.
- Missing files: `/booking-alert.mp3`, `/assets/wallet_3d_icon.jpg`.
- Undefined names: day timings `STORAGE_KEY`, Feedback `setIsFilterApply`, restaurant signup `companyName`, provider signup `openModal`.
- Duplicate API methods with the same name, and duplicate `.js`/`.jsx` UI files.
- Backend: `/location/autocomplete` returns nothing; some pictures are saved with a localhost address.

## 13. Test sign-ins (local test backend only)

| Role | Phone |
|---|---|
| Contractor | 9990001001 |
| Seller | 9990001002 |
| Restaurant | 9990001003 |
| Service provider | 9990001004 |

The codes are the backend's default test codes (4 digits; 6 for the provider), set in the backend's OTP settings. They are not written here.

## 14. Libraries

| Library | Why |
|---|---|
| `expo`, `react`, `react-native`, `expo-router`, `react-native-screens`, `react-native-safe-area-context`, `expo-linking`, `expo-constants`, `expo-asset` | base and navigation |
| `@expo-google-fonts/*`, `expo-font` | the web's five fonts, bundled |
| `axios`, `socket.io-client` | same clients as the web |
| `zustand`, `zod`, `jwt-decode`, `date-fns`, `clsx`, `tailwind-merge`, `class-variance-authority` | used by the web code that was ported |
| `expo-secure-store`, `@react-native-async-storage/async-storage` | tokens; everything else |
| `lucide-react-native`, `react-native-svg` | icons and charts |
| `expo-image`, `expo-image-picker`, `expo-image-manipulator`, `expo-document-picker`, `expo-file-system` | pictures and files |
| `expo-video`, `expo-audio`, `expo-haptics` | media, alerts, vibration |
| `react-native-maps`, `expo-location` | maps and position |
| `expo-notifications` | push |
| `react-native-razorpay` | registration fee |
| `expo-print`, `expo-sharing`, `expo-clipboard` | PDF, share, copy |
| `@react-native-community/datetimepicker` | date and time fields |
| `expo-splash-screen`, `expo-status-bar`, `expo-system-ui`, `expo-build-properties` | app frame and build settings |
| `react-dom` | not used by app code; required alongside `expo-router` |

## 15. Device test list

Test on a real phone with the release APK. "Emulator" shows what already passed on the debug build with the local backend.

| Check | Emulator |
|---|---|
| Clean install; icon, splash and app name | Built, not tested |
| Sign in to each of the four panels | Verified |
| Log out of each panel; lands on the picker | Verified |
| Close and reopen the app: still signed in | Verified |
| Session expiry: refreshes by itself, or goes to login | Verified for seller; others not tested |
| Turn the network off during use, then on again | Built, not tested |
| Open the app with no network | Built, not tested |
| Uploads: gallery | Verified (seller product, restaurant menu item) |
| Uploads: camera | Verified (provider arrival and work photos) |
| Uploads: PDF document | Built, not tested |
| Downloads: CSV | Verified |
| Downloads: PDF report, invoice, receipt | Built, not tested |
| Back button closes a dialog first | Verified |
| Back button: one screen at a time, then leaves the app | Built, not tested |
| Keyboard never covers the field | Verified on the forms that were used |
| Background for some minutes, then foreground | Built, not tested |
| Push: app open, in background, closed; tap opens the right page | Blocked on the live server (section 12) |
| New order and new booking sound and vibration | Built, not tested |
| Maps on the release build | Built, not tested |
| Permission refused, then allowed in settings | Built, not tested |
| Registration fee with Razorpay test mode | Built, not tested |

## 16. Final checks before the release build

| Check | Status |
|---|---|
| `npx eslint --quiet src` | Passed 19 Dec 2026, 0 errors |
| `npx expo-doctor` | Passed earlier; repeat |
| `npx expo config` | Passed earlier; repeat |
| `npx expo export --platform android` | Passed earlier; repeat |
| Local Android debug build | Passed 19 Dec 2026 |
| Sign-in and read calls on the live server with a test account | To do |
| EAS production APK | Built 21 Dec 2026: `releases/SMSPRO-partner-v1.0.0.apk`, not yet installed on a phone |
