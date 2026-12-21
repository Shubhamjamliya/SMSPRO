// Web /food/delivery/signup/* (details -> address -> documents -> review), sharing one draft.
import { Redirect, Stack } from "expo-router";
import { useAuth } from "../../context/AuthContext";
import { SignupProvider } from "../../context/SignupContext";

export default function SignupLayout() {
  const { ready, isAuthenticated } = useAuth();
  if (!ready) return null;
  if (!isAuthenticated) return <Redirect href="/login" />;
  return (
    <SignupProvider>
      <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }} />
    </SignupProvider>
  );
}
