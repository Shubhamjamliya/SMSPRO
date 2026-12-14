// Web seller Orders (/seller/orders): status tabs, search, and per-order details with the seller's
// actions — accept a pending order, cancel with a reason, and re-notify riders. Delivery
// statuses after that are set by the delivery partner, exactly as on web.
import { useEffect, useMemo, useState } from "react";
import { Alert, Linking, View } from "react-native";
import { Card, Chips, Divider, EmptyState, Field, KeyValue, Loader, Page, PrimaryButton, SLATE, StatusPill, Text, formatDate, rupees, useAction, useLoad } from "../../components/kit";
import { orderBucket } from "../../lib/orderStatus";
import seller from "../../api/seller";

const TABS = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "confirmed", label: "Confirmed" },
  { value: "out_for_delivery", label: "Out for delivery" },
  { value: "delivered", label: "Delivered" },
  { value: "returned", label: "Returned" },
  { value: "cancelled", label: "Cancelled" },
];
const CANCEL_REASONS = ["Out of stock", "Shop closed", "Unable to fulfil", "Other"];

const receivable = (o) => {
  if (orderBucket(o) === "cancelled") return Math.max(0, Number(o.pricing?.receivable) || 0);
  const r = Number(o.pricing?.receivable);
  return Number.isFinite(r) ? r : Math.max(0, Number(o.pricing?.subtotal || 0) - Number(o.pricing?.commission || 0) + Number(o.pricing?.packingAmount || 0));
};

const address = (a) => (a ? [a.street || a.address, a.additionalDetails || a.landmark, a.city, a.zipCode].filter(Boolean).join(", ") : "");

