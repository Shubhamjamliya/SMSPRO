// What the web puts in an <iframe>: YouTube clips and Google Maps previews. Videos show their cover
// and play in the YouTube app; maps are drawn natively.
import { Image } from "expo-image";
import { Play } from "lucide-react-native";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { Box } from "./elements";
import { MapPreview } from "./maps";

export function Frame({ src = "", className, style, title }) {
  const tube = String(src).match(/youtube(?:-nocookie)?\.com\/embed\/([\w-]+)/);
  if (tube) {
    return (
      <Box className={className} style={style}>
        <Pressable style={styles.fill} accessibilityRole="button" accessibilityLabel={`Play ${title || "video"}`} onPress={() => Linking.openURL(`https://www.youtube.com/watch?v=${tube[1]}`).catch(() => {})}>
          <Image source={{ uri: `https://img.youtube.com/vi/${tube[1]}/hqdefault.jpg` }} contentFit="cover" style={StyleSheet.absoluteFill} />
          <View style={styles.play}><Play size={22} color="#fff" fill="#fff" /></View>
        </Pressable>
      </Box>
    );
  }
  const q = decodeURIComponent(String(src).match(/[?&]q=([^&]*)/)?.[1] || "");
  const at = q.match(/^(-?[\d.]+),(-?[\d.]+)$/);
  return <Box className={`relative w-full h-full overflow-hidden ${className || ""}`} style={style}><MapPreview lat={at?.[1]} lng={at?.[2]} address={at ? "" : q} /></Box>;
}
const styles = StyleSheet.create({
  fill: { flex: 1, minHeight: 120, width: "100%", alignItems: "center", justifyContent: "center", backgroundColor: "#000" },
  play: { width: 60, height: 42, borderRadius: 12, backgroundColor: "rgba(220,0,0,0.9)", alignItems: "center", justifyContent: "center" },
});
