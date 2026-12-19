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

Rebuild: in `mobile-user/`, run `eas build --platform android --profile production`.

## SMSPRO delivery app 1.0.0 (Android, test build)

| | |
|---|---|
| File | `SMSPRO-delivery-v1.0.0.apk` (62 MB, arm64-v8a + armeabi-v7a only) |
| Package | `com.smspro.delivery`, version 1.0.0 (code 1). Later builds use `com.smspro.driver` (the package registered in Firebase), so they install as a separate app; uninstall this one first. |
| Built | 19 Dec 2026, local Gradle `assembleRelease` on Windows, from uncommitted work on `main` (full port of the web DeliveryV2 app) |
| Server | `https://smsproventure.tech` |
| SHA-256 (file) | `0e1434e7205ffdf0eba8f9313073a828a8fa49e568a92486351e4f3db5f625c8` |
| Signing key SHA-1 | `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25` (Android debug keystore) |

For testing only. It is signed with the debug keystore, so it can't go to the Play Store, and a later EAS-signed build won't install over it (uninstall first). Built without `google-services.json`, so push notifications don't arrive while the app is closed.

Rebuild: in `mobile-delivery/`, run `npx expo prebuild --platform android`, then `npx expo run:android --variant release` with a phone connected (or `android\gradlew.bat assembleRelease`). On Windows, the native build needs SDK CMake 3.31.6 set in `android/local.properties` (`cmake.dir=...`), because CMake 3.22.1's ninja fails on long paths.
Rebuild: in `mobile-user/`, run `eas build --platform android --profile production`. The Maps key (`EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`) and `GOOGLE_SERVICES_JSON` come from the project's EAS environment variables, not from git.
