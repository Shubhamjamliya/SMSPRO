// Signed-in restaurant area. A restaurant only gets a session once approved; a session issued at
// registration (still pending review) is sent to the pending screen.
import { useEffect, useState } from "react";
import { Redirect, Stack } from "expo-router";
import { Loader } from "../../../components/kit";
import { useAuth } from "../../../context/AuthContext";
import r from "../../../api/restaurant";

export default function RestaurantAppLayout() {
  const { ready, role, user, setUser } = useAuth();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (role !== "restaurant") return;
    r.getCurrent()
      .then((x) => x && setUser(x))
      .catch(() => {})
      .finally(() => setChecked(true));
  }, [role, setUser]);

  if (!ready) return <Loader />;
  if (role !== "restaurant") return <Redirect href="/restaurant/login" />;
  if (!checked && !user) return <Loader />;
  const status = String(user?.status || "").toLowerCase();
  if (status === "pending") return <Redirect href="/restaurant/pending" />;
  if (status === "onboarding" || status === "rejected") return <Redirect href="/restaurant/login" />;

  return <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }} />;
}
