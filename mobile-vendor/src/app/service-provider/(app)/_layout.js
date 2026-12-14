// Signed-in service-provider area. Mirrors the web VerificationPage routing: approved providers get
// the app; missing documents go to verification; submitted ones wait on the pending screen.
import { useEffect, useState } from "react";
import { Redirect, Stack, usePathname } from "expo-router";
import { Loader } from "../../../components/kit";
import { useAuth } from "../../../context/AuthContext";
import sp from "../../../api/serviceProvider";
import { providerGate } from "../../../screens/serviceProvider/spShared";

export default function ServiceProviderAppLayout() {
  const { ready, role, user, setUser } = useAuth();
  const pathname = usePathname();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (role !== "service_provider") return;
    sp.getProfile()
      .then((me) => me && setUser(me))
      .catch(() => {})
      .finally(() => setChecked(true));
  }, [role, setUser]);

  if (!ready) return <Loader />;
  if (role !== "service_provider") return <Redirect href="/service-provider/login" />;
  if (!checked) return <Loader />;

  const gate = providerGate(user);
  const target = gate ? `/service-provider/${gate}` : null;
  const onGate = pathname.startsWith("/service-provider/verification") || pathname.startsWith("/service-provider/pending");
  if (target && !pathname.startsWith(target)) return <Redirect href={target} />;
  if (!target && onGate) return <Redirect href="/service-provider" />;

  return <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }} />;
}
