import { Text } from "react-native";
import Screen from "../components/ui/Screen";
import { colors } from "../theme/tokens";

// Placeholder entry. Replaced by the real home / role picker in the next phase.
export default function Index() {
  return (
    <Screen>
      <Text style={{ fontSize: 26, fontWeight: "800", color: colors.text }}>SMSPRO Delivery</Text>
      <Text style={{ color: colors.muted, marginTop: 8 }}>Foundation ready.</Text>
    </Screen>
  );
}
