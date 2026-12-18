// Web MyRating (/services/my-rating): the customer's own reviews, ten at a time.
import { router } from "expo-router";
import { Briefcase, LoaderCircle, Star, User } from "lucide-react-native";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import hs from "../../api/homeservice";
import { useAction, useLoad } from "../../components/kit";
import { Spin } from "../../components/services/BookingParts";
import { H, HsButton, HsHeader, LoadError } from "../../components/services/ui";
import { AppImage, Screen, Text } from "../../components/ui";
import { shortDate } from "./booking";

const PAGE = 10;

function Review({ r }) {
  const partner = r.vendorId || {};
  return (
    <View style={styles.card}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
        <View style={styles.avatar}>
          {partner.profilePhoto ? <AppImage src={partner.profilePhoto} width={38} placeholderType="none" style={StyleSheet.absoluteFill} /> : <User size={19} color="#fe9a00" />}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} heading style={{ fontSize: 11.5, lineHeight: 16, fontWeight: "600", color: H.text }}>{partner.businessName || partner.name || "Service Partner"}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 }}>
            <View accessibilityLabel={`${r.rating} out of 5`} style={{ flexDirection: "row" }}>
              {[1, 2, 3, 4, 5].map((s) => <Star key={s} size={11} color={s <= r.rating ? "#ffb900" : "#d1d5dc"} fill={s <= r.rating ? "#ffb900" : "transparent"} />)}
            </View>
            <Text numberOfLines={1} style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", textTransform: "uppercase", color: H.muted }}>{r.reviewedAt ? shortDate(r.reviewedAt) : "N/A"}</Text>
          </View>
        </View>
        {r.serviceName || r.serviceId?.title ? (
          <View style={styles.service}><Text numberOfLines={1} style={{ fontSize: 9.5, lineHeight: 14, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase", color: H.brand }}>{r.serviceName || r.serviceId.title}</Text></View>
        ) : null}
      </View>
      {r.review ? <Text style={styles.text}>&quot;{r.review}&quot;</Text> : null}
      {r.reviewImages?.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {r.reviewImages.map((img) => <AppImage key={img} src={img} width={60} placeholderType="none" style={styles.photo} />)}
        </ScrollView>
      ) : null}
      <View style={styles.foot}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Briefcase size={11} color={H.muted} />
          <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", color: H.muted }}>Booking #{r.bookingNumber || r.bookingId}</Text>
        </View>
        <Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.push(`/services/booking/${r._id}`)}>
          <Text style={{ fontSize: 11, lineHeight: 16, fontWeight: "700", color: H.brand }}>View Details</Text>
        </Pressable>
      </View>
    </View>
  );
}

const Empty = () => (
  <View style={styles.empty}>
    <View style={styles.star}><Star size={37} color={H.sub} /></View>
    <Text heading style={{ marginBottom: 8, fontSize: 17, lineHeight: 26, fontWeight: "600", color: H.text }}>No Reviews Yet</Text>
    <Text style={{ fontSize: 11, lineHeight: 15, fontWeight: "500", textAlign: "center", color: H.sub }}>You haven&apos;t reviewed any services yet. After completing a booking, you can rate your experience!</Text>
    <HsButton title="Go to My Bookings" onPress={() => router.push("/services/bookings")} style={{ height: 33, marginTop: 19, paddingHorizontal: 22, borderRadius: 8 }} textStyle={{ fontSize: 11 }} />
  </View>
);

export default function ServicesRatingsScreen() {
  const { data, setData, loading, refreshing, refresh, error } = useLoad(async () => {
    const res = await hs.getRatings({ page: 1, limit: PAGE });
    return { rows: res?.data || [], page: 1, total: res?.pagination?.total || 0 };
  });
  const [busy, run] = useAction();
  const rows = data?.rows || [];
  const more = () => run(async () => {
    const page = data.page + 1;
    const res = await hs.getRatings({ page, limit: PAGE });
    setData((d) => ({ rows: [...d.rows, ...(res?.data || [])], page, total: res?.pagination?.total || d.total }));
  }, { errorFallback: "Failed to load ratings" });

  return (
    <Screen edges={[]} background="#fff">
      <HsHeader title="My Reviews" box={38} size={19} />
      {loading && !data ? (
        <View style={{ alignItems: "center", gap: 15, paddingTop: 90 }}>
          <Spin icon={LoaderCircle} size={37} color={H.brand} />
          <Text style={{ fontSize: 13, fontWeight: "500", color: H.sub }}>Fetching your reviews...</Text>
        </View>
      ) : error && !data ? (
        <LoadError text="Failed to load ratings" onRetry={refresh} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r, i) => r._id || String(i)}
          renderItem={({ item }) => <Review r={item} />}
          contentContainerStyle={{ gap: 13, padding: 15, paddingBottom: 48 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[H.brand]} />}
          ListEmptyComponent={Empty}
          ListFooterComponent={data && data.total > rows.length ? (
            <Pressable accessibilityRole="button" disabled={busy} onPress={more} style={styles.more}>
              {busy ? <ActivityIndicator size="small" color={H.sub} /> : <Text style={{ fontWeight: "700", color: H.sub }}>Load More Reviews</Text>}
            </Pressable>
          ) : null}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 9, padding: 13, borderRadius: 14, borderWidth: 1, borderColor: H.border, backgroundColor: H.card },
  avatar: { width: 38, height: 38, borderRadius: 10, borderWidth: 1, borderColor: "#FFD9BD", backgroundColor: "#FFF0E5", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  service: { maxWidth: 140, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, borderWidth: 1, borderColor: "#FFD9BD", backgroundColor: "#FFF0E5" },
  text: { paddingLeft: 9, borderLeftWidth: 3, borderLeftColor: "#FFC39B", fontSize: 11.5, lineHeight: 18, fontWeight: "500", color: H.sub },
  photo: { width: 60, height: 60, borderRadius: 10, borderWidth: 1, borderColor: H.border },
  foot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 8, borderTopWidth: 1, borderTopColor: H.border },
  more: { height: 48, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: H.card, alignItems: "center", justifyContent: "center" },
  empty: { alignItems: "center", paddingHorizontal: 22, paddingVertical: 45, borderRadius: 8, borderWidth: 1, borderStyle: "dashed", borderColor: H.border, backgroundColor: H.card },
  star: { width: 60, height: 60, marginBottom: 15, borderRadius: 30, borderWidth: 1, borderColor: H.border, alignItems: "center", justifyContent: "center", backgroundColor: H.card },
});
