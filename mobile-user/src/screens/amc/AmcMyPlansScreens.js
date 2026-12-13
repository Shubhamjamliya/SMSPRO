// Web AmcMyPlans.jsx (/amc/my-plans), AmcMyPlanDetail.jsx (/amc/my-plans/:id) with
// PlanVisits.jsx (visits, OTP, technicians, refunds, dues) and QuoteCard.jsx (price after inspection).
import { useEffect, useState } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { CalendarClock, CalendarDays, CheckCircle2, KeyRound, MapPin, Phone, ShieldCheck, Ticket, UserCheck } from "lucide-react-native";
import { Text, toast } from "../../components/ui";
import AppImage from "../../components/ui/AppImage";
import {
  Card,
  EmptyState,
  KeyValue,
  Loader,
  Page,
  Pill,
  PrimaryButton,
  Section,
  SLATE,
  formatDate,
  rupees,
  useLoad,
  useModuleTheme,
} from "../../components/kit";
import { payAndVerify } from "../../lib/razorpay";
import amcApi, { tierLabel } from "../../api/amc";

const LIST_PATH = "/amc/my-plans";

export const STATUS_CHIP = {
  active: { label: "Active", tone: "green" },
  pending_payment: { label: "Payment pending", tone: "amber" },
  expired: { label: "Expired", tone: "slate" },
  cancelled: { label: "Cancelled", tone: "red" },
};

const elapsedPercent = (plan) =>
  plan.totalDays ? Math.min(100, Math.max(0, Math.round(((plan.totalDays - plan.daysLeft) / plan.totalDays) * 100))) : 0;

