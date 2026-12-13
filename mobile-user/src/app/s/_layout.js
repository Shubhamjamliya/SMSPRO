// Public QR scan pages (web /s/:code): no login needed.
import { Stack } from "expo-router";
import { ModuleTheme } from "../../components/kit";

export default function Layout() {
  return (
    <ModuleTheme module="security">
      <Stack screenOptions={{ headerShown: false }} />
    </ModuleTheme>
  );
}
