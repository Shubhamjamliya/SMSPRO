// Web AmcHome.jsx (/amc): banner, "My plans", membership boxes, categories with search, how it works.
// Prices shown are the cheapest way in. The chosen address decides what is on sale.
import { router } from "expo-router";
import { CalendarDays, ChevronRight, Clock, Search, ShieldCheck, Ticket, X } from "lucide-react-native";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import amcApi, { AMC_CONTENT_FALLBACK, durationLabel } from "../../api/amc";
import { AmcPage, Card, Chip, GUTTER, InfoCard, ORANGE, Section, ServiceRow, Spinner, TierChip } from "../../components/amc/ui";
import { DarkButton, EmptyState, plural, S, SHADOW } from "../../components/construction/ui";
import { rupees, useLoad } from "../../components/kit";
import { resolveMediaUrl, Text, useScopedFont } from "../../components/ui";
import { useAppLocation } from "../../context/LocationContext";
import useFocusReload from "../../hooks/useFocusReload";
import { useBackOverride } from "../../navigation/back";
import { openLink } from "../../navigation/links";

function MembershipBox({ plan }) {
  return (
    <Card accent={ORANGE[500]} onPress={() => router.push(`/amc/m/${plan.id}`)} style={{ width: 184 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
        <TierChip tier={plan.tier} />
        {plan.badge ? <Chip tone="dark" style={{ flexShrink: 1 }}>{plan.badge}</Chip> : null}
      </View>
      <Text heading numberOfLines={1} style={{ marginTop: 10, fontSize: 17, lineHeight: 21.25, fontWeight: "800", color: S[900] }}>{plan.name}</Text>
      <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 11, lineHeight: 16.5, fontWeight: "500", color: S[500] }}>{plan.tagline || `${plan.serviceCount} services included`}</Text>
      <View style={{ marginTop: 12, flexDirection: "row", alignItems: "flex-end", gap: 6 }}>
        <Text heading={false} style={{ fontSize: 20, lineHeight: 28, fontWeight: "800", color: S[900] }}>{rupees(plan.price)}</Text>
        {plan.mrp ? <Text style={styles.mrp}>{rupees(plan.mrp)}</Text> : null}
      </View>
      <View style={{ marginTop: 10, flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        <View style={styles.meta}><Clock size={12} color={ORANGE[500]} /><Text style={styles.metaText}>{durationLabel(plan.durationMonths)}</Text></View>
        <View style={styles.meta}><CalendarDays size={12} color={ORANGE[500]} /><Text style={styles.metaText}>{plan.totalVisits} visits</Text></View>
      </View>
    </Card>
  );
}

function MyPlans({ plans }) {
  const running = plans.filter((p) => p.status === "active").length;
  const unpaid = plans.some((p) => p.status === "pending_payment");
  return (
    <Card onPress={() => router.push("/amc/my-plans")} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12 }}>
      <View style={styles.ticket}><Ticket size={20} color="#7f22fe" /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 13, lineHeight: 19.5, fontWeight: "800", color: S[900] }}>My plans</Text>
        <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, fontWeight: "500", color: S[500] }}>
          {running ? `${plural(running, "active plan")} · see visits left` : unpaid ? "Payment pending — tap to finish" : "View your plans"}
        </Text>
      </View>
      <ChevronRight size={20} color={S[300]} />
    </Card>
  );
}

function SearchBox({ value, onChange, onClose, busy }) {
  const font = useScopedFont("500");
  // The back button closes the search before it leaves the page.
  useBackOverride(() => {
    onClose();
    return true;
  });
  return (
    <View style={styles.searchBox}>
      <Search size={16} color={ORANGE[500]} />
      <TextInput
        autoFocus
        value={value}
        onChangeText={onChange}
        placeholder="Search categories or services (e.g. AC, RO, IT)..."
        placeholderTextColor={S[400]}
        accessibilityLabel="Search AMC services"
        style={[{ flex: 1, padding: 0, fontSize: 14, color: S[900] }, font]}
      />
      {busy ? <ActivityIndicator size="small" color={S[400]} /> : null}
      <Pressable accessibilityLabel="Close search" hitSlop={8} onPress={onClose} style={styles.searchClose}><X size={14} color={S[500]} /></Pressable>
    </View>
  );
}

const fromChip = (item) => (item.startingFrom != null ? <Chip tone="emerald">{`from ${rupees(item.startingFrom)}`}</Chip> : null);

const CategoryRow = ({ item }) => (
  <ServiceRow item={item} gradient onPress={() => router.push(`/amc/c/${item.slug}`)} chips={<><Chip>{plural(item.serviceCount, "service")}</Chip>{fromChip(item)}</>} />
);

const matches = (q) => (item) => [item.name, item.tagline, item.description, item.categoryName].some((v) => String(v || "").toLowerCase().includes(q));

