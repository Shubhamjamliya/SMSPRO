// Signed-in partner area: the web's ProtectedRoute. Tabs live in (tabs); detail pages stack on top.
import { Redirect, Stack } from "expo-router";
import { useAuth } from "../../context/AuthContext";
import { DriverProvider } from "../../context/DriverContext";

export default function AppLayout() {
  const { ready, isAuthenticated, onboarding } = useAuth();
  if (!ready) return null;
  if (!isAuthenticated) return <Redirect href="/login" />;
  // Onboarding-only partners cannot reach the dashboard (web ProtectedRoute gate).
  if (onboarding) return <Redirect href={onboarding.needsRegistration ? "/signup" : "/verification"} />;
  return (
    <DriverProvider>
      <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }} />
    </DriverProvider>
  );
}
