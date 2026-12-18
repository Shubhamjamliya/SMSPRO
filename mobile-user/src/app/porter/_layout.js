// Porter (web /porter/*): home and choosing the route are open; prices, booking and trips need a
// signed-in customer, so those routes are wrapped one by one.
import { Stack } from "expo-router";
import { ModuleTheme } from "../../components/kit";
import { PorterProvider } from "../../context/PorterContext";

export default function Layout() {
  return (
    <ModuleTheme module="porter">
      <PorterProvider>
        <Stack screenOptions={{ headerShown: false, animation: "none", freezeOnBlur: true }} />
      </PorterProvider>
    </ModuleTheme>
  );
}
