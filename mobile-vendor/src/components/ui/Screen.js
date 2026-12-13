import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../../theme/tokens";

export default function Screen({ children, scroll = true, style }) {
  const Body = scroll ? ScrollView : View;
  return (
    <SafeAreaView style={styles.root}>
      <Body style={[styles.body, style]} contentContainerStyle={scroll ? styles.content : undefined}>
        {children}
      </Body>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1 },
  content: { padding: 16 },
});
