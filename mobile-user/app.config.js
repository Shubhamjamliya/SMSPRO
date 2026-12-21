const fs = require("fs");
const path = require("path");

// Push needs Firebase's google-services.json for com.smspro.user. Until it is
// added (see CONVERSION_CHECKLIST.md), the app builds without FCM.
// On EAS the file comes from the GOOGLE_SERVICES_JSON file variable (it is not in git).
const googleServicesFile =
  process.env.GOOGLE_SERVICES_JSON ||
  (fs.existsSync(path.join(__dirname, "google-services.json")) ? "./google-services.json" : undefined);

module.exports = {
  expo: {
    name: "SMSPRO",
    slug: "smspro-user",
    scheme: "smspro",
    version: "1.0.2",
    orientation: "portrait",
    icon: "./assets/icon.png",
    userInterfaceStyle: "automatic",
    runtimeVersion: "1.0.0",
    owner: "amankuril",
    updates: { url: "https://u.expo.dev/d0bf34d2-c600-484d-9975-61d6082fffc5" },
    extra: { eas: { projectId: "d0bf34d2-c600-484d-9975-61d6082fffc5" } },
    android: {
      package: "com.smspro.user",
      versionCode: 3,
      adaptiveIcon: {
        foregroundImage: "./assets/android-icon-foreground.png",
        backgroundImage: "./assets/android-icon-background.png",
        backgroundColor: "#080809",
      },
      googleServicesFile,
      permissions: [
        "android.permission.ACCESS_COARSE_LOCATION",
        "android.permission.ACCESS_FINE_LOCATION",
        "android.permission.CAMERA",
        "android.permission.POST_NOTIFICATIONS",
        "android.permission.RECORD_AUDIO",
      ],
      blockedPermissions: ["android.permission.SYSTEM_ALERT_WINDOW"],
    },
    plugins: [
      [
        "expo-build-properties",
        {
          android: {
            // The SDK 58 template turns R8 on for release builds. R8 strips Room's generated
            // WorkDatabase_Impl (WorkManager, used by Firebase/expo-notifications) and the app
            // crashes at launch; Razorpay and other reflection-based SDKs need keep rules too.
            enableMinifyInReleaseBuilds: false,
            enableShrinkResourcesInReleaseBuilds: false,
          },
        },
      ],
      "expo-router",
      "expo-status-bar",
      "expo-secure-store",
      "expo-font",
      "expo-image",
      "expo-sharing",
      [
        "expo-splash-screen",
        {
          image: "./assets/splash-native.png",
          imageWidth: 288,
          resizeMode: "contain",
          backgroundColor: "#080809",
        },
      ],
      [
        "react-native-maps",
        { androidGoogleMapsApiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY },
      ],
      [
        "expo-location",
        {
          locationWhenInUsePermission:
            "SMSPRO uses your location to show services near you and deliver to your address.",
          // SOS sends your location to your family even when the app is closed.
          isAndroidBackgroundLocationEnabled: true,
          locationAlwaysAndWhenInUsePermission:
            "SMSPRO SOS sends your location to your family when you hold both volume buttons, even if the app is closed.",
        },
      ],
      ["expo-camera", { cameraPermission: "Allow SMSPRO to use the camera to scan QR codes.", microphonePermission: false, recordAudioAndroid: false }],
      [
        "expo-image-picker",
        { photosPermission: "Allow SMSPRO to choose a profile photo.", cameraPermission: "Allow SMSPRO to take a profile photo." },
      ],
      [
        "expo-notifications",
        {
          icon: "./assets/notification-icon.png",
          color: "#E8732C",
          defaultChannel: "default",
          sounds: ["./assets/sounds/zomato_sms.mp3"],
        },
      ],
      [
        "expo-speech-recognition",
        { microphonePermission: "Allow SMSPRO to use the microphone for voice search." },
      ],
      "@react-native-community/datetimepicker",
      ["expo-audio", { microphonePermission: false }],
      "expo-video",
    ],
    experiments: {
      typedRoutes: false,
    },
  },
};
