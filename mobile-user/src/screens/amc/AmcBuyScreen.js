// Web AmcMembershipBuy.jsx: buy a membership (/amc/m/:id/buy) or book one catalogue plan
// (/amc/plan/:id/book?type=direct|inspection). Money first: nothing is active until the payment
// is verified; a closed checkout keeps the purchase so it can be paid again here or in My plans.
// Also the legacy package booking (/amc/book/:packageId, AmcBooking.jsx).
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { BadgeCheck, CheckCircle2, ShieldCheck } from "lucide-react-native";
import { Text, toast } from "../../components/ui";
import {
  Card,
  Chips,
  EmptyState,
  Field,
  KeyValue,
  Loader,
  Page,
  Pill,
  PrimaryButton,
  SLATE,
  rupees,
  formatDate,
  useLoad,
  useModuleTheme,
} from "../../components/kit";
import SiteForm, { EMPTY_SITE, siteBody, validateSite } from "../../components/kit/SiteForm";
import { useAppLocation } from "../../context/LocationContext";
import { payAndVerify } from "../../lib/razorpay";
import amcApi, { durationLabel, tierLabel } from "../../api/amc";

const HOME_PATH = "/amc";

function PayPending({ title, text, amount, onPay, busy }) {
  return (
    <Page title="Complete payment" backTo={HOME_PATH}>
      <Text style={styles.h1}>{title}</Text>
      <Text style={styles.p}>{text}</Text>
      <PrimaryButton style={{ marginTop: 18 }} title={busy ? "Please wait…" : `Pay ${rupees(amount)}`} loading={busy} onPress={onPay} />
      <Text style={styles.small}>Paid already? It can take a moment to confirm. It updates automatically once it does.</Text>
    </Page>
  );
}

