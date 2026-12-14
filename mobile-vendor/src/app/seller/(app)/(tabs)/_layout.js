// Seller bottom tabs (web DashboardLayout nav: Dashboard, Orders, Products, More).
import { Tabs } from "expo-router";
import { LayoutDashboard, Menu, Package, ShoppingBag } from "lucide-react-native";
import { useRoleTheme } from "../../../../components/kit";

export default function SellerTabs() {
  const theme = useRoleTheme();
  const icon = (Icon) => {
    const TabIcon = ({ color, size }) => <Icon color={color} size={size} />;
    return TabIcon;
  };
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: theme.primary }}>
      <Tabs.Screen name="index" options={{ title: "Dashboard", tabBarIcon: icon(LayoutDashboard) }} />
      <Tabs.Screen name="orders" options={{ title: "Orders", tabBarIcon: icon(ShoppingBag) }} />
      <Tabs.Screen name="products" options={{ title: "Products", tabBarIcon: icon(Package) }} />
      <Tabs.Screen name="more" options={{ title: "More", tabBarIcon: icon(Menu) }} />
    </Tabs>
  );
}
