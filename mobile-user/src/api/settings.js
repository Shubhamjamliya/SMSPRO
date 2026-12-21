// Public business settings (GET /common/settings/public). Mirrors
// Frontend/src/modules/common/utils/businessSettings.js + enabledModules.js.
import api from "./client";
import { store } from "../storage";

const CACHE_KEY = "settings/business";

export const DEFAULT_ENABLED_MODULES = {
  food: true,
  quickCommerce: true,
  porter: true,
  taxi: true,
  serviceProvider: true,
  // Ships OFF on the web too, until the module passes acceptance.
  construction: false,
  security: true,
  amc: true,
};

export function normalizeEnabledModules(modules) {
  const result = { ...DEFAULT_ENABLED_MODULES };
  if (modules && typeof modules === "object") {
    for (const [key, value] of Object.entries(modules)) result[key] = value !== false;
  }
  return result;
}

export const getCachedSettings = () => store.get(CACHE_KEY);

export async function loadBusinessSettings() {
  const res = await api.get("/common/settings/public", { skipAuthRefresh: true });
  const settings = res?.data ?? res;
  if (settings) await store.set(CACHE_KEY, settings);
  return settings;
}
