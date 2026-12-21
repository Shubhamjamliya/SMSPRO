// Port of components/user/home/BannerSection.jsx: hero banners cross-fading every 3.5 s, swipeable,
// with optional copy over the image. An admin header video (landing settings) is the first slide.
import { LinearGradient } from "expo-linear-gradient";
import { useVideoPlayer, VideoView } from "expo-video";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Linking, Pressable, StyleSheet, View } from "react-native";
import { router, useIsFocused } from "expo-router";
import { openLink } from "../../navigation/links";
import { AppImage, resolveMediaUrl, Skeleton, Text } from "../ui";
import { Shine } from "./anim";

const AUTO_SLIDE_MS = 3500;
const BOY = require("../../../assets/images/food/banner-boy.webp");
const FOOD = require("../../../assets/images/food/banner-food.webp");

// Shown only when the admin has no hero banners (web defaultBannersData).
const FALLBACK = [
  { imageUrl: BOY, title: "A SIX IS HIT! 🏏", subtitle: "66% OFF FOR 10 MIN!", action: "Order Now" },
  { imageUrl: FOOD, title: "MATCH DAY SPECIAL", subtitle: "Free Delivery on Pizza", action: "Explore" },
  { imageUrl: BOY, title: "CRAVINGS SATISFIED", subtitle: "Flat ₹150 Off", action: "Claim Offer" },
];

function VideoSlide({ uri, active }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = true;
  });
  useEffect(() => {
    if (active) player.play();
    else player.pause();
  }, [active, player]);
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />;
}

function Slide({ slide, active }) {
  const [opacity] = useState(() => new Animated.Value(active ? 1 : 0));
  useEffect(() => {
    Animated.timing(opacity, { toValue: active ? 1 : 0, duration: 700, useNativeDriver: true }).start();
  }, [active, opacity]);
  const heading = slide.subtitle || slide.description;
  const action = slide.action || slide.ctaText;
  const overlay = slide.type !== "video" && (slide.title || heading || action);
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity, zIndex: active ? 2 : 1 }]}>
      {slide.type === "video" ? (
        <VideoSlide uri={slide.imageUrl} active={active} />
      ) : (
        <AppImage src={slide.imageUrl} width={400} style={[StyleSheet.absoluteFill, { backgroundColor: "#171717" }]} placeholderType="none" priority={active} />
      )}
      {overlay ? (
        <>
          <LinearGradient
            colors={["rgba(0,0,0,0.75)", "rgba(0,0,0,0.4)", "rgba(0,0,0,0)"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.copy}>
            {slide.title ? <Text heading={false} style={styles.title}>{slide.title}</Text> : null}
            {heading ? <Text heading style={styles.subtitle}>{heading}</Text> : null}
            {action ? (
              <View style={styles.action}>
                <Text style={styles.actionText}>{`${action} >>`}</Text>
              </View>
            ) : null}
          </View>
        </>
      ) : null}
    </Animated.View>
  );
}

export default function HeroBanner({ banners = [], videoUrl, loading = false, style }) {
  const focused = useIsFocused();
  const [index, setIndex] = useState(0);
  const [width, setWidth] = useState(0);
  const touchX = useRef(null);
  const swiped = useRef(false);

  const slides = useMemo(() => {
    const list = banners.filter((b) => b?.imageUrl && b.isActive !== false);
    const base = list.length ? list : FALLBACK;
    return videoUrl ? [{ type: "video", imageUrl: resolveMediaUrl(videoUrl) }, ...base] : base;
  }, [banners, videoUrl]);
  const count = slides.length;
  const current = index % count;

  const step = useCallback((by) => setIndex((i) => (i + by + count) % count), [count]);
  useEffect(() => {
    if (!focused || loading || count < 2) return undefined;
    const t = setInterval(() => step(1), AUTO_SLIDE_MS);
    return () => clearInterval(t);
  }, [focused, loading, count, step]);

  if (loading) return <Skeleton style={[styles.root, style]} />;

  const onPress = () => {
    if (swiped.current) return;
    const slide = slides[current];
    if (slide.type === "video") return;
    const link = String(slide.ctaLink || "").trim();
    if (/^https?:\/\//i.test(link)) Linking.openURL(link).catch(() => {});
    else if (link) openLink(link);
    else {
      const r = slide.linkedRestaurants?.[0];
      const slug = r && (r.slug || r.restaurantId || r._id);
      if (slug) router.push(`/food/restaurants/${slug}`);
    }
  };

  return (
    <View style={[styles.root, style]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {slides.map((slide, i) => (
        <Slide key={slide._id || i} slide={slide} active={i === current} />
      ))}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 3 }]}>
        {width ? <Shine width={width} duration={2500} repeatDelay={5000} alpha={0.3} /> : null}
      </View>
      <Pressable
        accessibilityLabel={`Open hero banner ${current + 1}`}
        style={[StyleSheet.absoluteFill, { zIndex: 4 }]}
        onPress={onPress}
        onTouchStart={(e) => {
          touchX.current = e.nativeEvent.pageX;
          swiped.current = false;
        }}
        onTouchEnd={(e) => {
          const dx = e.nativeEvent.pageX - (touchX.current ?? e.nativeEvent.pageX);
          if (Math.abs(dx) < 50) return;
          swiped.current = true;
          step(dx < 0 ? 1 : -1);
        }}
      />
      {count > 1 ? (
        <View pointerEvents="none" style={styles.dots}>
          {slides.map((slide, i) => (
            <View key={slide._id || i} style={[styles.dot, i === current && styles.dotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { height: 150, borderRadius: 16, overflow: "hidden", backgroundColor: "#171717" },
  copy: { ...StyleSheet.absoluteFill, width: "85%", justifyContent: "center", alignItems: "flex-start", paddingHorizontal: 16 },
  title: { marginBottom: 4, fontSize: 10, lineHeight: 15, fontWeight: "700", fontStyle: "italic", letterSpacing: 0.5, textTransform: "uppercase", color: "#ffd6a8" },
  subtitle: { marginBottom: 8, fontSize: 20, lineHeight: 23, fontWeight: "700", textTransform: "uppercase", color: "#fff" },
  action: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 12, backgroundColor: "#FF6A00", boxShadow: "0px 4px 12px rgba(255,106,0,0.5)" },
  actionText: { fontSize: 14, lineHeight: 20, fontWeight: "700", color: "#fff" },
  dots: { position: "absolute", zIndex: 5, bottom: 12, left: 0, right: 0, flexDirection: "row", justifyContent: "center", gap: 6 },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.3)" },
  dotActive: { width: 16, backgroundColor: "rgba(255,255,255,0.8)" },
});
