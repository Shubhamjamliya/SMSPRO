// Anti-theft radar: tells the server where this phone is, so the owner can find it
// from another phone (Frontend /radar, after the email + password login on their QR).
//
// It reports when the app opens or comes back to the front, and when a silent
// "security_ping" push arrives — also with the app closed: expo-notifications
// wakes the JS in the background and runs RADAR_TASK, which reports without
// showing anything. A location with the app closed needs the "Allow all the time"
// permission (asked when SOS is set up); without it the report still carries the
// battery, and the radar keeps the last known location.
import * as Battery from "expo-battery";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import * as TaskManager from "expo-task-manager";
import { AppState, Platform } from "react-native";
import api, { getAccessToken, loadTokens } from "../api/client";
import { store } from "../storage";

const RADAR_TASK = "smspro-radar-ping";
const DEVICE_ID_KEY = "security:radar-device-id";
const REPORT_EVERY_MS = 60_000; // app-open reports; a ping always reports
const FIX_TIMEOUT_MS = 12_000;

/** Silent radar commands. They must never show a notification. */
export const RADAR_PUSH_TYPES = ["security_ping", "security_lost_mode"];

const parse = (v) => {
  if (!v || typeof v !== "string") return v && typeof v === "object" ? v : null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
};

/** The data of a push, wherever expo-notifications put it (foreground listener or background task). */
export const pushData = (n) => {
  const candidates = [
    n?.request?.content?.data,
    n?.request?.trigger?.remoteMessage?.data,
    n?.data,
    parse(n?.data?.dataString),
    parse(n?.data?.body),
    parse(n?.data?.data),
    n,
  ];
  return candidates.find((c) => c && typeof c === "object" && typeof c.type === "string") || {};
};

async function deviceId() {
  let id = await store.get(DEVICE_ID_KEY);
  if (!id) {
    id = `${Platform.OS}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    await store.set(DEVICE_ID_KEY, id);
  }
  return id;
}

const model = () => {
  const c = Platform.constants || {};
  return [c.Brand, c.Model].filter(Boolean).join(" ").slice(0, 80) || (Platform.OS === "ios" ? "iPhone" : "Phone");
};

const withTimeout = (promise, ms) => Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve(null), ms))]);

async function battery() {
  try {
    const [level, state] = await Promise.all([Battery.getBatteryLevelAsync(), Battery.getBatteryStateAsync()]);
    return {
      battery: level >= 0 ? Math.round(level * 100) : null,
      charging: state === Battery.BatteryState.CHARGING || state === Battery.BatteryState.FULL,
    };
  } catch {
    return {};
  }
}

async function currentFix(fresh) {
  const { status } = await Location.getForegroundPermissionsAsync();
  if (status !== "granted") return null;
  let pos = fresh ? null : await Location.getLastKnownPositionAsync({ maxAge: REPORT_EVERY_MS }).catch(() => null);
  if (!pos) pos = await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), FIX_TIMEOUT_MS).catch(() => null);
  // No fresh fix (closed app without background permission, or indoors): an older one beats none.
  if (!pos) pos = await Location.getLastKnownPositionAsync().catch(() => null);
  if (!pos?.coords) return null;
  const { latitude, longitude, accuracy } = pos.coords;
  return { lat: latitude, lng: longitude, accuracy, source: accuracy != null && accuracy <= 100 ? "gps" : "network", at: new Date(pos.timestamp || Date.now()).toISOString() };
}

let lastReport = 0;
let inFlight = null;

export function reportToRadar({ fresh = false } = {}) {
  if (inFlight) return inFlight;
  if (!fresh && Date.now() - lastReport < REPORT_EVERY_MS) return Promise.resolve(null);
  inFlight = (async () => {
    try {
      // Woken in the background, the app has not loaded its session yet.
      if (!getAccessToken()) await loadTokens();
      if (!getAccessToken()) return null; // signed out: nothing to report for
      const [fix, power] = await Promise.all([currentFix(fresh), battery()]);
      const body = { deviceId: await deviceId(), platform: Platform.OS === "ios" ? "ios" : "android", model: model(), ...power, ...(fix || {}) };
      const res = await api.post("/security/device/telemetry", body);
      lastReport = Date.now();
      return res?.data ?? res;
    } catch {
      return null; // offline: the next open or ping tries again
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

// Runs with the app in the background or closed. Must be defined when the JS
// bundle loads, so index.js imports this file before the router.
TaskManager.defineTask(RADAR_TASK, async ({ data, error }) => {
  if (error) return;
  if (pushData(data).type === "security_ping") await reportToRadar({ fresh: true });
});

/** Start reporting for a signed-in user. Returns a cleanup. */
export function startRadarBeacon() {
  Notifications.registerTaskAsync(RADAR_TASK).catch(() => {});
  reportToRadar();
  const appState = AppState.addEventListener("change", (s) => {
    if (s === "active") reportToRadar();
  });
  // In the foreground the background task does not run; this listener answers instead.
  const pushes = Notifications.addNotificationReceivedListener((n) => {
    if (pushData(n).type === "security_ping") reportToRadar({ fresh: true });
  });
  return () => {
    appState.remove();
    pushes.remove();
  };
}
