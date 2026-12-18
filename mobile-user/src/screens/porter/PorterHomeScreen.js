// Web porter/user/pages/Home.jsx.
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { ArrowRight, Bell, ChevronRight, Headphones, MapPin } from "lucide-react-native";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Art, ART, BlueScroll, useBlue } from "../../components/porter/ui";
import { AppImage, Text } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { usePorter } from "../../context/PorterContext";
import { useProfile } from "../../context/ProfileContext";

const STEPS = [
  ["01", "Set pickup", "Choose where we collect your parcel", "pickup", "#E9F2FE", "#1257F5"],
  ["02", "Add drop & load", "Share destination, weight and size", "parcel", "#EEE8FD", "#7C3AED"],
  ["03", "Track live", "Partner assigned with OTP handover", "track", "#DDF4E3", "#15803D"],
];
const WHY = [
  ["Same-zone delivery", "Reliable ETAs", "eta"],
  ["Secure handover", "OTP-verified pickup/delivery", "secure"],
  ["On-time focus", "Live tracking & clear fare", "ontime"],
];

/** A picture whose left edge fades into the card, as the web's mask does. */
const FadeArt = ({ name, width, from, stop, position }) => (
  <View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, right: 0, width }}>
    <AppImage src={ART[name]} contentPosition={position} placeholderType="none" style={StyleSheet.absoluteFill} />
    <LinearGradient colors={[from, `${from}00`]} locations={[0, stop]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
  </View>
);

