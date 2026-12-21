// Construction module (web /construction/*): every page needs a signed-in customer.
import { Stack } from "expo-router";
import { ModuleTheme } from "../../components/kit";
import Protected from "../../navigation/Protected";

export default function Layout() {
  return (
    <ModuleTheme module="construction">
      <Protected>
        <Stack screenOptions={{ headerShown: false, animation: "none", freezeOnBlur: true }} />
      </Protected>
    </ModuleTheme>
  );
}