export function AmcBuyScreen({ single = false }) {
  const { id, type: typeParam } = useLocalSearchParams();
  const type = typeParam === "inspection" ? "inspection" : "direct";
  const inspecting = single && type === "inspection";
  const theme = useModuleTheme();
  const { location } = useAppLocation();
  const [info, setInfo] = useState(EMPTY_SITE);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(null);
  const [done, setDone] = useState(null);

  const { data: plan, loading, error } = useLoad(
    () => {
      const pin = { latitude: location?.latitude, longitude: location?.longitude };
      return single ? amcApi.getPlanCheckout(id, type, pin) : amcApi.getMembership(id, pin);
    },
    [id, single, type],
    { silent: true },
  );

  const checkout = async (subscription, razorpay) => {
    setPending(subscription);
    const outcome = await payAndVerify({
      razorpay,
      prefill: { name: info.name, phone: info.phone },
      verify: (p) => amcApi.verifySubscriptionPayment(subscription.id, p),
    }).catch((err) => {
      toast.error(err?.message || "We could not confirm your payment yet. If money was deducted your plan starts as soon as it is confirmed.");
      return null;
    });
    if (outcome?.status === "paid") {
      setPending(null);
      setDone(outcome.result || subscription);
    } else if (outcome) {
      toast(outcome.cancelled ? "Payment not completed. Your plan is saved — you can pay whenever you are ready." : outcome.message);
    }
  };

  const submit = async () => {
    const err = validateSite(info);
    if (err) {
      toast.error(err);
      return;
    }
    setBusy(true);
    try {
      const body = siteBody(info);
      const { subscription, razorpay } = single
        ? await amcApi.bookPlan(plan.id, { ...body, type })
        : await amcApi.purchaseMembership({ ...body, membershipId: plan.id });
      if (razorpay) await checkout(subscription, razorpay);
      else setDone(subscription);
    } catch (e) {
      toast.error(e?.message || "Could not start your purchase. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const payPending = async () => {
    setBusy(true);
    try {
      const { subscription, razorpay } = await amcApi.getSubscriptionPayment(pending.id);
      await checkout(subscription, razorpay);
    } catch (e) {
      toast.error(e?.message || "Could not open the payment. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Page title="Buy plan" backTo={HOME_PATH}><Loader /></Page>;

  if (done) {
    const isInspection = done.bookingType === "inspection";
    return (
      <Page title={isInspection ? "Inspection booked" : "Plan active"} backTo={HOME_PATH}>
        <Card style={{ alignItems: "center", padding: 20 }}>
          <CheckCircle2 size={40} color="#10B981" />
          <Text style={[styles.h1, { textAlign: "center", marginTop: 8 }]}>
            {done.plan?.name} {isInspection ? "booked" : "is active"}
          </Text>
          <Text style={[styles.small, { textAlign: "center" }]}>
            {isInspection ? "We will set the visit date and tell you." : `Covered until ${formatDate(done.endsAt)} · ${done.daysLeft} days`}
          </Text>
        </Card>
        <Text style={[styles.p, { marginTop: 14 }]}>
          {done.payment?.amount > 0 ? `Payment of ${rupees(done.payment.amount)} received. ` : ""}Reference {done.reference}.
        </Text>
        {(done.services || []).map((s) => (
          <Card key={s.id} style={styles.serviceRow}>
            <Text style={{ flex: 1, fontSize: 14, fontWeight: "600", color: SLATE[900] }} numberOfLines={1}>{s.name}</Text>
            <Text style={{ fontSize: 12, fontWeight: "700", color: SLATE[700] }}>{s.visitsTotal} visits</Text>
          </Card>
        ))}
        <PrimaryButton style={{ marginTop: 16 }} title="View my plan" onPress={() => router.replace(`/amc/my-plans/${done.id}`)} />
        <PrimaryButton variant="outline" style={{ marginTop: 10 }} title="Back to AMC" onPress={() => router.dismissTo(HOME_PATH)} />
      </Page>
    );
  }

  if (pending) {
    return (
      <PayPending
        title={`Finish paying for ${pending.plan?.name || "your plan"}`}
        text={`Your plan is saved. Your cover starts the moment the ${rupees(pending.payment?.amount)} payment is confirmed.`}
        amount={pending.payment?.amount}
        busy={busy}
        onPay={payPending}
      />
    );
  }

  if (!plan) {
    return (
      <Page title="Buy plan" backTo={HOME_PATH}>
        <EmptyState
          icon={ShieldCheck}
          title="Plan not available"
          detail={error?.message || "This plan is not available right now."}
          action={<PrimaryButton title="See other plans" onPress={() => router.dismissTo(HOME_PATH)} />}
        />
      </Page>
    );
  }

  const payNow = plan.advanceAmount || plan.price;
  return (
    <Page
      title={inspecting ? "Book inspection" : `Book ${plan.name}`}
      backTo={single ? HOME_PATH : `/amc/m/${plan.id}`}
      footer={
        <PrimaryButton
          loading={busy}
          title={plan.price > 0 ? `Pay ${rupees(payNow)}` : "Book free inspection"}
          onPress={submit}
        />
      }
    >
      <Card style={{ borderTopWidth: 3, borderTopColor: theme.primary }}>
        <Text style={styles.eyebrow}>{inspecting ? "INSPECTION VISIT" : `${tierLabel(plan.tier).toUpperCase()} PLAN`}</Text>
        <Text style={styles.h1}>{plan.name}</Text>
        <Text style={styles.small}>
          {plan.serviceCount} service{plan.serviceCount === 1 ? "" : "s"} · {plan.totalVisits} visits · {durationLabel(plan.durationMonths)}
        </Text>
        <View style={styles.chips}>
          {(plan.services || []).map((s) => (
            <Pill key={s.id}>{`${s.name} · ${s.visits}×`}</Pill>
          ))}
        </View>
      </Card>

      <Card style={{ marginTop: 14 }}>
        <KeyValue label={plan.advanceAmount ? "Advance to pay now" : "Pay now"} value={plan.price > 0 ? rupees(payNow) : "Free"} strong />
        {plan.advanceAmount ? (
          <KeyValue
            label={plan.balanceMode === "at_end" ? "Balance, before the last visit" : `Balance, over ${plan.totalVisits} visits`}
            value={rupees(plan.price - plan.advanceAmount)}
          />
        ) : null}
        <View style={styles.inline}>
          <BadgeCheck size={14} color="#059669" />
          <Text style={[styles.small, { flex: 1, marginTop: 0 }]}>
            {inspecting
              ? "A technician inspects first, then we send you the exact price. You pay it only if you agree."
              : `Your cover starts the day you pay and runs for ${durationLabel(plan.durationMonths)}.`}
            {!inspecting && plan.advanceAmount ? " If we cannot send anyone for a service, its advance comes back to your wallet." : ""}
          </Text>
        </View>
      </Card>

      <SiteForm value={info} onChange={setInfo} disabled={busy} />
    </Page>
  );
}

/** Legacy package booking: pay the visiting fee, contractors near the property are asked. */
export function AmcPackageBookingScreen() {
  const { packageId } = useLocalSearchParams();
  const theme = useModuleTheme();
  const [info, setInfo] = useState(EMPTY_SITE);
  const [startWindow, setStartWindow] = useState("Next 30 Days");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(null);
  const [sent, setSent] = useState(null);
  const { data: plan, loading } = useLoad(async () => (await amcApi.getPackages()).find((p) => p.id === packageId) || null, [packageId]);

  const checkout = async (request, razorpay) => {
    setPending(request);
    const outcome = await payAndVerify({
      razorpay,
      prefill: { name: info.name, phone: info.phone },
      verify: (p) => amcApi.verifyPackageRequestPayment(request.id, p),
    }).catch((err) => {
      toast.error(err?.message || "We could not confirm your payment yet. If money was deducted it will be confirmed shortly.");
      return null;
    });
    if (outcome?.status === "paid") {
      setPending(null);
      setSent(outcome.result || request);
    } else if (outcome) {
      toast(outcome.cancelled ? "Payment not completed. Your request is saved — you can pay whenever you are ready." : outcome.message);
    }
  };

  const submit = async () => {
    const err = validateSite(info);
    if (err) {
      toast.error(err);
      return;
    }
    setBusy(true);
    try {
      const { contact, location, ...site } = siteBody(info);
      const { request, razorpay } = await amcApi.createPackageRequest({
        amcPackageId: plan.id,
        contact,
        ...site,
        location,
        startWindow,
        notes: notes.trim(),
      });
      if (razorpay) await checkout(request, razorpay);
      else setSent(request);
    } catch (e) {
      toast.error(e?.message || "Could not send your request. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Page title="Book inspection" backTo={HOME_PATH}><Loader /></Page>;

  if (sent) {
    const city = sent.site?.city || info.city.trim();
    return (
      <Page title="Request sent" backTo={HOME_PATH}>
        <Text style={styles.h1}>Request {sent.reference} received</Text>
        {sent.visitingFee > 0 ? <Text style={styles.p}>Payment of {rupees(sent.visitingFee)} received. Thank you.</Text> : null}
        <Text style={styles.p}>
          {sent.noContractorsYet
            ? `We do not have a contractor listed in ${city} yet. Our team has been alerted and will contact you.`
            : sent.sentToContractors
              ? `Your request has been sent to contractors near ${city}. We will let you know when one accepts it.`
              : "Our team will contact you shortly."}
        </Text>
        <Card style={{ marginTop: 14 }}>
          <KeyValue label="Plan" value={sent.package?.name} />
          <KeyValue label="Location" value={[sent.site?.area, sent.site?.city].filter(Boolean).join(", ") || "—"} />
          <KeyValue strong label="Yearly plan price" value={sent.estimatedCost != null ? `from ${rupees(sent.estimatedCost)}` : "Quoted after inspection"} />
        </Card>
        {sent.id ? <PrimaryButton style={{ marginTop: 16 }} title="Track my inspection" onPress={() => router.replace(`/amc/visits/${sent.id}`)} /> : null}
        <PrimaryButton variant="outline" style={{ marginTop: 10 }} title="Back to AMC plans" onPress={() => router.dismissTo(HOME_PATH)} />
      </Page>
    );
  }

  if (pending) {
    return (
      <PayPending
        title="Pay the visiting fee"
        text={`Your request ${pending.reference} for ${pending.package?.name} is saved. It will be sent to contractors near ${pending.site?.city} as soon as the ${rupees(pending.visitingFee)} visiting fee is paid.`}
        amount={pending.visitingFee}
        busy={busy}
        onPay={async () => {
          setBusy(true);
          try {
            const { request, razorpay } = await amcApi.getPackageRequestPayment(pending.id);
            await checkout(request, razorpay);
          } catch (e) {
            toast.error(e?.message || "Could not open the payment. Please try again.");
          } finally {
            setBusy(false);
          }
        }}
      />
    );
  }

  if (!plan) {
    return (
      <Page title="Book inspection" backTo={HOME_PATH}>
        <EmptyState
          title="This plan is no longer available"
          detail="It may have been removed or replaced. You can pick from the current plans."
          action={<PrimaryButton title="View AMC plans" onPress={() => router.dismissTo(HOME_PATH)} />}
        />
      </Page>
    );
  }

  const fee = plan.visitingFee || 0;
  return (
    <Page
      title="Book inspection"
      backTo={HOME_PATH}
      footer={<PrimaryButton loading={busy} title={fee > 0 ? `Pay ${rupees(fee)} & send request` : "Send request"} onPress={submit} />}
    >
      <Card style={{ backgroundColor: theme.primary, borderColor: theme.primary }}>
        <Text style={[styles.eyebrow, { color: "rgba(255,255,255,0.8)" }]}>{tierLabel(plan.tier).toUpperCase()} PLAN</Text>
        <Text style={[styles.h1, { color: "#fff" }]}>{plan.name}</Text>
        <Text style={{ fontSize: 12, color: "rgba(255,255,255,0.85)", marginTop: 2 }}>
          {plan.durationMonths} months cover · {plan.price != null ? `from ${rupees(plan.price)}/yr` : "priced after inspection"}
        </Text>
      </Card>
      <Card style={{ marginTop: 14 }}>
        <KeyValue strong label="Inspection visit fee" value={fee > 0 ? rupees(fee) : "Free"} />
        <Text style={styles.small}>
          {fee > 0
            ? "Paid now. Your request is sent to contractors near your property once the payment is confirmed. The yearly amount is quoted after the inspection."
            : "There is no charge for the inspection. Your request is sent to contractors near your property straight away."}
        </Text>
      </Card>
      <SiteForm value={info} onChange={setInfo} disabled={busy} locationLabel="Property location" />
      <Text style={[styles.label, { marginTop: 14 }]}>When should the plan start?</Text>
      <Chips
        value={startWindow}
        onChange={setStartWindow}
        options={[
          { value: "Immediately", label: "Immediately" },
          { value: "Next 30 Days", label: "Within 30 days" },
          { value: "Within 3 Months", label: "Within 3 months" },
        ]}
      />
      <Field
        label="Problems you already know about"
        placeholder="e.g. seepage on the bedroom wall, loose tap in the kitchen (optional)"
        value={notes}
        onChangeText={setNotes}
        multiline
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  h1: { fontSize: 18, fontWeight: "800", color: SLATE[900], marginTop: 4 },
  p: { fontSize: 13.5, color: SLATE[600], marginTop: 8, lineHeight: 20 },
  small: { fontSize: 12, color: SLATE[500], marginTop: 6 },
  eyebrow: { fontSize: 10, fontWeight: "800", letterSpacing: 0.8, color: "#C2410C" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
  inline: { flexDirection: "row", gap: 6, marginTop: 8 },
  serviceRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 8 },
  label: { fontSize: 12.5, fontWeight: "700", color: SLATE[700], marginBottom: 6 },
});
