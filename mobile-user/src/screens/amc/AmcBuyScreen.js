// Web AmcMembershipBuy.jsx: buy a membership (/amc/m/:id/buy) or book one catalogue plan
// (/amc/plan/:id/book?type=direct|inspection). Money first: nothing is active until the payment is
// verified; a closed checkout keeps the purchase, to be paid again from here or from My plans.
// AmcPackageBookingScreen is the older package booking (/amc/book/:packageId, AmcBooking.jsx):
// pay the inspection fee, and contractors near the property are asked.
// The server owns every figure; these pages show a preview.
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { BadgeCheck, Check, CheckCircle2, ShieldCheck } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import amcApi, { durationLabel } from "../../api/amc";
import { whenLabel } from "../../components/amc/schedule";
import SchedulePicker, { isScheduled } from "../../components/amc/SchedulePicker";
import { Card, checkout, ORANGE, OrangeButton, PlainButton, ServiceIcon, tierTheme } from "../../components/amc/ui";
import SiteFields, { siteProblem } from "../../components/construction/SiteFields";
import { ConPage, EmptyState, FormButton, G, Input, plural, Row, S, Select, shortDate } from "../../components/construction/ui";
import { EMPTY_SITE, hasPin } from "../../components/construction/useCustomerAutofill";
import { errorMessage, rupees, useAction, useLoad } from "../../components/kit";
import { Text, toast } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { useAppLocation } from "../../context/LocationContext";
import { goTo } from "../../navigation/back";
import { store } from "../../storage";

const HOME_PATH = "/amc";

const Page = ({ backTo = HOME_PATH, ...props }) => <ConPage nav={false} backTo={backTo} contentStyle={{ paddingTop: 20 }} {...props} />;
const FORM = { paddingTop: 20, gap: 20 };
const H1 = ({ children }) => <Text heading style={{ fontSize: 18, lineHeight: 28, fontWeight: "600", color: G[900] }}>{children}</Text>;
const P = ({ children, style }) => <Text style={[{ marginTop: 8, fontSize: 14, lineHeight: 20, color: G[600] }, style]}>{children}</Text>;
const Small = ({ children, style }) => <Text style={[{ marginTop: 12, fontSize: 12, lineHeight: 16, color: G[500] }, style]}>{children}</Text>;

/** "+91 98765 43210" and "919876543210" both become the ten digits the form expects. */
const localPhone = (value) => {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
};

/** The form shared by both bookings: state, the checks before sending, and scrolling to the address. */
function useSiteForm(noun) {
  const { location } = useAppLocation();
  const { user } = useAuth();
  const [info, setInfo] = useState(EMPTY_SITE);
  // Name and mobile from the profile (web useProfileContact). Only empty fields are filled, so
  // whatever they have typed (booking for someone else) stays.
  const profileName = String(user?.name || user?.fullName || "").trim();
  const profilePhone = localPhone(user?.phone);
  useEffect(() => {
    if (!profileName && !profilePhone) return;
    setInfo((c) => ({ ...c, name: c.name || profileName, phone: c.phone || profilePhone }));
  }, [profileName, profilePhone]);
  const scroll = useRef(null);
  const formTop = useRef(0);
  const siteTop = useRef(0);
  const city = location?.city;
  useEffect(() => {
    if (city) setInfo((c) => (c.city ? c : { ...c, city }));
  }, [city]);

  const check = () => {
    if (!info.name.trim() || !info.phone.trim()) return "Please enter your name and contact phone number.";
    const problem = siteProblem(info, noun);
    if (problem) scroll.current?.scrollTo({ y: Math.max(0, formTop.current + siteTop.current - 12), animated: true });
    return problem || (info.city.trim() ? "" : "Please enter the city.");
  };
  const body = () => ({
    contact: { name: info.name.trim(), phone: info.phone.trim() },
    address: info.address.trim(),
    landmark: info.landmark.trim(),
    area: info.area.trim(),
    city: info.city.trim(),
    state: info.state.trim(),
    pincode: info.pincode.trim(),
    location: hasPin(info) ? { lat: Number(info.lat), lng: Number(info.lng) } : null,
  });
  const onFormLayout = (e) => { formTop.current = e.nativeEvent.layout.y; };
  const onSiteLayout = (e) => { siteTop.current = e.nativeEvent.layout.y; };
  return { info, setInfo, scroll, onFormLayout, onSiteLayout, check, body, prefill: { name: info.name.trim(), phone: info.phone.trim() } };
}

