// @native
// FCM push: replaces the web's firebaseMessaging.js, pushNotificationService.js and service
// worker. The backend sends on channel "default"; tapping a notification opens its `link`.
import * as Notifications from "expo-notifications";
import { localStorage } from "@/dom/browser";

const CHANNEL = "default";
const ORDER_CHANNEL = "partner_orders";
const TOKEN_KEY = "partner_push_device";
let asking = null;
let warned = false;

export function configureNotificationHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
  // Channels exist from the first launch, so a push that arrives while the app is closed
  // always finds its channel and its sound.
  ensureChannels().catch(() => {});
}

// "partner_orders": new orders and booking requests ring with the same alert the app plays when
// open (the backend targets it). A new id because Android never changes a channel's sound once
// a phone has created it.
async function ensureChannels() {
  // eslint-disable-next-line import/namespace -- re-exported from a TS enum
  const { AndroidImportance, AndroidNotificationVisibility } = Notifications;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: "Orders and bookings",
    importance: AndroidImportance.HIGH,
    sound: "zomato_sms.mp3",
    vibrationPattern: [200, 100, 200, 100, 300],
  });
  await Notifications.setNotificationChannelAsync(ORDER_CHANNEL, {
    name: "New orders and booking requests",
    importance: AndroidImportance.MAX,
    sound: "order_alert.mp3",
    vibrationPattern: [0, 500, 300, 500, 300, 500],
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
  });
}

/** Ask permission (first use only) and return this phone's FCM token, or null. */
export function getDeviceToken() {
  asking ??= (async () => {
    try {
      await ensureChannels();
      let { status, canAskAgain } = await Notifications.getPermissionsAsync();
      if (status !== "granted" && canAskAgain) ({ status } = await Notifications.requestPermissionsAsync());
      if (status !== "granted") return null;
      const { data } = await Notifications.getDevicePushTokenAsync();
      if (data) localStorage.setItem(TOKEN_KEY, data);
      return data || null;
    } catch (err) {
      if (!warned && __DEV__) console.log("[push] unavailable:", err?.message);
      warned = true;
      return null;
    } finally {
      asking = null;
    }
  })();
  return asking;
}
export const savedDeviceToken = () => localStorage.getItem(TOKEN_KEY);

/** FCM rotated the token. Returns an unsubscribe. */
export function onDeviceToken(fn) {
  const sub = Notifications.addPushTokenListener(({ data }) => {
    // Reading the token fires this event too; only a token that really changed counts.
    if (!data || asking || data === savedDeviceToken()) return;
    localStorage.setItem(TOKEN_KEY, data);
    fn(data);
  });
  return () => sub.remove();
}

const dataOf = (response) => {
  const request = response?.notification?.request;
  return { ...request?.trigger?.remoteMessage?.data, ...request?.content?.data };
};
/** The service worker's rule: link, click_action, targetUrl; app paths only. */
const targetOf = (data) => {
  const raw = String(data.link || data.click_action || data.targetUrl || "");
  return raw.startsWith("/") ? raw : null;
};

/** Open the page a tapped notification points to, including the tap that started the app. */
export function onNotificationTap(open) {
  let last = null;
  const handle = (response) => {
    const id = response?.notification?.request?.identifier;
    if (!response || (id && id === last)) return;
    last = id;
    const target = targetOf(dataOf(response));
    if (target) open(target);
  };
  handle(Notifications.getLastNotificationResponse());
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}
