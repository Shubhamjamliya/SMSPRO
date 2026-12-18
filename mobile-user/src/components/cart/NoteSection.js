// Delivery-partner note and cutlery choice.
import { FileText, Utensils } from "lucide-react-native";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { Text, inputFont } from "../ui";
import { C, cs } from "./cartStyles";

export default function NoteSection({ note, onChangeNote, open, onToggle, cutlery, onToggleCutlery }) {
  return (
    <>
      <View style={[cs.card, styles.card]}>
        <Pressable onPress={onToggle} style={styles.chip}>
          <FileText size={14} color={C.g700} />
          <Text numberOfLines={1} style={[cs.t12, cs.flex, styles.text]}>{note || "Add a note for the delivery partner"}</Text>
        </Pressable>
        <Pressable onPress={onToggleCutlery} style={[styles.chip, !cutlery && styles.off]}>
          <Utensils size={14} color={cutlery ? C.g700 : C.orange} />
          <Text style={[cs.t12, styles.text, !cutlery && cs.orange]}>{cutlery ? "Send cutlery" : "Don't send cutlery"}</Text>
        </Pressable>
      </View>
      {open ? (
        <View style={[cs.card, cs.pad]}>
          <Text style={[cs.t11, { color: C.g500, fontWeight: "500", marginBottom: 6 }]}>Delivery instructions</Text>
          <TextInput
            value={note}
            onChangeText={onChangeNote}
            placeholder="Eg. Call when outside, ring bell once, leave at gate"
            placeholderTextColor={C.g400}
            multiline
            maxLength={240}
            style={[cs.input, inputFont, styles.area]}
          />
          <View style={[cs.between, { marginTop: 6, gap: 12 }]}>
            <Text style={[cs.t10, { color: C.g500 }]}>Visible to the delivery partner.</Text>
            <Text style={[cs.t10, { color: C.g400 }]}>{`${note.length}/240`}</Text>
          </View>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  chip: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 12, borderWidth: 1, borderColor: C.g100, backgroundColor: C.g50, paddingHorizontal: 10, paddingVertical: 8 },
  off: { borderColor: "rgba(255,106,0,0.5)", backgroundColor: C.tint },
  text: { fontWeight: "600", color: C.g700 },
  area: { height: 80, textAlignVertical: "top", borderColor: C.g100, backgroundColor: C.g50, paddingHorizontal: 10 },
});