/** What is paid now, with a ticked explanation. */
function PayBox({ label, value, extra, icon: Icon, children }) {
  return (
    <View style={styles.box}>
      <View style={styles.between}>
        <Text style={styles.payText}>{label}</Text>
        <Text style={styles.payText}>{value}</Text>
      </View>
      {extra}
      <View style={{ marginTop: 4, flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
        <Icon size={14} color="#009966" style={{ marginTop: 2 }} />
        <Text style={{ flex: 1, fontSize: 12, lineHeight: 16, color: G[500] }}>{children}</Text>
      </View>
    </View>
  );
}

function Done({ plan }) {
  const inspection = plan.bookingType === "inspection";
  const visitNote = plan.schedule?.mode === "slot"
    ? `Your visit is booked for ${whenLabel(plan.schedule.at)}.`
    : plan.schedule?.windowHours > 0
      ? `A technician will reach you within ${plan.schedule.windowHours} hours.`
      : "A technician is being sent to you as soon as possible.";
  return (
    <Page key="done" title={inspection ? "Inspection booked" : "Plan active"} contentStyle={{ paddingTop: 20, gap: 16 }}>
      <Card style={{ alignItems: "center", padding: 20 }}>
        <CheckCircle2 size={40} color="#00bc7d" />
        <Text heading style={{ marginTop: 8, fontSize: 18, lineHeight: 28, fontWeight: "800", color: S[900], textAlign: "center" }}>{plan.plan?.name} {inspection ? "booked" : "is active"}</Text>
        <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 16, fontWeight: "500", color: S[500], textAlign: "center" }}>
          {inspection ? visitNote : `Covered until ${shortDate(plan.endsAt)} · ${plan.daysLeft} days`}
        </Text>
      </Card>
      <P style={{ marginTop: 0 }}>{plan.payment?.amount > 0 ? `Payment of ${rupees(plan.payment.amount)} received. ` : ""}Reference {plan.reference}.</P>
      <View style={{ gap: 8 }}>
        {(plan.services || []).map((s) => (
          <View key={s.id} style={styles.service}>
            <View style={styles.serviceIcon}><ServiceIcon name={s.icon} size={16} color={G[700]} /></View>
            <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, lineHeight: 20, fontWeight: "600", color: G[900] }}>{s.name}</Text>
            <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: S[700] }}>{s.visitsTotal} visits</Text>
          </View>
        ))}
      </View>
      <OrangeButton title="View my plan" onPress={() => router.replace(`/amc/my-plans/${plan.id}`)} />
      <PlainButton title="Back to AMC" radius={8} color={G[700]} line={G[300]} onPress={() => goTo(HOME_PATH)} />
    </Page>
  );
}

