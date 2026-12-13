// Web AmcCategoryPage.jsx (/amc/c/:categorySlug) and AmcServicePage.jsx (/amc/c/:categorySlug/:serviceSlug).
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { BadgeCheck, Check, ChevronDown, ClipboardCheck, Clock, PackageSearch, ShieldCheck, Sparkles, X } from "lucide-react-native";
import { Text } from "../../components/ui";
import AppImage from "../../components/ui/AppImage";
import {
  Card,
  EmptyState,
  ListRow,
  Loader,
  Page,
  Pill,
  PrimaryButton,
  Section,
  SLATE,
  rupees,
  useLoad,
  useModuleTheme,
} from "../../components/kit";
import { useAppLocation } from "../../context/LocationContext";
import amcApi, { AMC_CONTENT_FALLBACK, tierLabel } from "../../api/amc";

export function AmcCategoryScreen() {
  const { categorySlug } = useLocalSearchParams();
  const { location } = useAppLocation();
  const { data, loading, refreshing, refresh } = useLoad(
    () => amcApi.getCategory(categorySlug, { latitude: location?.latitude, longitude: location?.longitude }),
    [categorySlug, location?.latitude, location?.longitude],
  );
  const category = data?.category;
  const services = data?.services || [];
  return (
    <Page title={category?.name || "AMC"} subtitle={category?.tagline} backTo="/amc" refreshing={refreshing} onRefresh={refresh}>
      {loading ? (
        <Loader />
      ) : (
        <>
          {category?.description ? (
            <Card style={{ marginBottom: 14 }}>
              <Text style={{ fontSize: 13, color: SLATE[600], lineHeight: 19 }}>{category.description}</Text>
            </Card>
          ) : null}
          {services.length ? (
            services.map((s) => (
              <ListRow
                key={s.id}
                title={s.name}
                subtitle={s.tagline}
                image={s.image}
                icon={s.image ? undefined : ShieldCheck}
                onPress={() => router.push(`/amc/c/${category?.slug || categorySlug}/${s.slug}`)}
                badges={
                  <>
                    {s.startingFrom != null ? <Pill tone="green">{`from ${rupees(s.startingFrom)}`}</Pill> : null}
                    <Pill>{`${s.planCount} plan${s.planCount === 1 ? "" : "s"}`}</Pill>
                    {s.maxVisits > 0 ? <Pill tone="blue">{`up to ${s.maxVisits} visits`}</Pill> : null}
                  </>
                }
              />
            ))
          ) : (
            <EmptyState icon={PackageSearch} title="No services yet" detail="No services have been published under this category." />
          )}
        </>
      )}
    </Page>
  );
}

const CYCLE_LABEL = { monthly: "per month", quarterly: "per quarter", half_yearly: "per half year", yearly: "per year", one_time: "one time" };

