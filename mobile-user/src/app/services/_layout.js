// Home Services (web /services/*). Browsing is public; cart, checkout and bookings sign in on demand.
import { Stack } from "expo-router";
import { ModuleTheme } from "../../components/kit";

export default function Layout() {
  return (
    <ModuleTheme module="serviceProvider">
      <Stack screenOptions={{ headerShown: false, animation: "none", freezeOnBlur: true }} />
    </ModuleTheme>
  );
}
