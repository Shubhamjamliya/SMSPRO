// Native FCM push for the delivery partner (web: FCM token saved on login + firebase-messaging-sw).
// New-order pushes ring even when the app is closed; tapping one opens the feed. Registration
// needs google-services.json for com.smspro.driver; without it this quietly does nothing.
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { Platform } from "react-native";
import { removeFcmToken, saveFcmToken } from "../api/delivery";
import { KEYS, store } from "../storage";

const ROLE = "delivery";
let inFlight = null;

export function configureNotificationHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

async function ensureAndroidChannel() {
  if (Platform.OS !== "android") return;
  // eslint-disable-next-line import/namespace -- TS enum re-export
  const importance = Notifications.AndroidImportance.MAX;
  // No `sound` key: the channel then uses the system default sound ("default" means a bundled file here).
  await Notifications.setNotificationChannelAsync("default", { name: "Orders", importance, vibrationPattern: [250, 150, 250, 150, 400] });
}

/** Ask permission, get the FCM token and POST /fcm-tokens/mobile/save. Resolves to the token or null. */
export function registerForPushNotifications() {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      await ensureAndroidChannel();
      let { status } = await Notifications.getPermissionsAsync();
      if (status !== "granted") ({ status } = await Notifications.requestPermissionsAsync());
      if (status !== "granted") return null;
      const { data: token } = await Notifications.getDevicePushTokenAsync();
      if (!token) return null;
      await store.set(KEYS.fcmToken(ROLE), token);
      await saveFcmToken(token);
      return token;
    } catch {
      return null;
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

export function subscribePushTokenRefresh() {
  const sub = Notifications.addPushTokenListener(async ({ data: token }) => {
    if (!token) return;
    await store.set(KEYS.fcmToken(ROLE), token);
    saveFcmToken(token).catch(() => {});
  });
  return () => sub.remove();
}

/** Tapping a push opens the feed, where the offer / trip is waiting. */
export function subscribeNotificationTaps() {
  const sub = Notifications.addNotificationResponseReceivedListener(() => router.navigate("/feed"));
  return () => sub.remove();
}

export const getStoredPushToken = () => store.get(KEYS.fcmToken(ROLE));

export async function unregisterPushDevice() {
  const token = await getStoredPushToken();
  if (token) await removeFcmToken(token).catch(() => {});
}