function PlanCard({ plan, onBook }) {
  const theme = useModuleTheme();
  const [all, setAll] = useState(false);
  const features = all ? plan.features || [] : (plan.features || []).slice(0, 4);
  const discount =
    plan.direct?.mrp && plan.direct.mrp > plan.direct.price ? Math.round(((plan.direct.mrp - plan.direct.price) / plan.direct.mrp) * 100) : 0;
  return (
    <Card padded={false} style={{ marginBottom: 12, overflow: "hidden" }}>
      <View style={[styles.planHead, { backgroundColor: theme.primary }]}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <View style={styles.headPill}><Text style={styles.headPillText}>{tierLabel(plan.tier).toUpperCase()}</Text></View>
            <Text style={styles.planName}>{plan.name}</Text>
            {plan.tagline ? <Text style={styles.planTag}>{plan.tagline}</Text> : null}
          </View>
          {plan.badge ? <View style={styles.badge}><Text style={styles.badgeText}>{plan.badge}</Text></View> : null}
        </View>
        <View style={{ flexDirection: "row", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
          <View style={styles.headPill}><Text style={styles.headPillText}>{plan.totalVisits} visit{plan.totalVisits === 1 ? "" : "s"}</Text></View>
          <View style={styles.headPill}><Text style={styles.headPillText}>{plan.durationMonths} months</Text></View>
          {plan.includedCallouts > 0 ? <View style={styles.headPill}><Text style={styles.headPillText}>+{plan.includedCallouts} call-outs</Text></View> : null}
        </View>
      </View>
      <View style={{ padding: 14 }}>
        {plan.description ? <Text style={styles.body}>{plan.description}</Text> : null}
        {plan.responseTimeHours > 0 ? (
          <View style={styles.inline}><Clock size={13} color={SLATE[400]} /><Text style={styles.small}>Technician within {plan.responseTimeHours} hours</Text></View>
        ) : null}
        {features.map((f) => (
          <View key={f} style={styles.inline}><BadgeCheck size={15} color="#059669" /><Text style={[styles.body, { flex: 1 }]}>{f}</Text></View>
        ))}
        {(plan.features || []).length > 4 ? (
          <Pressable onPress={() => setAll((v) => !v)} style={styles.inline}>
            <Text style={styles.link}>{all ? "Show less" : `Show all ${plan.features.length}`}</Text>
            <ChevronDown size={12} color={SLATE[600]} />
          </Pressable>
        ) : null}

        {plan.direct ? (
          <View style={[styles.way, { borderColor: "#A7F3D0", backgroundColor: "#ECFDF599" }]}>
            <Text style={[styles.wayTitle, { color: "#047857" }]}>BOOK DIRECTLY</Text>
            <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 6, flexWrap: "wrap" }}>
              <Text style={styles.price}>{rupees(plan.direct.price)}</Text>
              {discount > 0 ? (
                <>
                  <Text style={styles.strike}>{rupees(plan.direct.mrp)}</Text>
                  <Text style={{ fontSize: 11, fontWeight: "800", color: "#059669" }}>{discount}% off</Text>
                </>
              ) : null}
            </View>
            <Text style={styles.small}>{CYCLE_LABEL[plan.billingCycle] || ""} · cover starts straight away</Text>
            <PrimaryButton
              style={{ marginTop: 10, height: 44 }}
              title={plan.direct.advanceAmount ? `Book now · ${rupees(plan.direct.advanceAmount)} advance` : `Book now · ${rupees(plan.direct.price)}`}
              onPress={() => onBook(plan, "direct")}
            />
          </View>
        ) : null}
        {plan.inspection ? (
          <View style={[styles.way, { borderColor: "#BFDBFE", backgroundColor: "#EFF6FF99" }]}>
            <Text style={[styles.wayTitle, { color: "#1D4ED8" }]}>OR GET IT INSPECTED FIRST</Text>
            <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 6, flexWrap: "wrap" }}>
              <Text style={styles.price}>{plan.inspection.fee > 0 ? rupees(plan.inspection.fee) : "Free"}</Text>
              <Text style={styles.small}>{plan.inspection.fromPrice ? `then from ${rupees(plan.inspection.fromPrice)}` : "then priced for your needs"}</Text>
            </View>
            <Text style={styles.small}>A technician checks first, then we send you an exact price.</Text>
            <PrimaryButton
              variant="outline"
              style={{ marginTop: 10, height: 44 }}
              title={`Book inspection${plan.inspection.fee > 0 ? ` · ${rupees(plan.inspection.fee)}` : ""}`}
              onPress={() => onBook(plan, "inspection")}
            />
          </View>
        ) : null}
      </View>
    </Card>
  );
}

