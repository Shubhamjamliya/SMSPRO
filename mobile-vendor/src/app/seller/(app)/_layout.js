// Signed-in seller area. Mirrors the web SellerAccessRouter: refresh the profile, then send an
// unapproved seller to onboarding (not submitted / draft) or the pending screen.
import { useEffect, useState } from "react";
import { Redirect, Stack, usePathname } from "expo-router";
import { Loader } from "../../../components/kit";
import { useAuth } from "../../../context/AuthContext";
import seller from "../../../api/seller";

export const sellerAccess = (u) => {
  const approved = u?.approved !== false && (!u?.approvalStatus || u.approvalStatus === "approved");
  const submitted = u?.onboardingSubmitted === true;
  return { approved, needsOnboarding: !approved && (!submitted || u?.approvalStatus === "draft") };
};

export default function SellerAppLayout() {
  const { ready, role, user, setUser } = useAuth();
  const pathname = usePathname();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (role !== "seller") return;
    seller
      .getProfile()
      .then((p) => p && setUser(p))
      .catch(() => {})
      .finally(() => setChecked(true));
  }, [role, setUser]);

  if (!ready) return <Loader />;
  if (role !== "seller") return <Redirect href="/seller/login" />;
  if (!checked && !user) return <Loader />;

  const { approved, needsOnboarding } = sellerAccess(user);
  const onGate = pathname.startsWith("/seller/onboarding") || pathname.startsWith("/seller/pending");
  if (!approved && !onGate) return <Redirect href={needsOnboarding ? "/seller/onboarding" : "/seller/pending"} />;
  if (approved && onGate) return <Redirect href="/seller" />;

  return <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }} />;
}
