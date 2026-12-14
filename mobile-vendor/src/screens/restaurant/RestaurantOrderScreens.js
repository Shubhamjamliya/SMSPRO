// Web restaurant OrdersMain + OrderDetails + AllOrdersPage (/food/restaurant, /orders/:id,
// /orders/all): live orders by stage (new → preparing → ready → out for delivery), accept with a
// preparation time, reject with a reason, extend prep time, mark ready, re-notify riders, and the
// order history. The web gets new orders over its socket; this polls every 15 s.
import { useEffect, useMemo, useState } from "react";
import { Alert, Linking, Switch, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  Card, Chips, Divider, EmptyState, Field, KeyValue, ListRow, Loader, Page, PrimaryButton, Section, SLATE, StatusPill, Text, formatDate, rupees, toast, useAction, useLoad,
} from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import r from "../../api/restaurant";

export const statusOf = (o) => {
  const k = String(o?.orderStatus || o?.status || "pending").toLowerCase().trim().replace(/\s+/g, "_");
  return k === "ready_for_pickup" ? "ready" : k;
};
const BUCKET = {
  new: ["pending", "created", "confirmed"],
  preparing: ["preparing"],
  ready: ["ready", "assigned"],
  out: ["picked_up", "out_for_delivery"],
};
const TABS = [
  { value: "new", label: "New" },
  { value: "preparing", label: "Preparing" },
  { value: "ready", label: "Ready" },
  { value: "out", label: "Out for delivery" },
];
const REJECT_REASONS = ["Item out of stock", "Kitchen is too busy", "Restaurant closing soon", "Other"];
const PREP_TIMES = ["10", "15", "20", "30", "45"];

const visibleItems = (items = []) => {
  const food = (items || []).filter((i) => String(i?.type || i?.orderType || "food").toLowerCase() !== "quick");
  return food.length ? food : items || [];
};
const cookingNote = (o) => {
  const note = String(o?.note || o?.notes || o?.orderNote || o?.specialInstructions || o?.cookingInstructions || "").trim();
  if (!note || /^(order (accepted|rejected|cancelled) by admin|status updated by admin|order marked as delivered by admin)$/i.test(note)) return "";
  const cancel = String(o?.cancellationReason || o?.rejectionReason || "").trim();
  return cancel && cancel.toLowerCase() === note.toLowerCase() ? "" : note;
};
const addressOf = (o) => {
  const a = o?.deliveryAddress || o?.address;
  if (!a) return "";
  if (typeof a === "string") return a;
  return a.formattedAddress || a.address || [a.street, a.area, a.city, a.zipCode || a.pincode].filter(Boolean).join(", ");
};
const partnerOf = (o) => {
  const p = o?.deliveryPartnerId || o?.dispatch?.deliveryPartnerId;
  return p && typeof p === "object" ? p : null;
};
const idOf = (o) => o?.orderId || o?._id;

function OrderActions({ order, onChanged, compact }) {
  const [prep, setPrep] = useState("20");
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState(REJECT_REASONS[0]);
  const [other, setOther] = useState("");
  const [extra, setExtra] = useState("");
  const [busy, run] = useAction();
  const s = statusOf(order);
  const id = idOf(order);

  const accept = () => run(async () => { await r.acceptOrder(id, prep); await onChanged(); }, { success: "Order accepted." });
  const ready = () => run(async () => { await r.markReady(id); await onChanged(); }, { success: "Marked ready for pickup." });
  const reject = () => {
    const text = reason === "Other" ? other.trim() : reason;
    if (!text) return toast.error("Give a reason.");
    Alert.alert("Reject this order?", "The customer will be refunded.", [
      { text: "Keep", style: "cancel" },
      { text: "Reject", style: "destructive", onPress: () => run(async () => { await r.rejectOrder(id, text); await onChanged(); }, { success: "Order rejected." }) },
    ]);
  };
  const extend = () =>
    run(async () => {
      const n = Number(extra);
      if (!(n > 0)) throw new Error("Enter the new preparation time in minutes.");
      await r.updatePrepTime(id, n);
      setExtra("");
      await onChanged();
    }, { success: "Preparation time updated." });
  const resend = () => run(async () => { await r.resendDeliveryNotification(id); await onChanged(); }, { success: "Riders notified again." });

  return (
    <View style={{ gap: 8, marginTop: 10 }}>
      {BUCKET.new.includes(s) && !rejecting ? (
        <>
          <Text style={{ fontSize: 12, fontWeight: "600", color: SLATE[600] }}>Preparation time (minutes)</Text>
          <Chips value={prep} onChange={setPrep} options={PREP_TIMES.map((t) => ({ value: t, label: `${t} min` }))} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <PrimaryButton title="Reject" variant="outline" tone="#DC2626" style={{ flex: 1 }} disabled={busy} onPress={() => setRejecting(true)} />
            <PrimaryButton title="Accept" style={{ flex: 2 }} loading={busy} onPress={accept} />
          </View>
        </>
      ) : null}
      {rejecting ? (
        <>
          <Chips value={reason} onChange={setReason} options={REJECT_REASONS.map((x) => ({ value: x, label: x }))} />
          {reason === "Other" ? <Field placeholder="Reason" value={other} onChangeText={setOther} /> : null}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <PrimaryButton title="Back" variant="outline" style={{ flex: 1 }} onPress={() => setRejecting(false)} />
            <PrimaryButton title="Reject order" tone="#DC2626" style={{ flex: 1 }} loading={busy} onPress={reject} />
          </View>
        </>
      ) : null}
      {s === "preparing" ? (
        <>
          <PrimaryButton title="Mark ready for pickup" loading={busy} onPress={ready} />
          {!compact ? (
            <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
              <Field placeholder="New prep time (min)" value={extra} onChangeText={(v) => setExtra(v.replace(/\D/g, ""))} keyboardType="number-pad" style={{ flex: 1, marginBottom: 0 }} />
              <PrimaryButton title="Update" variant="outline" disabled={busy} onPress={extend} />
            </View>
          ) : null}
        </>
      ) : null}
      {(s === "preparing" || s === "ready") && !partnerOf(order) ? (
        <PrimaryButton title="Notify riders again" variant="outline" disabled={busy} onPress={resend} />
      ) : null}
    </View>
  );
}

