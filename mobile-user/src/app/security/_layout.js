// QR Security (web /security/*): signed-in customers only.
import { Stack } from "expo-router";
import { ModuleTheme } from "../../components/kit";
import Protected from "../../navigation/Protected";

export default function Layout() {
  return (
    <ModuleTheme module="security">
      <Protected>
        <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }} />
      </Protected>
    </ModuleTheme>
  );
}
