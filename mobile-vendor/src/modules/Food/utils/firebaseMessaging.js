// @native
// Registers this phone for a restaurant, seller or contractor login (POST /fcm-tokens/mobile/save).
import { localStorage, window } from "@/dom/browser";
import { getDeviceToken } from "@/core/native/push";
import apiClient from "@/services/api/axios";

const moduleOf = (pathname) => {
  if (pathname.startsWith("/food/restaurant")) return "restaurant";
  if (pathname.startsWith("/seller")) return "seller";
  if (pathname.startsWith("/contractor")) return "contractor";
  return null;
};
const accessTokenOf = (name) => localStorage.getItem(`${name}_accessToken`) || (name === "restaurant" ? null : localStorage.getItem(`auth_${name}`));

// One registration per login while the app is open.
const done = new Map();

export async function registerWebPushForCurrentModule(pathname = window.location.pathname, { force = false } = {}) {
  const name = moduleOf(pathname);
  const login = name && accessTokenOf(name);
  if (name && !login) done.delete(name); // logged out: the next login registers again
  if (!login || (!force && done.has(name))) return null;
  done.set(name, true);
  const token = await getDeviceToken();
  if (!token) { done.delete(name); return null; }
  try {
    await apiClient.post("/fcm-tokens/mobile/save", { token, platform: "mobile" }, { contextModule: name });
    return token;
  } catch {
    done.delete(name);
    return null;
  }
}
