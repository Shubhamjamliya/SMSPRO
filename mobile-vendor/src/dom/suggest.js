// The address suggestions Google draws under a search field.
import { MapPin } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { FONTS, useTheme } from "../theme/theme";
import { FloatBelow } from "./float";

export function Suggestions({ source, text, anchor, onPick }) {
  const theme = useTheme();
  const [items, setItems] = useState([]);
  const picked = useRef(null);
  useEffect(() => {
    const q = String(text || "").trim();
    let live = true;
    const t = setTimeout(async () => {
      if (q.length < 3 || q === picked.current) { if (live) setItems([]); return; }
      const found = await source.find(q).catch(() => []);
      if (live) setItems(found.slice(0, 5));
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [text, source]);
  if (!items.length) return null;
  const font = FONTS[theme.fontBody];
  return (
    <FloatBelow anchor={anchor}>
      <View style={styles.list}>
        {items.map((item, i) => (
          <Pressable key={item.id} android_ripple={{ color: "#f1f5f9" }} style={[styles.row, i > 0 && styles.line]} onPress={async () => {
            setItems([]);
            picked.current = item.title;
            const value = await source.pick(item);
            picked.current = value;
            onPick(value);
          }}>
            <MapPin size={15} color="#9ca3af" />
            <Text numberOfLines={1} style={styles.text}><Text style={[styles.title, { fontFamily: font[600] }]}>{item.title}</Text>{item.subtitle ? <Text style={[styles.sub, { fontFamily: font[400] }]}>{`  ${item.subtitle}`}</Text> : null}</Text>
          </Pressable>
        ))}
      </View>
    </FloatBelow>
  );
}
const styles = StyleSheet.create({
  list: { backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: "#e5e7eb", boxShadow: "0px 12px 40px rgba(15,23,42,0.14)", overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, minHeight: 44 },
  line: { borderTopWidth: 1, borderTopColor: "#f1f5f9" },
  text: { flex: 1 },
  title: { fontSize: 13, color: "#111827" },
  sub: { fontSize: 12, color: "#6b7280" },
});
