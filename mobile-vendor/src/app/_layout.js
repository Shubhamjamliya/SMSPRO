import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider } from "../context/AuthContext";
import { ToastHost } from "../components/kit";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider defaultRole={null}>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false }} />
        <ToastHost />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