export function AmcBuyScreen({ single = false }) {
  const { id, type: typeParam } = useLocalSearchParams();
  const type = typeParam === "inspection" ? "inspection" : "direct";
  const inspecting = single && type === "inspection";
  const { location } = useAppLocation();
  const pin = { latitude: location?.latitude, longitude: location?.longitude };
  const { data: plan, error, loading } = useLoad(
    () => (single ? amcApi.getPlanCheckout(id, type, pin) : amcApi.getMembership(id, pin)),
    [id, single, type, pin.latitude, pin.longitude],
    { silent: true },
  );
  const form = useSiteForm("");
  const [pending, setPending] = useState(null);
  const [done, setDone] = useState(null);
  const [busy, run] = useAction();
  const [schedule, setSchedule] = useState({ mode: "", at: null });
  const [choosingSlot, setChoosingSlot] = useState(false);

  const pay = async (subscription, razorpay) => {
    setPending(subscription);
    const paid = await checkout({
      razorpay,
      prefill: form.prefill,
      verify: (p) => amcApi.verifySubscriptionPayment(subscription.id, p),
      closed: "Payment not completed. Your plan is saved — you can pay whenever you are ready.",
      unconfirmed: "We could not confirm your payment yet. If money was deducted your plan starts as soon as it is confirmed.",
    });
    if (!paid) return;
    setPending(null);
    setDone(paid.result || subscription);
  };

  const submit = () => {
    const problem = form.check();
    if (problem) {
      toast.error(problem);
      return;
    }
    if (inspecting && !isScheduled(schedule)) {
      setChoosingSlot(true);
      return;
    }
    run(async () => {
      const { subscription, razorpay } = single
        ? await amcApi.bookPlan(plan.id, {
          ...form.body(),
          type,
          ...(inspecting ? { scheduleMode: schedule.mode, scheduledAt: schedule.at?.toISOString() } : {}),
        })
        : await amcApi.purchaseMembership({ ...form.body(), membershipId: plan.id });
      if (razorpay) await pay(subscription, razorpay);
      else setDone(subscription);
    }, { errorFallback: "Could not start your purchase. Please try again." });
  };

  if (done) return <Done plan={done} />;
  if (pending) {
    const amount = rupees(pending.payment?.amount);
    return (
      <Page key="pending" title="Complete payment">
        <H1>Finish paying for {pending.plan?.name}</H1>
        <P>Your plan is saved. Your cover starts the moment the {amount} payment is confirmed.</P>
        <OrangeButton
          busy={busy}
          title={busy ? "Please wait…" : `Pay ${amount}`}
          style={{ marginTop: 20 }}
          onPress={() => run(async () => {
            const { subscription, razorpay } = await amcApi.getSubscriptionPayment(pending.id);
            await pay(subscription, razorpay);
          }, { errorFallback: "Could not open the payment. Please try again." })}
        />
        <Small>Paid already? It can take a moment to confirm. Your plan starts automatically once it does.</Small>
      </Page>
    );
  }
  if (!plan) {
    return (
      <Page title="Buy plan">
        {loading ? <Text style={{ fontSize: 14, lineHeight: 20, color: G[500] }}>Loading…</Text> : (
          <EmptyState icon={ShieldCheck} title="Plan not available" detail={errorMessage(error, "This plan is not available right now.")} action={<OrangeButton title="See other plans" onPress={() => goTo(HOME_PATH)} />} />
        )}
      </Page>
    );
  }

  const instantCharge = inspecting && schedule.mode === "instant" ? plan.instant?.charge || 0 : 0;
  const now = (plan.advanceAmount || plan.price) + instantCharge;
  return (
    <Page
      scrollRef={form.scroll}
      contentStyle={FORM}
      title={inspecting ? "Book inspection" : `Book ${plan.name}`}
      backTo={`/amc/m/${plan.id}`}
      onBack={single && router.canGoBack() ? () => router.back() : undefined}
    >
      <Card accent={ORANGE[500]} style={{ padding: 16 }}>
        <Text style={[styles.caps, { color: ORANGE[700] }]}>{inspecting ? "Inspection visit" : `${tierTheme(plan.tier).label} plan`}</Text>
        <Text heading style={{ marginTop: 4, fontSize: 18, lineHeight: 28, fontWeight: "800", color: S[900] }}>{plan.name}</Text>
        <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 16, fontWeight: "500", color: S[500] }}>{plural(plan.serviceCount, "service")} · {plan.totalVisits} visits · {durationLabel(plan.durationMonths)}</Text>
        <View style={styles.chips}>
          {(plan.services || []).map((s) => (
            <View key={s.id} style={[styles.chip, { backgroundColor: S[100] }]}>
              <ServiceIcon name={s.icon} size={12} color={ORANGE[500]} />
              <Text style={[styles.chipText, { color: S[700] }]}>{s.name} · {s.visits}×</Text>
            </View>
          ))}
        </View>
      </Card>

      <PayBox
        icon={BadgeCheck}
        label={plan.advanceAmount ? "Advance to pay now" : "Pay now"}
        value={now > 0 ? rupees(now) : "Free"}
        extra={
          <>
            {instantCharge > 0 ? <Row label="Includes instant charge" value={rupees(instantCharge)} style={{ marginTop: 4 }} /> : null}
            {plan.advanceAmount ? <Row label={plan.balanceMode === "at_end" ? "Balance, before the last visit" : `Balance, over ${plan.totalVisits} visits`} value={rupees(plan.price - plan.advanceAmount)} style={{ marginTop: 4 }} /> : null}
          </>
        }
      >
        {inspecting
          ? "A technician inspects first, then we send you the exact price. You pay it only if you agree."
          : `Your cover starts the day you pay and runs for ${durationLabel(plan.durationMonths)}.${plan.advanceAmount ? " If we cannot send anyone for a service, its advance comes back to your wallet." : ""}`}
      </PayBox>
      <View style={{ gap: 16 }} onLayout={form.onFormLayout}>
        <SiteFields words="visit" info={form.info} setInfo={form.setInfo} disabled={busy} onLocationLayout={form.onSiteLayout} />
      </View>
      {inspecting ? (
        <SchedulePicker
          value={schedule}
          onChange={setSchedule}
          open={choosingSlot}
          onOpenChange={setChoosingSlot}
          windowHours={plan.instant?.windowHours || 0}
          charge={plan.instant?.charge || 0}
          slotMinutes={plan.instant?.slotMinutes || 60}
          openTime={plan.instant?.openTime}
          closeTime={plan.instant?.closeTime}
        />
      ) : null}
      {inspecting && !isScheduled(schedule) ? (
        <OrangeButton title="Select date & time slot" onPress={() => setChoosingSlot(true)} />
      ) : (
        <OrangeButton busy={busy} title={busy ? "Please wait…" : now > 0 ? `Pay ${rupees(now)}` : "Book free inspection"} onPress={submit} />
      )}
    </Page>
  );
}

