// QR Security module-wide state (web modules/security/context/SecurityContext.jsx): the overview
// with its unread count, live alert toasts, and ticks that tell lists to reload. It is a small
// store rather than a context because the bottom bar sits outside the security routes.
import { router } from "expo-router";
import { useEffect, useSyncExternalStore } from "react";
import { Vibration } from "react-native";
import { securityApi } from "../../api/security";
import { useAuth } from "../../context/AuthContext";
import { subscribeToUserEvents } from "../../lib/socket";
import { toast } from "../ui/Toast";

const EMPTY = { overview: null, loading: true, error: null, unread: 0, alertTick: 0, driverTick: 0, familyTick: 0 };
let state = EMPTY;
const listeners = new Set();

function update(patch) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}
const bump = (key) => update({ [key]: state[key] + 1 });

export async function refreshSecurity() {
  try {
    const overview = await securityApi.overview();
    update({ overview, unread: overview?.unreadAlerts || 0, loading: false, error: null });
    return overview;
  } catch (error) {
    update({ loading: false, error });
    return null;
  }
}

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const useSecurity = () => useSyncExternalStore(subscribe, () => state);

const openAction = (label, path) => ({ label, onClick: () => router.push(path) });

const HANDLERS = {
  "security:alert": (p) => {
    bump("alertTick");
    refreshSecurity();
    if (!p?.title) return;
    const critical = p.severity === "critical";
    if (critical) Vibration.vibrate([0, 180, 220, 180]);
    (critical ? toast.error : toast)(p.title, {
      description: p.message,
      duration: critical ? 15000 : 6000,
      action: openAction("View", p.asDriver ? "/security/driver" : "/security/alerts"),
    });
  },
  "security:driver-update": (p) => {
    bump("driverTick");
    refreshSecurity();
    if (p?.title) toast(p.title, { description: p.message });
  },
  "security:duty-changed": () => {
    bump("driverTick");
    refreshSecurity();
  },
  "security:family-update": (p) => {
    bump("familyTick");
    if (p?.title) toast(p.title, { description: p.message, action: openAction("Open", "/security/family") });
  },
  "security:tag-review": (p) => {
    refreshSecurity();
    if (p?.title) (p.review === "rejected" ? toast.error : toast.success)(p.title, { description: p.message });
  },
  "security:driver-invite": (p) => {
    bump("driverTick");
    refreshSecurity();
    if (p?.title) toast(p.title, { description: p.message, action: openAction("Open", "/security/driver") });
  },
};

/** Mounted by the security layout while the customer is signed in. */
export function SecurityLive() {
  const { onLogout } = useAuth();
  useEffect(() => {
    refreshSecurity();
    return subscribeToUserEvents(HANDLERS);
  }, []);
  useEffect(() => onLogout(() => update(EMPTY)), [onLogout]);
  return null;
}
