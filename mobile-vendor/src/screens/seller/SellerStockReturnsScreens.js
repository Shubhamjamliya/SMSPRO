// Web seller StockManagement (/seller/inventory) and Returns (/seller/returns).
import { useState } from "react";
import { View } from "react-native";
import {
  Card, Chips, Divider, EmptyState, Field, KeyValue, ListRow, Loader, Page, Pill, PrimaryButton, Section, SLATE, StatusPill, Text, formatDate, rupees, useAction, useLoad,
} from "../../components/kit";
import seller from "../../api/seller";

const idOf = (v) => String(v?._id || v?.id || v || "");

function AdjustCard({ product, onDone }) {
  const variants = product.variants || [];
  const [variantId, setVariantId] = useState(variants.length ? idOf(variants[0]) : "");
  const [type, setType] = useState("Restock");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [busy, run] = useAction();
  const save = () =>
    run(async () => {
      const n = parseInt(qty, 10);
      if (!(n > 0)) throw new Error("Enter a valid quantity.");
      await seller.adjustStock({
        productId: idOf(product),
        type: type === "Restock" ? "Restock" : "Correction",
        quantity: type === "Restock" ? n : -n,
        note,
        ...(variantId ? { variantId } : {}),
      });
      setQty("");
      setNote("");
      await onDone();
    }, { success: "Stock adjusted." });

  return (
    <View style={{ marginTop: 10 }}>
      <Divider />
      {variants.length > 1 ? (
        <Chips value={variantId} onChange={setVariantId} options={variants.map((v) => ({ value: idOf(v), label: `${v.name} (${v.stock})` }))} style={{ marginBottom: 10 }} />
      ) : null}
      <Chips value={type} onChange={setType} options={[{ value: "Restock", label: "Add stock" }, { value: "Correction", label: "Remove stock" }]} />
      <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
        <Field label="Quantity" value={qty} onChangeText={(t) => setQty(t.replace(/\D/g, ""))} keyboardType="number-pad" style={{ flex: 1 }} />
        <Field label="Note" value={note} onChangeText={setNote} style={{ flex: 2 }} />
      </View>
      <PrimaryButton title="Save adjustment" loading={busy} onPress={save} />
    </View>
  );
}

export function SellerInventoryScreen() {
  const [tab, setTab] = useState("stock");
  const [open, setOpen] = useState(null);
  const [search, setSearch] = useState("");
  const { data, loading, refreshing, refresh, reload } = useLoad(async () => {
    const [products, history] = await Promise.all([seller.getProducts({ page: 1, limit: 100 }), seller.getStockHistory()]);
    return { products: products?.items || [], history: Array.isArray(history) ? history : [] };
  });
  const q = search.trim().toLowerCase();
  const products = (data?.products || []).filter((p) => !q || String(p.name).toLowerCase().includes(q));

  return (
    <Page title="Inventory" backTo="/seller/more" refreshing={refreshing} onRefresh={refresh}>
      <Chips value={tab} onChange={setTab} options={[{ value: "stock", label: "Stock" }, { value: "history", label: "History" }]} />
      <View style={{ gap: 10, marginTop: 14 }}>
        {loading && !data ? (
          <Loader />
        ) : tab === "stock" ? (
          <>
            <Field placeholder="Search products" value={search} onChangeText={setSearch} />
            {products.length === 0 ? <EmptyState title="No products" /> : products.map((p) => (
              <Card key={idOf(p)} onPress={() => setOpen(open === idOf(p) ? null : idOf(p))}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                  <Text style={{ fontWeight: "700", flex: 1 }} numberOfLines={2}>{p.name}</Text>
                  {Number(p.stock) <= 0 ? <Pill tone="red">Out</Pill> : Number(p.stock) <= Number(p.lowStockAlert || 0) ? <Pill tone="amber">Low</Pill> : null}
                </View>
                <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 4 }}>
                  In stock: {p.stock}{(p.variants || []).length > 1 ? ` (${p.variants.map((v) => `${v.name}: ${v.stock}`).join(", ")})` : ""}
                </Text>
                {open === idOf(p) ? <AdjustCard product={p} onDone={reload} /> : null}
              </Card>
            ))}
          </>
        ) : data.history.length === 0 ? (
          <EmptyState title="No stock changes yet" />
        ) : (
          data.history.map((log) => (
            <ListRow
              key={log._id}
              title={log.product?.name || "Product"}
              subtitle={`${log.type} · ${Number(log.quantity) > 0 ? "+" : ""}${log.quantity}${log.note ? ` · ${log.note}` : ""} · ${formatDate(log.createdAt, true)}`}
            />
          ))
        )}
      </View>
    </Page>
  );
}

