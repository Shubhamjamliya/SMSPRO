import "@/shell/quiet";
import { router, Stack } from "expo-router";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { BackHandler } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider } from "@/core/context/AuthContext";
import { SettingsProvider } from "@/core/context/SettingsContext";
import { configureNotificationHandler, onDeviceToken, onNotificationTap } from "@/core/native/push";
import { Event, localStorage, window } from "@/dom/browser";
import { RouteContext } from "@/dom/context";
import { fullPath, homeOf } from "@/dom/navigation";
import { PromptHost } from "@/dom/prompt";
import { useRouteValue } from "@/dom/router";
import { hydrateStorage } from "@/dom/storage";
import { Toaster } from "@/dom/toast";
import { registerWebPushForCurrentModule } from "@/modules/Food/utils/firebaseMessaging";
import { registerFCMToken } from "@/modules/homeService/services/pushNotificationService";
import { ToastProvider } from "@/shared/components/ui/Toast";
import BrandSplash from "@/shell/BrandSplash";
import ErrorScreen from "@/shell/ErrorScreen";
import NetworkGate, { installNetworkWatch } from "@/shell/NetworkGate";
import { LAST_ROLE_KEY, roleOf } from "@/shell/Start";
import { FONT_FILES } from "@/theme/fonts";

if (process.env.EXPO_PUBLIC_QUIET) require("react-native").LogBox.ignoreAllLogs(); // TEMP
SplashScreen.preventAutoHideAsync();
configureNotificationHandler();
installNetworkWatch();

// Expo Router shows this instead of a blank screen when a page throws while rendering.
export const ErrorBoundary = ErrorScreen;

const HOMES = ["/partners", "/food/restaurant", "/seller", "/service-provider/dashboard", "/contractor/dashboard"];

/** Address changes, the back button and push taps, for the whole app. */
function Bindings({ pathname }) {
  const path = useRef(pathname);
  useLayoutEffect(() => {
    path.current = pathname;
    const role = roleOf(pathname);
    if (role) localStorage.setItem(LAST_ROLE_KEY, role);
    window.dispatchEvent(new Event("popstate"));
    registerWebPushForCurrentModule(pathname);
  }, [pathname]);

  useEffect(() => {
    // Open dialogs and sheets handle back first; here it is one page back, and out of a home page.
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (HOMES.includes(path.current)) { BackHandler.exitApp(); return true; }
      if (router.canGoBack()) return false;
      router.replace(homeOf(path.current));
      return true;
    });
    const taps = onNotificationTap((target) => router.push(fullPath(target)));
    const tokens = onDeviceToken(() => {
      if (roleOf(path.current) === "provider") registerFCMToken("vendor", true);
      else registerWebPushForCurrentModule(path.current, { force: true });
    });
    return () => { back.remove(); taps(); tokens(); };
  }, []);
  return null;
}

function App() {
  const route = useRouteValue();
  useEffect(() => { SplashScreen.hide(); }, []);
  return (
    <RouteContext.Provider value={route}>
      <AuthProvider>
        <SettingsProvider>
          <ToastProvider>
            <Stack screenOptions={{ headerShown: false, animation: "none", contentStyle: { backgroundColor: "#FFFFFF" } }} />
            <Bindings pathname={route.pathname} />
          </ToastProvider>
        </SettingsProvider>
      </AuthProvider>
    </RouteContext.Provider>
  );
}

export default function RootLayout() {
  const [fonts, fontError] = useFonts(FONT_FILES);
  const [stored, setStored] = useState(false);
  useEffect(() => { hydrateStorage().finally(() => setStored(true)); }, []);
  if (!stored || (!fonts && !fontError)) return null;
  return (
      <SafeAreaProvider>
        <App />
        <Toaster />
        <PromptHost />
        <NetworkGate />
        <BrandSplash />
      </SafeAreaProvider>
  );
}