function LiveOrderCard({ order, onChanged }) {
  const items = visibleItems(order.items);
  const note = cookingNote(order);
  const partner = partnerOf(order);
  return (
    <Card onPress={() => router.push(`/restaurant/orders/${idOf(order)}`)}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <Text style={{ fontWeight: "800", flex: 1 }}>#{order.orderId}</Text>
        <StatusPill status={statusOf(order)} />
      </View>
      <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 2 }}>{order.userId?.name || order.customerName || "Customer"} · {formatDate(order.createdAt, true)}</Text>
      <View style={{ marginTop: 8 }}>
        {items.map((it, i) => <Text key={i} style={{ color: SLATE[700] }}>{it.quantity || 1} × {it.name}</Text>)}
      </View>
      {note ? <Text style={{ marginTop: 6, color: "#B45309" }}>Note: {note}</Text> : null}
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 8 }}>
        <Text style={{ fontWeight: "800" }}>{rupees(order.pricing?.total ?? order.total)}</Text>
        <Text style={{ color: SLATE[500], fontSize: 12 }}>{String(order.paymentMethod || order.payment?.method || "").toLowerCase() === "cash" ? "Cash on delivery" : "Paid online"}</Text>
      </View>
      {partner ? <Text style={{ fontSize: 12, color: SLATE[600], marginTop: 4 }}>Rider: {partner.name || partner.fullName}{partner.phone ? ` · ${partner.phone}` : ""}</Text> : null}
      <OrderActions order={order} onChanged={onChanged} compact />
    </Card>
  );
}

export function RestaurantLiveOrdersScreen() {
  const { user, setUser } = useAuth();
  const [tab, setTab] = useState("new");
  const [busy, run] = useAction();
  const { data, loading, refreshing, refresh, reload } = useLoad(() => r.getOrders({ limit: 100 }));
  useEffect(() => {
    const t = setInterval(reload, 15000);
    return () => clearInterval(t);
  }, [reload]);

  const counts = useMemo(() => {
    const c = {};
    TABS.forEach((t) => { c[t.value] = (data || []).filter((o) => BUCKET[t.value].includes(statusOf(o))).length; });
    return c;
  }, [data]);
  const list = (data || []).filter((o) => BUCKET[tab].includes(statusOf(o)));
  const accepting = user?.isAcceptingOrders !== false;
  const toggle = (v) =>
    run(async () => {
      await r.setAcceptingOrders(v);
      setUser({ ...user, isAcceptingOrders: v });
    }, { success: v ? "You're accepting orders." : "Orders paused." });

  return (
    <Page
      title={user?.restaurantName || user?.name || "Orders"}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      <Card style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: "800" }}>{accepting ? "Accepting orders" : "Not accepting orders"}</Text>
          <Text style={{ fontSize: 12, color: SLATE[500] }}>{accepting ? "Customers can order from you now." : "You're hidden from new orders."}</Text>
        </View>
        <Switch value={accepting} disabled={busy} onValueChange={toggle} />
      </Card>
      <Chips value={tab} onChange={setTab} options={TABS.map((t) => ({ ...t, label: `${t.label}${counts[t.value] ? ` (${counts[t.value]})` : ""}` }))} />
      <View style={{ gap: 10, marginTop: 14 }}>
        {loading && !data ? <Loader /> : list.length === 0 ? <EmptyState title="No orders here" /> : list.map((o) => <LiveOrderCard key={o._id} order={o} onChanged={reload} />)}
      </View>
      <PrimaryButton title="All orders" variant="outline" style={{ marginTop: 16 }} onPress={() => router.push("/restaurant/orders/all")} />
    </Page>
  );
}

