// Pieces used on more than one tab of a project.
import { Pressable, View } from "react-native";
import { AppImage, Text } from "../ui";
import { S } from "./ui";

/** Uppercase section title; `icon` is an element. */
export const Title = ({ icon, children, plain }) => (
  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
    {icon || null}
    <Text heading={!plain} style={{ flexShrink: 1, fontSize: 12, lineHeight: 16, fontWeight: "900", letterSpacing: 0.6, textTransform: "uppercase", color: S[400] }}>{children}</Text>
  </View>
);

/** Square photos, three to a row. photos: [{url, caption}] */
export function PhotoTiles({ photos, radius = 24, gap = 8, onOpen }) {
  if (!photos?.length) return null;
  const rows = [];
  for (let i = 0; i < photos.length; i += 3) rows.push(photos.slice(i, i + 3));
  return (
    <View style={{ gap }}>
      {rows.map((row, r) => (
        <View key={`${row[0].url}-${r}`} style={{ flexDirection: "row", gap }}>
          {[0, 1, 2].map((i) =>
            row[i] ? (
              <Pressable key={i} accessibilityRole="imagebutton" accessibilityLabel={row[i].caption || "Site photograph"} onPress={() => onOpen(row[i].url)} style={{ flex: 1, aspectRatio: 1, borderRadius: radius, borderWidth: 1, borderColor: S[200], overflow: "hidden", backgroundColor: S[100] }}>
                <AppImage placeholderType="none" src={row[i].url} width={300} contentFit="cover" style={{ width: "100%", height: "100%" }} />
              </Pressable>
            ) : (
              <View key={i} style={{ flex: 1 }} />
            ),
          )}
        </View>
      ))}
    </View>
  );
}
