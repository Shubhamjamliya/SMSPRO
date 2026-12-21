# Releases

## SMSPRO Partner app 1.0.0 (Android)

| | |
|---|---|
| File | `SMSPRO-partner-v1.0.0.apk` (137 MB, all CPU types) |
| Package | `com.smspro.partner`, version 1.0.0 (code 1); first release |
| Built | 21 Dec 2026, EAS Build, `production` profile: restaurant, seller, service provider and contractor panels |
| Server | `https://smsproventure.tech` |
| SHA-256 (file) | `40ca27f1cefe0a476826de6f7bdcdda95c770af81e8dfb234eab05dbea2ceac6` |
| Signing key SHA-1 | `AC:4F:12:D1:32:FE:3C:C2:33:F3:B7:8E:34:8F:C9:7B:E5:46:DA:C7` |
| Signing key SHA-256 | `79:A0:74:0B:97:21:5B:0B:4D:5B:D0:F7:A0:5D:2B:D8:B0:A3:B2:AB:81:F3:EE:25:00:03:36:09:FA:BB:C6:02` |

Uses the same Firebase project (`smspro-90d55`) and Maps key as the user app. The signing key is managed by EAS (project `@amankuril/smspro-partner`). Register the SHA-1 above with Google Maps and Firebase for `com.smspro.partner`, or maps stay blank in this build.

Rebuild: in `mobile-vendor/`, raise `version` and `versionCode` in `app.config.js`, then run `eas build --platform android --profile production`. The Maps key and `GOOGLE_SERVICES_JSON` come from the EAS project's environment variables.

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
