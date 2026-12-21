// Floating "MENU" button of the restaurant page; it sits higher while the cart pill is showing.
import { Utensils } from "lucide-react-native";
import { Pressable, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../ui";

export function MenuFab({ itemCount, onPress }) {
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel="Open menu categories"
      style={({ pressed }) => [
        styles.fab,
        { bottom: (itemCount > 0 ? 150 : 80) + insets.bottom, transform: [{ scale: pressed ? 0.95 : 1 }] },
      ]}
    >
      <Utensils size={20} color="#FF6A00" />
      <Text style={styles.text}>MENU</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: "absolute",
    right: 16,
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 24,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    backgroundColor: "#1a1a1a",
    boxShadow: "0px 8px 30px rgba(0,0,0,0.12)",
  },
  text: { color: "#ffffff", fontSize: 14, fontWeight: "700", letterSpacing: 0.35 },
});
