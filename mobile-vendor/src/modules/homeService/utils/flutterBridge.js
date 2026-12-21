// @native
// Camera, GPS, haptics and settings for the provider screens (the web reaches them through its
// mobile wrapper, hence the name).
import * as Haptics from "expo-haptics";
import { Linking } from "react-native";
import { navigator } from "@/dom/browser";
import { pickFiles } from "@/dom/files";

export const flutterBridge = {
  isFlutter: true,
  waitForFlutter: async () => true,
  /** Resolves to the photo, or null when cancelled. */
  async openCamera({ facing } = {}) {
    const [file] = await pickFiles({ accept: "image/*", capture: facing === "front" ? "user" : "environment" });
    return file || null;
  },
  getCurrentLocation: () => new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy }),
      reject,
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 300000 },
    );
  }),
  hapticFeedback(type = "medium") {
    if (type === "success") return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (type === "error") return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    return Haptics.impactAsync(type === "light" ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium);
  },
  openAppSettings: () => Linking.openSettings(),
};
export default flutterBridge;
