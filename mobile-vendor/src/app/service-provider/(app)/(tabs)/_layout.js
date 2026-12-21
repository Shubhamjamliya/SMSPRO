// Service provider bottom tabs: Dashboard, Jobs, Wallet, More.
import { Tabs } from "expo-router";
import { Briefcase, LayoutDashboard, Menu, Wallet } from "lucide-react-native";
import { useRoleTheme } from "../../../../components/kit";

export default function ServiceProviderTabs() {
  const theme = useRoleTheme();
  const icon = (Icon) => {
    const TabIcon = ({ color, size }) => <Icon color={color} size={size} />;
    return TabIcon;
  };
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: theme.primary }}>
      <Tabs.Screen name="index" options={{ title: "Dashboard", tabBarIcon: icon(LayoutDashboard) }} />
      <Tabs.Screen name="bookings" options={{ title: "Jobs", tabBarIcon: icon(Briefcase) }} />
      <Tabs.Screen name="wallet" options={{ title: "Wallet", tabBarIcon: icon(Wallet) }} />
      <Tabs.Screen name="more" options={{ title: "More", tabBarIcon: icon(Menu) }} />
    </Tabs>
  );
}
