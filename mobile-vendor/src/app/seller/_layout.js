// Seller app (web /seller/*): Quick Commerce shop owners.
import { Stack } from "expo-router";
import { RoleTheme } from "../../components/kit";

export default function Layout() {
  return (
    <RoleTheme role="seller">
      <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }} />
    </RoleTheme>
  );
}
