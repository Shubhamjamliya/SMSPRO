// Web AmcMembershipPage.jsx (/amc/m/:id) and AmcMembershipService.jsx (/amc/m/:id/s/:serviceId).
import { StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { BadgeCheck, CalendarClock, CalendarDays, ShieldCheck } from "lucide-react-native";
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
import amcApi, { durationLabel, tierLabel } from "../../api/amc";

function useMembership(id) {
  const { location } = useAppLocation();
  return useLoad(
    () => amcApi.getMembership(id, { latitude: location?.latitude, longitude: location?.longitude }),
    [id, location?.latitude, location?.longitude],
    { silent: true },
  );
}

export function AmcMembershipScreen() {
  const { id } = useLocalSearchParams();
  const theme = useModuleTheme();
  const { data: plan, loading, refreshing, refresh } = useMembership(id);

  if (loading) return <Page title="Plan" backTo="/amc"><Loader /></Page>;
  if (!plan) {
    return (
      <Page title="Plan" backTo="/amc">
        <EmptyState
          icon={ShieldCheck}
          title="Plan not available"
          detail="It may not be sold at your address."
          action={<PrimaryButton title="See other plans" onPress={() => router.dismissTo("/amc")} />}
        />
      </Page>
    );
  }

  return (
    <Page
      title={plan.name}
      subtitle={`${tierLabel(plan.tier)} plan`}
      backTo="/amc"
      refreshing={refreshing}
      onRefresh={refresh}
      footer={
        <PrimaryButton
          title={`Buy ${plan.name} · ${rupees(plan.price)}`}
          onPress={() => router.push(`/amc/m/${plan.id}/buy`)}
        />
      }
    >
      <Card style={{ borderTopWidth: 3, borderTopColor: theme.primary }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Pill tone="orange">{tierLabel(plan.tier).toUpperCase()}</Pill>
          {plan.badge ? <Pill style={{ backgroundColor: SLATE[900] }}><Text style={{ color: "#fff", fontSize: 10 }}>{plan.badge}</Text></Pill> : null}
        </View>
        <Text style={styles.h1}>{plan.name}</Text>
        {plan.tagline ? <Text style={styles.small}>{plan.tagline}</Text> : null}
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, marginTop: 14 }}>
          <Text style={{ fontSize: 30, fontWeight: "800", color: SLATE[900] }}>{rupees(plan.price)}</Text>
          {plan.mrp ? (
            <>
              <Text style={styles.strike}>{rupees(plan.mrp)}</Text>
              {plan.savePercent ? <Pill tone="green">{`${plan.savePercent}% off`}</Pill> : null}
            </>
          ) : null}
        </View>
        <View style={styles.stats}>
          {[
            { Icon: CalendarClock, value: durationLabel(plan.durationMonths), label: "Valid for" },
            { Icon: ShieldCheck, value: plan.serviceCount, label: plan.serviceCount === 1 ? "Service" : "Services" },
            { Icon: CalendarDays, value: plan.totalVisits, label: "Visits" },
          ].map(({ Icon, value, label }) => (
            <View key={label} style={styles.stat}>
              <Icon size={16} color={theme.primary} />
              <Text style={styles.statValue}>{value}</Text>
              <Text style={styles.statLabel}>{label}</Text>
            </View>
          ))}
        </View>
      </Card>

      <Section title="Services included">
        {(plan.services || []).map((s) => (
          <ListRow
            key={s.id}
            title={s.name}
            subtitle={s.tagline || s.categoryName}
            image={s.image}
            icon={s.image ? undefined : ShieldCheck}
            onPress={() => router.push(`/amc/m/${plan.id}/s/${s.id}`)}
            right={
              <View style={styles.visits}>
                <Text style={{ fontSize: 16, fontWeight: "800", color: SLATE[900] }}>{s.visits}</Text>
                <Text style={{ fontSize: 9, fontWeight: "700", color: SLATE[500] }}>VISIT{s.visits === 1 ? "" : "S"}</Text>
              </View>
            }
          />
        ))}
      </Section>

      <View style={styles.green}>
        <BadgeCheck size={16} color="#064E3B" />
        <Text style={{ flex: 1, fontSize: 13, fontWeight: "600", color: "#064E3B" }}>
          Every service above is yours for {durationLabel(plan.durationMonths)} from the day you book, with the visits shown for each.
        </Text>
      </View>

      {plan.description ? <Text style={[styles.body, { marginTop: 14 }]}>{plan.description}</Text> : null}

      {plan.features?.length ? (
        <Section title="Also included">
          <Card>
            {plan.features.map((f) => (
              <View key={f} style={styles.inline}>
                <BadgeCheck size={15} color="#059669" />
                <Text style={[styles.body, { flex: 1 }]}>{f}</Text>
              </View>
            ))}
          </Card>
        </Section>
      ) : null}

      {plan.terms ? (
        <Section title="Terms">
          <Text style={styles.small}>{plan.terms}</Text>
        </Section>
      ) : null}
    </Page>
  );
}

