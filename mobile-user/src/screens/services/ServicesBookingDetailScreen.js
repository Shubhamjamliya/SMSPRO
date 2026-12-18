// Web BookingDetails (/services/booking/:id): progress, the professional, codes, payment, bill,
// cancelling, rescheduling and the review. Refreshed over the socket and by polling.
import { router, useLocalSearchParams } from "expo-router";
import { Mail, Phone, Search } from "lucide-react-native";
import { useEffect, useState } from "react";
import { AppState, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import hs from "../../api/homeservice";
import { errorMessage, useAction, useLoad } from "../../components/kit";
import { sharePdf } from "../../components/orders/invoicePdf";
import HsBell from "../../components/services/Bell";
import { CancelScope, ConfirmBox, LevelDialog, levelOf, PaymentDialog, RatingDialog } from "../../components/services/BookingDialogs";
import {
  ArrivalCode, Arrived, call, CancelledNote, ConsultantBill, Finalizing, Finding, HelpButton, OrderSummary, Partner, PaymentCard,
  PaymentNeeded, PaymentSummary, Place, PlanBenefit, ReviewCard, ServiceTimer, Steps, TrackAgent, VisitPlan,
} from "../../components/services/BookingParts";
import { Bones, H, hsBack, HsButton, HsHeader, idOf, LoadError } from "../../components/services/ui";
import { Screen, Text, toast } from "../../components/ui";
import { useAppSettings } from "../../context/AppSettingsContext";
import useLatest from "../../hooks/useLatest";
import { listen } from "../../lib/hsSocket";
import { store } from "../../storage";
import { addonDue, cancelLeft, codeOf, firstPhone, isCancelled, isClosed, isMoving, isPaid, isWorkOver, partnerOf, payCodeOf, refOf, rescheduleState, starsOf, statusOf } from "./booking";
import { invoiceHtml } from "./invoice";
import useBookingPay from "./useBookingPay";

// Payment requests already put in front of the customer since the app started, by booking and code.
const askedFor = new Set();
const ratingKey = (id) => `hs_rating_dismissed_${id}`;
const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

function Missing() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24 }}>
      <View style={styles.missing}><Search size={32} color={H.brand} /></View>
      <Text heading style={{ marginBottom: 4, fontSize: 16, lineHeight: 24, fontWeight: "500", color: H.text }}>Booking Not Found</Text>
      <Text style={{ maxWidth: 336, fontSize: 12, lineHeight: 16, textAlign: "center", color: H.sub }}>This booking may have been completed, cancelled, or is no longer available.</Text>
      <HsButton title="Go to My Bookings" onPress={() => router.replace("/services/bookings")} style={{ marginTop: 20, height: 36, paddingHorizontal: 24, borderRadius: 14 }} textStyle={{ fontSize: 12 }} />
    </View>
  );
}

