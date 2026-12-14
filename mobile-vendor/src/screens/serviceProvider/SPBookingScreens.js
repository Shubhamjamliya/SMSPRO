// Web service-provider ActiveJobs + BookingDetails, for a provider doing the job themselves:
// take the job → start journey → arrived (photos; the customer gets the visit OTP) → verify the
// OTP → [minute timer] → work done (photos; the customer gets the payment OTP unless they paid
// online) → collect cash with that OTP. Also reschedule replies and cancellation requests.
// Not ported: workers (not mounted on the backend), consultant/painting visits, the live map.
import { useEffect, useState } from "react";
import { Alert, Linking, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as Location from "expo-location";
import { MapPin, Phone } from "lucide-react-native";
import {
  Card, Chips, Divider, EmptyState, Field, Img, KeyValue, ListRow, Loader, Page, PrimaryButton, Section, SLATE, StatusPill, Text, formatDate, rupees, titleCase, toast, useAction, useLoad,
} from "../../components/kit";
import sp from "../../api/serviceProvider";
import { PhotoList, formatAddress, idOf, serviceName, slotText } from "./spShared";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "in_progress", label: "Active" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

export function SPBookingsScreen() {
  const [status, setStatus] = useState("in_progress");
  const { data, loading, refreshing, refresh } = useLoad(() => sp.listBookings({ status, limit: 50 }), [status]);
  const rows = data?.rows || [];
  return (
    <Page title="My jobs" refreshing={refreshing} onRefresh={refresh}>
      <Chips value={status} onChange={setStatus} options={FILTERS} />
      <View style={{ gap: 10, marginTop: 14 }}>
        {loading && !data ? <Loader /> : rows.length === 0 ? <EmptyState title="No jobs here" /> : rows.map((b) => (
          <ListRow
            key={idOf(b)}
            title={serviceName(b)}
            subtitle={[b.bookingNumber, slotText(b), b.userId?.name].filter(Boolean).join(" · ")}
            badges={<><StatusPill status={b.status} />{b.finalAmount ? <Text style={{ fontWeight: "700", fontSize: 12 }}>{rupees(b.finalAmount)}</Text> : null}</>}
            onPress={() => router.push(`/service-provider/bookings/${idOf(b)}`)}
          />
        ))}
      </View>
    </Page>
  );
}

const isSelfJob = (b) => Boolean(b?.isSelfJob) || (Boolean(b?.assignedAt) && !b?.workerId);
const isPaid = (b) => ["success", "paid", "completed"].includes(String(b?.paymentStatus || "").toLowerCase()) || Boolean(b?.cashCollected);

// Web isStartJourneyDisabled: a scheduled visit can start at most one hour ahead.
function journeyLockedUntil(b) {
  let date = b?.scheduledDate;
  let laterVisit = false;
  if (b?.visitSummary?.isMultiVisit && Array.isArray(b.visits)) {
    const v = b.visits.find((x) => x.visitNumber === b.visitSummary.currentVisitNumber);
    if (v?.scheduledDate) {
      date = v.scheduledDate;
      laterVisit = true;
    }
  }
  if (!date || (!laterVisit && (b.bookingType === "instant" || b.scheduledTime === "ASAP"))) return null;
  const at = new Date(date);
  const m = String(b.scheduledTime || "").match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (m) {
    let h = Number(m[1]);
    if (m[3]?.toUpperCase() === "PM" && h < 12) h += 12;
    if (m[3]?.toUpperCase() === "AM" && h === 12) h = 0;
    at.setHours(h, Number(m[2]), 0, 0);
  }
  return at.getTime() - Date.now() > 3600000 ? at : null;
}

async function currentLocation() {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (perm.status !== "granted") throw new Error("Allow location access to verify your visit.");
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  return { lat: pos.coords.latitude, lng: pos.coords.longitude };
}

function MinuteTimer({ booking, onChanged }) {
  const [busy, run] = useAction();
  const [now, setNow] = useState(() => Date.now());
  const t = booking.minuteTimer || {};
  useEffect(() => {
    if (!t.startedAt || t.endedAt) return undefined;
    const iv = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(iv);
  }, [t.startedAt, t.endedAt]);
  const end = t.endedAt ? new Date(t.endedAt).getTime() : now;
  const secs = t.startedAt ? Math.max(0, Math.floor((end - new Date(t.startedAt).getTime()) / 1000)) : 0;
  const clock = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
  return (
    <Card style={{ marginTop: 12 }}>
      <Text style={{ fontWeight: "800" }}>Work timer</Text>
      <Text style={{ fontSize: 28, fontWeight: "800", marginTop: 6 }}>{clock}</Text>
      <Text style={{ fontSize: 12, color: SLATE[500] }}>{t.endedAt ? "Timer stopped. Mark the work done below." : t.startedAt ? "Running. Stop it when the work is finished." : "This service is billed by the minute. Start the timer when you begin."}</Text>
      {!t.endedAt ? (
        <PrimaryButton
          style={{ marginTop: 10 }}
          title={t.startedAt ? "Stop timer" : "Start timer"}
          loading={busy}
          onPress={() => run(async () => { await (t.startedAt ? sp.endMinuteTimer(idOf(booking)) : sp.startMinuteTimer(idOf(booking))); onChanged(); })}
        />
      ) : null}
    </Card>
  );
}

function Actions({ b, reload }) {
  const id = idOf(b);
  const [busy, run] = useAction();
  const [photos, setPhotos] = useState([]);
  const [otp, setOtp] = useState("");
  const status = String(b.status || "").toLowerCase();
  const self = isSelfJob(b);
  const noOtp = Boolean(b.adminNoOtp);
  const reached = Array.isArray(b.reachedPhotos) && b.reachedPhotos.length > 0;
  const done = (fn, success) => run(async () => { await fn(); setPhotos([]); setOtp(""); await reload(); }, { success });

  if (["cancelled", "rejected", "completed"].includes(status)) return null;

  if (!b.assignedAt && !b.workerId && !b.isSelfJob && !["work_done", "work_done_submitted"].includes(status)) {
    return (
      <PrimaryButton title="I'll do this job myself" loading={busy} onPress={() => done(() => sp.assignSelf(id), "Assigned to you.")} />
    );
  }
  if (!self) {
    return <Card><Text style={{ color: SLATE[600] }}>A worker is assigned to this job. Worker jobs are managed on the web panel.</Text></Card>;
  }

  if (["confirmed", "accepted", "assigned", "awaiting_next_visit"].includes(status)) {
    const lockedUntil = journeyLockedUntil(b);
    return (
      <>
        <PrimaryButton title="Start journey" disabled={Boolean(lockedUntil)} loading={busy} onPress={() => done(() => sp.startSelfJob(id), "Journey started.")} />
        {lockedUntil ? <Text style={{ fontSize: 12, color: "#B45309", textAlign: "center", marginTop: 6 }}>You can start 1 hour before the slot ({formatDate(lockedUntil, true)}).</Text> : null}
      </>
    );
  }

  if (status === "journey_started") {
    const verify = () => {
      if (!noOtp && otp.length < 4) return toast.error("Enter the OTP the customer received.");
      run(async () => {
        const loc = await currentLocation().catch(() => null);
        await sp.verifyVisit(id, noOtp ? "1234" : otp, loc);
        setOtp("");
        await reload();
      }, { success: "Visit verified. Start the work." });
    };
    return (
      <>
        <Card>
          <Text style={{ fontWeight: "800" }}>{"1. Arrived at the customer's place?"}</Text>
          <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 2, marginBottom: 10 }}>
            {reached ? "Customer notified. Add photos and tap again to resend the OTP." : "Take at least one photo at the site; the customer then gets the visit OTP."}
          </Text>
          <PhotoList value={photos} onChange={setPhotos} cameraOnly />
          <PrimaryButton
            style={{ marginTop: 10 }}
            variant={reached ? "outline" : "solid"}
            title={reached ? "Resend OTP to customer" : "I've arrived"}
            loading={busy}
            onPress={() => {
              if (!reached && photos.length === 0) return toast.error("Take at least one photo at the site.");
              done(() => sp.reached(id, photos.length ? photos : undefined), "Customer notified.");
            }}
          />
        </Card>
        {reached || noOtp ? (
          <Card style={{ marginTop: 12 }}>
            <Text style={{ fontWeight: "800", marginBottom: 8 }}>2. Verify visit</Text>
            {!noOtp ? <Field label="Visit OTP from the customer" value={otp} onChangeText={(v) => setOtp(v.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" /> : null}
            <PrimaryButton title="Verify & start work" loading={busy} onPress={verify} />
          </Card>
        ) : null}
      </>
    );
  }

  if (status === "visited" || status === "in_progress") {
    if (b.serviceId?.serviceType === "image_base" || b.isConsultation) {
      return <Card><Text style={{ color: SLATE[600] }}>This is a consultation visit. Finish it from the web panel.</Text></Card>;
    }
    const timerOpen = b.isMinuteBased && !b.minuteTimer?.endedAt;
    const complete = () => {
      if (photos.length === 0) return toast.error("Take at least one photo of the finished work.");
      run(async () => {
        const fresh = (await sp.getBooking(id).catch(() => null)) || b;
        const addon = isPaid(fresh) && fresh.finalAmount > fresh.totalAmount ? fresh.finalAmount - fresh.totalAmount : 0;
        if (addon > 0) {
          const ok = await new Promise((resolve) => Alert.alert("Collect add-on cash?", `An add-on of ${rupees(addon)} is unpaid. Have you collected it in cash?`, [
            { text: "Not yet", style: "cancel", onPress: () => resolve(false) },
            { text: "Collected", onPress: () => resolve(true) },
          ]));
          if (!ok) return;
          await sp.collectAddonCash(id);
        }
        const res = await sp.completeSelfJob(id, photos);
        toast.success(res?.message || "Work marked done.");
        setPhotos([]);
        await reload();
      });
    };
    return (
      <>
        {b.isMinuteBased ? <MinuteTimer booking={b} onChanged={reload} /> : null}
        {!timerOpen ? (
          <Card style={{ marginTop: b.isMinuteBased ? 12 : 0 }}>
            <Text style={{ fontWeight: "800" }}>Work finished?</Text>
            <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 2, marginBottom: 10 }}>Take photos of the completed work. The bill is generated from the booked items.</Text>
            <PhotoList value={photos} onChange={setPhotos} cameraOnly />
            <PrimaryButton style={{ marginTop: 10 }} title="Mark work done" loading={busy} onPress={complete} />
          </Card>
        ) : null}
      </>
    );
  }

  if (status === "work_done" && !isPaid(b)) {
    const amount = Number(b.finalAmount || b.totalAmount || 0);
    return (
      <Card>
        <Text style={{ fontWeight: "800" }}>Collect {rupees(amount)} in cash</Text>
        <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 2, marginBottom: 10 }}>
          {noOtp ? "Confirm once the customer has paid." : "The customer received a payment OTP when you marked the work done. Enter it after taking the cash."}
        </Text>
        {!noOtp ? <Field label="Payment OTP" value={otp} onChangeText={(v) => setOtp(v.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" /> : null}
        <PrimaryButton
          title="Confirm cash collected"
          loading={busy}
          onPress={() => {
            if (!noOtp && otp.length < 4) return toast.error("Enter the payment OTP.");
            done(() => sp.collectCash(id, noOtp ? undefined : otp, amount), "Cash collected. Job completed.");
          }}
        />
      </Card>
    );
  }

  if (status === "work_done") return <Card><Text style={{ color: SLATE[600] }}>Work done and paid online. Waiting for the job to close.</Text></Card>;
  return null;
}

export function SPBookingDetailScreen() {
  const { id } = useLocalSearchParams();
  const [busy, run] = useAction();
  const { data: b, loading, refreshing, refresh, reload } = useLoad(() => sp.getBooking(id), [id]);

  if (loading && !b) return <Page title="Job" backTo="/service-provider/bookings"><Loader /></Page>;
  if (!b) return <Page title="Job" backTo="/service-provider/bookings"><EmptyState title="Job not found" /></Page>;

  const status = String(b.status || "").toLowerCase();
  const customer = b.userId || {};
  const addr = b.address || {};
  const rs = b.rescheduleRequest;
  const canCancel = ["confirmed", "accepted", "assigned", "journey_started", "awaiting_payment"].includes(status);
  const items = b.workDoneDetails?.items?.length ? b.workDoneDetails.items : (b.bookedItems || []).map((i) => ({ title: i.title || i.name || i.card?.title, qty: i.quantity, price: i.price ?? i.card?.price }));

  const cancel = () => Alert.alert("Request cancellation?", "The admin team reviews cancellation requests.", [
    { text: "Keep job", style: "cancel" },
    { text: "Request", style: "destructive", onPress: () => run(async () => { await sp.requestCancel(id, "Provider unable to attend"); await reload(); }, { success: "Cancellation requested." }) },
  ]);

  return (
    <Page title={serviceName(b)} subtitle={b.bookingNumber} backTo="/service-provider/bookings" refreshing={refreshing} onRefresh={refresh}>
      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <StatusPill status={b.status} />
          <Text style={{ fontWeight: "800", fontSize: 16 }}>{rupees(b.finalAmount)}</Text>
        </View>
        <KeyValue label="Slot" value={slotText(b) || "-"} />
        <KeyValue label="Payment" value={`${titleCase(b.paymentMethod) || "-"} · ${titleCase(b.paymentStatus) || "-"}`} />
        {b.vendorEarnings ? <KeyValue label="Your earning" value={rupees(b.vendorEarnings)} strong /> : null}
      </Card>

      {rs && rs.status === "pending" ? (
        <Card style={{ marginTop: 12, backgroundColor: "#EFF6FF", borderColor: "#BFDBFE" }}>
          <Text style={{ fontWeight: "800" }}>Customer asked to reschedule</Text>
          <Text style={{ color: SLATE[600], marginTop: 4 }}>
            New slot: {rs.newScheduledDate ? formatDate(rs.newScheduledDate) : ""} {rs.newTimeSlot?.start || rs.newScheduledTime || ""}
          </Text>
          <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
            <PrimaryButton title="Decline" variant="outline" style={{ flex: 1 }} disabled={busy} onPress={() => run(async () => { await sp.rejectReschedule(id); await reload(); }, { success: "Reschedule declined." })} />
            <PrimaryButton title="Accept" style={{ flex: 1 }} loading={busy} onPress={() => run(async () => { await sp.acceptReschedule(id); await reload(); }, { success: "Rescheduled." })} />
          </View>
        </Card>
      ) : null}

      <Section title="Customer">
        <Card>
          <Text style={{ fontWeight: "700" }}>{customer.name || b.customerName || "Customer"}</Text>
          <Text style={{ color: SLATE[600], marginTop: 4 }}>{formatAddress(addr) || "Address not available"}</Text>
          <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
            {customer.phone ? <PrimaryButton title="Call" variant="outline" style={{ flex: 1 }} left={<Phone size={16} color={SLATE[700]} />} tone={SLATE[700]} onPress={() => Linking.openURL(`tel:${customer.phone}`)} /> : null}
            {addr.lat && addr.lng ? (
              <PrimaryButton title="Directions" variant="outline" style={{ flex: 1 }} left={<MapPin size={16} color={SLATE[700]} />} tone={SLATE[700]} onPress={() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${addr.lat},${addr.lng}`)} />
            ) : null}
          </View>
        </Card>
      </Section>

      {items.length ? (
        <Section title="Items">
          <Card>
            {items.map((i, idx) => <KeyValue key={idx} label={`${i.title || "Item"}${i.qty ? ` × ${i.qty}` : ""}`} value={i.price != null ? rupees(i.price) : ""} />)}
            <Divider />
            <KeyValue label="Total" value={rupees(b.finalAmount)} strong />
          </Card>
        </Section>
      ) : null}

      {b.specialInstructions || b.notes || b.workInstructions ? (
        <Section title="Instructions">
          <Card><Text style={{ color: SLATE[700], lineHeight: 20 }}>{[b.specialInstructions, b.notes, b.workInstructions].filter(Boolean).join("\n")}</Text></Card>
        </Section>
      ) : null}

      <Section title="Next step">
        <Actions b={b} reload={reload} />
        {status === "completed" ? <Card><Text style={{ color: "#15803D", fontWeight: "700" }}>Job completed.</Text></Card> : null}
      </Section>

      {Array.isArray(b.workPhotos) && b.workPhotos.length ? (
        <Section title="Work photos">
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {b.workPhotos.map((u) => <Img key={u} src={u} style={{ width: 80, height: 80, borderRadius: 10 }} />)}
          </View>
        </Section>
      ) : null}

      {canCancel ? <PrimaryButton title="Request cancellation" variant="outline" tone="#B91C1C" style={{ marginTop: 20 }} disabled={busy} onPress={cancel} /> : null}
    </Page>
  );
}
