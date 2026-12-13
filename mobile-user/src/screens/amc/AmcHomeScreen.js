// Web AmcHome.jsx (/amc): banner, "My plans", membership boxes, categories with search, how it works.
import { useMemo, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { router } from "expo-router";
import { CalendarDays, Clock, Search, ShieldCheck, Ticket, X } from "lucide-react-native";
import { Text } from "../../components/ui";
import AppImage from "../../components/ui/AppImage";
import {
  Card,
  EmptyState,
  ListRow,
  Loader,
  Page,
  Pill,
  Section,
  SLATE,
  rupees,
  useLoad,
  useModuleTheme,
} from "../../components/kit";
import { useAppLocation } from "../../context/LocationContext";
import amcApi, { AMC_CONTENT_FALLBACK, durationLabel, tierLabel } from "../../api/amc";

function MembershipBox({ m }) {
  const theme = useModuleTheme();
  return (
    <Card onPress={() => router.push(`/amc/m/${m.id}`)} style={[styles.box, { borderTopColor: theme.primary }]}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 6 }}>
        <Pill tone="orange">{tierLabel(m.tier).toUpperCase()}</Pill>
        {m.badge ? <Pill style={{ backgroundColor: SLATE[900] }}><Text style={{ color: "#fff", fontSize: 9 }}>{m.badge}</Text></Pill> : null}
      </View>
      <Text style={styles.boxName} numberOfLines={1}>{m.name}</Text>
      <Text style={styles.boxTag} numberOfLines={1}>{m.tagline || `${m.serviceCount} services included`}</Text>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 6, marginTop: 10 }}>
        <Text style={styles.boxPrice}>{rupees(m.price)}</Text>
        {m.mrp ? <Text style={styles.strike}>{rupees(m.mrp)}</Text> : null}
      </View>
      <View style={{ flexDirection: "row", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
        <View style={styles.meta}><Clock size={11} color={theme.primary} /><Text style={styles.metaText}>{durationLabel(m.durationMonths)}</Text></View>
        <View style={styles.meta}><CalendarDays size={11} color={theme.primary} /><Text style={styles.metaText}>{m.totalVisits} visits</Text></View>
      </View>
    </Card>
  );
}

