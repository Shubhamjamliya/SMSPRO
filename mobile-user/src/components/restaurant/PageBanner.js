// Picture header with a round back button, used by Offers and Gourmet (25% of the screen height).
import { Image } from "expo-image";
import { ArrowLeft } from "lucide-react-native";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppBack } from "../../navigation/back";

export default function PageBanner({ source }) {
  const insets = useSafeAreaInsets();
  const goBack = useAppBack();
  const { height } = useWindowDimensions();
  return (
    <View style={{ height: Math.round(height * 0.25), overflow: "hidden" }}>
      <Image source={source} contentFit="cover" style={StyleSheet.absoluteFill} />
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={goBack} style={[styles.back, { top: insets.top + 8 }]}>
        <ArrowLeft size={20} color="#ffffff" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  back: {
    position: "absolute", left: 16, width: 40, height: 40, borderRadius: 20,
    alignItems: "center", justifyContent: "center", backgroundColor: "rgba(30,41,57,0.6)",
  },
});
