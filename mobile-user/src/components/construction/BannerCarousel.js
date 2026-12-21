// Admin banners at the top of the Construction home (web BannerCarousel.jsx). None live = nothing.
import { useIsFocused } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { openLink } from "../../navigation/links";
import { resolveMediaUrl, Text } from "../ui";
import { PAD, S } from "./ui";

const AUTOPLAY_MS = 5000;

export default function BannerCarousel({ banners }) {
  const width = useWindowDimensions().width - PAD * 2;
  const scroller = useRef(null);
  const focused = useIsFocused();
  const [failed, setFailed] = useState([]);
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const slides = (banners || []).filter((b) => b.image && !failed.includes(b._id));
  const count = slides.length;

  useEffect(() => {
    if (count < 2 || held || !focused) return undefined;
    const t = setTimeout(() => {
      const next = (index + 1) % count;
      scroller.current?.scrollTo({ x: next * width, animated: true });
      setIndex(next);
    }, AUTOPLAY_MS);
    return () => clearTimeout(t);
  }, [count, held, focused, index, width]);

  if (!count) return null;
  return (
    <View style={styles.box}>
      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScrollBeginDrag={() => setHeld(true)}
        onMomentumScrollEnd={(e) => {
          setIndex(Math.round(e.nativeEvent.contentOffset.x / width));
          setHeld(false);
        }}
      >
        {slides.map((b) => (
          <Pressable key={b._id} disabled={!b.link} onPress={() => openLink(b.link)} style={{ width, height: (width * 11) / 30 }}>
            <Image source={{ uri: resolveMediaUrl(b.image) }} style={StyleSheet.absoluteFill} contentFit="cover" onError={() => setFailed((f) => [...f, b._id])} />
            {b.title || b.subtitle ? (
              <LinearGradient colors={["transparent", "rgba(2,6,24,0.4)", "rgba(2,6,24,0.8)"]} style={styles.caption}>
                {b.title ? <Text heading style={{ fontSize: 16, lineHeight: 20, fontWeight: "900", color: "#fff" }}>{b.title}</Text> : null}
                {b.subtitle ? <Text style={{ marginTop: 2, fontSize: 12, lineHeight: 16, fontWeight: "500", color: S[200] }}>{b.subtitle}</Text> : null}
              </LinearGradient>
            ) : null}
          </Pressable>
        ))}
      </ScrollView>
      {count > 1 ? (
        <View pointerEvents="none" style={styles.dots}>
          {slides.map((b, i) => <View key={b._id} style={{ height: 6, width: i === index ? 20 : 6, borderRadius: 3, backgroundColor: i === index ? "#fff" : "rgba(255,255,255,0.5)" }} />)}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 24, overflow: "hidden", backgroundColor: S[900] },
  caption: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingBottom: 16, paddingTop: 40 },
  dots: { position: "absolute", bottom: 8, left: 0, right: 0, flexDirection: "row", justifyContent: "center", gap: 6 },
});
