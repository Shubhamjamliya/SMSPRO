// Web logout order: forget this phone's push token, end the session, then show the login page on
// top of the home screen.
import { router } from "expo-router";
import { useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import { unregisterPushDevice } from "../lib/push";

export default function useSignOut() {
  const { logout } = useAuth();
  return useCallback(async () => {
    await unregisterPushDevice().catch(() => {});
    await logout().catch(() => {});
    router.dismissTo("/");
    router.push("/login");
  }, [logout]);
}
