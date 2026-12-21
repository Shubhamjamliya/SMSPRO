// Entry: sends the partner where the web's AuthPageGuard / ProtectedRoute would.
import { Redirect } from "expo-router";
import { View } from "react-native";
import { useAuth } from "../context/AuthContext";
import { copper } from "../theme/tokens";

export default function Index() {
  const { ready, isAuthenticated, onboarding } = useAuth();
  if (!ready) return <View style={{ flex: 1, backgroundColor: copper.bg }} />;
  if (!isAuthenticated) return <Redirect href="/login" />;
  if (onboarding) return <Redirect href={onboarding.needsRegistration ? "/signup" : "/verification"} />;
  return <Redirect href="/feed" />;
}
