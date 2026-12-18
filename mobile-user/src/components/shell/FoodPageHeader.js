// Header of the Under 250 and Dining pages (Under250Banner.jsx): delivery address on the left,
// wallet and cart on the right.
import { router } from "expo-router";
import { ChevronDown, MapPin, ShoppingCart, Wallet } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../context/AuthContext";
import { useCart } from "../../context/CartContext";
import { useAppLocation } from "../../context/LocationContext";
import { tw } from "../../theme/tokens";
import Text from "../ui/Text";
import { locationDisplay } from "./ModuleHeader";

export default function FoodPageHeader({ path, children }) {
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useAuth();
  const { location } = useAppLocation();
  const { itemCount } = useCart();
  const { title, subtitle } = locationDisplay(location);
  const openWallet = () => router.push(isAuthenticated ? "/wallet?from=food" : { pathname: "/login", params: { from: "/wallet?from=food" } });
  return (
    <View style={[styles.bar, { paddingTop: insets.top + 12 }]}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Change delivery location"
          onPress={() => router.push({ pathname: "/address-selector", params: { from: path } })}
          style={styles.location}
        >
          <View style={styles.pin}>
            <MapPin size={16} color="#FF6A00" strokeWidth={2.5} />
          </View>
          <View style={{ flexShrink: 1 }}>
            <View style={styles.titleRow}>
              <Text numberOfLines={1} style={styles.title}>{title}</Text>
              <ChevronDown size={14} color={tw.gray900} strokeWidth={2.5} style={{ opacity: 0.7 }} />
            </View>
            <Text numberOfLines={1} style={styles.subtitle}>{subtitle}</Text>
          </View>
        </Pressable>
        <View style={styles.actions}>
          <Pressable accessibilityLabel="Wallet" onPress={openWallet} style={styles.button}>
            <Wallet size={20} color={tw.gray700} />
          </Pressable>
          <Pressable accessibilityLabel="Cart" onPress={() => router.push("/food/cart")} style={styles.button}>
            <ShoppingCart size={20} color={tw.gray700} />
            {itemCount > 0 ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{itemCount > 99 ? "99+" : itemCount}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: "#ffffff", borderBottomWidth: 1, borderBottomColor: tw.gray100, paddingHorizontal: 16, paddingBottom: 10 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  location: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8 },
  pin: { width: 32, height: 32, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,106,0,0.15)" },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 2 },
  title: { flexShrink: 1, maxWidth: 150, fontSize: 14, lineHeight: 20, fontWeight: "800", color: tw.gray900 },
  subtitle: { maxWidth: 170, fontSize: 10, lineHeight: 15, marginTop: 2, color: tw.gray500 },
  actions: { flexDirection: "row", alignItems: "center", gap: 8 },
  button: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: tw.gray100 },
  badge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 3,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: tw.red500,
    borderWidth: 2,
    borderColor: "#ffffff",
  },
  badgeText: { fontSize: 10, lineHeight: 13, fontWeight: "700", color: "#ffffff" },
});
