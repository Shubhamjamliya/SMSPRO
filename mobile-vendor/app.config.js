const fs = require("fs");
const path = require("path");

// Firebase's file for com.smspro.partner (push). It is not in git: on EAS it comes from the
// GOOGLE_SERVICES_JSON file variable. Without it the app builds without push.
const googleServicesFile =
  process.env.GOOGLE_SERVICES_JSON ||
  (fs.existsSync(path.join(__dirname, "google-services.json")) ? "./google-services.json" : undefined);

module.exports = {
  expo: {
    name: "SMSPRO Partner",
    slug: "smspro-partner",
    scheme: "smspropartner",
    version: "1.0.1",
    orientation: "portrait",
    icon: "./assets/icon.png",
    userInterfaceStyle: "light",
    owner: "amankuril",
    android: {
      package: "com.smspro.partner",
      versionCode: 2,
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
        // Construction: the customer video-calls the contractor at the site (react-native-agora).
        "android.permission.RECORD_AUDIO",
        "android.permission.MODIFY_AUDIO_SETTINGS",
        "android.permission.POST_NOTIFICATIONS",
        "android.permission.VIBRATE",
      ],
      blockedPermissions: [
        "android.permission.SYSTEM_ALERT_WINDOW",
        "android.permission.READ_MEDIA_IMAGES",
        "android.permission.READ_MEDIA_VIDEO",
        "android.permission.READ_MEDIA_AUDIO",
        "android.permission.READ_EXTERNAL_STORAGE",
        "android.permission.WRITE_EXTERNAL_STORAGE",
        "android.permission.FOREGROUND_SERVICE",
        "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
      ],
    },
    plugins: [
      // R8 strips classes that Firebase/WorkManager and Razorpay load by name; the app then crashes at launch.
      ["expo-build-properties", { android: { enableMinifyInReleaseBuilds: false, enableShrinkResourcesInReleaseBuilds: false } }],
      "expo-router",
      "expo-status-bar",
      "expo-secure-store",
      "expo-font",
      "expo-image",
      "expo-sharing",
      "expo-video",
      "@react-native-community/datetimepicker",
      ["expo-splash-screen", { image: "./assets/splash-native.png", imageWidth: 288, resizeMode: "contain", backgroundColor: "#080809" }],
      ["react-native-maps", { androidGoogleMapsApiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY }],
      ["expo-location", { locationWhenInUsePermission: "SMSPRO Partner uses your location to set your shop or site address and to guide you to bookings." }],
      ["expo-image-picker", { photosPermission: "SMSPRO Partner uses your photos for product images and documents.", cameraPermission: "SMSPRO Partner uses the camera for product, document and work photos.", microphonePermission: false }],
      ["expo-audio", { microphonePermission: false }],
      ["expo-notifications", { icon: "./assets/notification-icon.png", color: "#C9A04A", defaultChannel: "default", sounds: ["./assets/sounds/zomato_sms.mp3", "./assets/sounds/order_alert.mp3"] }],
    ],
    experiments: { typedRoutes: false },
    extra: { eas: { projectId: "3bfb9076-b72d-4795-b651-7b5fc0fff2cb" } },
  },
};
