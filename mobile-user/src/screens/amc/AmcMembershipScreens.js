// Web AmcMembershipPage.jsx (/amc/m/:id) and AmcMembershipService.jsx (/amc/m/:id/s/:serviceId):
// what a membership contains, and one of its services in full. The buy bar stays in reach.
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { CalendarClock, CalendarDays, ChevronRight, ShieldCheck, X } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import amcApi, { durationLabel } from "../../api/amc";
import { AmcPage, BuyBar, Card, Chip, Fold, ORANGE, Point, Section, ServiceIcon, Spinner, Thumb, TierChip, tierTheme } from "../../components/amc/ui";
import { DarkButton, EmptyState, plural, S } from "../../components/construction/ui";
import { errorMessage, rupees, useLoad } from "../../components/kit";
import { resolveMediaUrl, Text } from "../../components/ui";
import { useAppLocation } from "../../context/LocationContext";
import { goTo } from "../../navigation/back";

const HOME_PATH = "/amc";

function useMembership(id) {
  const { location } = useAppLocation();
  const pin = { latitude: location?.latitude, longitude: location?.longitude };
  return useLoad(() => amcApi.getMembership(id, pin), [id, pin.latitude, pin.longitude], { silent: true });
}

const PlanPage = (props) => <AmcPage nav={false} {...props} />;

