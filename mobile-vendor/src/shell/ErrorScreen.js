// App-level error boundary screen (Expo Router `ErrorBoundary`): never a blank screen.
// It renders outside the app's providers, so it uses plain React Native pieces only.
import { Pressable, StyleSheet, Text, View } from "react-native";

export default function ErrorScreen({ retry }) {
  return (
    <View style={styles.root}>
      <Text style={styles.title}>Something went wrong</Text>
      <Text style={styles.text}>Please try again.</Text>
      <Pressable accessibilityRole="button" onPress={retry} style={styles.button}>
        <Text style={styles.buttonText}>Retry</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: "#FBF8F3" },
  title: { fontSize: 20, fontWeight: "700", color: "#1C1A17" },
  text: { marginTop: 8, fontSize: 14, color: "#6B635A" },
  button: { marginTop: 20, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 999, backgroundColor: "#1C1A17" },
  buttonText: { color: "#fff", fontSize: 14, fontWeight: "600" },
});
