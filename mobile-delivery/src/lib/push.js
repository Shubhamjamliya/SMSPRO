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

// Offer pushes from the backend target this channel (firebase.service DELIVERY_OFFER_CHANNEL).
export const ORDER_CHANNEL_ID = "new_orders";

export function configureNotificationHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
  // Create channels at startup so a push never lands before its channel exists.
  ensureAndroidChannels().catch(() => {});
}

async function ensureAndroidChannels() {
  if (Platform.OS !== "android") return;
  // eslint-disable-next-line import/namespace -- TS enum re-export
  const importance = Notifications.AndroidImportance.MAX;
  // eslint-disable-next-line import/namespace -- TS enum re-export
  const lockscreenVisibility = Notifications.AndroidNotificationVisibility.PUBLIC;
  // No `sound` key: the channel then uses the system default sound ("default" means a bundled file here).
  await Notifications.setNotificationChannelAsync("default", { name: "General", importance, vibrationPattern: [250, 150, 250, 150, 400] });
  // Android channels are immutable once created, so the ringing offer channel has its own id.
  // alert.mp3 is bundled into res/raw by the expo-notifications plugin `sounds` option.
  await Notifications.setNotificationChannelAsync(ORDER_CHANNEL_ID, {
    name: "New orders",
    importance,
    sound: "alert.mp3",
    vibrationPattern: [0, 500, 300, 500, 300, 500],
    lockscreenVisibility,
    bypassDnd: true,
  });
}

/** Ask permission, get the FCM token and POST /fcm-tokens/mobile/save. Resolves to the token or null. */
export function registerForPushNotifications() {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      await ensureAndroidChannels();
      let { status } = await Notifications.getPermissionsAsync();
      if (status !== "granted") ({ status } = await Notifications.requestPermissionsAsync());
      if (status !== "granted") {
        console.warn("[push] notification permission not granted");
        return null;
      }
      const { data: token } = await Notifications.getDevicePushTokenAsync();
      if (!token) return null;
      await store.set(KEYS.fcmToken(ROLE), token);
      await saveFcmToken(token);
      return token;
    } catch (err) {
      console.warn("[push] FCM registration failed:", err?.message || err);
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

const responseData = (response) => {
  const request = response?.notification?.request;
  // FCM data can sit on the content or, for tray taps, on the raw remote message.
  return { ...(request?.trigger?.remoteMessage?.data || {}), ...(request?.content?.data || {}) };
};

/**
 * Tapping a push opens the feed and hands its data to `onTap` so the offer popup can be
 * restored. Also handles the tap that cold-started the app (the listener misses that one).
 */
export function subscribeNotificationTaps(onTap) {
  const handle = (response) => {
    if (!response) return;
    router.navigate("/feed");
    onTap?.(responseData(response));
    Notifications.clearLastNotificationResponse?.();
  };
  try {
    handle(Notifications.getLastNotificationResponse?.());
  } catch {
    // ignore
  }
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}

export const getStoredPushToken = () => store.get(KEYS.fcmToken(ROLE));

export async function unregisterPushDevice() {
  const token = await getStoredPushToken();
  if (token) await removeFcmToken(token).catch(() => {});
}
