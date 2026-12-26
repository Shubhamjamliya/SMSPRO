import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import SupplierShell from "../components/SupplierShell";
import supplierApi, { errorMessage } from "../supplierApi";
import { statusLabel } from "./Orders";
import { DocumentPicker } from "../../shared/FilePicker";
import ReceiveMaterialForm from "../../shared/ReceiveMaterialForm";
import { saveBlob } from "../../shared/downloadFile";
import { fullMoney, shortDate } from "../../shared/format";

// The office's own list is not sent to suppliers; these cover what can go wrong at a doorstep.
const REASONS = ["Less than ordered", "Damaged on arrival", "Wrong item", "Poor quality"];
const card = "space-y-2 rounded-2xl border border-gray-200 bg-white p-4";

function Line({ label, children, strong }) {
  return <p className={`flex justify-between gap-3 text-sm ${strong ? "font-bold text-gray-900" : "text-gray-700"}`}><span>{label}</span><span className="text-right tabular-nums">{children}</span></p>;
}

export default function SupplierOrderDetail() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(""); // "" | "reject" | "dispatch"
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => supplierApi.getOrder(id)
    .then((o) => { setOrder(o); setError(""); })
    .catch((e) => setError(errorMessage(e, "Could not load this order"))), [id]);
  useEffect(() => { load(); }, [load]);

  const run = async (fn, done) => {
    setBusy(true);
    try {
      setOrder(await fn());
      setAsking("");
      setText("");
      toast.success(done);
    } catch (e) {
      toast.error(errorMessage(e, "That did not go through"));
      load(); // the office may have changed it meanwhile
    } finally {
      setBusy(false);
    }
  };
  const pdf = async () => {
    try {
      saveBlob(await supplierApi.downloadPdf(id), `${order.number}.pdf`);
    } catch {
      toast.error("Could not download the order");
    }
  };

  if (!order) {
    return (
      <SupplierShell title="Order" backTo="/material-supplier/orders">
        {error ? <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : <div className="h-40 animate-pulse rounded-2xl bg-gray-100" />}
      </SupplierShell>
    );
  }

  const accepted = ["confirmed", "dispatched", "delivered"].includes(order.status);
  return (
    <SupplierShell title={order.number} backTo="/material-supplier/orders">
      <section className={card}>
        <Line label="Status" strong>{statusLabel(order.status)}</Line>
        <Line label="Deliver by">{order.deliveryDate ? shortDate(order.deliveryDate) : "As soon as possible"}</Line>
        {accepted ? (
          <>
            <Line label="Address">{order.address || "—"}</Line>
            <Line label="Contact at site">{order.siteContact || "—"}</Line>
          </>
        ) : (
          <>
            <Line label="Area">{order.area || "—"}</Line>
            {order.status === "sent" ? <p className="text-xs text-gray-500">The full address and contact show once you accept.</p> : null}
          </>
        )}
        {order.dispatchNote ? <Line label="Sent with">{order.dispatchNote}</Line> : null}
        {order.notes ? <p className="text-sm text-gray-700">Note: {order.notes}</p> : null}
        {order.stoppedReason ? <p className="text-sm text-red-700">Reason: {order.stoppedReason}</p> : null}
      </section>

      <section className={card}>
        <h2 className="text-sm font-bold text-gray-900">Items</h2>
        {order.items.map((i, index) => (
          <div key={index}>
            <Line label={[i.name, i.brand, i.specification].filter(Boolean).join(", ")}>{fullMoney(i.amount)}</Line>
            <p className="text-xs text-gray-500">{i.quantity} {i.unit} × {fullMoney(i.rate)}{i.received != null && i.received < i.quantity ? <b className="text-amber-700"> · {i.received} accepted{i.damaged > 0 ? `, ${i.damaged} damaged` : ""}</b> : null}</p>
          </div>
        ))}
        {order.transportCharge > 0 ? <Line label="Transport">{fullMoney(order.transportCharge)}</Line> : null}
        {order.gstAmount > 0 ? <Line label={`GST (${order.gstPercent}%)`}>{fullMoney(order.gstAmount)}</Line> : null}
        <Line label="Total" strong>{fullMoney(order.total)}</Line>
        {accepted ? <button type="button" onClick={pdf} className="w-full rounded-lg border border-gray-300 py-2.5 text-sm font-semibold text-gray-700">Download order (PDF)</button> : null}
      </section>

      {order.receipt?.reason ? (
        <section className={card}>
          <h2 className="text-sm font-bold text-amber-800">Problem at delivery</h2>
          <p className="text-sm text-gray-700">{order.receipt.reason}{order.receipt.note ? `: ${order.receipt.note}` : ""}</p>
          <div className="flex flex-wrap gap-2">{order.receipt.photos.map((url) => <a key={url} href={url} target="_blank" rel="noopener noreferrer"><img src={url} alt="Delivery" className="h-16 w-16 rounded-lg object-cover" /></a>)}</div>
        </section>
      ) : null}

      {accepted ? (
        <section className={card}>
          <h2 className="text-sm font-bold text-gray-900">Bill</h2>
          {order.bills.map((b, i) => <a key={b.id} href={b.url} target="_blank" rel="noopener noreferrer" className="block text-sm font-semibold text-orange-700">Bill {i + 1} · {shortDate(b.at)}</a>)}
          <DocumentPicker key={order.bills.length} value="" folder="construction/supplier-bills" disabled={busy} onChange={(url) => run(() => supplierApi.addBill(id, url), "Bill added")} />
        </section>
      ) : null}

      {accepted ? (
        <section className={card}>
          <h2 className="text-sm font-bold text-gray-900">Payment</h2>
          <Line label="To be paid">{fullMoney(order.money.payable)}</Line>
          {order.payments.map((p) => <Line key={p.id} label={`${shortDate(p.paidAt)} · ${p.wallet ? "Added to wallet" : p.method}${p.reference ? ` · ${p.reference}` : ""}`}>{fullMoney(p.amount)}</Line>)}
          <Line label="Still owed to you" strong>{fullMoney(order.money.due)}</Line>
        </section>
      ) : null}

      {order.complaint ? (
        <section className={card}>
          <h2 className="text-sm font-bold text-amber-800">Customer complaint</h2>
          <p className="text-sm text-gray-700">{order.complaint.text}</p>
          <p className="text-sm text-gray-700">{order.complaint.status === "open" ? "The money for this delivery is on hold until our office decides." : `Office: ${order.complaint.answer}`}</p>
        </section>
      ) : null}

      {asking === "deliver" ? (
        <ReceiveMaterialForm order={order} reasons={REASONS} askCode busy={busy} onCancel={() => setAsking("")} onSubmit={(body) => run(() => supplierApi.deliver(id, body), "Delivery confirmed")} />
      ) : asking ? (
        <section className={card}>
          <label className="block text-sm font-medium text-gray-700">
            {asking === "reject" ? "Why can't you supply this?" : "Vehicle number or driver's phone"}
            <input autoFocus className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2.5 text-[15px] outline-none focus:border-orange-500" value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <div className="flex gap-2">
            <button type="button" onClick={() => { setAsking(""); setText(""); }} className="rounded-xl border border-gray-300 px-4 py-3 text-sm font-semibold text-gray-700">Back</button>
            <button type="button" disabled={busy || !text.trim()}
              onClick={() => run(() => (asking === "reject" ? supplierApi.reject(id, text.trim()) : supplierApi.dispatch(id, text.trim())), asking === "reject" ? "Order declined" : "The site has been told")}
              className={`flex-1 rounded-xl py-3 text-sm font-semibold text-white disabled:opacity-50 ${asking === "reject" ? "bg-red-600" : "bg-orange-600"}`}>
              {busy ? "Please wait…" : asking === "reject" ? "Decline order" : "It is on the way"}
            </button>
          </div>
        </section>
      ) : order.status === "sent" ? (
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={() => setAsking("reject")} className="rounded-xl border border-gray-300 bg-white px-5 py-3.5 text-sm font-semibold text-gray-700">Decline</button>
          <button type="button" disabled={busy} onClick={() => run(() => supplierApi.accept(id), "Order accepted")} className="flex-1 rounded-xl bg-emerald-600 py-3.5 text-sm font-semibold text-white disabled:opacity-50">Accept at {fullMoney(order.total)}</button>
        </div>
      ) : order.status === "confirmed" ? (
        <button type="button" onClick={() => setAsking("dispatch")} className="w-full rounded-xl bg-orange-600 py-3.5 text-sm font-semibold text-white">Material has left the shop</button>
      ) : null}
      {!asking && order.needsCode && ["confirmed", "dispatched"].includes(order.status) ? (
        <button type="button" onClick={() => setAsking("deliver")} className="w-full rounded-xl bg-emerald-600 py-3.5 text-sm font-semibold text-white">Delivered: enter the customer's code</button>
      ) : null}
    </SupplierShell>
  );
}
