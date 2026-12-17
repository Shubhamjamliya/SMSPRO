// JS side of the SOS guard (Android only). In Expo Go, on iOS or on web the native
// module is missing: `available` is false and every call is a no-op.
import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";

const native = Platform.OS === "android" ? requireOptionalNativeModule("SosGuard") : null;

export const available = Boolean(native);

const IDLE = { armed: false, state: "stopped", activeSosId: null, lastError: null, ignoringBatteryOptimizations: false };

export function getState() {
  return native ? native.getState() : IDLE;
}
export function arm(apiBase, deviceKey) {
  native?.arm(apiBase, deviceKey);
}
export function disarm() {
  native?.disarm();
}
export function ensureRunning() {
  native?.ensureRunning();
}
export function triggerNow() {
  native?.triggerNow();
}
export function markSafe() {
  native?.markSafe();
}
export function requestIgnoreBatteryOptimizations() {
  native?.requestIgnoreBatteryOptimizations();
}
