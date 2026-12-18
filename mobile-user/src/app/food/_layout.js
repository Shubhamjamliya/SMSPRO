// Food module shell (web /food/user/* inside UserLayout): every Food screen needs a
// delivery location first, as LocationGuard does on the web.
import { Stack } from "expo-router";
import LocationGuard from "../../components/shell/LocationGuard";
import { useTheme } from "../../theme/ThemeContext";

export default function FoodLayout() {
  const { colors } = useTheme();
  return (
    <LocationGuard>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: "none",
          freezeOnBlur: true,
        }}
      />
    </LocationGuard>
  );
}