// ---------- Package booking ----------

const PENDING_KEY = "amc:pending-request";
const START = [["Immediately", "Immediately"], ["Within 30 days", "Next 30 Days"], ["Within 3 months", "Within 3 Months"]].map(([label, value]) => ({ label, value }));

function Sent({ sent, typedCity }) {
  const city = sent.site?.city || typedCity;
  return (
    <Page key="sent" title="Request sent">
      <H1>Request {sent.reference} received</H1>
      {sent.visitingFee > 0 ? <P>Payment of {rupees(sent.visitingFee)} received. Thank you.</P> : null}
      <P>
        {sent.noContractorsYet
          ? `We do not have a contractor listed in ${city} yet. Our team has been alerted and will contact you.`
          : sent.sentToContractors
            ? `Your request has been sent to contractors near ${city}. We will let you know when one accepts it.`
            : "Our team will contact you shortly."}
      </P>
      <View style={[styles.box, { marginTop: 16, backgroundColor: G[50] }]}>
        <Row label="Plan" value={sent.package?.name} />
        <Row label="Location" value={[sent.site?.area, sent.site?.city].filter(Boolean).join(", ") || "—"} style={{ marginTop: 4 }} />
        <Row strong label="Yearly plan price" value={sent.estimatedCost != null ? `from ${rupees(sent.estimatedCost)}` : "Quoted after inspection"} style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: G[200], paddingTop: 12 }} />
      </View>
      <Small style={{ marginTop: 8 }}>After the inspection we send you the final yearly amount to accept. Nothing more is charged until you do.</Small>
      {sent.id ? <FormButton title="Track my inspection" onPress={() => router.replace(`/amc/visits/${sent.id}`)} style={{ marginTop: 20, alignSelf: "flex-start" }} /> : null}
      <PlainButton title="Back to AMC plans" radius={8} color={G[700]} line={G[300]} onPress={() => goTo(HOME_PATH)} style={{ marginTop: 12 }} />
    </Page>
  );
}

