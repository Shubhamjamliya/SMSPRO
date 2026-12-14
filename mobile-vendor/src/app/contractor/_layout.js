// Contractor app (web /contractor/*): construction and AMC contractors.
import { Stack } from "expo-router";
import { RoleTheme } from "../../components/kit";

export default function Layout() {
  return (
    <RoleTheme role="contractor">
      <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }} />
    </RoleTheme>
  );
}
