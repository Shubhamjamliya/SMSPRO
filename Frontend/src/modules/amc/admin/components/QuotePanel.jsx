import { useEffect, useState } from "react";
import { X } from "lucide-react";
import Button from "@/shared/components/ui/Button";
import { fullMoney } from "@/modules/construction/shared/format";
import amcAdminApi from "../services/amcAdminApi";

const inputClass = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#FF6A00]";
const STATE = { sent: "waiting for the customer", accepted: "accepted and paid", declined: "declined by the customer" };

/**
 * After the inspection visit: the office checks what the contractor reported, then sends
 * the yearly price plus any one-time add-ons.
 */
export default function QuotePanel({ sub, work, run, busy }) {
  const quote = sub.quote;
  const reported = work.visits.flatMap((v) => v.addons || []);
  const fee = work.inspectionFee || 0;

  const [price, setPrice] = useState(String(quote?.coverPrice || work.suggestedPrice || ""));
  const [lines, setLines] = useState(() => Object.fromEntries(reported.map((a) => [String(a.addonId), a.qty])));
  const [deductFee, setDeductFee] = useState(Boolean(quote?.feeDiscount));
  const [note, setNote] = useState(quote?.note || "");
  const [catalogue, setCatalogue] = useState([]);

  useEffect(() => {
    amcAdminApi.listAddons().then((rows) => setCatalogue(rows.filter((a) => a.status === "active"))).catch(() => {});
  }, []);

  if (!sub.inspected) {
    return (
      <p className="rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-900">
        Inspection booking. Set the visit date below; you can send the price once the visit is done.
      </p>
    );
  }

  const byId = new Map(catalogue.map((a) => [a.id, a]));
  const chosen = Object.entries(lines).map(([id, qty]) => ({ id, qty, addon: byId.get(id) })).filter((l) => l.addon);
  const extras = chosen.reduce((n, l) => n + l.addon.price * l.qty, 0);
  const contractorExtra = chosen.reduce((n, l) => n + l.addon.contractorPrice * l.qty, 0);
  const total = (Number(price) || 0) + extras - (deductFee ? fee : 0);
  // The service being inspected first.
  const serviceId = work.services[0]?.subcategoryId;
  const options = catalogue.filter((a) => !lines[a.id]).sort((a, b) => (b.subcategoryId === serviceId) - (a.subcategoryId === serviceId));
  const gone = reported.filter((a) => catalogue.length && !byId.has(String(a.addonId)));
  const note_ = work.visits.map((v) => v.note).filter(Boolean).join(" · ");
  const open = quote?.status !== "accepted" && sub.status === "active";

  const setQty = (id, qty) => setLines((l) => {
    const next = { ...l };
    if (qty > 0) next[id] = Math.min(20, qty);
    else delete next[id];
    return next;
  });

  const send = () => run(
    () => amcAdminApi.sendInspectionPrice(sub.id, {
      price: Number(price),
      addons: chosen.map((l) => ({ addonId: l.id, qty: l.qty })),
      deductFee,
      note: note.trim(),
    }),
    "Price sent to the customer",
  );

  return (
    <section className="rounded-xl border border-blue-200 bg-white p-4">
      <h2 className="text-sm font-bold text-slate-900">Price after inspection</h2>
      {quote ? (
        <p className="mt-1 text-sm text-slate-700">
          Sent <b>{fullMoney(quote.price)}</b> — {STATE[quote.status]}
          {quote.status === "accepted" && quote.coverId ? (
            <a href={`/admin/amc/members/${quote.coverId}`} className="ml-2 font-semibold text-[#FF6A00] hover:underline">Open the plan</a>
          ) : null}
        </p>
      ) : (
        <p className="mt-1 text-sm text-slate-500">The visit is done. Check the price and send it.</p>
      )}
      {!quote && work.visits.some((v) => v.needsOffice) ? (
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">
          The contractor needs something that is not in the add-on list, so this price was not sent by itself.
        </p>
      ) : null}
      {note_ ? <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700"><b>Contractor&apos;s note:</b> {note_}</p> : null}

      {open ? (
        <div className="mt-3 space-y-3">
          <label className="flex items-center justify-between gap-3 text-sm font-semibold text-slate-800">
            Yearly cover
            <input type="number" min={1} value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Price ₹" className={`${inputClass} w-32 text-right`} />
          </label>

          {chosen.map((l) => (
            <div key={l.id} className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0 flex-1 text-slate-800">{l.addon.name} <span className="text-xs text-slate-500">(one-time, {fullMoney(l.addon.price)} each)</span></span>
              <input type="number" min={1} max={20} value={l.qty} onChange={(e) => setQty(l.id, Math.floor(Number(e.target.value)) || 1)} aria-label={`Quantity of ${l.addon.name}`} className={`${inputClass} w-16 text-center`} />
              <span className="w-24 text-right font-semibold tabular-nums">{fullMoney(l.addon.price * l.qty)}</span>
              <button type="button" onClick={() => setQty(l.id, 0)} aria-label={`Remove ${l.addon.name}`} className="text-slate-400 hover:text-red-600"><X className="h-4 w-4" /></button>
            </div>
          ))}
          {gone.length ? <p className="text-xs text-amber-700">No longer in the add-on list: {gone.map((a) => a.name).join(", ")}</p> : null}

          {options.length ? (
            <select value="" onChange={(e) => e.target.value && setQty(e.target.value, 1)} aria-label="Add an add-on" className={`${inputClass} w-full`}>
              <option value="">+ Add an add-on</option>
              {options.map((a) => <option key={a.id} value={a.id}>{a.name} — {fullMoney(a.price)}</option>)}
            </select>
          ) : null}

          {fee > 0 ? (
            <label className="flex items-center justify-between gap-3 text-sm text-slate-800">
              <span className="flex items-center gap-2">
                <input type="checkbox" checked={deductFee} onChange={(e) => setDeductFee(e.target.checked)} className="h-4 w-4 accent-[#FF6A00]" />
                Give back the inspection fee
              </span>
              <span className="tabular-nums">{deductFee ? `− ${fullMoney(fee)}` : ""}</span>
            </label>
          ) : null}

          <div className="flex items-center justify-between border-t-2 border-slate-900 pt-2 text-base font-bold text-slate-900">
            <span>Customer pays</span>
            <span className="tabular-nums">{fullMoney(Math.max(0, total))}</span>
          </div>
          {contractorExtra > 0 ? <p className="text-xs text-slate-500">Contractor gets {fullMoney(contractorExtra)} for the add-ons, with the first visit.</p> : null}

          <div className="flex flex-wrap gap-2">
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={600} placeholder="Message for the customer (optional)" className={`${inputClass} min-w-[16rem] flex-1`} />
            <Button size="sm" disabled={busy || !(Number(price) >= 1) || !(total >= 1)} onClick={send}>
              {quote ? "Send new price" : "Send price"}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
