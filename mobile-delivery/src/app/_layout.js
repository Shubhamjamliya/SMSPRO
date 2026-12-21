import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ToastHost } from "../components/kit";
import { AuthProvider } from "../context/AuthContext";
import { configureNotificationHandler } from "../lib/push";

configureNotificationHandler();

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider defaultRole={"delivery"}>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }} />
        <ToastHost />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
