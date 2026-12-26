import { useState } from "react";
import { PhotoPicker } from "./FilePicker";
import SelectMenu from "./SelectMenu";

/**
 * Record what arrived on one supplier order. Used by the contractor on site, by the office, and by a
 * supplier handing over to a customer. Starts from "all of it arrived", which is the usual answer.
 *
 * askCode: the supplier types the customer's code (no photos). askOverride: the office confirms without it.
 */
export default function ReceiveMaterialForm({ order, reasons = [], photoRequired = false, askCode = false, askOverride = false, busy = false, onSubmit, onCancel }) {
  const [code, setCode] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  const [rows, setRows] = useState(order.items.map((i) => ({ line: i.line, received: String(i.quantity), damaged: "0" })));
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState([]);

  const setRow = (index, patch) => setRows((all) => all.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  const problem = order.items.some((item, i) => Number(rows[i].received || 0) < item.quantity || Number(rows[i].damaged || 0) > 0);
  const tooMany = order.items.some((item, i) => Number(rows[i].received || 0) + Number(rows[i].damaged || 0) > item.quantity + 0.0005);
  const blank = rows.some((r) => r.received === "" || Number(r.received) < 0);
  const missing = blank ? "Enter how much arrived for every item."
    : tooMany ? "Good and damaged together cannot be more than was ordered."
      : problem && !reason ? "Choose what went wrong."
        : photoRequired && !photos.length ? "Add at least one photo."
          : askCode && code.length !== 6 ? "Enter the customer's 6-digit code."
            : askOverride && !overrideReason.trim() ? "Say why you are confirming without the customer's code." : "";

  const box = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-orange-500";
  return (
    <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-3">
      {order.items.map((item, i) => (
        <div key={item.line}>
          <p className="text-sm font-semibold text-gray-900">{item.name}</p>
          <p className="text-xs text-gray-500">Ordered: {item.quantity} {item.unit}</p>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            <label className="text-xs text-gray-600">Arrived in good condition
              <input className={`${box} mt-1`} inputMode="decimal" value={rows[i].received} onChange={(e) => setRow(i, { received: e.target.value })} />
            </label>
            <label className="text-xs text-gray-600">Damaged or wrong
              <input className={`${box} mt-1`} inputMode="decimal" value={rows[i].damaged} onChange={(e) => setRow(i, { damaged: e.target.value })} />
            </label>
          </div>
        </div>
      ))}
      {problem ? (
        <div>
          <p className="mb-1 text-xs font-semibold text-gray-700">What went wrong?</p>
          <SelectMenu value={reason} onChange={setReason} options={[{ value: "", label: "Choose…" }, ...reasons.map((r) => ({ value: r, label: r }))]} />
        </div>
      ) : null}
      <textarea className={box} rows={2} placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      {askCode ? (
        <label className="block text-xs font-semibold text-gray-700">Customer's delivery code
          <input className={`${box} mt-1 text-center text-lg tracking-[0.4em]`} inputMode="numeric" autoComplete="off" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
          <span className="mt-1 block font-normal text-gray-500">The customer gives it after checking the material.</span>
        </label>
      ) : (
        <PhotoPicker values={photos} onChange={setPhotos} folder="construction/deliveries" max={12} label={photoRequired ? "Photos of what arrived" : "Photos (optional)"} />
      )}
      {askOverride ? (
        <input className={box} maxLength={300} placeholder="Why without the customer's code? e.g. they lost it" value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} />
      ) : null}
      {missing ? <p className="text-xs font-medium text-amber-700">{missing}</p> : null}
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} disabled={busy} className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-700">Back</button>
        <button
          type="button"
          disabled={busy || Boolean(missing)}
          onClick={() => onSubmit({
            items: rows, reason: problem ? reason : "", note: note.trim(), photos,
            ...(askCode ? { code } : {}), ...(askOverride ? { overrideReason: overrideReason.trim() } : {}),
          })}
          className="flex-1 rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy ? "Saving…" : "Confirm delivery"}
        </button>
      </div>
    </div>
  );
}
