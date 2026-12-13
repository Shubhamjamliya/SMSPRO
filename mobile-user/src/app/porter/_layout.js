// Porter (web /porter/*): browsing is open; booking and tracking need a signed-in customer
// (each booking action sends the user to login with a return path).
import { Stack } from "expo-router";
import { ModuleTheme } from "../../components/kit";
import { PorterProvider } from "../../context/PorterContext";
import Protected from "../../navigation/Protected";

export default function Layout() {
  return (
    <ModuleTheme module="porter">
      <PorterProvider>
        <Protected>
          <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }} />
        </Protected>
      </PorterProvider>
    </ModuleTheme>
  );
}
