// Holds the signed-in role + user. Tokens live in SecureStore (see api/client.js).
// `onboardingOnly` mirrors the web's delivery onboarding gate (utils/driverModuleAccess.js): the
// partner has an onboarding token but no approved module yet, so only verification/signup are open.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { clearTokens, getRefreshToken, onSessionExpired, setActiveRole, setTokens } from "../api/client";
import { logout as logoutRequest, updateAvailability } from "../api/delivery";
import { unregisterPushDevice } from "../lib/push";
import { KEYS, store } from "../storage";
import { useDeliveryStore } from "../store/deliveryStore";

const AuthContext = createContext(null);

export function AuthProvider({ children, defaultRole = null }) {
  const [ready, setReady] = useState(false);
  const [role, setRole] = useState(null);
  const [user, setUser] = useState(null);
  const [onboarding, setOnboarding] = useState(null);

  useEffect(() => {
    (async () => {
      const saved = defaultRole || (await store.get(KEYS.activeRole));
      if (saved) {
        const { accessToken } = await setActiveRole(saved);
        if (accessToken) {
          setRole(saved);
          setUser(await store.get(KEYS.user(saved)));
          setOnboarding(await store.get(KEYS.onboarding(saved)));
        }
      }
      setReady(true);
    })();
  }, [defaultRole]);

  const resetState = useCallback(() => {
    setUser(null);
    setRole(null);
    setOnboarding(null);
  }, []);

  const signOut = useCallback(async () => {
    const current = role;
    if (current && !onboarding) {
      await updateAvailability(false).catch(() => {});
      await unregisterPushDevice();
    }
    logoutRequest(getRefreshToken());
    useDeliveryStore.getState().setOnline(false);
    useDeliveryStore.getState().clearActiveOrder();
    await clearTokens();
    if (current) await store.remove(KEYS.onboarding(current));
    resetState();
  }, [role, onboarding, resetState]);

  useEffect(() => {
    onSessionExpired(resetState);
  }, [resetState]);

  /**
   * Call after a successful verify-otp response. Pass `onboarding` ({phone, enrollments, ...})
   * when the server gave an onboarding-only token; omit it for a full login.
   */
  const signIn = useCallback(async (nextRole, { accessToken, refreshToken, user: nextUser }, nextOnboarding = null) => {
    await setActiveRole(nextRole);
    await setTokens({ accessToken, refreshToken: refreshToken || null });
    await store.set(KEYS.user(nextRole), nextUser || null);
    await store.set(KEYS.onboarding(nextRole), nextOnboarding);
    setRole(nextRole);
    setUser(nextUser || null);
    setOnboarding(nextOnboarding);
  }, []);

  const updateOnboarding = useCallback(async (patch) => {
    if (!role) return;
    const next = patch ? { ...(onboarding || {}), ...patch } : null;
    await store.set(KEYS.onboarding(role), next);
    setOnboarding(next);
  }, [role, onboarding]);

  const value = useMemo(
    () => ({
      ready,
      role,
      user,
      onboarding,
      isAuthenticated: Boolean(role),
      onboardingOnly: Boolean(role && onboarding),
      signIn,
      signOut,
      setUser,
      updateOnboarding,
    }),
    [ready, role, user, onboarding, signIn, signOut, updateOnboarding],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
};
