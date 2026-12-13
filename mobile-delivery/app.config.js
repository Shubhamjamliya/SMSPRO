const fs = require("fs");
const path = require("path");

// Push needs Firebase's google-services.json for com.smspro.delivery. Without it the app builds without FCM.
const googleServicesFile = fs.existsSync(path.join(__dirname, "google-services.json"))
  ? "./google-services.json"
  : undefined;

module.exports = {
  expo: {
    name: "SMSPRO Delivery",
    slug: "smspro-delivery",
    scheme: "smsprodelivery",
    version: "1.0.0",
    orientation: "portrait",
    icon: "./assets/icon.png",
    userInterfaceStyle: "automatic",
    runtimeVersion: "1.0.0",
    android: {
      package: "com.smspro.delivery",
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
      ["expo-location", { locationWhenInUsePermission: "SMSPRO Delivery uses your location." }],
      ["expo-notifications", { icon: "./assets/notification-icon.png", color: "#C9A04A", defaultChannel: "default" }],
    ],
    experiments: { typedRoutes: false },
  },
};