export function AmcMembershipScreen() {
  const { id } = useLocalSearchParams();
  const { data: plan, error, loading, refreshing, refresh } = useMembership(id);
  if (loading || !plan) {
    return (
      <PlanPage title="Plan" backTo={HOME_PATH}>
        {loading ? <Spinner space={80} /> : (
          <EmptyState
            icon={ShieldCheck}
            title="Plan not available"
            detail={errorMessage(error, "This plan is not available right now.")}
            action={<DarkButton title="See other plans" color={ORANGE[600]} onPress={() => goTo(HOME_PATH)} />}
          />
        )}
      </PlanPage>
    );
  }

  const stats = [
    [CalendarClock, durationLabel(plan.durationMonths), "Valid for"],
    [ShieldCheck, plan.serviceCount, plan.serviceCount === 1 ? "Service" : "Services"],
    [CalendarDays, plan.totalVisits, "Visits"],
  ];
  return (
    <PlanPage title={plan.name} subtitle={`${tierTheme(plan.tier).label} plan`} backTo={HOME_PATH} refreshing={refreshing} onRefresh={refresh} footer={<BuyBar plan={plan} onPress={() => router.push(`/amc/m/${plan.id}/buy`)} />}>
      <Card accent={ORANGE[500]} style={{ padding: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <TierChip tier={plan.tier} />
            <Text heading style={styles.h1}>{plan.name}</Text>
            {plan.tagline ? <Text style={[styles.sub, { marginTop: 2 }]}>{plan.tagline}</Text> : null}
          </View>
          {plan.badge ? <Chip tone="dark" style={{ paddingHorizontal: 10, paddingVertical: 4 }}>{plan.badge}</Chip> : null}
        </View>
        <View style={{ marginTop: 16, flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
          <Text heading={false} style={{ fontSize: 30, lineHeight: 36, fontWeight: "800", color: S[900] }}>{rupees(plan.price)}</Text>
          {plan.mrp ? (
            <>
              <Text style={{ paddingBottom: 4, fontSize: 14, lineHeight: 20, fontWeight: "600", color: S[400], textDecorationLine: "line-through" }}>{rupees(plan.mrp)}</Text>
              <Chip tone="emerald" style={{ alignSelf: "flex-end", marginBottom: 4 }}>{`${plan.savePercent}% off`}</Chip>
            </>
          ) : null}
        </View>
        <Text style={{ marginTop: 4, fontSize: 11, lineHeight: 16.5, fontWeight: "500", color: S[500] }}>
          {plan.advanceAmount
            ? `Book with ${rupees(plan.advanceAmount)} now. The remaining ${rupees(plan.price - plan.advanceAmount)} is paid ${plan.balanceMode === "at_end" ? "before the last visit" : "in parts, visit by visit"}.`
            : "One payment. No renewals until it ends."}
        </Text>
        <View style={{ marginTop: 16, flexDirection: "row", gap: 8 }}>
          {stats.map(([Icon, value, label]) => (
            <View key={label} style={styles.stat}>
              <Icon size={16} color={ORANGE[500]} />
              <Text heading={false} style={{ marginTop: 4, fontSize: 14, lineHeight: 17.5, fontWeight: "800", color: S[900] }}>{value}</Text>
              <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "600", color: S[500] }}>{label}</Text>
            </View>
          ))}
        </View>
      </Card>

      <Section title="What you get">
        <View style={{ gap: 10 }}>
          {(plan.services || []).map((s) => (
            <Card key={s.id} onPress={() => router.push(`/amc/m/${plan.id}/s/${s.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <Thumb image={s.image} icon={s.icon} size={48} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text heading numberOfLines={1} style={{ fontSize: 14, lineHeight: 21, fontWeight: "800", color: S[900] }}>{s.name}</Text>
                <Text numberOfLines={1} style={styles.sub}>{s.tagline || s.categoryName}</Text>
              </View>
              <VisitCount value={s.visits} label={s.visits === 1 ? "visit" : "visits"} />
              <ChevronRight size={16} color={S[400]} />
            </Card>
          ))}
        </View>
      </Section>

      <View style={styles.green}>
        <Point color="#004f3b" textColor="#004f3b">
          <Text style={{ fontSize: 13, lineHeight: 19.5, fontWeight: "600", color: "#004f3b" }}>Every service above is yours for {durationLabel(plan.durationMonths)} from the day you book, with the visits shown for each.</Text>
        </Point>
      </View>

      {plan.description ? <Text style={styles.body}>{plan.description}</Text> : null}
      {plan.features?.length ? (
        <Section title="Also included">
          <Card style={{ gap: 8 }}>{plan.features.map((f) => <Point key={f}>{f}</Point>)}</Card>
        </Section>
      ) : null}
      {plan.terms ? <Fold title="Terms of this plan">{plan.terms}</Fold> : null}
    </PlanPage>
  );
}

/** Number over a tiny caption, at the end of a service row. */
export const VisitCount = ({ value, label }) => (
  <View style={styles.count}>
    <Text heading={false} style={{ fontSize: 16, lineHeight: 17, fontWeight: "800", color: S[900] }}>{value}</Text>
    <Text style={{ fontSize: 9, lineHeight: 13.5, fontWeight: "700", letterSpacing: 0.225, color: S[500], textTransform: "uppercase" }}>{label}</Text>
  </View>
);

export function AmcMembershipServiceScreen() {
  const { id, serviceId } = useLocalSearchParams();
  const { data: plan, loading, refreshing, refresh } = useMembership(id);
  const service = plan?.services?.find((s) => String(s.id) === String(serviceId));
  const backTo = `/amc/m/${id}`;
  if (loading || !service) {
    return (
      <PlanPage title="Service" backTo={backTo}>
        {loading ? <Spinner space={80} /> : <EmptyState icon={ShieldCheck} title="Service not available" detail="It may no longer be part of this plan." />}
      </PlanPage>
    );
  }
  return (
    <PlanPage title={service.name} subtitle={`${plan.name} plan`} backTo={backTo} refreshing={refreshing} onRefresh={refresh} footer={<BuyBar plan={plan} onPress={() => router.push(`/amc/m/${plan.id}/buy`)} />}>
      {service.image ? <Image source={{ uri: resolveMediaUrl(service.image) }} style={styles.photo} contentFit="cover" accessibilityLabel={service.name} /> : null}
      <Card accent={ORANGE[500]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Thumb icon={service.icon} size={44} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text heading style={{ fontSize: 18, lineHeight: 22.5, fontWeight: "800", color: S[900] }}>{service.name}</Text>
            <Text style={styles.sub}>{service.tagline || service.categoryName}</Text>
          </View>
        </View>
        <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 6 }}>
          <CalendarDays size={16} color={ORANGE[500]} />
          <Text style={{ flex: 1, fontSize: 13, lineHeight: 19.5, fontWeight: "700", color: S[800] }}>{plural(service.visits, "visit")} during your {durationLabel(plan.durationMonths)} plan</Text>
        </View>
        {service.description ? <Text style={[styles.body, { marginTop: 8 }]}>{service.description}</Text> : null}
      </Card>

      {service.highlights?.length ? (
        <Section title="What we provide">
          <View style={{ gap: 10 }}>
            {service.highlights.map((h, i) => (
              <Card key={i} style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
                <ServiceIcon name={h.icon} size={20} color={ORANGE[500]} style={{ marginTop: 2 }} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: 13, lineHeight: 19.5, fontWeight: "800", color: S[900] }}>{h.title}</Text>
                  {h.description ? <Text style={styles.sub}>{h.description}</Text> : null}
                </View>
              </Card>
            ))}
          </View>
        </Section>
      ) : null}
      {service.includes?.length ? (
        <Section title="What is included"><Card style={{ gap: 8 }}>{service.includes.map((t, i) => <Point key={i}>{t}</Point>)}</Card></Section>
      ) : null}
      {service.exclusions?.length ? (
        <Section title="Not included"><Card style={{ gap: 8 }}>{service.exclusions.map((t, i) => <Point key={i} icon={X} size={14} color="#ff637e" textColor={S[600]}>{t}</Point>)}</Card></Section>
      ) : null}
      {service.faqs?.length ? (
        <Section title="Common questions"><View style={{ gap: 8 }}>{service.faqs.map((f, i) => <Fold key={i} title={f.question}>{f.answer}</Fold>)}</View></Section>
      ) : null}
    </PlanPage>
  );
}

const styles = StyleSheet.create({
  h1: { marginTop: 8, fontSize: 20, lineHeight: 25, fontWeight: "800", color: S[900] },
  sub: { fontSize: 12, lineHeight: 16, fontWeight: "500", color: S[500] },
  body: { fontSize: 13, lineHeight: 21, fontWeight: "500", color: S[600] },
  stat: { flex: 1, alignItems: "center", borderRadius: 14, backgroundColor: S[50], paddingHorizontal: 8, paddingVertical: 10 },
  count: { alignItems: "center", borderRadius: 14, backgroundColor: S[100], paddingHorizontal: 10, paddingVertical: 6 },
  green: { borderRadius: 24, borderWidth: 1, borderColor: "#d0fae5", backgroundColor: "#ecfdf5", padding: 14 },
  photo: { width: "100%", height: 176, borderRadius: 24, borderWidth: 1, borderColor: S[200] },
});