export function RestaurantOrderDetailScreen() {
  const { id } = useLocalSearchParams();
  const { data: o, loading, refreshing, refresh, reload } = useLoad(() => r.getOrder(id), [id]);
  if (loading && !o) return <Page title="Order" backTo="/restaurant"><Loader /></Page>;
  if (!o) return <Page title="Order" backTo="/restaurant"><EmptyState title="Order not found" /></Page>;
  const p = o.pricing || {};
  const partner = partnerOf(o);
  const note = cookingNote(o);
  const phone = o.userId?.phone || o.customerPhone;

  return (
    <Page title={`#${o.orderId}`} subtitle={formatDate(o.createdAt, true)} backTo="/restaurant" refreshing={refreshing} onRefresh={refresh}>
      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ fontWeight: "800", fontSize: 16 }}>{o.userId?.name || o.customerName || "Customer"}</Text>
          <StatusPill status={statusOf(o)} />
        </View>
        {addressOf(o) ? <Text style={{ fontSize: 12, color: SLATE[600], marginTop: 6 }}>{addressOf(o)}</Text> : null}
        {phone ? <PrimaryButton title="Call customer" variant="outline" style={{ marginTop: 10 }} onPress={() => Linking.openURL(`tel:${phone}`)} /> : null}
      </Card>
      {note ? <Card style={{ marginTop: 12, borderColor: "#FCD34D" }}><Text style={{ color: "#B45309" }}>Cooking note: {note}</Text></Card> : null}
      <Section title="Items">
        <Card>
          {visibleItems(o.items).map((it, i) => (
            <View key={i}>
              {i > 0 ? <Divider /> : null}
              <KeyValue label={`${it.quantity || 1} × ${it.name}${it.variantName ? ` (${it.variantName})` : ""}`} value={rupees(Number(it.price || 0) * Number(it.quantity || 1))} />
              {(it.addons || it.selectedAddons || []).length ? <Text style={{ fontSize: 12, color: SLATE[500] }}>+ {(it.addons || it.selectedAddons).map((a) => a.name).join(", ")}</Text> : null}
            </View>
          ))}
        </Card>
      </Section>
      <Section title="Bill">
        <Card>
          {p.subtotal != null ? <KeyValue label="Item total" value={rupees(p.subtotal)} /> : null}
          {p.packagingFee ? <KeyValue label="Packaging" value={rupees(p.packagingFee)} /> : null}
          {p.tax ? <KeyValue label="Taxes" value={rupees(p.tax)} /> : null}
          {p.discount ? <KeyValue label="Discount" value={`- ${rupees(p.discount)}`} /> : null}
          <Divider />
          <KeyValue label="Total" value={rupees(p.total ?? o.total)} strong />
          <KeyValue label="Payment" value={String(o.paymentMethod || o.payment?.method || "-")} />
        </Card>
      </Section>
      {partner ? (
        <Section title="Delivery partner">
          <Card>
            <Text style={{ fontWeight: "700" }}>{partner.name || partner.fullName}</Text>
            {partner.phone ? <PrimaryButton title="Call rider" variant="outline" style={{ marginTop: 8 }} onPress={() => Linking.openURL(`tel:${partner.phone}`)} /> : null}
          </Card>
        </Section>
      ) : null}
      <OrderActions order={o} onChanged={reload} />
    </Page>
  );
}

const HISTORY_TABS = [
  { value: "all", label: "All" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
];

export function RestaurantAllOrdersScreen() {
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");
  const { data, loading, refreshing, refresh } = useLoad(() => r.getOrders({ limit: 100 }));
  const q = search.trim().toLowerCase();
  const list = (data || []).filter((o) => {
    const s = statusOf(o);
    if (tab === "delivered" && !["delivered", "completed"].includes(s)) return false;
    if (tab === "cancelled" && !s.includes("cancel")) return false;
    return !q || String(o.orderId).toLowerCase().includes(q) || String(o.userId?.name || "").toLowerCase().includes(q);
  });
  return (
    <Page title="All orders" backTo="/restaurant" refreshing={refreshing} onRefresh={refresh}>
      <Field placeholder="Search order id or customer" value={search} onChangeText={setSearch} />
      <Chips value={tab} onChange={setTab} options={HISTORY_TABS} />
      <View style={{ gap: 10, marginTop: 14 }}>
        {loading && !data ? <Loader /> : list.length === 0 ? <EmptyState title="No orders" /> : list.map((o) => (
          <ListRow
            key={o._id}
            title={`#${o.orderId}`}
            subtitle={`${o.userId?.name || "Customer"} · ${formatDate(o.createdAt, true)}`}
            badges={<StatusPill status={statusOf(o)} />}
            right={<Text style={{ fontWeight: "800" }}>{rupees(o.pricing?.total ?? o.total)}</Text>}
            onPress={() => router.push(`/restaurant/orders/${idOf(o)}`)}
          />
        ))}
      </View>
    </Page>
  );
}
