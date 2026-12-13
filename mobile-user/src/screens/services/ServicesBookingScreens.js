// Web MyBookings + BookingDetails (/services/bookings, /services/booking/:id): list with
// Active / Past tabs; detail with status, items, bill, bids, pay-now and cancel.
// Includes reschedule, rating and a link to live tracking. Not ported yet: invoice.
import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { CalendarClock, Star } from "lucide-react-native";
import { Text, toast } from "../../components/ui";
import {
  Card, Divider, EmptyState, Field, KeyValue, ListRow, Loader, Page, PrimaryButton, Section, SLATE, StatusPill, Tabs,
  formatDate, rupees, titleCase, useAction, useLoad,
} from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import { payAndVerify } from "../../lib/razorpay";
import hs from "../../api/homeservice";

const DONE = ["completed", "cancelled", "rejected", "no_vendors"];
const isDone = (b) => DONE.includes(b?.status);
const nameOf = (b) => b?.serviceName || b?.bookedItems?.[0]?.card?.title || b?.serviceCategory || "Service";

export function ServicesBookingsScreen() {
  const [tab, setTab] = useState("active");
  const { data, loading, refreshing, refresh } = useLoad(async () => (await hs.getBookings({ limit: 50 }))?.data || []);
  const list = (data || []).filter((b) => (tab === "active" ? !isDone(b) : isDone(b)));

  return (
    <Page title="My bookings" backTo="/services" refreshing={refreshing} onRefresh={refresh}>
      <Tabs tabs={[{ value: "active", label: "Active" }, { value: "past", label: "Past" }]} value={tab} onChange={setTab} />
      <View style={{ gap: 10, marginTop: 14 }}>
        {loading && !data ? (
          <Loader />
        ) : list.length === 0 ? (
          <EmptyState icon={CalendarClock} title={tab === "active" ? "No active bookings" : "No past bookings"} />
        ) : (
          list.map((b) => (
            <ListRow
              key={b._id}
              title={nameOf(b)}
              subtitle={`${b.bookingNumber ? `#${b.bookingNumber} · ` : ""}${formatDate(b.scheduledDate)}${b.scheduledTime ? `, ${b.scheduledTime}` : ""}`}
              badges={<StatusPill status={b.status} />}
              right={<Text style={{ fontWeight: "700", color: SLATE[900] }}>{rupees(b.finalAmount)}</Text>}
              onPress={() => router.push(`/services/booking/${b._id}`)}
            />
          ))
        )}
      </View>
    </Page>
  );
}

function RatingCard({ booking, onDone }) {
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState("");
  const [busy, run] = useAction();
  const submit = () =>
    run(
      async () => {
        await hs.addReview(booking._id, { rating, review: review.trim() });
        await onDone();
      },
      { success: "Thank you for your feedback!" },
    );
  return (
    <Card>
      <Text style={{ fontWeight: "700", color: SLATE[900] }}>How was the service?</Text>
      <View style={{ flexDirection: "row", gap: 6, marginVertical: 10 }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} hitSlop={4} onPress={() => setRating(n)}>
            <Star size={30} color="#F59E0B" fill={n <= rating ? "#F59E0B" : "transparent"} />
          </Pressable>
        ))}
      </View>
      <Field placeholder="Write a review (optional)" value={review} onChangeText={setReview} multiline />
      <PrimaryButton title="Submit review" disabled={!rating} loading={busy} onPress={submit} style={{ marginTop: 10 }} />
    </Card>
  );
}

