// @native
// Push registration for service providers.
import { getDeviceToken } from "@/core/native/push";
import api from "@/modules/homeService/services/api";
import { hsLocal } from "@/modules/homeService/lib/storage";

const KEY = "fcm_token_vendor_mobile";

export async function registerFCMToken(userType = "vendor", forceUpdate = false) {
  try {
    const token = await getDeviceToken();
    if (!token) return null;
    if (hsLocal.getItem(KEY) === token && !forceUpdate) return token;
    if (!hsLocal.getItem("vendorAccessToken")) return null;
    const res = await api.post("/vendors/fcm-tokens/save", { token, platform: "mobile" });
    if (res.status < 200 || res.status >= 300) return null;
    hsLocal.setItem(KEY, token);
    return token;
  } catch {
    return null;
  }
}

export async function removeFCMToken() {
  const token = hsLocal.getItem(KEY);
  if (!token) return;
  try {
    if (hsLocal.getItem("vendorAccessToken")) await api.delete("/vendors/fcm-tokens/remove", { data: { token, platform: "mobile" } });
  } catch {
    // Logging out continues without it.
  } finally {
    hsLocal.removeItem(KEY);
  }
}