export default function AmcHomeScreen() {
  const { location } = useAppLocation();
  const pin = { latitude: location?.latitude, longitude: location?.longitude };
  const deps = [pin.latitude, pin.longitude];
  const { data, loading, refreshing, refresh } = useLoad(() => amcApi.getCategories(pin), deps);
  // Additions to the catalogue: when one fails its section just stays out.
  const memberships = useLoad(() => amcApi.getMemberships(pin), deps, { silent: true });
  const mine = useLoad(() => amcApi.getMySubscriptions(), [], { silent: true });
  const copy = useLoad(() => amcApi.getContent(), [], { silent: true });
  useFocusReload(mine.reload);

  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [services, setServices] = useState(null);
  const [bannerFailed, setBannerFailed] = useState(false);
  const categories = data || [];
  const content = copy.data || AMC_CONTENT_FALLBACK;
  const q = query.trim().toLowerCase();
  const searching = searchOpen && q.length > 0;

  // The services of every category are read the first time the search opens.
  useEffect(() => {
    if (!searchOpen || services || !data?.length) return undefined;
    let alive = true;
    Promise.all(
      data.map((cat) =>
        amcApi.getCategory(cat.slug, pin)
          .then((res) => (res?.services || []).map((s) => ({ ...s, categoryName: cat.name, categorySlug: cat.slug })))
          .catch(() => []),
      ),
    ).then((lists) => alive && setServices(lists.flat()));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once per opening
  }, [searchOpen, data]);

  const closeSearch = () => {
    setQuery("");
    setSearchOpen(false);
  };
  const refreshAll = () => {
    memberships.reload();
    mine.reload();
    copy.reload();
    setServices(null);
    return refresh();
  };

  const foundCategories = searching ? categories.filter(matches(q)) : categories;
  const foundServices = searching ? (services || []).filter(matches(q)) : [];

  return (
    <AmcPage
      title="Annual Maintenance"
      subtitle={content.homeSubtitle}
      backTo="/"
      refreshing={refreshing}
      onRefresh={refreshAll}
      right={<Pressable accessibilityRole="button" onPress={() => router.push("/amc/visits")} style={styles.headerBtn}><Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: S[700] }}>My AMCs</Text></Pressable>}
    >
      {content.bannerImage && !bannerFailed ? (
        <Pressable disabled={!content.bannerLink} onPress={() => openLink(content.bannerLink)} style={styles.banner}>
          <Image source={{ uri: resolveMediaUrl(content.bannerImage) }} style={{ width: "100%", aspectRatio: 12 / 5 }} contentFit="cover" accessibilityLabel="Annual Maintenance banner" onError={() => setBannerFailed(true)} />
        </Pressable>
      ) : null}

      {!searching && mine.data?.length ? <MyPlans plans={mine.data} /> : null}

      {!searching && memberships.data?.length ? (
        <Section title="Choose your plan">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={196} decelerationRate="fast" style={{ marginHorizontal: -GUTTER }} contentContainerStyle={{ gap: 12, paddingHorizontal: GUTTER, paddingBottom: 8 }}>
            {memberships.data.map((m) => <MembershipBox key={m.id} plan={m} />)}
          </ScrollView>
          <Text style={{ marginTop: 4, fontSize: 11, lineHeight: 16.5, fontWeight: "500", color: S[400] }}>Each plan bundles several services for a full term — tap one to see what is inside.</Text>
        </Section>
      ) : null}

      <View>
        {searchOpen ? (
          <SearchBox value={query} onChange={setQuery} onClose={closeSearch} busy={!services && categories.length > 0} />
        ) : null}
        <Section
          hidden={searchOpen}
          title="What do you want covered?"
          action={categories.length ? (
            <Pressable accessibilityRole="button" onPress={() => setSearchOpen(true)} style={styles.searchBtn}>
              <Search size={14} color={S[600]} />
              <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: S[600] }}>Search</Text>
            </Pressable>
          ) : null}
        >
          {loading && !data ? (
            <Spinner space={48} />
          ) : searching && !foundCategories.length && !foundServices.length ? (
            <EmptyState
              icon={Search}
              title="No matching results"
              detail={`Nothing found for “${query.trim()}”. Try another keyword like AC, RO or Home AMC.`}
              action={<DarkButton title="Clear search" onPress={() => setQuery("")} />}
            />
          ) : categories.length ? (
            <View style={{ gap: 10 }}>
              {foundCategories.map((c) => <CategoryRow key={c.id} item={c} />)}
              {foundServices.map((s) => (
                <ServiceRow
                  key={`${s.categorySlug}-${s.id}`}
                  item={s}
                  onPress={() => router.push(`/amc/c/${s.categorySlug}/${s.slug}`)}
                  chips={<>{s.categoryName ? <Chip tone="orange">{s.categoryName}</Chip> : null}{fromChip(s)}</>}
                />
              ))}
            </View>
          ) : (
            <EmptyState icon={ShieldCheck} title="No plans published yet" detail="Our team is setting up the AMC catalogue. Please check back shortly." />
          )}
        </Section>
      </View>

      {categories.length && content.steps?.length ? (
        <Section title={content.stepsTitle}>
          <View style={{ gap: 10 }}>
            {content.steps.map((step, i) => <InfoCard key={`${step.title}-${i}`} icon={step.icon} number={i + 1} title={step.title} text={step.text} />)}
          </View>
        </Section>
      ) : null}
    </AmcPage>
  );
}

const styles = StyleSheet.create({
  headerBtn: { borderRadius: 14, backgroundColor: S[100], paddingHorizontal: 12, paddingVertical: 6 },
  banner: { borderRadius: 24, overflow: "hidden", borderWidth: 1, borderColor: S[200], backgroundColor: S[100] },
  ticket: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "#f5f3ff" },
  mrp: { paddingBottom: 4, fontSize: 11, lineHeight: 16.5, fontWeight: "600", color: S[400], textDecorationLine: "line-through" },
  meta: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, backgroundColor: S[100], paddingHorizontal: 8, paddingVertical: 2 },
  metaText: { fontSize: 10, lineHeight: 15, fontWeight: "700", color: S[600] },
  searchBtn: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", paddingHorizontal: 12, paddingVertical: 6, ...SHADOW.xs },
  searchBox: { marginBottom: 12, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 24, borderWidth: 1, borderColor: "#ff8a35", backgroundColor: "#fff", paddingHorizontal: 14, paddingVertical: 10, ...SHADOW.xs },
  searchClose: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: S[100] },
});
