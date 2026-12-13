// Web BrandPage (/services/brand/:slug), MyRating (/services/my-rating) and Rewards
// (/services/rewards).
import { Share, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Star } from "lucide-react-native";
import { Text } from "../../components/ui";
import AppImage from "../../components/ui/AppImage";
import { Card, EmptyState, KeyValue, ListRow, Loader, Page, PrimaryButton, Section, SLATE, formatDate, rupees, useLoad } from "../../components/kit";
import { useAppLocation } from "../../context/LocationContext";
import hs from "../../api/homeservice";

export function ServicesBrandScreen() {
  const { slug } = useLocalSearchParams();
  const { location } = useAppLocation();
  const { data, loading, refreshing, refresh } = useLoad(
    async () => {
      const res = await hs.getBrandBySlug(slug, location);
      const brand = res?.brand || res?.data || null;
      if (!brand) return { brand: null, services: [] };
      const list = await hs.getServices({ brandId: brand.id || brand._id }, location).catch(() => null);
      return { brand, services: list?.services || list?.data || [] };
    },
    [slug, location?.latitude, location?.longitude],
  );
  const brand = data?.brand;

  return (
    <Page title={brand?.title || brand?.name || "Brand"} backTo="/services" refreshing={refreshing} onRefresh={refresh}>
      {loading && !data ? (
        <Loader />
      ) : !brand ? (
        <EmptyState title="Brand not found" />
      ) : (
        <>
          {brand.bannerImage || brand.icon ? <AppImage placeholderType="none" src={brand.bannerImage || brand.icon} style={{ width: "100%", height: 160, borderRadius: 16 }} /> : null}
          {brand.description ? <Text style={{ color: SLATE[600], marginTop: 12, lineHeight: 19 }}>{brand.description}</Text> : null}
          <Section title="Services">
            {data.services.length === 0 ? (
              <EmptyState title="No services yet" />
            ) : (
              <View style={{ gap: 10 }}>
                {data.services.map((s) => (
                  <ListRow
                    key={s.id || s._id}
                    title={s.title}
                    subtitle={s.description}
                    image={s.icon || s.image}
                    right={<Text style={{ fontWeight: "800", color: SLATE[900] }}>{s.isPriceDisclosed === false ? "Quote" : rupees(s.discountPrice || s.basePrice || s.price)}</Text>}
                    onPress={() => router.push(`/services/service/${s.id || s._id}`)}
                  />
                ))}
              </View>
            )}
          </Section>
        </>
      )}
    </Page>
  );
}

export function ServicesRatingsScreen() {
  const { data, loading, refreshing, refresh } = useLoad(async () => (await hs.getRatings({ page: 1, limit: 50 }))?.data || []);
  return (
    <Page title="My ratings" backTo="/services" refreshing={refreshing} onRefresh={refresh}>
      {loading && !data ? (
        <Loader />
      ) : (data || []).length === 0 ? (
        <EmptyState icon={Star} title="No ratings yet" detail="Rate a completed booking to see it here." />
      ) : (
        <View style={{ gap: 10 }}>
          {data.map((r) => (
            <Card key={r._id || r.id} onPress={r._id ? () => router.push(`/services/booking/${r.bookingId || r._id}`) : undefined}>
              <Text style={{ fontWeight: "800", color: SLATE[900] }}>{r.serviceName || r.serviceCategory || "Service"}</Text>
              <Text style={{ color: "#F59E0B", marginTop: 4 }}>{"★".repeat(Number(r.rating) || 0)}{"☆".repeat(5 - (Number(r.rating) || 0))}</Text>
              {r.review ? <Text style={{ color: SLATE[600], marginTop: 6 }}>{r.review}</Text> : null}
              <Text style={{ fontSize: 11, color: SLATE[400], marginTop: 6 }}>{formatDate(r.reviewedAt || r.updatedAt || r.createdAt)}</Text>
            </Card>
          ))}
        </View>
      )}
    </Page>
  );
}

export function ServicesRewardsScreen() {
  const { data: r, loading, refreshing, refresh } = useLoad(async () => {
    const res = await hs.getReferralDetails();
    return res?.success === false ? null : res;
  });
  const share = () =>
    Share.share({ message: `Book home services on SMSPRO with my referral code ${r.referralCode} and get ${rupees(r.refereeReward)} off.` });

  return (
    <Page title="Refer & earn" backTo="/services" refreshing={refreshing} onRefresh={refresh}>
      {loading && !r ? (
        <Loader />
      ) : !r?.referralCode ? (
        <EmptyState title="Referral program unavailable" detail="Please try again later." />
      ) : (
        <>
          <Card>
            <Text style={{ fontSize: 12, color: SLATE[500] }}>Your referral code</Text>
            <Text selectable style={{ fontSize: 26, fontWeight: "800", letterSpacing: 3, color: SLATE[900], marginTop: 4 }}>{r.referralCode}</Text>
            <PrimaryButton title="Share code" onPress={share} style={{ marginTop: 12 }} />
          </Card>
          <Section title="How it works">
            <Card>
              <KeyValue label="You get, per friend" value={rupees(r.referrerReward)} />
              <KeyValue label="Your friend gets" value={rupees(r.refereeReward)} />
            </Card>
          </Section>
          <Section title="Your earnings">
            <Card>
              <KeyValue label="Successful referrals" value={String(r.successfulReferrals || 0)} />
              <KeyValue label="Total earned" value={rupees(r.totalEarnings)} strong />
            </Card>
          </Section>
        </>
      )}
    </Page>
  );
}
