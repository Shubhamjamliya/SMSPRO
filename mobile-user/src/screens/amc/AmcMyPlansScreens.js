// Web AmcMyPlans.jsx (/amc/my-plans), AmcMyPlanDetail.jsx (/amc/my-plans/:id) with PlanVisits.jsx
// (visits, OTP, technicians, refunds, dues) and QuoteCard.jsx (the price after an inspection).
// The counts are the office's: the only things the customer does here are pay and answer a quote.
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { CalendarClock, CalendarDays, CheckCircle2, ChevronRight, KeyRound, MapPin, Phone, ShieldCheck, Ticket, UserCheck } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import amcApi from "../../api/amc";
import { AmcPage, Card, checkout, ORANGE, OrangeButton, PlainButton, Section, ServiceIcon, Spinner, TierChip, tierTheme } from "../../components/amc/ui";
import { whenLabel } from "../../components/amc/schedule";
import CancelledNotice from "../../components/construction/CancelledNotice";
import { call, openUrl } from "../../components/construction/follow";
import { DarkButton, EmptyState, plural, S, shortDate, TONE } from "../../components/construction/ui";
import { errorMessage, rupees, useAction, useLoad } from "../../components/kit";
import { resolveMediaUrl, Text, toast } from "../../components/ui";
import useFocusReload from "../../hooks/useFocusReload";
import { goTo } from "../../navigation/back";
import { VisitCount } from "./AmcMembershipScreens";

const LIST_PATH = "/amc/my-plans";
const CLOSED = "Payment not completed. You can pay whenever you are ready.";

const STATUS = { active: ["Active", "emerald"], expired: ["Expired", "slate"], pending_payment: ["Payment pending", "amber"], cancelled: ["Cancelled", "rose"] };
const VISIT_STATE = { pending: ["Date coming soon", "slate"], scheduled: ["Scheduled", "blue"], in_progress: ["Work going on", "amber"], completed: ["Done", "emerald"], cancelled: ["Cancelled", "slate"] };

const visitsLeft = (plan) => (plan.services || []).reduce((n, s) => n + s.visitsLeft, 0);
const elapsed = (plan) => (plan.totalDays ? Math.min(100, Math.max(0, Math.round(((plan.totalDays - plan.daysLeft) / plan.totalDays) * 100))) : 0);

const Bar = ({ percent, color, height = 6 }) => (
  <View style={{ height, borderRadius: height, backgroundColor: S[100], overflow: "hidden" }}>
    <View style={{ height, width: `${percent}%`, borderRadius: height, backgroundColor: color }} />
  </View>
);

function Status({ value: [label, tone], large }) {
  const t = TONE[tone];
  return (
    <View style={[styles.status, large && { paddingHorizontal: 10, paddingVertical: 4 }, { backgroundColor: t.bg }]}>
      <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "800", color: t.fg }}>{label}</Text>
    </View>
  );
}

// ---------- My plans ----------

function PlanCard({ plan }) {
  const dim = plan.status === "expired" || plan.status === "cancelled";
  const bar = dim ? S[400] : plan.daysLeft <= 30 ? "#fe9a00" : "#00bc7d";
  return (
    <Card onPress={() => router.push(`${LIST_PATH}/${plan.id}`)} style={[{ padding: 0, overflow: "hidden" }, dim && { opacity: 0.8 }]}>
      <View style={[styles.planTop, { borderTopColor: dim ? S[300] : ORANGE[500] }]}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <Text heading numberOfLines={1} style={{ flexShrink: 1, fontSize: 15, lineHeight: 22.5, fontWeight: "800", color: S[900] }}>{plan.plan?.name}</Text>
          <Status value={STATUS[plan.status] || STATUS.expired} />
        </View>
        <Text style={styles.tiny}>{tierTheme(plan.plan?.tier).label} · {plan.reference} · {rupees(plan.plan?.price)}</Text>
      </View>
      <View style={{ gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12 }}>
        {plan.status === "pending_payment" ? (
          <Text style={[styles.sub, { fontWeight: "600", color: "#bb4d00" }]}>Pay to start your cover — tap to finish.</Text>
        ) : plan.status === "cancelled" ? (
          <View>
            <Text style={[styles.sub, { fontWeight: "600", color: "#c70036" }]}>
              Cancelled{plan.cancellation?.refunded > 0 ? ` · ${rupees(plan.cancellation.refunded)} refunded to your wallet` : ""}
            </Text>
            {plan.cancellation?.reason ? <Text style={[styles.sub, { fontWeight: "500", color: S[500] }]}>Reason: {plan.cancellation.reason}</Text> : null}
          </View>
        ) : (
          <View>
            <View style={[styles.between, { marginBottom: 6 }]}>
              <Text style={[styles.sub, { fontWeight: "600", color: S[700] }]}>{plan.status === "active" ? `${plural(plan.daysLeft, "day")} left` : "Ended"}</Text>
              <Text style={[styles.sub, { fontWeight: "600", color: S[400] }]}>until {shortDate(plan.endsAt)}</Text>
            </View>
            <Bar percent={elapsed(plan)} color={bar} />
          </View>
        )}
        <View style={styles.between}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <CalendarDays size={14} color={ORANGE[500]} />
            <Text style={[styles.sub, { fontWeight: "700", color: S[600] }]}>{visitsLeft(plan)} of {plan.visitsTotal} visits left</Text>
          </View>
          <ChevronRight size={16} color={S[300]} />
        </View>
      </View>
    </Card>
  );
}

