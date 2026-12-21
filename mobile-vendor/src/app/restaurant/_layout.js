// Restaurant partner app (web /food/restaurant/*).
import { Stack } from "expo-router";
import { RoleTheme } from "../../components/kit";

export default function Layout() {
  return (
    <RoleTheme role="restaurant">
      <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }} />
    </RoleTheme>
  );
}
