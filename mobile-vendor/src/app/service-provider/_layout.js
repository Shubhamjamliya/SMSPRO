// Service provider app (web /service-provider/*): home-service professionals who do jobs themselves.
import { Stack } from "expo-router";
import { RoleTheme } from "../../components/kit";

export default function Layout() {
  return (
    <RoleTheme role="service_provider">
      <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }} />
    </RoleTheme>
  );
}