export function AmcMyPlansScreen() {
  const { data, loading, refreshing, refresh, reload } = useLoad(() => amcApi.getMySubscriptions(), []);
  useFocusReload(reload);
  return (
    <AmcPage nav={false} title="My plans" subtitle="Your AMC cover and visits" backTo="/amc" refreshing={refreshing} onRefresh={refresh} contentStyle={{ gap: 12 }}>
      {loading ? <Spinner space={72} /> : data?.length ? (
        data.map((plan) => <PlanCard key={plan.id} plan={plan} />)
      ) : (
        <EmptyState
          icon={Ticket}
          title="No plans yet"
          detail="When you buy a Silver, Gold or Diamond plan it shows up here with its visits and validity."
          action={<DarkButton title="See plans" color={ORANGE[600]} onPress={() => goTo("/amc")} />}
        />
      )}
    </AmcPage>
  );
}

// ---------- One plan ----------

function Photos({ label, urls }) {
  if (!urls?.length) return null;
  return (
    <View>
      <Text style={[styles.caps, { marginBottom: 4, color: S[400] }]}>{label}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {urls.map((url) => (
          <Pressable key={url} accessibilityLabel={`${label} the work`} onPress={() => openUrl(resolveMediaUrl(url))}>
            <Image source={{ uri: resolveMediaUrl(url) }} style={styles.photo} contentFit="cover" />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** Who is coming and when, the OTP to give at the door, what is still to pay and what was refunded. */
function PlanVisits({ planId, extras, onPaid }) {
  const [paying, setPaying] = useState("");
  const pay = async (dueId) => {
    setPaying(dueId);
    try {
      const { razorpay } = await amcApi.getDuePayment(planId, dueId);
      const paid = await checkout({
        razorpay,
        verify: (p) => amcApi.verifyDuePayment(planId, dueId, p),
        closed: CLOSED,
        unconfirmed: "We could not confirm your payment yet. It will update once confirmed.",
      });
      if (paid) toast.success("Payment received");
      onPaid();
    } catch (err) {
      toast.error(errorMessage(err, "Could not open the payment. Please try again."));
    } finally {
      setPaying("");
    }
  };
  const { visits = [], dues = [], technicians = [], refunds = [] } = extras;
  const live = visits.filter((v) => v.status !== "cancelled");
  const people = technicians.filter((t) => !t.cancelled);
  const balance = dues.reduce((n, d) => (d.status === "due" ? n + d.amount : n), 0);
  const payButton = (due, text) => (
    <Pressable accessibilityRole="button" disabled={Boolean(paying)} onPress={() => pay(due.id)} style={({ pressed }) => [styles.payBtn, Boolean(paying) && { opacity: 0.6 }, pressed && { opacity: 0.85 }]}>
      <Text style={[styles.sub, { fontWeight: "800", color: "#fff" }]}>{paying === due.id ? "Opening…" : text || `Pay ${rupees(due.amount)}`}</Text>
    </Pressable>
  );

  return (
    <>
      {live.length ? (
        <Section title="Your visits">
          <View style={{ gap: 10 }}>
            {live.map((v) => {
              const due = v.payFirstDueId ? dues.find((d) => d.id === v.payFirstDueId) : null;
              return (
                <Card key={v.id}>
                  <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text heading={false} numberOfLines={1} style={styles.name}>{v.serviceName}</Text>
                      <Text style={styles.sub}>Visit {v.sequence} of {v.totalForService}</Text>
                    </View>
                    <Status large value={VISIT_STATE[v.status] || VISIT_STATE.pending} />
                  </View>
                  {v.date ? (
                    <View style={{ marginTop: 8, flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <CalendarDays size={14} color={ORANGE[500]} />
                      <Text style={{ fontSize: 13, lineHeight: 19.5, fontWeight: "700", color: S[800] }}>{whenLabel(v.date)}</Text>
                    </View>
                  ) : null}
                  {due ? (
                    <View style={styles.due}>
                      <Text style={[styles.sub, { flex: 1, fontWeight: "600", color: "#7b3306" }]}>Pay {rupees(due.amount)} before this visit can start.</Text>
                      {payButton(due, "Pay now")}
                    </View>
                  ) : null}
                  {v.otp ? (
                    <View style={styles.otp}>
                      <View style={styles.between}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                          <KeyRound size={16} color={ORANGE[600]} />
                          <Text style={[styles.sub, { fontWeight: "700", color: S[700] }]}>Visit OTP</Text>
                        </View>
                        <Text heading={false} selectable style={{ fontSize: 20, lineHeight: 28, fontWeight: "800", letterSpacing: 6, color: S[900] }}>{v.otp}</Text>
                      </View>
                      <Text style={[styles.tiny, { marginTop: 4 }]}>Share it only when the technician is at your door.</Text>
                    </View>
                  ) : null}
                  {v.beforePhotos?.length || v.afterPhotos?.length ? (
                    <View style={{ marginTop: 10, flexDirection: "row", flexWrap: "wrap", gap: 16 }}>
                      <Photos label="Before" urls={v.beforePhotos} />
                      <Photos label="After" urls={v.afterPhotos} />
                    </View>
                  ) : null}
                </Card>
              );
            })}
          </View>
        </Section>
      ) : null}

      {people.length ? (
        <Section title="Your technicians">
          <Card style={{ paddingVertical: 4 }}>
            {people.map((t, i) => (
              <View key={t.subcategoryId} style={[styles.line, i && styles.rule]}>
                <UserCheck size={16} color={t.technician ? "#009966" : S[300]} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 19.5, fontWeight: "800", color: S[900] }}>{t.serviceName}</Text>
                  <Text numberOfLines={1} style={styles.sub}>{t.technician ? t.technician.name : "We are finding a technician"}</Text>
                </View>
                {t.technician?.phone ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Call ${t.technician.name}`} onPress={() => call(t.technician.phone)} style={styles.call}>
                    <Phone size={14} color={S[700]} />
                    <Text style={[styles.sub, { fontWeight: "700", color: S[700] }]}>Call</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
          </Card>
        </Section>
      ) : null}

      {refunds.length ? (
        <Section title="Refunds">
          <View style={{ gap: 8 }}>
            {refunds.map((r, i) => (
              <View key={i} style={styles.refund}>
                <Text style={{ fontSize: 13, lineHeight: 19.5, fontWeight: "600", color: "#004f3b" }}>{rupees(r.amount)} added to your wallet — {r.serviceName} was cancelled.</Text>
                {r.reason ? <Text style={[styles.sub, { marginTop: 2, color: "#006045" }]}>{r.reason}</Text> : null}
              </View>
            ))}
          </View>
        </Section>
      ) : null}

      {dues.length ? (
        <Section title="Balance" action={<Text style={[styles.sub, { fontWeight: "700" }]}>{balance ? `${rupees(balance)} left` : "All paid"}</Text>}>
          <Card style={{ paddingVertical: 4 }}>
            {dues.map((d, i) => (
              <View key={d.id} style={[styles.line, i && styles.rule]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 19.5, fontWeight: "700", color: S[800] }}>{d.label}</Text>
                  <Text style={styles.sub}>{rupees(d.amount)}</Text>
                </View>
                {d.status === "paid" ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <CheckCircle2 size={16} color="#007a55" />
                    <Text style={[styles.sub, { fontWeight: "800", color: "#007a55" }]}>Paid</Text>
                  </View>
                ) : payButton(d)}
              </View>
            ))}
          </Card>
        </Section>
      ) : null}
    </>
  );
}

const QuoteLine = ({ label, note, value, color = S[700] }) => (
  <View style={styles.between}>
    <Text style={{ flexShrink: 1, fontSize: 13, lineHeight: 19.5, color }}>{label}{note ? <Text style={{ fontSize: 13, color: S[400] }}> {note}</Text> : null}</Text>
    <Text style={{ fontSize: 13, lineHeight: 19.5, fontWeight: "700", color }}>{value}</Text>
  </View>
);

/** The price sent after an inspection: pay it to start the cover, or say no. */
function QuoteCard({ planId, quote, onChanged }) {
  const [busy, run] = useAction();
  const accept = () => run(async () => {
    const { subscription, razorpay } = await amcApi.acceptQuote(planId);
    const paid = await checkout({
      razorpay,
      verify: (p) => amcApi.verifySubscriptionPayment(subscription.id, p),
      closed: CLOSED,
      unconfirmed: "We could not confirm your payment yet.",
    });
    if (!paid) return;
    toast.success("Payment received. Your plan is active.");
    router.replace(`${LIST_PATH}/${subscription.id}`);
  }, { errorFallback: "Could not open the payment." }).finally(onChanged);
  const decline = () => run(async () => {
    await amcApi.declineQuote(planId);
    toast.success("We have noted that you do not want it");
  }, { errorFallback: "That did not work" }).finally(onChanged);

  return (
    <Card accent={ORANGE[500]} style={{ padding: 16 }}>
      <Text style={[styles.caps, { color: ORANGE[700] }]}>Price after inspection</Text>
      <Text heading={false} style={{ marginTop: 4, fontSize: 24, lineHeight: 32, fontWeight: "800", color: S[900] }}>{rupees(quote.price)}</Text>
      {quote.addons?.length || quote.feeDiscount ? (
        <View style={styles.quote}>
          <QuoteLine label="Yearly cover" value={rupees(quote.coverPrice)} />
          {(quote.addons || []).map((a) => <QuoteLine key={a.name} label={`${a.name}${a.qty > 1 ? ` × ${a.qty}` : ""}`} note="(one-time)" value={rupees(a.price * a.qty)} />)}
          {quote.feeDiscount ? <QuoteLine label="Inspection fee already paid" value={`− ${rupees(quote.feeDiscount)}`} color="#007a55" /> : null}
        </View>
      ) : null}
      {quote.note ? <Text style={{ marginTop: 4, fontSize: 13, lineHeight: 19.5, fontWeight: "500", color: S[600] }}>{quote.note}</Text> : null}
      {quote.status === "sent" ? (
        <View style={{ marginTop: 12, flexDirection: "row", gap: 8 }}>
          <PlainButton title="Not now" weight="700" disabled={busy} onPress={decline} style={{ flex: 1 }} />
          <OrangeButton title="Accept and pay" disabled={busy} onPress={accept} style={{ flex: 1.4, paddingVertical: 11, boxShadow: undefined }} />
        </View>
      ) : quote.status === "accepted" ? (
        <PlainButton title="Open your plan" weight="700" onPress={() => router.replace(`${LIST_PATH}/${quote.coverId}`)} style={{ marginTop: 12 }} />
      ) : (
        <Text style={[styles.sub, { marginTop: 8, fontWeight: "600" }]}>You declined this price.</Text>
      )}
    </Card>
  );
}

function ServiceCard({ service: s }) {
  const bars = Math.min(s.visitsTotal, 12);
  const used = s.visitsTotal ? Math.round((s.visitsUsed / s.visitsTotal) * bars) : 0;
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={styles.icon}><ServiceIcon name={s.icon} size={20} color={S[700]} /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text heading numberOfLines={1} style={styles.name}>{s.name}</Text>
          <Text style={styles.sub}>
            {s.cancelled ? "Cancelled and refunded" : <>{s.visitsUsed} used · <Text style={[styles.sub, { fontWeight: "700", color: S[800] }]}>{s.visitsLeft} left</Text></>}
          </Text>
        </View>
        <VisitCount value={s.visitsLeft} label="left" />
      </View>
      <View style={{ marginTop: 10, flexDirection: "row", gap: 4 }}>
        {Array.from({ length: bars }, (_, i) => <View key={i} style={{ flex: 1, height: 6, borderRadius: 6, backgroundColor: i < used ? S[300] : ORANGE[500] }} />)}
      </View>
    </Card>
  );
}

const Fact = ({ icon: Icon, children }) => (
  <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
    <Icon size={16} color={S[400]} style={{ marginTop: 2 }} />
    <Text style={{ flex: 1, fontSize: 13, lineHeight: 19.5, fontWeight: "500", color: S[700] }}>{children}</Text>
  </View>
);

export function AmcMyPlanDetailScreen() {
  const { id } = useLocalSearchParams();
  const [paying, run] = useAction();
  const { data, loading, refreshing, refresh, reload } = useLoad(async () => {
    const row = await amcApi.getMySubscription(id);
    // The plan still shows if this part fails; it is only the visit details.
    const extras = row && row.status !== "pending_payment" ? await amcApi.getPlanExtras(id).catch(() => null) : null;
    return { plan: row, extras };
  }, [id]);
  const plan = data?.plan;
  // The price arrives while the contractor is still there, so an open page picks it up by itself.
  const awaitingPrice = plan?.bookingType === "inspection" && plan.status === "active" && !plan.quote;
  useFocusReload(reload, awaitingPrice ? 10000 : 0);

  if (loading || !plan) {
    return (
      <AmcPage nav={false} title="My plan" backTo={LIST_PATH}>
        {loading ? <Spinner space={80} /> : <EmptyState icon={Ticket} title="Plan not found" detail="It may belong to a different account." />}
      </AmcPage>
    );
  }

  const payNow = () => run(async () => {
    const { subscription, razorpay } = await amcApi.getSubscriptionPayment(id);
    const paid = await checkout({
      razorpay,
      verify: (p) => amcApi.verifySubscriptionPayment(subscription.id, p),
      closed: CLOSED,
      unconfirmed: "We could not confirm your payment yet. If money was deducted your plan starts as soon as it is confirmed.",
    });
    if (paid) toast.success("Payment received. Your plan is active.");
    await reload();
  }, { errorFallback: "Could not open the payment. Please try again." });

  const cancelled = plan.status === "cancelled";
  const ended = plan.status === "expired" || cancelled;
  const unpaid = plan.status === "pending_payment";

  return (
    <AmcPage nav={false} title={plan.plan?.name} subtitle={plan.reference} backTo={LIST_PATH} refreshing={refreshing} onRefresh={refresh}>
      <Card accent={ended ? S[300] : ORANGE[500]} style={{ padding: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <TierChip tier={plan.plan?.tier} />
            <Text heading style={{ marginTop: 8, fontSize: 20, lineHeight: 25, fontWeight: "800", color: S[900] }}>{plan.plan?.name}</Text>
            {plan.plan?.tagline ? <Text style={[styles.sub, { marginTop: 2 }]}>{plan.plan.tagline}</Text> : null}
          </View>
          <Status large value={STATUS[plan.status] || STATUS.expired} />
        </View>
        {unpaid ? (
          <Text style={{ marginTop: 16, fontSize: 14, lineHeight: 20, fontWeight: "600", color: S[700] }}>Your cover starts the moment the {rupees(plan.payment?.amount)} payment is confirmed.</Text>
        ) : (
          <View style={{ marginTop: 16, gap: 10 }}>
            <View style={[styles.between, { alignItems: "flex-end" }]}>
              <Text heading={false} style={{ fontSize: 30, lineHeight: 33, fontWeight: "800", color: S[900] }}>
                {plan.status === "active" ? plan.daysLeft : 0}
                <Text heading={false} style={{ fontSize: 14, fontWeight: "700", color: S[500] }}> days left</Text>
              </Text>
              <Text style={styles.tiny}>{shortDate(plan.startsAt)} → {shortDate(plan.endsAt)}</Text>
            </View>
            <Bar height={8} percent={elapsed(plan)} color={ended ? S[400] : ORANGE[500]} />
          </View>
        )}
      </Card>

      {unpaid ? <OrangeButton busy={paying} title={paying ? "Opening payment…" : `Pay ${rupees(plan.payment?.amount)} to start`} onPress={payNow} /> : null}
      {cancelled ? (
        <CancelledNotice cancellation={plan.cancellation} />
      ) : ended ? (
        <Text style={styles.ended}>This plan ended on {shortDate(plan.endsAt)}. You can pick a new plan from the AMC home screen.</Text>
      ) : null}

      <Section
        title="Your services"
        action={
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <CalendarDays size={14} color={S[500]} />
            <Text style={[styles.sub, { fontWeight: "700" }]}>{visitsLeft(plan)} of {plan.visitsTotal} left</Text>
          </View>
        }
      >
        <View style={{ gap: 10 }}>{(plan.services || []).map((s) => <ServiceCard key={s.id} service={s} />)}</View>
      </Section>

      {plan.quote ? <QuoteCard planId={id} quote={plan.quote} onChanged={reload} /> : null}

      {plan.addons?.length ? (
        <Card>
          <Text style={{ fontSize: 13, lineHeight: 19.5, fontWeight: "800", color: S[900] }}>Add-ons included</Text>
          {plan.addons.map((a) => (
            <View key={a.name} style={[styles.between, { marginTop: 4 }]}>
              <Text style={styles.addon}>{a.name}{a.qty > 1 ? ` × ${a.qty}` : ""}</Text>
              <Text style={styles.addon}>{rupees(a.price * a.qty)}</Text>
            </View>
          ))}
        </Card>
      ) : null}

      {data.extras ? <PlanVisits planId={id} extras={data.extras} onPaid={reload} /> : null}

      <Card style={{ gap: 10 }}>
        <Fact icon={MapPin}>{[plan.site?.address, plan.site?.area, plan.site?.city].filter(Boolean).join(", ") || "—"}</Fact>
        <Fact icon={CalendarClock}>Booked {shortDate(plan.createdAt)} · plan price {rupees(plan.plan?.price)}</Fact>
        <Fact icon={ShieldCheck}>Reference {plan.reference}</Fact>
      </Card>
      <PlainButton title="Back to AMC" onPress={() => goTo("/amc")} />
    </AmcPage>
  );
}

const styles = StyleSheet.create({
  status: { flexShrink: 0, alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  planTop: { borderTopWidth: 3, paddingHorizontal: 16, paddingTop: 12 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  sub: { fontSize: 12, lineHeight: 16, fontWeight: "500", color: S[500] },
  tiny: { fontSize: 11, lineHeight: 16.5, fontWeight: "500", color: S[500] },
  caps: { fontSize: 10, lineHeight: 15, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase" },
  name: { fontSize: 14, lineHeight: 20, fontWeight: "800", color: S[900] },
  icon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: S[100] },
  photo: { width: 56, height: 56, borderRadius: 10, borderWidth: 1, borderColor: S[200] },
  due: { marginTop: 10, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, backgroundColor: "#fffbeb", paddingHorizontal: 12, paddingVertical: 8 },
  payBtn: { borderRadius: 10, backgroundColor: ORANGE[600], paddingHorizontal: 12, paddingVertical: 6 },
  otp: { marginTop: 10, borderRadius: 14, borderWidth: 1, borderStyle: "dashed", borderColor: ORANGE[300], backgroundColor: ORANGE[50], paddingHorizontal: 12, paddingVertical: 10 },
  line: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  rule: { borderTopWidth: 1, borderTopColor: S[100] },
  call: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 10, borderWidth: 1, borderColor: S[200], paddingHorizontal: 10, paddingVertical: 6 },
  refund: { borderRadius: 24, borderWidth: 1, borderColor: "#d0fae5", backgroundColor: "#ecfdf5", padding: 14 },
  quote: { marginTop: 8, gap: 4, borderTopWidth: 1, borderBottomWidth: 1, borderColor: S[100], paddingVertical: 8 },
  ended: { borderRadius: 24, overflow: "hidden", backgroundColor: S[100], padding: 14, fontSize: 13, lineHeight: 19.5, fontWeight: "500", color: S[600] },
  addon: { flexShrink: 1, fontSize: 13, lineHeight: 19.5, fontWeight: "500", color: S[700] },
});