export default function PorterHomeScreen() {
  const t = useBlue();
  const wide = useWindowDimensions().width >= 440;
  const { user, isAuthenticated } = useAuth();
  const { userProfile } = useProfile();
  const { pickup } = usePorter();
  const me = userProfile || user;
  const firstName = isAuthenticated ? String(me?.name || "").trim().split(/\s+/)[0] : "";
  const photo = isAuthenticated ? me?.profileImage || me?.avatar : "";
  const text = { color: t.text };
  const muted = { color: t.muted };
  const book = () => router.push("/porter/book");
  const support = () => router.push("/profile/support?backTo=/porter");

  const announcement = (title, body, art, bg, color, onPress) => (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.card, styles.news, { backgroundColor: bg }]}>
      <Art name={art} style={{ width: wide ? 60 : 50, height: wide ? 60 : 50 }} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.small, text]}>{title}</Text>
        <Text style={[styles.tiny, muted]}>{body}</Text>
      </View>
      {wide ? (
        <View style={styles.newsGo}>
          <ChevronRight size={15} color={color} strokeWidth={2.4} />
        </View>
      ) : null}
    </Pressable>
  );

  return (
    <BlueScroll nav bandHeight={124}>
      <View style={[styles.row, { gap: 12 }]}>
        <Pressable accessibilityLabel="Account" onPress={() => router.push(isAuthenticated ? "/profile?from=porter" : "/login")} style={styles.avatar}>
          {photo ? (
            <AppImage src={photo} width={52} placeholderType="none" style={StyleSheet.absoluteFill} />
          ) : (
            <Text style={{ fontSize: 20, fontWeight: "700", color: t.primary }}>{(firstName[0] || "P").toUpperCase()}</Text>
          )}
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.hello}>Hello,</Text>
          <Text numberOfLines={1} style={{ fontSize: 19, lineHeight: 24, fontWeight: "700", letterSpacing: -0.47, color: "#fff" }}>{firstName || "there"} 👋</Text>
          <Text style={styles.hello}>Ready to deliver?</Text>
        </View>
        <Pressable accessibilityLabel="Notifications" onPress={() => router.push("/notifications?from=/porter")} style={styles.glass}>
          <Bell size={20} color="#fff" />
        </Pressable>
        <Pressable accessibilityLabel="Help and support" onPress={support} style={styles.glass}>
          <Headphones size={20} color="#fff" />
        </Pressable>
      </View>

      <Pressable accessibilityRole="button" accessibilityLabel="Pickup location" onPress={() => router.push("/porter/pickup")} style={[styles.card, styles.pickup]}>
        <FadeArt name="map" width="30%" from="#FFFFFF" stop={0.4} />
        <View style={[styles.pinIcon, { backgroundColor: t.soft }]}>
          <MapPin size={22} color="#E8F2FE" fill={t.primary} strokeWidth={1.5} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[{ fontSize: 12, lineHeight: 18 }, muted]}>Pickup location</Text>
          <Text numberOfLines={1} style={[{ fontSize: wide ? 15 : 14, lineHeight: 22, fontWeight: "700", letterSpacing: -0.35 }, text]}>
            {pickup?.address || "Set pickup location"}
          </Text>
        </View>
        <ChevronRight size={20} color="#8A94A8" />
      </Pressable>

      <LinearGradient colors={["#F8FBFF", "#F1F6FF", "#EAF3FE"]} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.card, styles.hero]}>
        <FadeArt name="hero" position="left" width="52%" from="#F1F6FF" stop={0.3} />
        <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "600", letterSpacing: 3, color: t.primary }}>BOOK A DELIVERY</Text>
        <Text heading style={[{ marginTop: 6, fontSize: 22, lineHeight: 25.3, fontWeight: "700", letterSpacing: -0.55 }, text]}>{"One tap for\nall vehicle types"}</Text>
        <Pressable accessibilityRole="button" onPress={book} style={[styles.cta, { backgroundColor: t.primary }]}>
          <Text style={{ fontWeight: "600", color: "#fff" }}>Book a Delivery</Text>
          <ArrowRight size={16} color="#fff" strokeWidth={2.4} />
        </Pressable>
      </LinearGradient>

      <View style={[styles.card, styles.rewards]}>
        <Art name="coin" style={{ width: 74, height: 58 }} />
        <View style={{ flex: 1 }}>
          <Text style={[{ fontSize: wide ? 15.5 : 14.5, lineHeight: 19, fontWeight: "700", letterSpacing: -0.36 }, text]}>Explore Porter Rewards</Text>
          <Text style={{ marginTop: 2, fontSize: wide ? 12.5 : 11.5, lineHeight: 18, color: "#3B4660" }}>
            Earn <Text style={{ fontSize: wide ? 12.5 : 11.5, fontWeight: "600", color: t.accent }}>2 coins</Text> for every ₹100 spent
          </Text>
        </View>
        <View style={styles.rewardGo}>
          <ChevronRight size={18} color={t.accent} strokeWidth={2.4} />
        </View>
      </View>

      <Text heading style={[styles.h2, text]}>How it works</Text>
      <Text style={[{ fontSize: 13, lineHeight: 19.5, marginBottom: 12 }, muted]}>Book to delivery in three steps</Text>
      <View style={styles.grid}>
        {STEPS.map(([step, title, body, art, bg, color]) => (
          <View key={step} style={[styles.card, styles.cell]}>
            <View style={{ height: 58 }}>
              <Art name={art} style={{ position: "absolute", right: 0, bottom: 0, width: 64, height: 52 }} />
              <View style={[styles.badge, { backgroundColor: bg }]}>
                <Text style={{ fontSize: 11.5, fontWeight: "700", color }}>{step}</Text>
              </View>
            </View>
            <Text style={[styles.small, { marginTop: 8, fontSize: 12.5 }, text]}>{title}</Text>
            <Text style={[styles.tiny, muted]}>{body}</Text>
          </View>
        ))}
      </View>

      <Text heading style={[styles.h2, { marginBottom: 12 }, text]}>Announcements</Text>
      <View style={styles.grid}>
        {announcement("Porter Enterprise", "Bulk trips & scheduled pickups", "enterprise", "#EAF4FF", t.primary, support)}
        {announcement("Weight-based fares", "Transparent distance + weight pricing", "fares", "#FFF3EA", t.accent, book)}
      </View>

      <Text heading style={[styles.h2, { marginBottom: 12 }, text]}>Why Porter?</Text>
      <View style={styles.grid}>
        {WHY.map(([title, body, art]) => (
          <View key={art} style={[styles.card, styles.cell, { gap: 6 }]}>
            <Art name={art} style={{ width: 40, height: 40 }} />
            <View>
              <Text style={[styles.small, text]}>{title}</Text>
              <Text style={[styles.tiny, muted]}>{body}</Text>
            </View>
          </View>
        ))}
      </View>
    </BlueScroll>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  card: { borderRadius: 18, backgroundColor: "#fff", boxShadow: "0px 6px 24px rgba(20,45,100,0.07)" },
  avatar: { width: 58, height: 58, margin: -3, borderRadius: 29, borderWidth: 3, borderColor: "rgba(255,255,255,0.3)", backgroundColor: "#fff", overflow: "hidden", alignItems: "center", justifyContent: "center" },
  hello: { fontSize: 13, lineHeight: 16.25, color: "rgba(255,255,255,0.75)" },
  glass: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: "rgba(255,255,255,0.25)", backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  pickup: { marginTop: 16, height: 72, borderRadius: 20, overflow: "hidden", flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 12, paddingRight: "28%" },
  pinIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  hero: { marginTop: 16, height: 176, borderRadius: 22, borderWidth: 1, borderColor: "#fff", overflow: "hidden", justifyContent: "center", alignItems: "flex-start", paddingLeft: 20 },
  cta: { marginTop: 14, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999, paddingHorizontal: 20, paddingVertical: 10, boxShadow: "0px 8px 18px rgba(18,87,245,0.3)" },
  rewards: { marginTop: 16, borderRadius: 20, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#FFF6E9", paddingVertical: 10, paddingLeft: 8, paddingRight: 14 },
  rewardGo: { width: 36, height: 36, borderRadius: 18, backgroundColor: "#FEE2BD", alignItems: "center", justifyContent: "center" },
  h2: { marginTop: 24, fontSize: 19, lineHeight: 28.5, fontWeight: "700", letterSpacing: -0.47 },
  grid: { flexDirection: "row", gap: 10 },
  cell: { flex: 1, padding: 10 },
  badge: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  small: { fontSize: 12, lineHeight: 15.5, fontWeight: "700" },
  tiny: { marginTop: 2, fontSize: 10.5, lineHeight: 14.4 },
  news: { flex: 1, minHeight: 96, flexDirection: "row", alignItems: "center", gap: 6, padding: 8 },
  newsGo: { width: 28, height: 28, borderRadius: 14, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
});
