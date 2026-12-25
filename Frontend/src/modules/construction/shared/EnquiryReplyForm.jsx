import { useState } from "react";
import { fullMoney } from "./format";

const box = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-[15px] outline-none focus:border-orange-500";

/** A supplier's price for a booking: per item, all-in. Used by the supplier, and by the office for a price given by phone. */
export default function EnquiryReplyForm({ enquiry, busy = false, submitLabel = "Send price", onSubmit, onCancel }) {
  const before = new Map((enquiry.reply?.items || []).map((i) => [i.line, i]));
  const [rows, setRows] = useState(enquiry.items.map((i) => ({
    line: i.line, available: before.get(i.line)?.available ?? true, rate: before.get(i.line)?.rate ? String(before.get(i.line).rate) : "",
  })));
  const [transportCharge, setTransport] = useState(String(enquiry.reply?.transportCharge || ""));
  const [deliveryDate, setDate] = useState(enquiry.reply?.deliveryDate ? String(enquiry.reply.deliveryDate).slice(0, 10) : "");
  const [note, setNote] = useState(enquiry.reply?.note || "");

  const setRow = (index, patch) => setRows((all) => all.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  const has = rows.some((r) => r.available);
  const ready = rows.every((r) => !r.available || Number(r.rate) > 0);
  const total = rows.reduce((s, r, i) => s + (r.available ? (Number(r.rate) || 0) * enquiry.items[i].quantity : 0), 0) + (has ? Number(transportCharge) || 0 : 0);

  return (
    <div className="space-y-3 text-sm">
      {enquiry.items.map((item, i) => (
        <div key={item.line} className="rounded-xl border border-gray-200 p-3">
          <p className="font-semibold text-gray-900">{[item.name, item.brand].filter(Boolean).join(", ")}</p>
          <p className="text-xs text-gray-500">{item.quantity} {item.unit}</p>
          <div className="mt-2 flex gap-2">
            {[[true, "I have it"], [false, "Not available"]].map(([value, label]) => (
              <button key={label} type="button" aria-pressed={rows[i].available === value} onClick={() => setRow(i, { available: value })}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${rows[i].available === value ? "border-orange-500 bg-orange-50 text-orange-700" : "border-gray-300 text-gray-600"}`}>
                {label}
              </button>
            ))}
          </div>
          {rows[i].available ? (
            <label className="mt-2 block text-xs font-medium text-gray-700">Price for one, including GST (₹)
              <input className={`${box} mt-1`} inputMode="decimal" value={rows[i].rate} onChange={(e) => setRow(i, { rate: e.target.value })} />
            </label>
          ) : null}
        </div>
      ))}
      {has ? (
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs font-medium text-gray-700">Transport, all-in (₹)
            <input className={`${box} mt-1`} inputMode="decimal" placeholder="0" value={transportCharge} onChange={(e) => setTransport(e.target.value)} />
          </label>
          <label className="text-xs font-medium text-gray-700">Can deliver by
            <input className={`${box} mt-1`} type="date" value={deliveryDate} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
      ) : null}
      <input className={box} placeholder="Note (optional)" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      {has ? <p className="flex justify-between font-bold text-gray-900"><span>Total</span><span className="tabular-nums">{fullMoney(Math.round(total * 100) / 100)}</span></p> : null}
      <div className="flex gap-2">
        {onCancel ? <button type="button" onClick={onCancel} className="rounded-xl border border-gray-300 px-4 py-3 font-semibold text-gray-700">Back</button> : null}
        <button type="button" disabled={busy || !ready} onClick={() => onSubmit({ items: rows, transportCharge, deliveryDate, note: note.trim() })}
          className="flex-1 rounded-xl bg-orange-600 py-3 font-semibold text-white disabled:opacity-50">
          {busy ? "Please wait…" : has ? submitLabel : "I can't supply this"}
        </button>
      </div>
    </div>
  );
}
