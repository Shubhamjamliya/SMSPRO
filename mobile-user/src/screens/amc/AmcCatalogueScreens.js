// Web AmcCategoryPage.jsx (/amc/c/:categorySlug) and AmcServicePage.jsx (/amc/c/:categorySlug/:serviceSlug).
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { Check, ChevronDown, ClipboardCheck, Clock, PackageSearch, ShieldCheck, Sparkles, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import amcApi, { AMC_CONTENT_FALLBACK } from "../../api/amc";
import { AmcPage, Card, Chip, Fold, InfoCard, Point, Section, ServiceRow, Spinner, Thumb, tierTheme } from "../../components/amc/ui";
import { EmptyState, plural, S, SHADOW } from "../../components/construction/ui";
import { rupees, useLoad } from "../../components/kit";
import { resolveMediaUrl, Text } from "../../components/ui";
import { goTo } from "../../navigation/back";

/** The page could not be read (the toast says why): back to the list it came from. */
function useLeaveOnError(error, path) {
  useEffect(() => {
    if (error && !error.isNetworkError) goTo(path);
  }, [error, path]);
}

export function AmcCategoryScreen() {
  const { categorySlug } = useLocalSearchParams();
  const { data, error, loading, refreshing, refresh } = useLoad(() => amcApi.getCategory(categorySlug), [categorySlug]);
  useLeaveOnError(error, "/amc");
  const category = data?.category;
  const services = data?.services || [];
  return (
    <AmcPage title={category?.name || (loading ? "Loading…" : "AMC")} subtitle={category?.tagline || "Choose what you want covered"} backTo="/amc" refreshing={refreshing} onRefresh={refresh}>
      {loading ? <Spinner /> : (
        <>
          {category?.description ? <Card><Text style={styles.body}>{category.description}</Text></Card> : null}
          <Section title="Services">
            {services.length ? (
              <View style={{ gap: 10 }}>
                {services.map((s) => (
                  <ServiceRow
                    key={s.id}
                    item={s}
                    onPress={() => router.push(`/amc/c/${category.slug}/${s.slug}`)}
                    chips={
                      <>
                        {s.startingFrom != null ? <Chip tone="emerald">{`from ${rupees(s.startingFrom)}`}</Chip> : null}
                        <Chip>{plural(s.planCount, "plan")}</Chip>
                        {s.maxVisits > 0 ? <Chip tone="blue">{`up to ${s.maxVisits} visits`}</Chip> : null}
                      </>
                    }
                  />
                ))}
              </View>
            ) : (
              <EmptyState icon={PackageSearch} title="Nothing here yet" detail="No services have been published under this category." />
            )}
          </Section>
        </>
      )}
    </AmcPage>
  );
}

const CYCLE_LABEL = { monthly: "per month", quarterly: "per quarter", half_yearly: "per half year", yearly: "per year", one_time: "one time" };

const HeadChip = ({ children }) => <View style={styles.headChip}><Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "700", color: "#fff" }}>{children}</Text></View>;