/** Cancel while the three minutes last, then reschedule. */
function Changes({ b, onCancel }) {
  const [now, setNow] = useState(() => Date.now());
  const left = cancelLeft(b, now);
  const ticking = left > 0;
  useEffect(() => {
    if (!ticking) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [ticking]);
  if (isClosed(b) || isWorkOver(b)) return null;
  if (b.cancelRequestStatus === "pending") return <Text style={styles.pending}>Cancellation Request Pending Approval</Text>;
  if (ticking) {
    return (
      <Pressable accessibilityRole="button" onPress={onCancel} style={[styles.change, { borderColor: "#FCCACA", backgroundColor: "#FDE9EA" }]}>
        <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: "#fb2c36" }}>Cancel Booking ({clock(left)})</Text>
      </Pressable>
    );
  }
  const state = rescheduleState(b);
  if (state === "pending") return <Text style={styles.pending}>Reschedule Request Pending Approval</Text>;
  return state ? (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/services/reschedule/${idOf(b)}`)} style={[styles.change, { borderColor: "#FFD2B3", backgroundColor: "#FFF0E6" }]}>
      <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: H.brand }}>Reschedule Booking</Text>
    </Pressable>
  ) : null;
}

function Details({ b, config, reload, refreshing, refresh }) {
  const insets = useSafeAreaInsets();
  const app = useAppSettings();
  const id = idOf(b);
  const [dialog, setDialog] = useState(null); // "pay" | "rate" | "scope" | "level"
  const [ask, setAsk] = useState(null);
  const [making, make] = useAction();
  const [rating, rate] = useAction();
  const pay = useBookingPay(b, reload);

  const status = statusOf(b);
  const closed = isClosed(b);
  const over = isWorkOver(b);
  const addon = addonDue(b);
  const paid = b.paymentStatus === "success";
  const taken = Boolean(partnerOf(b)) && (over || isMoving(b) || ["accepted", "confirmed", "assigned"].includes(status));
  const helpline = firstPhone(config?.supportPhone);
  const email = config?.supportEmail || (app.settings?.email || app.settings?.supportEmail);
  const level = levelOf(b, config?.levelConfig);
  const billed = Boolean(b.bill) || over || paid || b.cashCollected;

  // The professional asked for the money: open the bill once per request.
  const payCode = payCodeOf(b);
  const request = !isPaid(b) && !closed && !b.cashCollected && (payCode || b.qrPaymentInitiated) ? `${id}:${payCode}` : null;
  useEffect(() => {
    if (!request || askedFor.has(request)) return;
    askedFor.add(request);
    setDialog("pay");
  }, [request]);
  const toRate = status === "completed" && !starsOf(b);
  useEffect(() => {
    if (!toRate) return undefined;
    let live = true;
    store.get(ratingKey(id)).then((dismissed) => live && !dismissed && setDialog((d) => d || "rate"));
    return () => {
      live = false;
    };
  }, [toRate, id]);

  const closeRating = () => {
    setDialog(null);
    store.set(ratingKey(id), "true");
  };
  const submitRating = (body) =>
    rate(async () => {
      try {
        await hs.addReview(id, body);
      } catch (err) {
        if (err.message !== "Booking already reviewed") throw err;
      }
      setDialog(null);
      await reload();
    }, { success: "Thank you for your feedback!", errorFallback: "Failed to submit review" });

  const cancel = (group) =>
    pay.run(async () => {
      const res = await hs.cancelBooking(id, "Cancelled by user", group);
      const others = res?.data?.groupCancelResults || res?.groupCancelResults || [];
      if (group && others.some((x) => !x.success)) toast("This booking was cancelled, but some others in the order could not be — please check them individually.");
      else if (group && others.length) toast.success(`All ${others.length + 1} bookings cancelled successfully`);
      // A paid booking is not cancelled outright: the server files a request, and says so.
      else toast.success(res?.message || "Booking cancelled successfully");
      await reload();
    }, { errorFallback: "Failed to cancel booking. Please try again." });
  const confirmCancel = (group) =>
    setAsk(
      isMoving(b)
        ? { title: "Cancellation Fee Applies", message: `The service agent has already started their journey. Cancelling now will incur a fee of ₹${b.visitingCharges || config?.cancellationPenalty || 49}, which will be deducted from your wallet or refund amount. Do you want to proceed?`, onConfirm: () => cancel(group) }
        : { title: "Cancel Booking", message: `Are you sure you want to cancel ${group ? `all ${b.groupSiblings.length + 1} bookings in this order` : "this booking"}? You will receive a full refund if applicable. This action cannot be undone.`, onConfirm: () => cancel(group) },
    );

  const invoice = () =>
    make(() => sharePdf(invoiceHtml(b, { ...config, companyName: config?.companyName || app.companyName, companyLogo: config?.companyLogo || app.logo, platformGstPercentage: config?.serviceGstPercentage }), `TaxInvoice-${b.bookingNumber || "booking"}.pdf`), { errorFallback: "Could not create the invoice." });

  const orderProducts = (paymentMethod) =>
    pay.run(async () => {
      const res = await hs.orderConsultantProducts(id, { action: "confirm", paymentMethod });
      const d = res?.data || {};
      if (paymentMethod === "online") await pay.checkout({ ...d, amount: Math.round(Number(d.amount || 0) * 100) }, "Image consultation products", (p) => hs.verifyConsultantPayment(id, p));
      else {
        toast.success(res?.message || "Order placed");
        await reload();
      }
    }, { errorFallback: "Could not place the order" });
  const declineProducts = () =>
    setAsk({
      title: "Consultation only", message: "Continue with consultation only and book no products?",
      onConfirm: () => pay.run(async () => {
        const res = await hs.orderConsultantProducts(id, { action: "decline" });
        toast.success(res?.message || "Consultation completed without products");
        await reload();
      }, { errorFallback: "Could not update the booking" }),
    });

  const wantsOnline = ["online", "Qr online"].includes(b.paymentMethod) && b.paymentStatus === "pending";
  const planCover = !b.customerConfirmationOTP && ["visited", "in_progress", "work_done", "completed"].includes(status) && (b.paymentStatus === "plan_covered" || (b.paymentMethod === "plan_benefit" && !paid));

  return (
    <>
      <ScrollView contentContainerStyle={{ gap: 16, padding: 12, paddingBottom: insets.bottom + 48 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[H.brand]} />}>
        {isCancelled(b) ? <CancelledNote b={b} /> : <Steps b={b} />}
        <VisitPlan plan={b.visitSummary} />
        {!partnerOf(b) && !isCancelled(b) ? <Finding b={b} /> : null}
        {taken ? <Partner b={b} phone={helpline || firstPhone(partnerOf(b)?.phone)} badge={level} onBadge={() => setDialog("level")} /> : null}
        {codeOf(b) && ["confirmed", "assigned", "journey_started"].includes(status) ? <ArrivalCode b={b} /> : null}
        {status === "visited" ? <Arrived /> : null}
        {status === "work_done" && !b.customerConfirmationOTP && !b.cashCollected ? <Finalizing /> : null}
        {planCover ? <PlanBenefit b={b} /> : null}
        {(wantsOnline || b.customerConfirmationOTP || paid || addon) && !b.cashCollected && !isCancelled(b) ? <PaymentCard b={b} busy={pay.busy} onPay={pay.payOnline} onOpen={() => setDialog("pay")} /> : null}
        <View style={{ gap: 12 }}>
          {isMoving(b) ? <TrackAgent b={b} /> : null}
          <Place b={b} />
        </View>
        {b.consultantRecommendation?.submittedAt ? <ConsultantBill rec={b.consultantRecommendation} busy={pay.busy} onOrder={orderProducts} onDecline={declineProducts} /> : null}
        {!(over || paid || b.cashCollected) ? <OrderSummary b={b} /> : null}
        {b.minuteTimer?.startedAt ? <ServiceTimer b={b} /> : null}
        {billed ? <PaymentSummary b={b} making={making} onInvoice={invoice} /> : null}
        {status === "awaiting_payment" || addon ? <PaymentNeeded b={b} busy={pay.busy} onPay={pay.payOnline} onHome={() => pay.payAtHome()} onCash={() => toast.success("You selected Cash. Please hand over the extra amount to the professional.")} /> : null}
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <HelpButton icon={Phone} title="Call Support" onPress={() => (helpline ? call(helpline) : toast.error("Support phone number not available"))} />
            <HelpButton icon={Mail} title="Email Help" onPress={() => (email ? Linking.openURL(`mailto:${email}`).catch(() => toast.error("No e-mail app found")) : toast.error("Support email not available"))} />
          </View>
          <Changes b={b} onCancel={() => (b.groupSiblings?.length ? setDialog("scope") : confirmCancel(false))} />
        </View>
        <ReviewCard b={b} onWrite={() => setDialog("rate")} />
      </ScrollView>
      <RatingDialog visible={dialog === "rate"} name={b.serviceName || b.serviceCategory || "Service"} busy={rating} onClose={closeRating} onSubmit={submitRating} />
      <PaymentDialog visible={dialog === "pay"} b={b} busy={pay.busy} onlineOff={config?.isOnlinePaymentEnabled === false} onClose={() => setDialog(null)} onPay={pay.payOnline} onCash={() => pay.payAtHome(() => setDialog(null))} />
      <CancelScope visible={dialog === "scope"} b={b} onClose={() => setDialog(null)} onPick={(group) => { setDialog(null); confirmCancel(group); }} />
      <LevelDialog visible={dialog === "level"} level={level} onClose={() => setDialog(null)} />
      <ConfirmBox ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}

export default function ServicesBookingDetailScreen() {
  const { id } = useLocalSearchParams();
  const { data: config } = useLoad(async () => (await hs.getConfig())?.settings || {}, [], { silent: true });
  const { data: b, error, loading, refreshing, reload, refresh } = useLoad(async () => (await hs.getBooking(id))?.data || null, [id], { silent: true });
  const reloadRef = useLatest(reload);

  useEffect(() => {
    const onUpdate = (e) => {
      if (![e?.bookingId, e?.relatedId, e?.data?.bookingId].map(String).includes(String(id))) return;
      reloadRef.current();
      if (e.message) toast(e.message);
    };
    return listen({ booking_updated: onUpdate, notification: onUpdate });
  }, [id, reloadRef]);

  // The server also changes a booking without telling anyone; ask every few seconds while it is open.
  const pace = !b ? 0 : isClosed(b) ? 15000 : 5000;
  useEffect(() => {
    if (!pace) return undefined;
    const t = setInterval(() => AppState.currentState === "active" && reloadRef.current(), pace);
    return () => clearInterval(t);
  }, [pace, reloadRef]);

  const gone = !b && !loading && (!error || [400, 404].includes(error.status));
  return (
    <Screen background="#fff" statusBarStyle="dark" edges={[]}>
      <HsHeader title="Booking Details" subtitle={b ? refOf(b) : null} size={18} box={40} onBack={() => hsBack("/services/bookings")} right={<HsBell />} />
      {b ? (
        <Details b={b} config={config} reload={reload} refreshing={refreshing} refresh={refresh} />
      ) : gone ? <Missing /> : error && !loading ? <LoadError text={errorMessage(error, "Could not load this booking.")} onRetry={refresh} /> : <Bones shapes={[["100%", 96, 24], ["100%", 128, 24], ["100%", 192, 24], ["100%", 256, 24]]} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  change: { alignItems: "center", paddingVertical: 9, borderRadius: 8, borderWidth: 1 },
  pending: { paddingVertical: 12, borderRadius: 8, borderWidth: 1, borderColor: "#fef3c6", backgroundColor: "#fffbeb", fontSize: 14, fontWeight: "700", textAlign: "center", color: "#e17100" },
  missing: { width: 64, height: 64, marginBottom: 16, borderRadius: 24, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#FFD2B3", backgroundColor: "#FFF0E6" },
});
