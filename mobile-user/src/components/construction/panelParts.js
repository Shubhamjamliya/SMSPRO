// Small parts shared by the Documents, Messages and Disputes tabs of a project.
import { X } from "lucide-react-native";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { BottomSheet, Text, useScopedFont } from "../ui";
import { S } from "./ui";

/** Bottom dialog with a title and ×. */
export function PanelSheet({ title, onClose, children }) {
  return (
    <BottomSheet visible onClose={onClose} maxHeight="88%" style={{ borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: "#fff" }}>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 16 }}>
        <View style={{ marginBottom: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <Text heading style={{ flex: 1, fontSize: 14, lineHeight: 20, fontWeight: "900", color: S[900] }}>{title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={onClose} style={{ padding: 4 }}>
            <X size={16} color={S[400]} />
          </Pressable>
        </View>
        {children}
      </ScrollView>
    </BottomSheet>
  );
}

export const PanelHead = ({ title, detail, action }) => (
  <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
    <View style={{ flexShrink: 1 }}>
      <Text heading style={{ fontSize: 14, lineHeight: 20, fontWeight: "900", color: S[900] }}>{title}</Text>
      <Text style={{ marginTop: 2, fontSize: 11, lineHeight: 16.5, color: S[500] }}>{detail}</Text>
    </View>
    {action}
  </View>
);

export const PanelEmpty = ({ icon: Icon, title, detail }) => (
  <View style={styles.empty}>
    {Icon ? <Icon size={28} color={S[300]} style={{ marginBottom: 8 }} /> : null}
    <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: S[800] }}>{title}</Text>
    <Text style={{ marginTop: 4, maxWidth: 320, fontSize: 11, lineHeight: 17.9, color: S[500], textAlign: "center" }}>{detail}</Text>
  </View>
);

export const ErrorNote = ({ children, style }) =>
  children ? (
    <View style={[{ borderRadius: 14, backgroundColor: "#fff1f2", paddingHorizontal: 14, paddingVertical: 10 }, style]}>
      <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: "#c70036" }}>{children}</Text>
    </View>
  ) : null;

export const FieldLabel = ({ children, style }) => <Text style={[{ marginBottom: 4, fontSize: 11, lineHeight: 16.5, fontWeight: "700", color: S[700] }, style]}>{children}</Text>;

/** text-xs input of the project dialogs. */
export function SmallInput({ style, size = 12, ...props }) {
  const font = useScopedFont("400");
  return <TextInput placeholderTextColor="#757575" {...props} style={[styles.input, { fontSize: size }, props.multiline && { textAlignVertical: "top" }, font, style]} />;
}

export function SmallButton({ title, onPress, busy, disabled, color, fg = "#fff", line, icon: Icon, size = 12, style, radius = 10 }) {
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={6}
      disabled={busy || disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.btn, { borderRadius: radius, backgroundColor: color || "transparent" }, size < 11 && { paddingHorizontal: 12, paddingVertical: 6 }, line && { borderWidth: 1, borderColor: line }, (busy || disabled) && { opacity: 0.5 }, pressed && { opacity: 0.8 }, style]}
    >
      {busy ? <ActivityIndicator size="small" color={fg} /> : Icon ? <Icon size={size < 11 ? 12 : 14} color={fg} /> : null}
      <Text style={{ fontSize: size, lineHeight: size < 11 ? 15.75 : 16, fontWeight: "700", color: fg, textAlign: "center" }}>{title}</Text>
    </Pressable>
  );
}

/** Cancel + main action at the foot of a dialog. */
export const SheetActions = ({ onClose, title, onPress, busy, disabled, color }) => (
  <View style={{ marginTop: 16, flexDirection: "row", gap: 8 }}>
    <SmallButton title="Cancel" fg={S[700]} line={S[300]} disabled={busy} onPress={onClose} />
    <SmallButton title={title} color={color} busy={busy} disabled={disabled} onPress={onPress} style={{ flex: 1 }} />
  </View>
);

const styles = StyleSheet.create({
  empty: { alignItems: "center", borderRadius: 14, borderWidth: 1, borderStyle: "dashed", borderColor: S[300], backgroundColor: "#fff", paddingHorizontal: 20, paddingVertical: 32 },
  input: { borderRadius: 10, borderWidth: 1, borderColor: S[300], backgroundColor: "#fff", paddingHorizontal: 12, paddingVertical: 8, color: S[900] },
  btn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 8 },
});