/** Pay the listed price now, or a smaller inspection charge and be quoted after: whichever the office switched on. */
function PlanCard({ plan, onBook }) {
  const theme = tierTheme(plan.tier);
  const [all, setAll] = useState(false);
  const { direct, inspection } = plan;
  const features = plan.features || [];
  const discount = direct?.mrp > direct?.price ? Math.round(((direct.mrp - direct.price) / direct.mrp) * 100) : 0;
  return (
    <View style={[styles.plan, { borderColor: theme.ring }]}>
      <LinearGradient colors={theme.head} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.tier}><Text style={[styles.caps, { color: "#fff" }]}>{theme.label}</Text></View>
            <Text heading numberOfLines={1} style={{ marginTop: 8, fontSize: 18, lineHeight: 22.5, fontWeight: "800", color: "#fff" }}>{plan.name}</Text>
            {plan.tagline ? <Text numberOfLines={2} style={{ marginTop: 2, fontSize: 12, lineHeight: 16, fontWeight: "500", color: "rgba(255,255,255,0.85)" }}>{plan.tagline}</Text> : null}
          </View>
          {plan.badge ? <View style={styles.planBadge}><Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "800", color: S[800] }}>{plan.badge}</Text></View> : null}
        </View>
        <View style={{ marginTop: 12, flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          <HeadChip>{plural(plan.totalVisits, "visit")}</HeadChip>
          <HeadChip>{plan.durationMonths} months</HeadChip>
          {plan.includedCallouts > 0 ? <HeadChip>+{plan.includedCallouts} call-outs</HeadChip> : null}
        </View>
      </LinearGradient>

      <View style={{ gap: 14, padding: 16 }}>
        {plan.description ? <Text style={styles.body}>{plan.description}</Text> : null}
        {plan.responseTimeHours > 0 ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Clock size={14} color={S[400]} />
            <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: S[600] }}>Technician within {plan.responseTimeHours} hours</Text>
          </View>
        ) : null}
        {features.length ? <View style={{ gap: 6 }}>{(all ? features : features.slice(0, 4)).map((f) => <Point key={f}>{f}</Point>)}</View> : null}
        {features.length > 4 ? (
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setAll((v) => !v)} style={{ flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start" }}>
            <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: S[600], textDecorationLine: "underline" }}>{all ? "Show less" : `Show all ${features.length}`}</Text>
            <ChevronDown size={12} color={S[600]} style={all && { transform: [{ rotate: "180deg" }] }} />
          </Pressable>
        ) : null}

        <View style={styles.ways}>
          {direct ? (
            <View style={[styles.way, { borderColor: "#a4f4cf", backgroundColor: "#f4fef9" }]}>
              <Text style={[styles.caps, { color: "#007a55" }]}>Book directly</Text>
              <View style={styles.priceRow}>
                <Text heading={false} style={styles.price}>{rupees(direct.price)}</Text>
                {discount > 0 ? (
                  <>
                    <Text style={{ paddingBottom: 3, fontSize: 12, lineHeight: 16, color: S[400], textDecorationLine: "line-through" }}>{rupees(direct.mrp)}</Text>
                    <Text style={{ paddingBottom: 3, fontSize: 11, lineHeight: 16.5, fontWeight: "800", color: "#009966" }}>{discount}% off</Text>
                  </>
                ) : null}
              </View>
              <Text style={styles.small}>{[CYCLE_LABEL[plan.billingCycle], "cover starts straight away"].filter(Boolean).join(" · ")}</Text>
              <Pressable accessibilityRole="button" onPress={() => onBook(plan, "direct")} style={({ pressed }) => [styles.wayBtn, { backgroundColor: theme.button }, pressed && { opacity: 0.85 }]}>
                <Text heading={false} style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: "#fff" }}>{direct.advanceAmount ? `Book now · ${rupees(direct.advanceAmount)} advance` : `Book now · ${rupees(direct.price)}`}</Text>
              </Pressable>
            </View>
          ) : null}
          {inspection ? (
            <View style={[styles.way, { borderColor: "#bedbff", backgroundColor: "#f5f9ff" }]}>
              <Text style={[styles.caps, { color: "#1447e6" }]}>Or get it inspected first</Text>
              <View style={styles.priceRow}>
                <Text heading={false} style={styles.price}>{inspection.fee > 0 ? rupees(inspection.fee) : "Free"}</Text>
                <Text style={[styles.small, { paddingBottom: 3 }]}>{inspection.fromPrice ? `then from ${rupees(inspection.fromPrice)}` : "then priced for your needs"}</Text>
              </View>
              <Text style={styles.small}>A technician checks first, then we send you an exact price.</Text>
              <Pressable accessibilityRole="button" onPress={() => onBook(plan, "inspection")} style={({ pressed }) => [styles.wayBtn, { borderWidth: 1, borderColor: "#8ec5ff", backgroundColor: "#fff" }, pressed && { opacity: 0.85 }]}>
                <Text heading={false} style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: "#1447e6" }}>Book inspection{inspection.fee > 0 ? ` · ${rupees(inspection.fee)}` : ""}</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

