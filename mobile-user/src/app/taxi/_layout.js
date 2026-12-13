// Taxi (web /taxi/*). Booking and rides need a signed-in rider.
import { Stack } from "expo-router";
import { ModuleTheme } from "../../components/kit";

export default function Layout() {
  return (
    <ModuleTheme module="taxi">
      <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }} />
    </ModuleTheme>
  );
}
