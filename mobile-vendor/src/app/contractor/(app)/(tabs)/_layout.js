// Contractor bottom tabs: Dashboard, Site visits, Projects, More.
import { Tabs } from "expo-router";
import { Briefcase, HardHat, LayoutDashboard, Menu } from "lucide-react-native";
import { useRoleTheme } from "../../../../components/kit";

export default function ContractorTabs() {
  const theme = useRoleTheme();
  const icon = (Icon) => {
    const TabIcon = ({ color, size }) => <Icon color={color} size={size} />;
    return TabIcon;
  };
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: theme.primary }}>
      <Tabs.Screen name="index" options={{ title: "Dashboard", tabBarIcon: icon(LayoutDashboard) }} />
      <Tabs.Screen name="package-requests" options={{ title: "Site visits", tabBarIcon: icon(HardHat) }} />
      <Tabs.Screen name="projects" options={{ title: "Projects", tabBarIcon: icon(Briefcase) }} />
      <Tabs.Screen name="more" options={{ title: "More", tabBarIcon: icon(Menu) }} />
    </Tabs>
  );
}
