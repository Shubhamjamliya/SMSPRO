# Releases

## SMSPRO user app 1.0.1 (Android)

| | |
|---|---|
| File | `SMSPRO-user-v1.0.1.apk` (156 MB, all CPU types) |
| Package | `com.smspro.user`, version 1.0.1 (code 2); installs as an update over 1.0.0 |
| Built | 18 Dec 2026, EAS Build, `production` profile, from `main` (QR Security `/scan/` links, SOS screens) |
| Server | `https://smsproventure.tech` |
| SHA-256 (file) | `07a78333dcae3b9babad8099997cf2a09896662a35eb7246f8b5129f79f0ce89` |
| Signing key SHA-1 | `59:5A:D7:AC:A3:CC:C2:5C:4F:B2:03:5C:17:00:2A:B2:FD:B0:12:56` |

The APK is larger than GitHub's 100 MB file limit, so it isn't stored in git: `*.apk` in this folder is ignored. Get it from the EAS build page (expo.dev, project `@amankuril/smspro-user`) or with `eas build:list`, and attach it to a GitHub Release to share it.

The signing key is managed by EAS (`eas credentials`). Register the SHA-1 above with Google Maps and Firebase for `com.smspro.user`.

Rebuild: in `mobile-user/`, run `eas build --platform android --profile production`.