export function AmcServiceScreen() {
  const { categorySlug, serviceSlug } = useLocalSearchParams();
  const theme = useModuleTheme();
  const [openFaq, setOpenFaq] = useState(null);
  const { data, loading, refreshing, refresh } = useLoad(async () => {
    const [result, content] = await Promise.all([
      amcApi.getService(serviceSlug, categorySlug ? { category: categorySlug } : {}),
      amcApi.getContent().catch(() => null),
    ]);
    return { ...result, footerNote: content?.serviceFooterNote || AMC_CONTENT_FALLBACK.serviceFooterNote };
  }, [serviceSlug, categorySlug]);
  const service = data?.service;
  const plans = data?.plans || [];
  const book = (plan, mode) => router.push({ pathname: "/amc/plan/[id]/book", params: { id: plan.id, type: mode } });

  return (
    <Page
      title={service?.name || "Loading…"}
      subtitle={data?.category?.name || ""}
      backTo={categorySlug ? `/amc/c/${categorySlug}` : "/amc"}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {loading ? (
        <Loader />
      ) : !service ? (
        <EmptyState icon={PackageSearch} title="Service not found" detail="It may have been removed." />
      ) : (
        <>
          <Card padded={false} style={{ overflow: "hidden" }}>
            {service.image ? <AppImage src={service.image} style={{ width: "100%", height: 160 }} placeholderType="none" /> : null}
            <View style={{ padding: 14 }}>
              <Text style={{ fontSize: 18, fontWeight: "800", color: SLATE[900] }}>{service.name}</Text>
              {service.tagline ? <Text style={styles.small}>{service.tagline}</Text> : null}
              {service.description ? <Text style={[styles.body, { marginTop: 8 }]}>{service.description}</Text> : null}
            </View>
          </Card>

          {service.highlights?.length ? (
            <Section title="What we provide">
              {service.highlights.map((h, i) => (
                <Card key={`${h.title}-${i}`} style={{ marginBottom: 8 }}>
                  <Text style={{ fontSize: 13.5, fontWeight: "700", color: SLATE[900] }}>{h.title}</Text>
                  {h.description ? <Text style={styles.small}>{h.description}</Text> : null}
                </Card>
              ))}
            </Section>
          ) : null}

          <Section title={`Choose your plan${plans.length ? ` · ${plans.length} available` : ""}`}>
            {plans.length ? (
              plans.map((p) => <PlanCard key={p.id} plan={p} onBook={book} />)
            ) : (
              <EmptyState icon={Sparkles} title="No plans yet" detail="Plans for this service have not been published. Please check back soon." />
            )}
          </Section>

          {service.inclusions?.length || service.exclusions?.length ? (
            <Section title="What's covered">
              {service.inclusions?.length ? (
                <Card style={{ marginBottom: 10 }}>
                  <View style={styles.inline}><ShieldCheck size={13} color="#047857" /><Text style={[styles.wayTitle, { color: "#047857" }]}>INCLUDED</Text></View>
                  {service.inclusions.map((item) => (
                    <View key={item} style={styles.inline}><Check size={13} color="#059669" /><Text style={[styles.body, { flex: 1 }]}>{item}</Text></View>
                  ))}
                </Card>
              ) : null}
              {service.exclusions?.length ? (
                <Card>
                  <View style={styles.inline}><X size={13} color="#E11D48" /><Text style={[styles.wayTitle, { color: "#E11D48" }]}>NOT INCLUDED</Text></View>
                  {service.exclusions.map((item) => (
                    <View key={item} style={styles.inline}><X size={13} color="#FB7185" /><Text style={[styles.body, { flex: 1 }]}>{item}</Text></View>
                  ))}
                </Card>
              ) : null}
            </Section>
          ) : null}

          {service.faqs?.length ? (
            <Section title="Common questions">
              {service.faqs.map((faq, i) => (
                <Card key={i} onPress={() => setOpenFaq(openFaq === i ? null : i)} style={{ marginBottom: 8 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                    <Text style={{ flex: 1, fontSize: 13.5, fontWeight: "700", color: SLATE[900] }}>{faq.question}</Text>
                    <ChevronDown size={16} color={SLATE[400]} style={openFaq === i && { transform: [{ rotate: "180deg" }] }} />
                  </View>
                  {openFaq === i && faq.answer ? <Text style={[styles.body, { marginTop: 8 }]}>{faq.answer}</Text> : null}
                </Card>
              ))}
            </Section>
          ) : null}

          {data.footerNote ? (
            <View style={[styles.note, { marginTop: 18 }]}>
              <ClipboardCheck size={15} color={SLATE[400]} />
              <Text style={[styles.small, { flex: 1 }]}>{data.footerNote}</Text>
            </View>
          ) : null}
          <View style={{ height: 1, backgroundColor: theme.background }} />
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  planHead: { padding: 14 },
  headPill: { alignSelf: "flex-start", backgroundColor: "rgba(255,255,255,0.2)", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  headPillText: { color: "#fff", fontSize: 10.5, fontWeight: "700" },
  planName: { color: "#fff", fontSize: 18, fontWeight: "800", marginTop: 8 },
  planTag: { color: "rgba(255,255,255,0.85)", fontSize: 12, marginTop: 2 },
  badge: { backgroundColor: "#fff", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start" },
  badgeText: { fontSize: 10, fontWeight: "800", color: SLATE[800] },
  body: { fontSize: 13, color: SLATE[600], lineHeight: 19 },
  small: { fontSize: 12, color: SLATE[500], marginTop: 2 },
  inline: { flexDirection: "row", alignItems: "flex-start", gap: 6, marginTop: 6 },
  link: { fontSize: 12, fontWeight: "700", color: SLATE[600], textDecorationLine: "underline" },
  way: { borderWidth: 1, borderRadius: 12, padding: 12, marginTop: 12 },
  wayTitle: { fontSize: 10, fontWeight: "800", letterSpacing: 0.8 },
  price: { fontSize: 20, fontWeight: "800", color: SLATE[900], marginTop: 2 },
  strike: { fontSize: 12, color: SLATE[400], textDecorationLine: "line-through", paddingBottom: 2 },
  note: { flexDirection: "row", gap: 8, backgroundColor: SLATE[100], borderRadius: 16, padding: 14 },
});
