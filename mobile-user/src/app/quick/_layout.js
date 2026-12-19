// Groceries (web /quick/*). Browsing is public; cart, checkout and orders sign in on demand.
import { Stack } from "expo-router";
import { ModuleTheme } from "../../components/kit";
import { QuickProvider } from "../../context/QuickContext";

export default function Layout() {
  return (
    <ModuleTheme module="quickCommerce">
      <QuickProvider>
        <Stack screenOptions={{ headerShown: false, animation: "none", freezeOnBlur: true }} />
      </QuickProvider>
    </ModuleTheme>
  );
}
