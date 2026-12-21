// Web localStorage replacement: SecureStore for tokens, AsyncStorage for the rest.
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

const PREFIX = "smspro:v1:";

export const secure = {
  async get(key) {
    try {
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },
  async set(key, value) {
    if (value === null || value === undefined || value === "") {
      await SecureStore.deleteItemAsync(key).catch(() => {});
      return;
    }
    await SecureStore.setItemAsync(key, String(value));
  },
  async remove(key) {
    await SecureStore.deleteItemAsync(key).catch(() => {});
  },
};

export const store = {
  async get(key, fallback = null) {
    try {
      const raw = await AsyncStorage.getItem(PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  async set(key, value) {
    try {
      if (value === undefined || value === null) await AsyncStorage.removeItem(PREFIX + key);
      else await AsyncStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      // Storage is a cache; a failed write must not break the screen.
    }
  },
  async remove(key) {
    await AsyncStorage.removeItem(PREFIX + key).catch(() => {});
  },
};

// Token keys are per role, mirroring the web's <role>_accessToken names.
export const KEYS = {
  accessToken: (role) => `${role}_accessToken`,
  refreshToken: (role) => `${role}_refreshToken`,
  user: (role) => `auth:user:${role}`,
  onboarding: (role) => `auth:onboarding:${role}`,
  settings: "settings:public",
  activeRole: "auth:activeRole",
  theme: "appTheme",
  location: "location:current",
  fcmToken: (role) => `auth-meta:fcm:${role}`,
};