function Covered({ title, icon: Icon, color, children }) {
  return (
    <Card>
      <View style={{ marginBottom: 8, flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon size={14} color={color} />
        <Text style={[styles.caps, { fontSize: 11, lineHeight: 16.5, letterSpacing: 0.55, color }]}>{title}</Text>
      </View>
      <View style={{ gap: 6 }}>{children}</View>
    </Card>
  );
}

export function AmcServiceScreen() {
  const { categorySlug, serviceSlug } = useLocalSearchParams();
  const backTo = categorySlug ? `/amc/c/${categorySlug}` : "/amc";
  const { data, error, loading, refreshing, refresh } = useLoad(() => amcApi.getService(serviceSlug, categorySlug ? { category: categorySlug } : {}), [serviceSlug, categorySlug]);
  const copy = useLoad(() => amcApi.getContent(), [], { silent: true });
  useLeaveOnError(error, backTo);
  const service = data?.service;
  const plans = data?.plans || [];
  const book = (plan, type) => router.push({ pathname: "/amc/plan/[id]/book", params: { id: plan.id, type } });
  const note = copy.data?.serviceFooterNote || AMC_CONTENT_FALLBACK.serviceFooterNote;

  return (
    <AmcPage title={service?.name || (loading ? "Loading…" : "AMC")} subtitle={data?.category?.name || ""} backTo={backTo} refreshing={refreshing} onRefresh={refresh}>
      {loading ? <Spinner /> : !service ? (
        <EmptyState icon={PackageSearch} title="Service not found" detail="It may have been removed." />
      ) : (
        <>
          <Card style={{ padding: 0, overflow: "hidden" }}>
            {service.image ? <Image source={{ uri: resolveMediaUrl(service.image) }} style={{ width: "100%", height: 160 }} contentFit="cover" /> : null}
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 14, padding: 16 }}>
              {service.image ? null : <Thumb icon={service.icon} size={48} gradient />}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text heading style={{ fontSize: 18, lineHeight: 22.5, fontWeight: "800", color: S[900] }}>{service.name}</Text>
                {service.tagline ? <Text style={{ marginTop: 2, fontSize: 12, lineHeight: 16, fontWeight: "500", color: S[500] }}>{service.tagline}</Text> : null}
                {service.description ? <Text style={[styles.body, { marginTop: 8 }]}>{service.description}</Text> : null}
              </View>
            </View>
          </Card>

          {service.highlights?.length ? (
            <Section title="What we provide">
              <View style={{ gap: 10 }}>{service.highlights.map((h, i) => <InfoCard key={`${h.title}-${i}`} icon={h.icon} title={h.title} text={h.description} />)}</View>
            </Section>
          ) : null}

          <Section title="Choose your plan" extra={plans.length ? `${plans.length} available` : null}>
            {plans.length ? (
              <View style={{ gap: 12 }}>{plans.map((p) => <PlanCard key={p.id} plan={p} onBook={book} />)}</View>
            ) : (
              <EmptyState icon={Sparkles} title="No plans yet" detail="Plans for this service have not been published. Please check back soon." />
            )}
          </Section>

          {service.inclusions?.length || service.exclusions?.length ? (
            <Section title="What's covered">
              <View style={{ gap: 10 }}>
                {service.inclusions?.length ? (
                  <Covered title="Included" icon={ShieldCheck} color="#007a55">
                    {service.inclusions.map((t) => <Point key={t} icon={Check} size={14}>{t}</Point>)}
                  </Covered>
                ) : null}
                {service.exclusions?.length ? (
                  <Covered title="Not included" icon={X} color="#ec003f">
                    {service.exclusions.map((t) => <Point key={t} icon={X} size={14} color="#ff637e" textColor={S[600]}>{t}</Point>)}
                  </Covered>
                ) : null}
              </View>
            </Section>
          ) : null}

          {service.faqs?.length ? (
            <Section title="Common questions">
              <View style={{ gap: 8 }}>{service.faqs.map((f, i) => <Fold key={i} line weight="700" title={f.question}>{f.answer}</Fold>)}</View>
            </Section>
          ) : null}

          {note ? (
            <View style={styles.note}>
              <ClipboardCheck size={16} color={S[400]} style={{ marginTop: 2 }} />
              <Text style={{ flex: 1, fontSize: 12, lineHeight: 16, fontWeight: "500", color: S[600] }}>{note}</Text>
            </View>
          ) : null}
        </>
      )}
    </AmcPage>
  );
}

const styles = StyleSheet.create({
  body: { fontSize: 13, lineHeight: 21, color: S[600] },
  small: { fontSize: 11, lineHeight: 16.5, fontWeight: "500", color: S[500] },
  caps: { fontSize: 10, lineHeight: 15, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase" },
  plan: { borderRadius: 24, borderWidth: 1, backgroundColor: "#fff", overflow: "hidden", ...SHADOW.xs },
  tier: { alignSelf: "flex-start", borderRadius: 999, backgroundColor: "rgba(255,255,255,0.2)", paddingHorizontal: 8, paddingVertical: 2 },
  headChip: { borderRadius: 999, backgroundColor: "rgba(255,255,255,0.15)", paddingHorizontal: 8, paddingVertical: 2 },
  planBadge: { borderRadius: 999, backgroundColor: "#fff", paddingHorizontal: 10, paddingVertical: 4 },
  ways: { gap: 10, borderTopWidth: 1, borderTopColor: S[100], paddingTop: 14 },
  way: { borderRadius: 14, borderWidth: 1, padding: 12 },
  priceRow: { marginTop: 2, flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", columnGap: 6 },
  price: { fontSize: 20, lineHeight: 28, fontWeight: "800", color: S[900] },
  wayBtn: { marginTop: 10, borderRadius: 14, alignItems: "center", paddingHorizontal: 16, paddingVertical: 10 },
  note: { flexDirection: "row", alignItems: "flex-start", gap: 10, borderRadius: 24, backgroundColor: S[100], padding: 14 },
});