function OrderCard({ order, onChanged }) {
  const [open, setOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState(CANCEL_REASONS[0]);
  const [other, setOther] = useState("");
  const [busy, run] = useAction();
  const status = orderBucket(order);
  const dispatch = String(order.dispatchStatus || "").toLowerCase();
  const canCancel = ["pending", "confirmed", "packed", "ready_for_pickup"].includes(status);
  const canResend = ["confirmed", "packed", "out_for_delivery"].includes(status) && !(order.deliveryPartner && dispatch === "accepted");

  const accept = () => run(async () => { await seller.updateOrderStatus(order.orderId, { status: "confirmed" }); await onChanged(); }, { success: "Order accepted." });
  const resend = () =>
    run(async () => {
      const r = await seller.resendDispatch(order.orderId);
      await onChanged();
      return r;
    }, { success: "Riders notified again." });
  const cancel = () => {
    const text = reason === "Other" ? other.trim() : reason;
    if (!text) return;
    Alert.alert("Cancel this order?", "The customer will be refunded.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Cancel order",
        style: "destructive",
        onPress: () => run(async () => { await seller.updateOrderStatus(order.orderId, { status: "cancelled", reason: text }); setCancelling(false); await onChanged(); }, { success: "Order cancelled." }),
      },
    ]);
  };

  return (
    <Card onPress={() => setOpen((v) => !v)}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <Text style={{ fontWeight: "800", flex: 1 }}>#{order.orderId}</Text>
        <StatusPill status={status} />
      </View>
      <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 4 }}>
        {order.customer?.name || "Customer"} · {formatDate(order.createdAt, true)}
      </Text>
      <Text style={{ fontWeight: "800", marginTop: 6 }}>{rupees(receivable(order))}</Text>
      {order.returnSummary?.hasReturn ? <Text style={{ fontSize: 12, color: "#B45309", marginTop: 4 }}>Return: {order.returnSummary.returnStatus || "requested"}</Text> : null}

      {open ? (
        <View style={{ marginTop: 10 }}>
          <Divider />
          {(order.items || []).map((it, i) => (
            <KeyValue key={i} label={`${it.name}${it.variantName ? ` (${it.variantName})` : ""} × ${it.quantity}`} value={rupees(Number(it.price) * Number(it.quantity))} />
          ))}
          <Divider />
          <KeyValue label="Item total" value={rupees(order.pricing?.subtotal)} />
          {Number(order.pricing?.packingAmount) ? <KeyValue label="Packing" value={rupees(order.pricing.packingAmount)} /> : null}
          {Number(order.pricing?.commission) ? <KeyValue label="Commission" value={`- ${rupees(order.pricing.commission)}`} /> : null}
          {Number(order.pricing?.couponDiscount) && order.pricing?.couponSource === "seller" ? <KeyValue label="Your coupon" value={`- ${rupees(order.pricing.couponDiscount)}`} /> : null}
          <KeyValue label="You receive" value={rupees(receivable(order))} strong />
          <KeyValue label="Payment" value={order.payment?.method === "cash" || order.payment?.method === "cod" ? "Cash on delivery" : "Paid online"} />
          {address(order.address) ? <Text style={{ fontSize: 12, color: SLATE[600], marginTop: 6 }}>{address(order.address)}</Text> : null}
          {order.deliveryPartner ? (
            <Text style={{ fontSize: 12, color: SLATE[600], marginTop: 6 }}>
              Rider: {order.deliveryPartner.name}{order.deliveryPartner.phone ? ` · ${order.deliveryPartner.phone}` : ""}
            </Text>
          ) : null}

          <View style={{ gap: 8, marginTop: 12 }}>
            {status === "pending" ? <PrimaryButton title="Accept order" loading={busy} onPress={accept} /> : null}
            {canResend ? <PrimaryButton title="Notify riders again" variant="outline" disabled={busy} onPress={resend} /> : null}
            {order.customer?.phone ? <PrimaryButton title="Call customer" variant="outline" onPress={() => Linking.openURL(`tel:${order.customer.phone}`)} /> : null}
            {canCancel && !cancelling ? <PrimaryButton title="Cancel order" variant="outline" tone="#DC2626" disabled={busy} onPress={() => setCancelling(true)} /> : null}
            {cancelling ? (
              <View>
                <Chips value={reason} onChange={setReason} options={CANCEL_REASONS.map((r) => ({ value: r, label: r }))} />
                {reason === "Other" ? <Field placeholder="Reason" value={other} onChangeText={setOther} style={{ marginTop: 10 }} /> : null}
                <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                  <PrimaryButton title="Back" variant="outline" style={{ flex: 1 }} onPress={() => setCancelling(false)} />
                  <PrimaryButton title="Confirm cancel" tone="#DC2626" style={{ flex: 1 }} loading={busy} onPress={cancel} />
                </View>
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
    </Card>
  );
}

export default function SellerOrdersScreen() {
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");
  const { data, loading, refreshing, refresh, reload } = useLoad(
    async () => (await seller.getOrders({ page: 1, limit: 100, ...(tab === "returned" ? { returnsOnly: true } : {}) }))?.items || [],
    [tab],
  );

  // New orders arrive while the screen is open: refresh every 30 s (the web uses its socket).
  useEffect(() => {
    const t = setInterval(reload, 30000);
    return () => clearInterval(t);
  }, [reload]);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data || []).filter((o) => {
      if (tab === "returned") { if (!o.returnSummary?.hasReturn) return false; } else if (tab !== "all" && orderBucket(o) !== tab) return false;
      return !q || String(o.orderId).toLowerCase().includes(q) || String(o.customer?.name || "").toLowerCase().includes(q);
    });
  }, [data, tab, search]);

  return (
    <Page title="Orders" refreshing={refreshing} onRefresh={refresh}>
      <Field placeholder="Search order id or customer" value={search} onChangeText={setSearch} />
      <Chips value={tab} onChange={setTab} options={TABS} />
      <View style={{ gap: 10, marginTop: 14 }}>
        {loading && !data ? <Loader /> : list.length === 0 ? <EmptyState title="No orders here" /> : list.map((o) => <OrderCard key={o._id} order={o} onChanged={reload} />)}
      </View>
    </Page>
  );
}
