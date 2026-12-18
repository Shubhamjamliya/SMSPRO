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
