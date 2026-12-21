// window.prompt: a question with a text field.
import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { FONTS } from "../theme/theme";
import { installPrompt } from "./browser";
import { KeyboardSpacer } from "./keyboard";

export function PromptHost() {
  const [ask, setAsk] = useState(null);
  const [text, setText] = useState("");
  useEffect(() => {
    installPrompt((q) => { setText(q.initial); setAsk(q); });
    return () => installPrompt(({ resolve }) => resolve(null));
  }, []);
  if (!ask) return null;
  const done = (value) => { setAsk(null); ask.resolve(value); };
  return (
    <Modal transparent visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => done(null)}>
      <View style={styles.scrim}>
        <View style={styles.card}>
          <Text style={styles.message}>{ask.message}</Text>
          <TextInput value={text} onChangeText={setText} autoFocus multiline style={styles.input} accessibilityLabel={ask.message} />
          <View style={styles.row}>
            <Pressable style={styles.button} onPress={() => done(null)}><Text style={styles.cancel}>Cancel</Text></Pressable>
            <Pressable style={styles.button} onPress={() => done(text)}><Text style={styles.ok}>OK</Text></Pressable>
          </View>
        </View>
        <KeyboardSpacer />
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 24 },
  card: { backgroundColor: "#fff", borderRadius: 14, padding: 20, gap: 14 },
  message: { fontSize: 15, lineHeight: 21, color: "#111827", fontFamily: FONTS.Inter[500] },
  input: { borderWidth: 1, borderColor: "#d1d5db", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, minHeight: 46, fontSize: 15, color: "#111827", fontFamily: FONTS.Inter[400] },
  row: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  button: { minHeight: 44, minWidth: 64, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  cancel: { fontSize: 15, color: "#4b5563", fontFamily: FONTS.Inter[500] },
  ok: { fontSize: 15, color: "#111827", fontFamily: FONTS.Inter[700] },
});