export default function AmcHomeScreen() {
  const theme = useModuleTheme();
  const { location } = useAppLocation();
  const latitude = location?.latitude;
  const longitude = location?.longitude;
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [servicesIndex, setServicesIndex] = useState(null);

  const { data, loading, refreshing, refresh } = useLoad(async () => {
    const pin = { latitude, longitude };
    const [categories, memberships, myPlans, content] = await Promise.all([
      amcApi.getCategories(pin),
      amcApi.getMemberships(pin).catch(() => []),
      amcApi.getMySubscriptions().catch(() => []),
      amcApi.getContent().catch(() => null),
    ]);
    return { categories, memberships, myPlans, content: content || AMC_CONTENT_FALLBACK };
  }, [latitude, longitude]);

  const categories = data?.categories || [];
  const content = data?.content || AMC_CONTENT_FALLBACK;
  const myPlans = data?.myPlans || [];
  const q = query.trim().toLowerCase();
  const searching = searchOpen && q.length > 0;

  const openSearch = () => {
    setSearchOpen(true);
    if (servicesIndex === null && categories.length) {
      Promise.all(
        categories.map((cat) =>
          amcApi
            .getCategory(cat.slug, { latitude, longitude })
            .then((res) => (res?.services || []).map((svc) => ({ ...svc, categoryName: cat.name, categorySlug: cat.slug })))
            .catch(() => []),
        ),
      ).then((lists) => setServicesIndex(lists.flat()));
    }
  };

  const matchedCategories = useMemo(
    () => (q ? categories.filter((c) => [c.name, c.tagline, c.description].some((v) => String(v || "").toLowerCase().includes(q))) : categories),
    [categories, q],
  );
  const matchedServices = useMemo(
    () =>
      q && servicesIndex
        ? servicesIndex.filter((s) => [s.name, s.tagline, s.description, s.categoryName].some((v) => String(v || "").toLowerCase().includes(q)))
        : [],
    [servicesIndex, q],
  );

  const running = myPlans.filter((p) => p.status === "active").length;
  const unpaid = myPlans.filter((p) => p.status === "pending_payment").length;

  const openBanner = () => {
    const target = String(content.bannerLink || "").trim();
    if (target.startsWith("/")) router.push(target);
    else if (/^https?:\/\//i.test(target)) Linking.openURL(target).catch(() => {});
  };

  const categoryRow = (c) => (
    <ListRow
      key={`cat-${c.id}`}
      title={c.name}
      subtitle={c.tagline}
      image={c.image}
      icon={c.image ? undefined : ShieldCheck}
      onPress={() => router.push(`/amc/c/${c.slug}`)}
      badges={
        <>
          <Pill>{`${c.serviceCount} service${c.serviceCount === 1 ? "" : "s"}`}</Pill>
          {c.startingFrom != null ? <Pill tone="green">{`from ${rupees(c.startingFrom)}`}</Pill> : null}
        </>
      }
    />
  );

  return (
    <Page
      title="Annual Maintenance"
      subtitle={content.homeSubtitle}
      backTo="/"
      refreshing={refreshing}
      onRefresh={refresh}
      right={
        <Pressable onPress={() => router.push("/amc/visits")} style={styles.headerBtn}>
          <Text style={styles.headerBtnText}>My AMCs</Text>
        </Pressable>
      }
    >
      {content.bannerImage ? (
        <Pressable onPress={content.bannerLink ? openBanner : undefined}>
          <AppImage src={content.bannerImage} style={styles.banner} placeholderType="none" />
        </Pressable>
      ) : null}

      {!searching && myPlans.length ? (
        <ListRow
          style={{ marginTop: 14 }}
          icon={Ticket}
          title="My plans"
          subtitle={
            running
              ? `${running} active plan${running === 1 ? "" : "s"} · see visits left`
              : unpaid
                ? "Payment pending — tap to finish"
                : "View your plans"
          }
          onPress={() => router.push("/amc/my-plans")}
        />
      ) : null}

      {!searching && data?.memberships?.length ? (
        <Section title="Choose your plan">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 14 }}>
            {data.memberships.map((m) => (
              <MembershipBox key={m.id} m={m} />
            ))}
          </ScrollView>
          <Text style={styles.note}>Each plan bundles several services for a full term — tap one to see what is inside.</Text>
        </Section>
      ) : null}

      <Section
        title={searchOpen ? null : "What do you want covered?"}
        action={
          categories.length ? (
            <Pressable onPress={openSearch} style={styles.searchBtn}>
              <Search size={13} color={SLATE[600]} />
              <Text style={styles.searchBtnText}>Search</Text>
            </Pressable>
          ) : null
        }
      >
        {searchOpen ? (
          <View style={[styles.searchBox, { borderColor: theme.primary }]}>
            <Search size={16} color={theme.primary} />
            <TextInput
              autoFocus
              value={query}
              onChangeText={setQuery}
              placeholder="Search categories or services (e.g. AC, RO, IT)..."
              placeholderTextColor={SLATE[400]}
              style={{ flex: 1, fontSize: 14, color: SLATE[900], fontFamily: "Inter_400Regular" }}
            />
            <Pressable
              hitSlop={8}
              onPress={() => {
                setQuery("");
                setSearchOpen(false);
              }}
            >
              <X size={16} color={SLATE[500]} />
            </Pressable>
          </View>
        ) : null}

        {loading ? (
          <Loader />
        ) : searching ? (
          matchedCategories.length || matchedServices.length ? (
            <>
              {matchedCategories.map(categoryRow)}
              {matchedServices.map((s) => (
                <ListRow
                  key={`svc-${s.id}`}
                  title={s.name}
                  subtitle={s.tagline}
                  image={s.image}
                  icon={s.image ? undefined : ShieldCheck}
                  onPress={() => router.push(`/amc/c/${s.categorySlug}/${s.slug}`)}
                  badges={
                    <>
                      {s.categoryName ? <Pill tone="orange">{s.categoryName}</Pill> : null}
                      {s.startingFrom != null ? <Pill tone="green">{`from ${rupees(s.startingFrom)}`}</Pill> : null}
                    </>
                  }
                />
              ))}
            </>
          ) : (
            <EmptyState
              icon={Search}
              title="No matching results"
              detail={`Nothing found for “${query.trim()}”. Try another keyword like AC, RO or Home AMC.`}
            />
          )
        ) : categories.length ? (
          categories.map(categoryRow)
        ) : (
          <EmptyState icon={ShieldCheck} title="No plans published yet" detail="Our team is setting up the AMC catalogue. Please check back shortly." />
        )}
      </Section>

      {categories.length && content.steps?.length ? (
        <Section title={content.stepsTitle}>
          {content.steps.map((step, i) => (
            <Card key={`${step.title}-${i}`} style={{ marginBottom: 10 }}>
              <Text style={{ fontSize: 13.5, fontWeight: "700", color: SLATE[900] }}>
                <Text style={{ color: theme.primary, fontWeight: "700" }}>{i + 1}. </Text>
                {step.title}
              </Text>
              {step.text ? <Text style={{ fontSize: 12.5, color: SLATE[500], marginTop: 2 }}>{step.text}</Text> : null}
            </Card>
          ))}
        </Section>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  headerBtn: { backgroundColor: SLATE[100], borderRadius: 12, paddingHorizontal: 12, paddingVertical: 7 },
  headerBtnText: { fontSize: 12, fontWeight: "700", color: SLATE[700] },
  banner: { width: "100%", aspectRatio: 12 / 5, borderRadius: 16, backgroundColor: SLATE[100] },
  box: { width: 184, borderTopWidth: 3 },
  boxName: { fontSize: 17, fontWeight: "800", color: SLATE[900], marginTop: 10 },
  boxTag: { fontSize: 11, color: SLATE[500], marginTop: 2 },
  boxPrice: { fontSize: 20, fontWeight: "800", color: SLATE[900] },
  strike: { fontSize: 11, color: SLATE[400], textDecorationLine: "line-through", paddingBottom: 2 },
  meta: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: SLATE[100], borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  metaText: { fontSize: 10, fontWeight: "700", color: SLATE[600] },
  note: { fontSize: 11, color: SLATE[400], marginTop: 8 },
  searchBtn: { flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderColor: SLATE[200], backgroundColor: "#fff", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  searchBtnText: { fontSize: 12, fontWeight: "600", color: SLATE[600] },
  searchBox: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderRadius: 16, backgroundColor: "#fff", paddingHorizontal: 12, height: 46, marginBottom: 12 },
});
