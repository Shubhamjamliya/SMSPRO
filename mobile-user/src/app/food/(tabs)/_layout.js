// Food's bottom-bar pages (Delivery, Dining, Under 250). The bar itself is ModuleNav in the root layout.
import { Tabs } from "expo-router";
import { useTheme } from "../../../theme/ThemeContext";

export default function TabsLayout() {
  const { colors } = useTheme();
  return (
    <Tabs
      tabBar={() => null}
      backBehavior="firstRoute"
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="dining" />
      <Tabs.Screen name="under-250" />
    </Tabs>
  );
}
