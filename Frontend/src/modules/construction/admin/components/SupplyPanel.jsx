import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, FileDown, MessageCircle, Plus } from "lucide-react";
import { StatusBadge } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import Input from "@/shared/components/ui/Input";
import constructionAdminApi from "../services/adminApi";
import SelectBox from "./SelectBox";
import { DocumentPicker } from "../../shared/FilePicker";
import ReceiveMaterialForm from "../../shared/ReceiveMaterialForm";
import { ORDER_STATUS } from "../../shared/supply";
import { fullMoney, shortDate } from "../../shared/format";
import { saveBlob } from "../../shared/downloadFile";
import { CN_ADMIN_SELECT_CLASS } from "../utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const OPEN = ["sent", "confirmed", "dispatched"];
const METHODS = ["Bank transfer", "UPI", "Cash", "Cheque"];
const PAY_STATE = { unpaid: "Not paid", part_paid: "Part paid", paid: "Paid" };

/** Pick a supplier, tick what to order and enter the price agreed with them. Also edits a draft. */
function OrderForm({ board, order, sourceType, sourceId, onClose, onSaved }) {
  const existing = new Map((order?.items || []).map((i) => [i.line, i]));
  const [choices, setChoices] = useState(null);
  const [supplierId, setSupplierId] = useState(order ? String(order.supplierId) : "");
  const [rows, setRows] = useState(board.lines.map((l) => {
    const item = existing.get(l.line);
    // This draft's own quantity counts as ordered on the board, so give it back while editing.
    const left = round2(l.remaining + (item?.quantity || 0));
    return { line: l.line, on: item ? true : !order && left > 0, left, quantity: String(item?.quantity ?? (left || "")), buyRate: item ? String(item.buyRate) : "" };
  }));
  const [form, setForm] = useState({
    transportCharge: String(order?.transportCharge || 0),
    gstPercent: String(order?.gstPercent ?? board.source.gstPercent ?? 0),
    deliveryDate: order?.deliveryDate ? String(order.deliveryDate).slice(0, 10) : "",
    notes: order?.notes || "",
    overOrderReason: order?.overOrderReason || "",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    constructionAdminApi.getSupplierChoices(sourceType, sourceId).then(setChoices).catch((error) => {
      setChoices([]);
      toast.error(errorMessage(error, "Could not load suppliers"));
    });
  }, [sourceType, sourceId]);

  const setRow = (i, patch) => setRows((all) => all.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const chosen = rows.filter((r) => r.on);
  const over = chosen.some((r) => Number(r.quantity) > r.left);
  const net = round2(chosen.reduce((s, r) => s + round2((Number(r.quantity) || 0) * (Number(r.buyRate) || 0)), 0) + (Number(form.transportCharge) || 0));
  const total = round2(net * (1 + (Number(form.gstPercent) || 0) / 100));
  // A booking's prices are all-in, so there the supplier's GST counts as cost.
  const cost = sourceType === "projects" ? net : total;
  const sell = round2(chosen.reduce((s, r) => {
    const l = board.lines.find((x) => x.line === r.line);
    return s + (l.quantity > 0 ? (l.sell / l.quantity) * (Number(r.quantity) || 0) : 0);
  }, 0));
  const priced = chosen.length > 0 && chosen.every((r) => r.buyRate !== "");

  const save = async () => {
    if (!supplierId) return toast.error("Choose a supplier");
    if (!chosen.length) return toast.error("Pick at least one item");
    if (chosen.some((r) => !(Number(r.quantity) > 0) || r.buyRate === "")) return toast.error("Enter a quantity and a buying price for every ticked item");
    if (over && !form.overOrderReason.trim()) return toast.error("Give a reason for ordering more than the job needs");
    setSaving(true);
    try {
      const body = { supplierId, items: chosen.map(({ line, quantity, buyRate }) => ({ line, quantity, buyRate })), ...form };
      if (order) await constructionAdminApi.updateSupplierOrder(order._id, body);
      else await constructionAdminApi.createSupplierOrder(sourceType, sourceId, body);
      toast.success("Saved as a draft. Send it to the supplier next.");
      onSaved();
    } catch (error) {
      toast.error(errorMessage(error, "Could not save the order"));
    } finally {
      setSaving(false);
    }
    return undefined;
  };

  return (
    <div className="space-y-3 rounded-xl border border-[#FF6A00]/40 bg-orange-50/30 p-3">
      <p className="text-sm font-semibold text-gray-900">{order ? `Edit ${order.number}` : "New order"}</p>
      <SelectBox className={CN_ADMIN_SELECT_CLASS} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
        <option value="">{choices ? (choices.length ? "Choose a supplier…" : "No approved suppliers. Add one under Suppliers.") : "Loading suppliers…"}</option>
        {(choices || []).map((s) => (
          <option key={s.id} value={s.id}>
            {[s.name, s.distanceKm != null ? `${s.distanceKm} km${s.tooFar ? " (outside their delivery area)" : ""}` : s.place, s.sells ? `sells ${s.sells} of these` : s.categories.join(", ")].filter(Boolean).join(" · ")}
          </option>
        ))}
      </SelectBox>
      {rows.map((r, i) => {
        const l = board.lines[i];
        return (
          <div key={r.line} className="grid items-end gap-2 rounded-lg border border-gray-200 bg-white p-2.5 sm:grid-cols-[1fr_110px_130px]">
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <input type="checkbox" checked={r.on} onChange={(e) => setRow(i, { on: e.target.checked })} className="mt-0.5 h-4 w-4" />
              <span>
                <span className="font-medium text-gray-900">{l.name}</span>
                <span className="block text-xs text-gray-500">{r.left} {l.unit} left to order · customer pays {fullMoney(l.quantity > 0 ? round2(l.sell / l.quantity) : 0)} each{sourceType === "projects" ? " before GST" : ""}</span>
              </span>
            </label>
            <Input label="Quantity" inputMode="decimal" disabled={!r.on} value={r.quantity} onChange={(e) => setRow(i, { quantity: e.target.value })} />
            <Input label="Buying price (₹)" inputMode="decimal" disabled={!r.on} value={r.buyRate} onChange={(e) => setRow(i, { buyRate: e.target.value })} />
          </div>
        );
      })}
      {over ? <Input label="Why order more than the job needs?" value={form.overOrderReason} onChange={(e) => setForm((f) => ({ ...f, overOrderReason: e.target.value }))} /> : null}
      <div className="grid gap-2 sm:grid-cols-3">
        <Input label="Transport (₹, before GST)" inputMode="decimal" value={form.transportCharge} onChange={(e) => setForm((f) => ({ ...f, transportCharge: e.target.value }))} />
        <Input label="GST (%)" inputMode="decimal" value={form.gstPercent} onChange={(e) => setForm((f) => ({ ...f, gstPercent: e.target.value }))} />
        <Input label="Deliver by" type="date" value={form.deliveryDate} onChange={(e) => setForm((f) => ({ ...f, deliveryDate: e.target.value }))} />
      </div>
      <Input label="Note to the supplier" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
      <p className="text-sm text-gray-700">
        Order total <b className="tabular-nums">{fullMoney(total)}</b>
        {priced ? <span className={sell - cost < 0 ? "font-semibold text-red-600" : "text-emerald-700"}> · margin {fullMoney(round2(sell - cost))}{sourceType === "projects" ? " before GST" : ""}</span> : null}
      </p>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
        <Button size="sm" isLoading={saving} onClick={save}>Save draft</Button>
      </div>
    </div>
  );
}

function OrderCard({ order, reasons, onEdit, onChanged }) {
  const [mode, setMode] = useState("");
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const [pay, setPay] = useState({ amount: "", method: METHODS[0], reference: "", paidAt: "" });
  const status = ORDER_STATUS[order.status];
  const money = order.money;

  const run = async (fn, done) => {
    setBusy(true);
    try {
      await fn();
      toast.success(done);
      setMode("");
      setText("");
      await onChanged();
    } catch (error) {
      toast.error(errorMessage(error, "That did not go through"));
    } finally {
      setBusy(false);
    }
  };

  const whatsapp = async () => {
    // Opened before the request, or the browser blocks it as a pop-up.
    const tab = window.open("", "_blank");
    try {
      const { message, whatsappPhone } = await constructionAdminApi.getSupplierOrder(order._id);
      const url = `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(message)}`;
      if (tab) { tab.opener = null; tab.location.href = url; } else window.location.href = url;
    } catch (error) {
      tab?.close();
      toast.error(errorMessage(error, "Could not prepare the message"));
    }
  };
  const pdf = async () => {
    try {
      saveBlob(await constructionAdminApi.downloadSupplierOrderPdf(order._id), `${order.number}.pdf`);
    } catch (error) {
      toast.error(errorMessage(error, "Could not download the order"));
    }
  };

  const api = constructionAdminApi;
  const open = OPEN.includes(order.status);
  return (
    <div className="rounded-xl border border-gray-200 p-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-gray-900">{order.number} · {order.supplier?.name}</p>
          <p className="text-xs text-gray-500">{[order.supplier?.phone, order.deliveryDate ? `due ${shortDate(order.deliveryDate)}` : "", order.dispatchNote].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge tone={status?.tone} label={status?.label} />
          {!["draft", "rejected", "cancelled"].includes(order.status) ? <span className="text-xs font-semibold text-gray-600">{PAY_STATE[money.state]}</span> : null}
        </div>
      </div>
      <div className="mt-2 space-y-0.5">
        {order.items.map((i) => (
          <p key={i.line} className="flex justify-between gap-3 text-xs text-gray-700">
            <span>
              {i.name}: {i.quantity} {i.unit} × {fullMoney(i.buyRate)}
              {i.received != null && (i.received < i.quantity || i.damaged > 0) ? <span className="font-semibold text-amber-700"> · {i.received} arrived{i.damaged > 0 ? `, ${i.damaged} damaged` : ""}</span> : null}
            </span>
            <span className="tabular-nums">{fullMoney(i.amount)}</span>
          </p>
        ))}
        <p className="flex justify-between border-t border-gray-100 pt-1 text-xs font-semibold text-gray-900">
          <span>Total{order.transportCharge > 0 ? `, with ${fullMoney(order.transportCharge)} transport` : ""}{order.gstPercent > 0 ? `, ${order.gstPercent}% GST` : ""}</span>
          <span className="tabular-nums">{fullMoney(order.total)}</span>
        </p>
        {money.payable !== order.total && order.status === "delivered" ? <p className="text-xs text-gray-600">To pay for what arrived: {fullMoney(money.payable)}</p> : null}
        {money.paid > 0 ? <p className="text-xs text-gray-600">Paid {fullMoney(money.paid)}{money.due > 0 ? ` · ${fullMoney(money.due)} still owed` : ""}</p> : null}
        {money.toRecover > 0 ? <p className="text-xs font-semibold text-red-600">The supplier owes you {fullMoney(money.toRecover)} back</p> : null}
        {order.receipt?.overrideReason ? <p className="text-xs text-amber-700">Confirmed without the customer's code: {order.receipt.overrideReason}</p> : null}
        {order.complaint?.status === "open" ? <p className="text-xs font-semibold text-red-600">Customer complaint: {order.complaint.text}</p> : null}
        {order.overOrderReason ? <p className="text-xs text-amber-700">Ordered extra: {order.overOrderReason}</p> : null}
        {order.receipt?.reason ? <p className="text-xs text-amber-700">Delivery problem: {order.receipt.reason}{order.receipt.note ? `. ${order.receipt.note}` : ""}</p> : null}
        {order.receipt?.photos?.length ? (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {order.receipt.photos.map((url) => <a key={url} href={url} target="_blank" rel="noopener noreferrer"><img src={url} alt="Delivery" className="h-12 w-12 rounded-md border border-gray-200 object-cover" /></a>)}
          </div>
        ) : null}
      </div>

      {order.bills?.length ? (
        <p className="mt-2 text-xs text-gray-600">
          {order.bills.map((b, i) => <a key={b._id} href={b.url} target="_blank" rel="noopener noreferrer" className="mr-3 font-semibold text-[#FF6A00] hover:underline">Bill {i + 1}</a>)}
        </p>
      ) : null}
      {(order.payments || []).length ? (
        <div className="mt-2 space-y-0.5 text-xs text-gray-600">
          {order.payments.map((p) => (
            <p key={p._id} className={p.voidedAt ? "text-gray-400 line-through" : ""}>
              {shortDate(p.paidAt)} · {fullMoney(p.amount)} · {p.method}{p.reference ? ` · ${p.reference}` : ""}
              {!p.voidedAt && !p.wallet ? (
                <button type="button" className="ml-2 font-semibold text-red-600" onClick={() => {
                  const reason = window.prompt("Why is this payment entry wrong?");
                  if (reason?.trim()) run(() => api.voidSupplierPayment(order._id, p._id, reason.trim()), "Payment struck out");
                }}>
                  Strike out
                </button>
              ) : null}
            </p>
          ))}
        </div>
      ) : null}

      {mode === "receive" ? (
        <div className="mt-3">
          <ReceiveMaterialForm order={order} reasons={reasons} askOverride={order.deliveryOtp?.required === true} busy={busy} onCancel={() => setMode("")} onSubmit={(body) => run(() => api.receiveSupplierOrder(order._id, body), "Delivery recorded")} />
        </div>
      ) : mode === "bill" ? (
        <div className="mt-3 space-y-2">
          <DocumentPicker label="Supplier's bill" value="" folder="construction/supplier-bills" disabled={busy} onChange={(url) => run(() => api.addSupplierBill(order._id, url), "Bill added")} />
          <Button size="sm" variant="outline" onClick={() => setMode("")}>Back</Button>
        </div>
      ) : mode === "pay" ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <Input label={`Amount (₹) · ${fullMoney(money.due)} owed`} inputMode="decimal" value={pay.amount} onChange={(e) => setPay((p) => ({ ...p, amount: e.target.value }))} />
          <SelectBox className={`${CN_ADMIN_SELECT_CLASS} self-end`} value={pay.method} onChange={(e) => setPay((p) => ({ ...p, method: e.target.value }))}>
            {METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
          </SelectBox>
          <Input label="Reference" value={pay.reference} onChange={(e) => setPay((p) => ({ ...p, reference: e.target.value }))} />
          <Input label="Paid on (blank = today)" type="date" value={pay.paidAt} onChange={(e) => setPay((p) => ({ ...p, paidAt: e.target.value }))} />
          <div className="flex gap-2 sm:col-span-2">
            <Button size="sm" variant="outline" onClick={() => setMode("")}>Back</Button>
            <Button size="sm" isLoading={busy} onClick={() => run(() => api.addSupplierPayment(order._id, pay), "Payment recorded")}>Record payment</Button>
          </div>
        </div>
      ) : mode ? (
        <div className="mt-3 space-y-2">
          <Input
            label={mode === "dispatch" ? "Vehicle or driver (optional)" : "Reason"}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setMode("")}>Back</Button>
            <Button
              size="sm"
              isLoading={busy}
              disabled={mode !== "dispatch" && !text.trim()}
              onClick={() => run(
                () => (mode === "dispatch" ? api.dispatchSupplierOrder(order._id, text) : api.stopSupplierOrder(order._id, mode, text)),
                mode === "dispatch" ? "Marked on the way" : "Order stopped",
              )}
            >
              {{ dispatch: "Mark on the way", rejected: "Supplier declined", cancelled: "Cancel order" }[mode]}
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {order.status === "draft" || open ? (
            <>
              <Button size="sm" variant="outline" onClick={whatsapp}><MessageCircle className="mr-1.5 h-3.5 w-3.5" /> WhatsApp</Button>
              <Button size="sm" variant="outline" onClick={pdf}><FileDown className="mr-1.5 h-3.5 w-3.5" /> PDF</Button>
            </>
          ) : null}
          {order.status === "draft" ? (
            <>
              <Button size="sm" isLoading={busy} onClick={() => run(() => api.sendSupplierOrder(order._id), "Marked as sent")}>Mark as sent</Button>
              <Button size="sm" variant="outline" onClick={onEdit}>Edit</Button>
            </>
          ) : null}
          {order.status === "sent" ? <Button size="sm" isLoading={busy} onClick={() => run(() => api.confirmSupplierOrder(order._id), "Order confirmed")}>Supplier confirmed</Button> : null}
          {["sent", "confirmed"].includes(order.status) ? <Button size="sm" variant="outline" onClick={() => setMode("dispatch")}>On the way</Button> : null}
          {open ? <Button size="sm" variant="outline" onClick={() => setMode("receive")}>Delivered</Button> : null}
          {(open || order.status === "delivered") && money.due > 0 ? <Button size="sm" variant="outline" onClick={() => setMode("pay")}>Record payment</Button> : null}
          {["confirmed", "dispatched", "delivered"].includes(order.status) ? <Button size="sm" variant="outline" onClick={() => setMode("bill")}>Add bill</Button> : null}
          {order.status === "sent" ? <Button size="sm" variant="outline" onClick={() => setMode("rejected")}>Supplier declined</Button> : null}
          {order.status === "draft" || open ? <Button size="sm" variant="outline" className="border-red-200 text-red-600" onClick={() => setMode("cancelled")}>Cancel order</Button> : null}
        </div>
      )}
    </div>
  );
}

/**
 * The material the company buys for one job: what is needed, the orders placed with suppliers and
 * what the job earns. `sourceType` is "projects" or "material-requests".
 */
export default function SupplyPanel({ sourceType, sourceId }) {
  const [board, setBoard] = useState(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null); // null | "new" | an order

  const load = useCallback(async () => {
    try {
      setBoard(await constructionAdminApi.getSupplyBoard(sourceType, sourceId));
      setError("");
    } catch (err) {
      setError(errorMessage(err, "Could not load the material orders"));
    }
  }, [sourceType, sourceId]);
  useEffect(() => { setBoard(null); setEditing(null); load(); }, [load]);

  if (error) return <p className="rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-600">{error}</p>;
  if (!board) return <div className="h-24 animate-pulse rounded-xl bg-gray-100" />;
  if (!board.lines.length) return null;

  const { profit } = board;
  return (
    <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-gray-900">{sourceType === "projects" ? "Company materials" : "Buy from suppliers"}</h2>
        {board.source.open && !editing ? <Button size="sm" onClick={() => setEditing("new")}><Plus className="mr-1.5 h-3.5 w-3.5" /> New order</Button> : null}
      </div>

      {board.warnings.map((w) => (
        <p key={w} className="flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {w}</p>
      ))}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[25rem] text-sm">
          <thead className="text-left text-xs text-gray-500">
            <tr><th className="py-1 font-medium">Item</th><th className="py-1 text-right font-medium">Needed</th><th className="py-1 text-right font-medium">Ordered</th><th className="py-1 text-right font-medium">Arrived</th><th className="py-1 text-right font-medium">Left to order</th></tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {board.lines.map((l) => (
              <tr key={l.line}>
                <td className="py-1.5 text-gray-900">{l.name}{l.brand ? <span className="text-gray-500"> · {l.brand}</span> : null}</td>
                <td className="py-1.5 text-right tabular-nums">{l.quantity} {l.unit}</td>
                <td className="py-1.5 text-right tabular-nums">{l.ordered}</td>
                <td className="py-1.5 text-right tabular-nums">{l.received}</td>
                <td className={`py-1.5 text-right font-semibold tabular-nums ${l.remaining > 0 ? "text-amber-700" : "text-emerald-700"}`}>{l.remaining > 0 ? l.remaining : "✓"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing ? (
        <OrderForm
          key={editing === "new" ? "new" : editing._id}
          board={board}
          order={editing === "new" ? null : editing}
          sourceType={sourceType}
          sourceId={sourceId}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      ) : null}
      {board.orders.map((o) => (
        <OrderCard key={o._id} order={o} reasons={board.issueReasons} onEdit={() => setEditing(o)} onChanged={load} />
      ))}

      <dl className="grid grid-cols-2 gap-3 rounded-lg bg-gray-50 p-3 text-sm sm:grid-cols-4">
        <div><dt className="text-xs text-gray-500">Customer pays</dt><dd className="font-semibold tabular-nums">{fullMoney(profit.charged)}</dd></div>
        <div><dt className="text-xs text-gray-500">Bought{profit.complete ? "" : " so far"}</dt><dd className="font-semibold tabular-nums">{fullMoney(profit.bought)}</dd></div>
        {sourceType === "projects" ? <div><dt className="text-xs text-gray-500">Commission so far</dt><dd className="font-semibold tabular-nums">{fullMoney(profit.commission)}</dd></div> : null}
        <div>
          <dt className="text-xs text-gray-500">{profit.complete ? "Profit" : "Profit (not final)"}</dt>
          <dd className={`font-semibold tabular-nums ${profit.profit < 0 ? "text-red-600" : "text-emerald-700"}`}>{fullMoney(profit.profit)}</dd>
        </div>
        <p className="col-span-full text-xs text-gray-500">{sourceType === "projects" ? "All before GST." : "All amounts include GST and transport."}{profit.complete ? "" : " Some material is still to be ordered, so the profit will go down."}</p>
      </dl>
    </section>
  );
}