export function AmcMembershipServiceScreen() {
  const { id, serviceId } = useLocalSearchParams();
  const { data: plan, loading } = useMembership(id);
  const service = plan?.services?.find((s) => String(s.id) === String(serviceId));
  const backTo = `/amc/m/${id}`;

  if (loading || !service) {
    return (
      <Page title="Service" backTo={backTo}>
        {loading ? <Loader /> : <EmptyState icon={ShieldCheck} title="Service not available" detail="It may no longer be part of this plan." />}
      </Page>
    );
  }
  const list = (title, items, tone) =>
    items?.length ? (
      <Section title={title}>
        <Card>
          {items.map((p, i) => (
            <View key={i} style={styles.inline}>
              <BadgeCheck size={14} color={tone} />
              <Text style={[styles.body, { flex: 1 }]}>{p}</Text>
            </View>
          ))}
        </Card>
      </Section>
    ) : null;

  return (
    <Page title={service.name} subtitle={`${plan.name} plan`} backTo={backTo}>
      {service.image ? <AppImage src={service.image} style={{ width: "100%", height: 176, borderRadius: 16 }} placeholderType="none" /> : null}
      <Card style={{ marginTop: service.image ? 14 : 0 }}>
        <Text style={styles.h1}>{service.name}</Text>
        <Text style={styles.small}>{service.tagline || service.categoryName}</Text>
        <View style={styles.inline}>
          <CalendarDays size={14} color={SLATE[700]} />
          <Text style={{ fontSize: 13, fontWeight: "700", color: SLATE[800] }}>
            {service.visits} visit{service.visits === 1 ? "" : "s"} during your {durationLabel(plan.durationMonths)} plan
          </Text>
        </View>
        {service.description ? <Text style={[styles.body, { marginTop: 8 }]}>{service.description}</Text> : null}
      </Card>
      {service.highlights?.length ? (
        <Section title="What we provide">
          {service.highlights.map((h, i) => (
            <Card key={i} style={{ marginBottom: 8 }}>
              <Text style={{ fontSize: 13.5, fontWeight: "800", color: SLATE[900] }}>{h.title}</Text>
              {h.description ? <Text style={styles.small}>{h.description}</Text> : null}
            </Card>
          ))}
        </Section>
      ) : null}
      {list("What is included", service.includes, "#059669")}
      {list("Not included", service.exclusions, "#E11D48")}
      {service.faqs?.length ? (
        <Section title="Common questions">
          {service.faqs.map((faq, i) => (
            <Card key={i} style={{ marginBottom: 8 }}>
              <Text style={{ fontSize: 13.5, fontWeight: "700", color: SLATE[900] }}>{faq.question}</Text>
              <Text style={[styles.small, { marginTop: 6 }]}>{faq.answer}</Text>
            </Card>
          ))}
        </Section>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  h1: { fontSize: 20, fontWeight: "800", color: SLATE[900], marginTop: 8 },
  small: { fontSize: 12, color: SLATE[500], marginTop: 2 },
  body: { fontSize: 13, color: SLATE[600], lineHeight: 19 },
  strike: { fontSize: 14, color: SLATE[400], textDecorationLine: "line-through", paddingBottom: 4 },
  stats: { flexDirection: "row", gap: 8, marginTop: 14 },
  stat: { flex: 1, backgroundColor: SLATE[50], borderRadius: 12, paddingVertical: 10, alignItems: "center" },
  statValue: { fontSize: 14, fontWeight: "800", color: SLATE[900], marginTop: 4 },
  statLabel: { fontSize: 10, fontWeight: "600", color: SLATE[500] },
  visits: { backgroundColor: SLATE[100], borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6, alignItems: "center" },
  green: { flexDirection: "row", gap: 8, backgroundColor: "#ECFDF5", borderRadius: 16, padding: 14, marginTop: 14 },
  inline: { flexDirection: "row", gap: 8, marginTop: 6, alignItems: "flex-start" },
});