export function ServicesBookingDetailScreen() {
  const { id } = useLocalSearchParams();
  const { user } = useAuth();
  const [busy, run] = useAction();
  const { data, loading, refreshing, refresh, reload } = useLoad(async () => (await hs.getBooking(id))?.data, [id]);
  const [bids, setBids] = useState([]);
  const b = data;

  const loadBids = useCallback(async () => {
    try {
      setBids((await hs.getBids(id))?.data || []);
    } catch {
      setBids([]);
    }
  }, [id]);

  useEffect(() => {
    if (b?.status === "bidding") loadBids();
  }, [b?.status, loadBids]);

  // No home-service socket events in the app yet: poll while the booking is still moving.
  useEffect(() => {
    if (!b || isDone(b)) return undefined;
    const t = setInterval(reload, 15000);
    return () => clearInterval(t);
  }, [b, reload]);

  const payNow = () =>
    run(async () => {
      const razorpay = await hs.createPaymentOrder(b._id, b.bookingGroupId || null);
      const outcome = await payAndVerify({
        razorpay,
        prefill: { name: user?.name, phone: user?.phone },
        verify: (p) => hs.verifyPayment(p),
      });
      if (outcome.status === "paid") toast.success("Payment received.");
      else toast(outcome.cancelled ? "Payment not completed." : outcome.message);
      await reload();
    });

  const cancel = () =>
    Alert.alert("Cancel booking?", "This cannot be undone.", [
      { text: "Keep booking", style: "cancel" },
      {
        text: "Cancel booking",
        style: "destructive",
        onPress: () =>
          run(async () => {
            await hs.cancelBooking(b._id, "Cancelled by customer");
            await reload();
          }, { success: "Booking cancelled." }),
      },
    ]);

  const decide = (bid, accept) =>
    run(async () => {
      await (accept ? hs.acceptBid(bid._id || bid.id) : hs.rejectBid(bid._id || bid.id));
      await Promise.all([reload(), loadBids()]);
    }, { success: accept ? "Offer accepted." : "Offer declined." });

  const needsPayment = b && b.paymentStatus !== "success" && b.paymentMethod !== "pay_at_home" && Number(b.finalAmount) > 0 && !isDone(b);
  const addr = b?.address;

  return (
    <Page title="Booking" subtitle={b?.bookingNumber ? `#${b.bookingNumber}` : undefined} backTo="/services/bookings" refreshing={refreshing} onRefresh={refresh}>
      {loading && !b ? (
        <Loader />
      ) : !b ? (
        <EmptyState title="Booking not found" />
      ) : (
        <>
          <Card>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <Text style={{ fontSize: 16, fontWeight: "800", color: SLATE[900], flex: 1 }}>{nameOf(b)}</Text>
              <StatusPill status={b.status} />
            </View>
            <Text style={{ color: SLATE[500], fontSize: 12, marginTop: 6 }}>
              {formatDate(b.scheduledDate)}{b.scheduledTime ? `, ${b.scheduledTime}` : ""}
            </Text>
            {addr ? (
              <Text style={{ color: SLATE[600], fontSize: 12, marginTop: 6 }}>
                {[addr.addressLine1, addr.addressLine2, addr.city, addr.pincode].filter(Boolean).join(", ")}
              </Text>
            ) : null}
          </Card>

          {b.vendorId?.name || b.vendorId?.businessName ? (
            <Section title="Your professional">
              <Card>
                <Text style={{ fontWeight: "700", color: SLATE[900] }}>{b.vendorId.businessName || b.vendorId.name}</Text>
                {b.vendorId.phone ? <Text style={{ color: SLATE[500], fontSize: 12, marginTop: 2 }}>{b.vendorId.phone}</Text> : null}
              </Card>
            </Section>
          ) : null}

          {b.status === "bidding" && bids.length > 0 ? (
            <Section title="Offers received">
              <View style={{ gap: 10 }}>
                {bids.map((bid) => (
                  <Card key={bid._id || bid.id}>
                    <Text style={{ fontWeight: "700", color: SLATE[900] }}>{bid.vendorId?.businessName || bid.vendorId?.name || "Professional"}</Text>
                    <Text style={{ fontSize: 18, fontWeight: "800", marginTop: 4 }}>{rupees(bid.amount)}</Text>
                    {bid.status && bid.status !== "pending" ? (
                      <StatusPill status={bid.status} />
                    ) : (
                      <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
                        <PrimaryButton title="Accept" disabled={busy} onPress={() => decide(bid, true)} style={{ flex: 1 }} />
                        <PrimaryButton title="Decline" variant="outline" disabled={busy} onPress={() => decide(bid, false)} style={{ flex: 1 }} />
                      </View>
                    )}
                  </Card>
                ))}
              </View>
            </Section>
          ) : null}

          <Section title="Items">
            <Card>
              {(b.bookedItems || []).map((it, i) => (
                <View key={i}>
                  {i > 0 ? <Divider /> : null}
                  <KeyValue label={`${it.card?.title || "Service"} × ${it.quantity || 1}`} value={rupees((it.card?.price || 0) * (it.quantity || 1))} />
                </View>
              ))}
            </Card>
          </Section>

          <Section title="Bill">
            <Card>
              {b.basePrice != null ? <KeyValue label="Item total" value={rupees(b.basePrice)} /> : null}
              {b.discount ? <KeyValue label="Discount" value={`- ${rupees(b.discount)}`} /> : null}
              {b.tax ? <KeyValue label="Taxes" value={rupees(b.tax)} /> : null}
              <Divider />
              <KeyValue label="Total" value={rupees(b.finalAmount)} strong />
              <KeyValue label="Payment" value={`${titleCase(b.paymentMethod)} · ${titleCase(b.paymentStatus)}`} />
            </Card>
          </Section>

          {["completed", "work_done"].includes(b.status) ? (
            <Section title="Your rating">
              {b.rating || b.review ? (
                <Card>
                  <Text style={{ fontWeight: "700", color: SLATE[900] }}>{"★".repeat(Number(b.rating) || 0)}</Text>
                  {b.review ? <Text style={{ color: SLATE[600], marginTop: 4 }}>{b.review}</Text> : null}
                </Card>
              ) : (
                <RatingCard booking={b} onDone={reload} />
              )}
            </Section>
          ) : null}

          <View style={{ gap: 10, marginTop: 18 }}>
            {["accepted", "assigned", "confirmed", "journey_started", "visited", "in_progress"].includes(b.status) ? (
              <PrimaryButton title="Track professional" onPress={() => router.push(`/services/track/${b._id}`)} />
            ) : null}
            {!isDone(b) && !["in_progress", "work_done", "visited"].includes(b.status) ? (
              <PrimaryButton title="Reschedule" variant="outline" disabled={busy} onPress={() => router.push(`/services/reschedule/${b._id}`)} />
            ) : null}
            {needsPayment ? <PrimaryButton title={`Pay ${rupees(b.finalAmount)}`} loading={busy} onPress={payNow} /> : null}
            {!isDone(b) && !["in_progress", "work_done", "visited"].includes(b.status) ? (
              <PrimaryButton title="Cancel booking" variant="outline" tone="#DC2626" disabled={busy} onPress={cancel} />
            ) : null}
          </View>
        </>
      )}
    </Page>
  );
}
