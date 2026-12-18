// AMC module (web /amc/*, AmcGate): signed-in customers only.
import { Stack } from "expo-router";
import { ModuleTheme } from "../../components/kit";
import Protected from "../../navigation/Protected";

export default function Layout() {
  return (
    <ModuleTheme module="amc">
      <Protected>
        <Stack screenOptions={{ headerShown: false, animation: "none", freezeOnBlur: true }} />
      </Protected>
    </ModuleTheme>
  );
}