const RETURN_LABEL = {
  return_requested: "Pending",
  return_approved: "Approved",
  return_rejected: "Rejected",
  return_pickup_assigned: "Waiting for rider",
  return_in_transit: "Pickup in progress",
  returned: "Returned",
  refund_completed: "Refunded",
};

function ReturnCard({ ret, onChanged }) {
  const [open, setOpen] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, run] = useAction();
  const status = ret.returnStatus;
  const waitingRider = ["return_pickup_assigned"].includes(status) && !(ret.dispatch?.status === "accepted" || ret.dispatch?.acceptedAt);
  const dispatchFailed = String(ret.dispatch?.status || "").toLowerCase() === "failed";
  const showOtp = ret.sellerOtp && (["return_in_transit", "returned", "refund_completed"].includes(status) || ret.dispatch?.status === "accepted" || ret.dispatch?.acceptedAt);

  const approve = () => run(async () => { await seller.approveReturn(ret.orderId); await onChanged(); }, { success: "Return approved." });
  const reject = () =>
    run(async () => {
      if (reason.trim().length < 3) throw new Error("Tell the customer why.");
      await seller.rejectReturn(ret.orderId, { reason: reason.trim() });
      await onChanged();
    }, { success: "Return rejected." });
  const pickup = () => run(async () => { await seller.requestReturnPickup(ret.orderId); await onChanged(); }, { success: "Pickup requested." });

  return (
    <Card onPress={() => setOpen((v) => !v)}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <Text style={{ fontWeight: "800", flex: 1 }}>#{ret.orderId}</Text>
        <StatusPill status={status} label={RETURN_LABEL[status]} />
      </View>
      <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 4 }}>
        {ret.customer?.name || "Customer"} · {formatDate(ret.returnRequestedAt, true)}
      </Text>
      {open ? (
        <View style={{ marginTop: 10 }}>
          <Divider />
          {(ret.returnItems || []).map((it, i) => (
            <KeyValue key={i} label={`${it.name}${it.variantName ? ` (${it.variantName})` : ""}`} value={`× ${it.returnedQty ?? it.quantity}`} />
          ))}
          <KeyValue label="Reason" value={ret.returnReason || "-"} />
          <KeyValue label="Refund" value={rupees(ret.returnRefundAmount)} strong />
          {showOtp ? <KeyValue label="Handover OTP" value={String(ret.sellerOtp)} strong /> : null}
          <View style={{ gap: 8, marginTop: 12 }}>
            {status === "return_requested" && !rejecting ? (
              <>
                <PrimaryButton title="Approve return" loading={busy} onPress={approve} />
                <PrimaryButton title="Reject" variant="outline" tone="#DC2626" disabled={busy} onPress={() => setRejecting(true)} />
              </>
            ) : null}
            {rejecting ? (
              <>
                <Field label="Reason for rejecting" value={reason} onChangeText={setReason} multiline />
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <PrimaryButton title="Back" variant="outline" style={{ flex: 1 }} onPress={() => setRejecting(false)} />
                  <PrimaryButton title="Reject return" tone="#DC2626" style={{ flex: 1 }} loading={busy} onPress={reject} />
                </View>
              </>
            ) : null}
            {status === "return_approved" || waitingRider || dispatchFailed ? (
              <PrimaryButton title={status === "return_approved" ? "Request pickup" : "Request pickup again"} variant="outline" loading={busy} onPress={pickup} />
            ) : null}
          </View>
        </View>
      ) : null}
    </Card>
  );
}

export function SellerReturnsScreen() {
  const { data, loading, refreshing, refresh, reload } = useLoad(async () => {
    const r = await seller.getReturns();
    return Array.isArray(r) ? r : r?.items || [];
  });
  return (
    <Page title="Returns" backTo="/seller/more" refreshing={refreshing} onRefresh={refresh}>
      <Section style={{ marginTop: 0 }}>
        <View style={{ gap: 10 }}>
          {loading && !data ? <Loader /> : (data || []).length === 0 ? <EmptyState title="No return requests" /> : data.map((r) => <ReturnCard key={r.returnId || r.orderId} ret={r} onChanged={reload} />)}
        </View>
      </Section>
    </Page>
  );
}
