// Signed-in contractor area. Mirrors the web ContractorProtectedRoute: approved contractors get
// the app; pending ones the status screen; onboarding / rejected ones the registration.
import { useEffect, useState } from "react";
import { Redirect, Stack, usePathname } from "expo-router";
import { Loader } from "../../../components/kit";
import { useAuth } from "../../../context/AuthContext";
import c from "../../../api/contractor";

export default function ContractorAppLayout() {
  const { ready, role, user, setUser } = useAuth();
  const pathname = usePathname();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (role !== "contractor") return;
    c.getMe()
      .then((me) => me && setUser(me))
      .catch(() => {})
      .finally(() => setChecked(true));
  }, [role, setUser]);

  if (!ready) return <Loader />;
  if (role !== "contractor") return <Redirect href="/contractor/login" />;
  if (!checked && !user) return <Loader />;

  const status = String(user?.status || "").toLowerCase();
  const target = status === "approved" ? null : status === "pending_approval" ? "/contractor/status" : "/contractor/register";
  const onGate = pathname.startsWith("/contractor/status") || pathname.startsWith("/contractor/register");
  if (target && !pathname.startsWith(target)) return <Redirect href={target} />;
  if (!target && onGate) return <Redirect href="/contractor" />;

  return <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }} />;
}
