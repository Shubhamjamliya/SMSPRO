# Releases

## SMSPRO user app 1.0.2 (Android)

| | |
|---|---|
| File | `SMSPRO-user-v1.0.2.apk` (156 MB, all CPU types) |
| Package | `com.smspro.user`, version 1.0.2 (code 3); installs as an update over 1.0.0 and 1.0.1 |
| Built | 18 Dec 2026, EAS Build, `production` profile, from `main`: Google Maps, Firebase push registration, instant screen changes (no slide), hidden screens paused, 0.8 s launch splash |
| Server | `https://smsproventure.tech` |
| SHA-256 (file) | `221b60123e583e896a4cf63fa4a600c4bc6cdb8ea0f7619c799ff3e890a02104` |
| Signing key SHA-1 | `59:5A:D7:AC:A3:CC:C2:5C:4F:B2:03:5C:17:00:2A:B2:FD:B0:12:56` |

The APK is larger than GitHub's 100 MB file limit, so it isn't stored in git: `*.apk` in this folder is ignored. Get it from the EAS build page (expo.dev, project `@amankuril/smspro-user`) or with `eas build:list`, and attach it to a GitHub Release to share it.

The signing key is managed by EAS (`eas credentials`). Register the SHA-1 above with Google Maps and Firebase for `com.smspro.user`.

Rebuild: in `mobile-user/`, run `eas build --platform android --profile production`. The Maps key (`EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`) and `GOOGLE_SERVICES_JSON` come from the project's EAS environment variables, not from git.

## SMSPRO delivery app 1.0.2 (Android, test build)

| | |
|---|---|
| File | `SMSPRO-delivery-v1.0.2.apk` (62 MB, arm64-v8a + armeabi-v7a only) |
| Package | `com.smspro.driver`, version 1.0.2 (code 3); installs as an update over 1.0.1 |
| Built | 21 Dec 2026, local Gradle `assembleRelease` on Windows |
| Server | `https://smsproventure.tech` |
| SHA-256 (file) | `cccfb449bf8b6eeaf1aadc30e101890d20144c8ca14d124a7d8cd9bf4751752b` |
| Signing key SHA-1 | `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25` (Android debug keystore) |

Changes since 1.0.1: pull-to-refresh on cash limit, deductions, pocket statement, ticket detail, bank details (not while editing), ID card, verification status and the policy pages; a refresh button in the map header that reloads profile, wallet, notifications and nearby requests, plus pull-to-refresh on the request list.

Same rebuild steps and debug-keystore caveat as 1.0.1 below.

## SMSPRO delivery app 1.0.1 (Android, test build)

| | |
|---|---|
| File | `SMSPRO-delivery-v1.0.1.apk` (62 MB, arm64-v8a + armeabi-v7a only, so it runs on phones but not on x86 emulators) |
| Package | `com.smspro.driver`, version 1.0.1 (code 2). This is the package registered in Firebase (`smspro-90d55`); it replaces the 1.0.0 test build's `com.smspro.delivery`, which installs as a separate app, so uninstall 1.0.0 first. |
| Built | 19 Dec 2026, local Gradle `assembleRelease` on Windows, from uncommitted work on `main` |
| Server | `https://smsproventure.tech` |
| SHA-256 (file) | `6fce2eba149a416d0ca1e0601cdd1c86089d88cbe06960ee380a8c405ee2d1ff` |
| Signing key SHA-1 | `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25` (Android debug keystore) |

Changes since 1.0.0: Firebase push (FCM token registers with the server); `MapRider.png` rider icon that turns with the heading; simulation mode (play button on the map); the web's bottom navigation; road routes from the Google Routes API, because the legacy Directions API is not enabled for the Maps key; the handover OTP sheet stays above the keyboard; and fixes for a tab-bar crash, a render loop while simulating, and the online toggle label.

Tested on a Moto G34 with one food COD order, from placed to delivered: offer popup, accept, reach restaurant, bill photo, pickup, handover OTP, cash collection and the completion screen.

For testing only. It is signed with the debug keystore, so it can't go to the Play Store, and a later EAS-signed build won't install over it (uninstall first).

Rebuild: in `mobile-delivery/`, put `google-services.json` in the folder, run `npx expo prebuild --platform android`, check that `android/local.properties` sets `cmake.dir` to SDK CMake 3.31.6 (prebuild can drop the file; CMake 3.22.1's ninja fails on Windows long paths), then run `android\gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a`, or `npx expo run:android --variant release` with a phone connected.