export function AmcPackageBookingScreen() {
  const { packageId } = useLocalSearchParams();
  const { data: plan, loading } = useLoad(async () => (await amcApi.getPackages()).find((p) => p.id === packageId) || null, [packageId]);
  const form = useSiteForm("property");
  const [startWindow, setStartWindow] = useState("Next 30 Days");
  const [notes, setNotes] = useState("");
  // Saved but not paid yet: kept on the phone so a closed app reopens the same booking.
  const [pending, setPending] = useState(null);
  const [sent, setSent] = useState(null);
  const [busy, run] = useAction();

  useEffect(() => {
    let alive = true;
    store.get(PENDING_KEY).then((id) => {
      if (!id) return;
      amcApi.getPackageRequestPayment(id)
        .then(({ request }) => alive && setPending(request))
        .catch((err) => { if (!err?.isNetworkError) store.remove(PENDING_KEY); });
    });
    return () => { alive = false; };
  }, []);

  const pay = async (request, razorpay) => {
    setPending(request);
    store.set(PENDING_KEY, request.id);
    const paid = await checkout({
      razorpay,
      prefill: form.prefill,
      verify: (p) => amcApi.verifyPackageRequestPayment(request.id, p),
      closed: "Payment not completed. Your request is saved — you can pay whenever you are ready.",
      unconfirmed: "We could not confirm your payment yet. If money was deducted it will be confirmed shortly.",
    });
    if (!paid) return;
    store.remove(PENDING_KEY);
    setPending(null);
    setSent(paid.result || request);
  };

  const submit = () => {
    const problem = form.check();
    if (problem) {
      toast.error(problem);
      return;
    }
    run(async () => {
      const { request, razorpay } = await amcApi.createPackageRequest({ amcPackageId: plan.id, ...form.body(), startWindow, notes: notes.trim() });
      if (razorpay) await pay(request, razorpay);
      else setSent(request);
    }, { errorFallback: "Could not send your request. Please try again." });
  };

  if (sent) return <Sent sent={sent} typedCity={form.info.city.trim()} />;
  if (pending) {
    const fee = rupees(pending.visitingFee);
    return (
      <Page key="pending" title="Complete payment">
        <H1>Pay the visiting fee</H1>
        <P>Your request {pending.reference} for {pending.package?.name} is saved. It will be sent to contractors near {pending.site?.city} as soon as the {fee} visiting fee is paid.</P>
        <FormButton
          busy={busy}
          title={busy ? "Please wait…" : `Pay ${fee}`}
          style={{ marginTop: 20 }}
          onPress={() => run(async () => {
            const { request, razorpay } = await amcApi.getPackageRequestPayment(pending.id);
            await pay(request, razorpay);
          }, { errorFallback: "Could not open the payment. Please try again." })}
        />
        <Small>Paid already? It can take a moment to confirm. Your request is sent automatically once it does.</Small>
      </Page>
    );
  }
  if (!plan) {
    return (
      <Page title="Book inspection">
        {loading ? <Text style={{ fontSize: 14, lineHeight: 20, color: G[500] }}>Loading…</Text> : (
          <>
            <Text heading style={{ fontSize: 16, lineHeight: 24, fontWeight: "600", color: G[900] }}>This plan is no longer available</Text>
            <P style={{ marginTop: 4, color: G[500] }}>It may have been removed or replaced. You can pick from the current plans.</P>
            <FormButton title="View AMC plans" onPress={() => goTo(HOME_PATH)} style={{ marginTop: 16, alignSelf: "flex-start" }} />
          </>
        )}
      </Page>
    );
  }

  const theme = tierTheme(plan.tier);
  const fee = plan.visitingFee || 0;
  return (
    <Page scrollRef={form.scroll} contentStyle={FORM} title="Book inspection">
      <LinearGradient colors={theme.head} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 24, padding: 16 }}>
        <Text style={[styles.caps, { color: "rgba(255,255,255,0.8)" }]}>{theme.label} plan</Text>
        <Text heading style={{ marginTop: 4, fontSize: 18, lineHeight: 28, fontWeight: "800", color: "#fff" }}>{plan.name}</Text>
        <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 16, fontWeight: "500", color: "rgba(255,255,255,0.85)" }}>{plan.durationMonths} months cover · {plan.price != null ? `from ${rupees(plan.price)}/yr` : "priced after inspection"}</Text>
        {plan.services?.length ? (
          <View style={styles.chips}>
            {plan.services.map((s) => (
              <View key={s.id} style={[styles.chip, { backgroundColor: "rgba(255,255,255,0.2)" }]}>
                <ServiceIcon name={s.icon} size={12} color="#fff" />
                <Text style={[styles.chipText, { color: "#fff" }]}>{s.name}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </LinearGradient>

      <Text style={styles.hint}>Just tell us where your property is. A contractor visits, measures every room and prepares your quotation — you don&apos;t need to fill in any sizes.</Text>
      <PayBox icon={Check} label="Inspection visit fee" value={fee > 0 ? rupees(fee) : "Free"}>
        {fee > 0
          ? "Paid now. Your request is sent to contractors near your property once the payment is confirmed. The yearly amount is quoted after the inspection."
          : "There is no charge for the inspection. Your request is sent to contractors near your property straight away."}
      </PayBox>
      <View style={{ gap: 16 }} onLayout={form.onFormLayout}>
        <SiteFields words="property" info={form.info} setInfo={form.setInfo} disabled={busy} onLocationLayout={form.onSiteLayout} />
        <Select label="When should the plan start?" value={startWindow} options={START} onChange={setStartWindow} />
      </View>
      <Input label="Problems you already know about" multiline placeholder="e.g. seepage on the bedroom wall, loose tap in the kitchen (optional)" value={notes} onChangeText={setNotes} />
      <FormButton busy={busy} title={busy ? "Please wait…" : fee > 0 ? `Pay ${rupees(fee)} & send request` : "Send request"} onPress={submit} />
    </Page>
  );
}

const styles = StyleSheet.create({
  caps: { fontSize: 10, lineHeight: 15, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase" },
  chips: { marginTop: 12, flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { fontSize: 11, lineHeight: 16.5, fontWeight: "700" },
  box: { borderRadius: 8, borderWidth: 1, borderColor: G[200], padding: 16 },
  between: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  payText: { fontSize: 14, lineHeight: 20, fontWeight: "500", color: G[900] },
  hint: { borderRadius: 8, backgroundColor: G[50], paddingHorizontal: 12, paddingVertical: 10, fontSize: 12, lineHeight: 16, color: G[600] },
  service: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 14, borderWidth: 1, borderColor: G[200], backgroundColor: "#fff", padding: 12 },
  serviceIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: G[100] },
});
