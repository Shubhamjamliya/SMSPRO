const fs = require("fs");
const path = require("path");

// Push needs Firebase's google-services.json for com.smspro.driver. Without it the app builds without FCM.
const googleServicesFile = fs.existsSync(path.join(__dirname, "google-services.json"))
  ? "./google-services.json"
  : undefined;

module.exports = {
  expo: {
    name: "SMSPRO Delivery",
    slug: "smspro-delivery",
    scheme: "smsprodelivery",
    version: "1.0.3",
    orientation: "portrait",
    icon: "./assets/icon.png",
    userInterfaceStyle: "automatic",
    runtimeVersion: "1.0.0",
    android: {
      package: "com.smspro.driver",
      versionCode: 4,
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
      ],
      blockedPermissions: ["android.permission.SYSTEM_ALERT_WINDOW"],
    },
    plugins: [
      ["expo-build-properties", { android: { enableMinifyInReleaseBuilds: false, enableShrinkResourcesInReleaseBuilds: false } }],
      "expo-router",
      "expo-status-bar",
      "expo-secure-store",
      "expo-font",
      "expo-image",
      ["expo-splash-screen", { image: "./assets/splash-native.png", imageWidth: 288, resizeMode: "contain", backgroundColor: "#080809" }],
      ["expo-location", { locationWhenInUsePermission: "SMSPRO Delivery uses your location to show nearby orders and share live tracking with customers." }],
      ["expo-image-picker", { photosPermission: "SMSPRO Delivery uses your photos for your profile and documents.", cameraPermission: "SMSPRO Delivery uses the camera for your profile photo, documents and delivery proof." }],
      ["react-native-maps", { androidGoogleMapsApiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY }],
      ["expo-audio", { microphonePermission: false }],
      ["expo-notifications", { icon: "./assets/notification-icon.png", color: "#E8732C", defaultChannel: "default", sounds: ["./assets/sounds/alert.mp3"] }],
    ],
    experiments: { typedRoutes: false },
  },
};
