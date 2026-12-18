# Releases

## SMSPRO user app 1.0.0 (Android)

| | |
|---|---|
| File | `SMSPRO-user-v1.0.0.apk` (156 MB, all CPU types) |
| Package | `com.smspro.user`, version 1.0.0 (code 1) |
| Built | 18 Dec 2026, EAS Build, `production` profile |
| Server | `https://smsproventure.tech` |
| SHA-256 (file) | `561441841184486515ae946324a1b91fbfd7f522571815ed1f1d4ce3e6594a46` |
| Signing key SHA-1 | `59:5A:D7:AC:A3:CC:C2:5C:4F:B2:03:5C:17:00:2A:B2:FD:B0:12:56` |

The APK is larger than GitHub's 100 MB file limit, so it isn't stored in git: `*.apk` in this folder is ignored. Get it from the EAS build page (expo.dev, project `@amankuril/smspro-user`) or with `eas build:list`, and attach it to a GitHub Release to share it.

The signing key is managed by EAS (`eas credentials`). Register the SHA-1 above with Google Maps and Firebase for `com.smspro.user`.

Rebuild: in `mobile-user/`, run `eas build --platform android --profile production`.
