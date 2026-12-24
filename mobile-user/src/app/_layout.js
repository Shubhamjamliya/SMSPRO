import {
  Inter_300Light,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  Inter_900Black,
  useFonts,
} from "@expo-google-fonts/inter";
import { Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold } from "@expo-google-fonts/manrope";
import {
  Outfit_400Regular,
  Outfit_500Medium,
  Outfit_600SemiBold,
  Outfit_700Bold,
  Outfit_800ExtraBold,
  Outfit_900Black,
} from "@expo-google-fonts/outfit";
import { router, Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import BrandSplash from "../components/shell/BrandSplash";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import ErrorScreen from "../components/shell/ErrorScreen";
import ModuleNav from "../components/shell/ModuleNav";
import NetworkGate from "../components/shell/NetworkGate";
import { SearchOverlayHost } from "../components/shell/SearchOverlay";
import { toast, Toaster } from "../components/ui/Toast";
import { AppProviders } from "../context/AppProviders";
import { useAuth } from "../context/AuthContext";
import { useUserNotifications } from "../context/UserNotificationContext";
import {
  addNotificationTapListener,
  configureNotificationHandler,
  registerForPushNotifications,
  subscribePushTokenRefresh,
} from "../lib/push";
import { startRadarBeacon } from "../lib/radarBeacon";
import { HardwareBackBinding } from "../navigation/back";
import { SosBinding } from "../screens/security/SosScreens";
import { toNativePath } from "../navigation/links";
import { useTheme } from "../theme/ThemeContext";

SplashScreen.preventAutoHideAsync();
configureNotificationHandler();

// useUserNotifications.js on web shows socket events as sonner toast.message();
// status and OTP toasts reuse a fixed id so a new one replaces the previous one.
const BANNER_TOAST_IDS = { order_status: "order-status-toast", drop_otp: "delivery-drop-otp-toast" };

function NotificationToastBinding() {
  const { banner } = useUserNotifications();
  useEffect(() => {
    if (!banner) return;
    const id = BANNER_TOAST_IDS[banner.kind];
    if (id) toast.dismiss(id);
    toast(banner.title, { id, description: banner.message, duration: banner.duration });
  }, [banner]);
  return null;
}

function PushBinding() {
  const { isAuthenticated } = useAuth();
  useEffect(() => {
    return addNotificationTapListener((webPath) => {
      const path = toNativePath(webPath);
      if (path) router.push(path);
    });
  }, []);
  useEffect(() => {
    if (!isAuthenticated) return undefined;
    registerForPushNotifications();
    return subscribePushTokenRefresh();
  }, [isAuthenticated]);
  // Anti-theft radar: where this phone last was, for the owner's Live Radar.
  useEffect(() => (isAuthenticated ? startRadarBeacon() : undefined), [isAuthenticated]);
  return null;
}

function RootStack() {
  const { colors } = useTheme();
  const { ready, isAuthenticated } = useAuth();
  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);
  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: "none",
          freezeOnBlur: true,
        }}
      />
      <ModuleNav />
      <HardwareBackBinding />
      <PushBinding />
      <SosBinding enabled={ready && isAuthenticated} />
      <NotificationToastBinding />
      <SearchOverlayHost />
      <Toaster />
      <NetworkGate />
      <BrandSplash />
    </>
  );
}

// Expo Router shows this instead of a blank screen when any route throws while rendering.
export const ErrorBoundary = ErrorScreen;

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_300Light,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    Inter_900Black,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
    Outfit_400Regular,
    Outfit_500Medium,
    Outfit_600SemiBold,
    Outfit_700Bold,
    Outfit_800ExtraBold,
    Outfit_900Black,
  });
  if (!fontsLoaded && !fontError) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppProviders>
          <RootStack />
        </AppProviders>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
