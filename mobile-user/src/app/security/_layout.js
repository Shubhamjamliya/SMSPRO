// QR Security (web /security/*): signed-in customers only.
import { Stack } from "expo-router";
import { ModuleTheme } from "../../components/kit";
import { SecurityLive } from "../../components/shell/securityStore";
import Protected from "../../navigation/Protected";

export default function Layout() {
  return (
    <ModuleTheme module="security">
      <Protected>
        <SecurityLive />
        <Stack screenOptions={{ headerShown: false, animation: "none", freezeOnBlur: true }} />
      </Protected>
    </ModuleTheme>
  );
}
