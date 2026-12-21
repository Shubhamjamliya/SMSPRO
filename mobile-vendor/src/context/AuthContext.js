// Holds the signed-in role + user. Tokens live in SecureStore (see api/client.js).
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { clearTokens, onSessionExpired, setActiveRole, setTokens } from "../api/client";
import { KEYS, store } from "../storage";

const AuthContext = createContext(null);

export function AuthProvider({ children, defaultRole = null }) {
  const [ready, setReady] = useState(false);
  const [role, setRole] = useState(null);
  const [user, setUser] = useState(null);

  useEffect(() => {
    (async () => {
      const saved = defaultRole || (await store.get(KEYS.activeRole));
      if (saved) {
        const { accessToken } = await setActiveRole(saved);
        if (accessToken) {
          setRole(saved);
          setUser(await store.get(KEYS.user(saved)));
        }
      }
      setReady(true);
    })();
  }, [defaultRole]);

  const signOut = useCallback(async () => {
    await clearTokens();
    setUser(null);
    setRole(null);
  }, []);

  useEffect(() => {
    onSessionExpired(() => {
      setUser(null);
      setRole(null);
    });
  }, []);

  // Call after a successful verify-otp / login response.
  const signIn = useCallback(async (nextRole, { accessToken, refreshToken, user: nextUser }) => {
    await setActiveRole(nextRole);
    await setTokens({ accessToken, refreshToken });
    await store.set(KEYS.user(nextRole), nextUser || null);
    setRole(nextRole);
    setUser(nextUser || null);
  }, []);

  const value = useMemo(
    () => ({ ready, role, user, isAuthenticated: Boolean(role), signIn, signOut, setUser }),
    [ready, role, user, signIn, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
};
