const fs = require("fs");
const path = require("path");

// Push needs Firebase's google-services.json for com.smspro.vendor. Without it the app builds without FCM.
const googleServicesFile = fs.existsSync(path.join(__dirname, "google-services.json"))
  ? "./google-services.json"
  : undefined;

module.exports = {
  expo: {
    name: "SMSPRO Vendor",
    slug: "smspro-vendor",
    scheme: "smsprovendor",
    version: "1.0.0",
    orientation: "portrait",
    icon: "./assets/icon.png",
    userInterfaceStyle: "automatic",
    runtimeVersion: "1.0.0",
    android: {
      package: "com.smspro.vendor",
      versionCode: 1,
      adaptiveIcon: {
        foregroundImage: "./assets/android-icon-foreground.png",
        backgroundImage: "./assets/android-icon-background.png",
        backgroundColor: "#ffffff",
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
      ["expo-splash-screen", { image: "./assets/splash-native.png", imageWidth: 288, resizeMode: "contain", backgroundColor: "#ffffff" }],
      ["expo-location", { locationWhenInUsePermission: "SMSPRO Vendor uses your location." }],
      ["expo-image-picker", { photosPermission: "SMSPRO Vendor uses your photos for product images and documents.", cameraPermission: "SMSPRO Vendor uses the camera for product photos and documents." }],
      ["expo-notifications", { icon: "./assets/notification-icon.png", color: "#C9A04A", defaultChannel: "default" }],
    ],
    experiments: { typedRoutes: false },
  },
};