function ProgressBar({ percent, color }) {
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${percent}%`, backgroundColor: color }]} />
    </View>
  );
}

/** Opens a server-made Razorpay order and verifies it; toasts the outcome. */
async function runCheckout(razorpay, verify, { onPaid, success = "Payment received" } = {}) {
  const outcome = await payAndVerify({ razorpay, verify }).catch((err) => {
    toast.error(err?.message || "We could not confirm your payment yet. It will update once confirmed.");
    return null;
  });
  if (outcome?.status === "paid") {
    toast.success(success);
    await onPaid?.(outcome.result);
  } else if (outcome) {
    toast(outcome.cancelled ? "Payment not completed. You can pay whenever you are ready." : outcome.message);
  }
  return outcome;
}

export function AmcMyPlansScreen() {
  const { data, loading, refreshing, refresh } = useLoad(() => amcApi.getMySubscriptions(), []);
  const plans = data || [];
  return (
    <Page title="My plans" backTo="/amc" refreshing={refreshing} onRefresh={refresh}>
      {loading ? (
        <Loader />
      ) : plans.length ? (
        plans.map((plan) => {
          const chip = STATUS_CHIP[plan.status] || STATUS_CHIP.expired;
          const running = plan.status === "active";
          const dim = plan.status === "expired" || plan.status === "cancelled";
          return (
            <Card key={plan.id} onPress={() => router.push(`/amc/my-plans/${plan.id}`)} style={{ marginBottom: 10, opacity: dim ? 0.75 : 1 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                <Text style={styles.title} numberOfLines={1}>{plan.plan?.name}</Text>
                <Pill tone={chip.tone}>{chip.label}</Pill>
              </View>
              <Text style={styles.small}>
                {tierLabel(plan.plan?.tier)} · {plan.reference} · {rupees(plan.plan?.price)}
              </Text>
              {plan.status === "pending_payment" ? (
                <Text style={[styles.small, { color: "#B45309", fontWeight: "600" }]}>Pay to start your cover — tap to finish.</Text>
              ) : plan.status === "cancelled" ? (
                <Text style={[styles.small, { color: "#BE123C", fontWeight: "600" }]}>Cancelled — the refund is in your wallet.</Text>
              ) : (
                <>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 8 }}>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: SLATE[800] }}>
                      {running ? `${plan.daysLeft} day${plan.daysLeft === 1 ? "" : "s"} left` : "Ended"}
                    </Text>
                    <Text style={{ fontSize: 11, color: SLATE[400] }}>until {formatDate(plan.endsAt)}</Text>
                  </View>
                  <ProgressBar percent={elapsedPercent(plan)} color={dim ? SLATE[400] : plan.daysLeft <= 30 ? "#F59E0B" : "#10B981"} />
                  <Text style={styles.small}>
                    {(plan.services || []).reduce((n, s) => n + s.visitsLeft, 0)} of {plan.visitsTotal} visits left
                  </Text>
                </>
              )}
            </Card>
          );
        })
      ) : (
        <EmptyState
          icon={Ticket}
          title="No plans yet"
          detail="Plans you buy show up here with the days and visits left."
          action={<PrimaryButton title="See AMC plans" onPress={() => router.dismissTo("/amc")} />}
        />
      )}
    </Page>
  );
}

const VISIT_STATE = {
  pending: { label: "Date coming soon", tone: "slate" },
  scheduled: { label: "Scheduled", tone: "blue" },
  in_progress: { label: "Work going on", tone: "amber" },
  completed: { label: "Done", tone: "green" },
  cancelled: { label: "Cancelled", tone: "slate" },
};

function Photos({ label, urls }) {
  if (!urls?.length) return null;
  return (
    <View>
      <Text style={styles.eyebrow}>{label.toUpperCase()}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
        {urls.map((url) => (
          <AppImage key={url} src={url} style={{ width: 56, height: 56, borderRadius: 8 }} placeholderType="none" />
        ))}
      </View>
    </View>
  );
}

function PlanVisits({ subscriptionId, extras, onPaid }) {
  const theme = useModuleTheme();
  const [paying, setPaying] = useState("");
  const pay = async (dueId) => {
    setPaying(dueId);
    try {
      const { razorpay } = await amcApi.getDuePayment(subscriptionId, dueId);
      await runCheckout(razorpay, (p) => amcApi.verifyDuePayment(subscriptionId, dueId, p));
      onPaid();
    } catch (e) {
      toast.error(e?.message || "Could not open the payment. Please try again.");
    } finally {
      setPaying("");
    }
  };
  const { visits = [], dues = [], technicians = [], refunds = [] } = extras;
  const dueById = new Map(dues.map((d) => [d.id, d]));
  const live = visits.filter((v) => v.status !== "cancelled");
  const balance = dues.filter((d) => d.status === "due").reduce((n, d) => n + d.amount, 0);
  const payBtn = (due, text) => (
    <PrimaryButton
      style={{ height: 34, paddingHorizontal: 12, borderRadius: 10 }}
      title={paying === due.id ? "Opening…" : text || `Pay ${rupees(due.amount)}`}
      disabled={Boolean(paying)}
      onPress={() => pay(due.id)}
    />
  );

  return (
    <>
      {live.length ? (
        <Section title="Your visits">
          {live.map((v) => {
            const state = VISIT_STATE[v.status] || VISIT_STATE.pending;
            const due = v.payFirstDueId ? dueById.get(v.payFirstDueId) : null;
            return (
              <Card key={v.id} style={{ marginBottom: 10 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title} numberOfLines={1}>{v.serviceName}</Text>
                    <Text style={styles.small}>Visit {v.sequence} of {v.totalForService}</Text>
                  </View>
                  <Pill tone={state.tone}>{state.label}</Pill>
                </View>
                {v.date ? (
                  <View style={styles.inline}>
                    <CalendarDays size={14} color={theme.primary} />
                    <Text style={{ fontSize: 13, fontWeight: "700", color: SLATE[800] }}>
                      {new Date(v.date).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
                    </Text>
                  </View>
                ) : null}
                {due ? (
                  <View style={styles.dueBox}>
                    <Text style={{ flex: 1, fontSize: 12, fontWeight: "600", color: "#78350F" }}>
                      Pay {rupees(due.amount)} before this visit can start.
                    </Text>
                    {payBtn(due, "Pay now")}
                  </View>
                ) : null}
                {v.otp ? (
                  <View style={[styles.otpBox, { borderColor: `${theme.primary}66`, backgroundColor: `${theme.primary}12` }]}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                      <View style={styles.inlineTight}>
                        <KeyRound size={16} color={theme.primary} />
                        <Text style={{ fontSize: 12, fontWeight: "700", color: SLATE[700] }}>Visit OTP</Text>
                      </View>
                      <Text style={{ fontSize: 20, fontWeight: "800", letterSpacing: 6, color: SLATE[900] }}>{v.otp}</Text>
                    </View>
                    <Text style={styles.small}>Share it only when the technician is at your door.</Text>
                  </View>
                ) : null}
                {v.beforePhotos?.length || v.afterPhotos?.length ? (
                  <View style={{ flexDirection: "row", gap: 16, marginTop: 10, flexWrap: "wrap" }}>
                    <Photos label="Before" urls={v.beforePhotos} />
                    <Photos label="After" urls={v.afterPhotos} />
                  </View>
                ) : null}
              </Card>
            );
          })}
        </Section>
      ) : null}

      {technicians.some((t) => !t.cancelled) ? (
        <Section title="Your technicians">
          <Card>
            {technicians
              .filter((t) => !t.cancelled)
              .map((t) => (
                <View key={t.subcategoryId} style={styles.techRow}>
                  <UserCheck size={16} color={t.technician ? "#059669" : SLATE[300]} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13, fontWeight: "800", color: SLATE[900] }}>{t.serviceName}</Text>
                    <Text style={styles.small}>{t.technician ? t.technician.name : "We are finding a technician"}</Text>
                  </View>
                  {t.technician?.phone ? (
                    <Pressable onPress={() => Linking.openURL(`tel:${t.technician.phone}`)} style={styles.callBtn}>
                      <Phone size={13} color={SLATE[700]} />
                      <Text style={{ fontSize: 12, fontWeight: "700", color: SLATE[700] }}>Call</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}
          </Card>
        </Section>
      ) : null}

      {refunds.length ? (
        <Section title="Refunds">
          {refunds.map((r, i) => (
            <View key={i} style={styles.refund}>
              <Text style={{ fontSize: 13, fontWeight: "600", color: "#064E3B" }}>
                {rupees(r.amount)} added to your wallet — {r.serviceName} was cancelled.
              </Text>
              {r.reason ? <Text style={{ fontSize: 12, color: "#065F46", marginTop: 2 }}>{r.reason}</Text> : null}
            </View>
          ))}
        </Section>
      ) : null}

      {dues.length ? (
        <Section title="Balance" action={<Text style={{ fontSize: 12, fontWeight: "700", color: SLATE[500] }}>{balance ? `${rupees(balance)} left` : "All paid"}</Text>}>
          <Card>
            {dues.map((d) => (
              <View key={d.id} style={styles.techRow}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: SLATE[800] }}>{d.label}</Text>
                  <Text style={styles.small}>{rupees(d.amount)}</Text>
                </View>
                {d.status === "paid" ? (
                  <View style={styles.inlineTight}>
                    <CheckCircle2 size={15} color="#047857" />
                    <Text style={{ fontSize: 12, fontWeight: "800", color: "#047857" }}>Paid</Text>
                  </View>
                ) : (
                  payBtn(d)
                )}
              </View>
            ))}
          </Card>
        </Section>
      ) : null}
    </>
  );
}

function QuoteCard({ subscriptionId, quote, onChanged }) {
  const theme = useModuleTheme();
  const [busy, setBusy] = useState(false);
  const accept = async () => {
    setBusy(true);
    try {
      const { subscription, razorpay } = await amcApi.acceptQuote(subscriptionId);
      const outcome = await runCheckout(razorpay, (p) => amcApi.verifySubscriptionPayment(subscription.id, p), {
        success: "Payment received. Your plan is active.",
      });
      if (outcome?.status === "paid") router.replace(`/amc/my-plans/${subscription.id}`);
      else onChanged();
    } catch (e) {
      toast.error(e?.message || "Could not open the payment.");
      onChanged();
    } finally {
      setBusy(false);
    }
  };
  const decline = async () => {
    setBusy(true);
    try {
      await amcApi.declineQuote(subscriptionId);
      toast.success("We have noted that you do not want it");
    } catch (e) {
      toast.error(e?.message || "That did not work");
    } finally {
      await onChanged();
      setBusy(false);
    }
  };
  return (
    <Card style={{ marginTop: 18, borderTopWidth: 3, borderTopColor: theme.primary }}>
      <Text style={styles.eyebrow}>PRICE AFTER INSPECTION</Text>
      <Text style={{ fontSize: 24, fontWeight: "800", color: SLATE[900], marginTop: 4 }}>{rupees(quote.price)}</Text>
      {quote.addons?.length || quote.feeDiscount ? (
        <View style={{ borderTopWidth: 1, borderBottomWidth: 1, borderColor: SLATE[100], marginTop: 8, paddingVertical: 4 }}>
          <KeyValue label="Yearly cover" value={rupees(quote.coverPrice)} />
          {(quote.addons || []).map((a) => (
            <KeyValue key={a.name} label={`${a.name}${a.qty > 1 ? ` × ${a.qty}` : ""} (one-time)`} value={rupees(a.price * a.qty)} />
          ))}
          {quote.feeDiscount ? <KeyValue label="Inspection fee already paid" value={`− ${rupees(quote.feeDiscount)}`} tone="#047857" /> : null}
        </View>
      ) : null}
      {quote.note ? <Text style={[styles.small, { marginTop: 6 }]}>{quote.note}</Text> : null}
      {quote.status === "sent" ? (
        <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
          <PrimaryButton variant="outline" style={{ flex: 1 }} title="Not now" disabled={busy} onPress={decline} />
          <PrimaryButton style={{ flex: 1.4 }} title="Accept and pay" loading={busy} onPress={accept} />
        </View>
      ) : quote.status === "accepted" ? (
        <PrimaryButton variant="outline" style={{ marginTop: 12 }} title="Open your plan" onPress={() => router.replace(`/amc/my-plans/${quote.coverId}`)} />
      ) : (
        <Text style={[styles.small, { fontWeight: "600" }]}>You declined this price.</Text>
      )}
    </Card>
  );
}

export function AmcMyPlanDetailScreen() {
  const { id } = useLocalSearchParams();
  const theme = useModuleTheme();
  const [paying, setPaying] = useState(false);
  const { data, loading, refreshing, refresh, reload } = useLoad(async () => {
    const plan = await amcApi.getMySubscription(id);
    const extras = plan && plan.status !== "pending_payment" ? await amcApi.getPlanExtras(id).catch(() => null) : null;
    return { plan, extras };
  }, [id]);
  const plan = data?.plan;

  // The price arrives while the contractor is still there, so an open page picks it up by itself.
  const awaitingPrice = plan?.bookingType === "inspection" && plan.status === "active" && !plan.quote;
  useEffect(() => {
    if (!awaitingPrice) return undefined;
    const timer = setInterval(reload, 10000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [awaitingPrice]);

  const payNow = async () => {
    setPaying(true);
    try {
      const { subscription, razorpay } = await amcApi.getSubscriptionPayment(id);
      await runCheckout(razorpay, (p) => amcApi.verifySubscriptionPayment(subscription.id, p), {
        success: "Payment received. Your plan is active.",
      });
      reload();
    } catch (e) {
      toast.error(e?.message || "Could not open the payment. Please try again.");
    } finally {
      setPaying(false);
    }
  };

  if (loading) return <Page title="My plan" backTo={LIST_PATH}><Loader /></Page>;
  if (!plan) {
    return (
      <Page title="My plan" backTo={LIST_PATH}>
        <EmptyState icon={Ticket} title="Plan not found" detail="It may belong to a different account." />
      </Page>
    );
  }

  const chip = STATUS_CHIP[plan.status] || STATUS_CHIP.expired;
  const running = plan.status === "active";
  const cancelled = plan.status === "cancelled";
  const expired = plan.status === "expired" || cancelled;
  const unpaid = plan.status === "pending_payment";

  return (
    <Page title={plan.plan?.name} subtitle={plan.reference} backTo={LIST_PATH} refreshing={refreshing} onRefresh={refresh}>
      <Card style={{ borderTopWidth: 3, borderTopColor: expired ? SLATE[300] : theme.primary }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Pill tone="orange">{tierLabel(plan.plan?.tier).toUpperCase()}</Pill>
            <Text style={styles.h1}>{plan.plan?.name}</Text>
            {plan.plan?.tagline ? <Text style={styles.small}>{plan.plan.tagline}</Text> : null}
          </View>
          <Pill tone={chip.tone}>{chip.label}</Pill>
        </View>
        {unpaid ? (
          <Text style={{ marginTop: 14, fontSize: 14, fontWeight: "600", color: SLATE[700] }}>
            Your cover starts the moment the {rupees(plan.payment?.amount)} payment is confirmed.
          </Text>
        ) : (
          <View style={{ marginTop: 14 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" }}>
              <Text style={{ fontSize: 30, fontWeight: "800", color: SLATE[900] }}>
                {running ? plan.daysLeft : 0}
                <Text style={{ fontSize: 13, fontWeight: "700", color: SLATE[500] }}> days left</Text>
              </Text>
              <Text style={{ fontSize: 11, color: SLATE[500] }}>
                {formatDate(plan.startsAt)} → {formatDate(plan.endsAt)}
              </Text>
            </View>
            <ProgressBar percent={elapsedPercent(plan)} color={expired ? SLATE[400] : theme.primary} />
          </View>
        )}
      </Card>

      {unpaid ? <PrimaryButton style={{ marginTop: 14 }} loading={paying} title={`Pay ${rupees(plan.payment?.amount)} to start`} onPress={payNow} /> : null}

      {cancelled ? (
        <View style={[styles.notice, { backgroundColor: "#FFF1F2" }]}>
          <Text style={{ fontSize: 13, color: "#9F1239" }}>This plan was cancelled. The refund is in your wallet.</Text>
        </View>
      ) : expired ? (
        <View style={[styles.notice, { backgroundColor: SLATE[100] }]}>
          <Text style={{ fontSize: 13, color: SLATE[600] }}>
            This plan ended on {formatDate(plan.endsAt)}. You can pick a new plan from the AMC home screen.
          </Text>
        </View>
      ) : null}

      <Section
        title="Your services"
        action={
          <Text style={{ fontSize: 12, fontWeight: "700", color: SLATE[500] }}>
            {(plan.services || []).reduce((n, s) => n + s.visitsLeft, 0)} of {plan.visitsTotal} left
          </Text>
        }
      >
        {(plan.services || []).map((s) => {
          const pct = s.visitsTotal ? Math.round((s.visitsUsed / s.visitsTotal) * 100) : 0;
          const n = Math.min(s.visitsTotal, 12);
          return (
            <Card key={s.id} style={{ marginBottom: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title} numberOfLines={1}>{s.name}</Text>
                  <Text style={styles.small}>{s.cancelled ? "Cancelled and refunded" : `${s.visitsUsed} used · ${s.visitsLeft} left`}</Text>
                </View>
                <View style={styles.leftBox}>
                  <Text style={{ fontSize: 16, fontWeight: "800", color: SLATE[900] }}>{s.visitsLeft}</Text>
                  <Text style={{ fontSize: 9, fontWeight: "700", color: SLATE[500] }}>LEFT</Text>
                </View>
              </View>
              <View style={{ flexDirection: "row", gap: 4, marginTop: 10 }}>
                {Array.from({ length: n }).map((_, i) => (
                  <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i < Math.round((pct / 100) * n) ? SLATE[300] : theme.primary }} />
                ))}
              </View>
            </Card>
          );
        })}
      </Section>

      {plan.quote ? <QuoteCard subscriptionId={id} quote={plan.quote} onChanged={reload} /> : null}

      {plan.addons?.length ? (
        <Card style={{ marginTop: 18 }}>
          <Text style={styles.title}>Add-ons included</Text>
          {plan.addons.map((a) => (
            <KeyValue key={a.name} label={`${a.name}${a.qty > 1 ? ` × ${a.qty}` : ""}`} value={rupees(a.price * a.qty)} />
          ))}
        </Card>
      ) : null}

      {data?.extras ? <PlanVisits subscriptionId={id} extras={data.extras} onPaid={reload} /> : null}

      <Card style={{ marginTop: 18 }}>
        <View style={styles.inline}>
          <MapPin size={15} color={SLATE[400]} />
          <Text style={styles.info}>{[plan.site?.address, plan.site?.area, plan.site?.city].filter(Boolean).join(", ") || "—"}</Text>
        </View>
        <View style={styles.inline}>
          <CalendarClock size={15} color={SLATE[400]} />
          <Text style={styles.info}>Booked {formatDate(plan.createdAt)} · plan price {rupees(plan.plan?.price)}</Text>
        </View>
        <View style={styles.inline}>
          <ShieldCheck size={15} color={SLATE[400]} />
          <Text style={styles.info}>Reference {plan.reference}</Text>
        </View>
      </Card>
      <PrimaryButton variant="outline" style={{ marginTop: 14 }} title="Back to AMC" onPress={() => router.dismissTo("/amc")} />
    </Page>
  );
}

const styles = StyleSheet.create({
  h1: { fontSize: 20, fontWeight: "800", color: SLATE[900], marginTop: 8 },
  title: { fontSize: 14.5, fontWeight: "800", color: SLATE[900], flexShrink: 1 },
  small: { fontSize: 12, color: SLATE[500], marginTop: 3 },
  eyebrow: { fontSize: 10, fontWeight: "800", letterSpacing: 0.8, color: "#C2410C" },
  track: { height: 8, borderRadius: 4, backgroundColor: SLATE[100], overflow: "hidden", marginTop: 8 },
  fill: { height: "100%", borderRadius: 4 },
  inline: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 },
  inlineTight: { flexDirection: "row", alignItems: "center", gap: 5 },
  info: { flex: 1, fontSize: 13, color: SLATE[700] },
  dueBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#FFFBEB", borderRadius: 12, padding: 10, marginTop: 10 },
  otpBox: { borderWidth: 1, borderStyle: "dashed", borderRadius: 12, padding: 12, marginTop: 10 },
  techRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: SLATE[100] },
  callBtn: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderColor: SLATE[200], borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  refund: { backgroundColor: "#ECFDF5", borderRadius: 16, padding: 14, marginBottom: 8 },
  notice: { borderRadius: 16, padding: 14, marginTop: 14 },
  leftBox: { backgroundColor: SLATE[100], borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6, alignItems: "center" },
});
