// Groceries (web /quick/*). Browsing is public; cart, checkout and orders sign in on demand.
import { Stack } from "expo-router";
import { ModuleTheme } from "../../components/kit";

export default function Layout() {
  return (
    <ModuleTheme module="quickCommerce">
      <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }} />
    </ModuleTheme>
  );
}
