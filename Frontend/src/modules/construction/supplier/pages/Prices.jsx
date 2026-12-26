import { useEffect, useState } from "react";
import { toast } from "sonner";
import SupplierShell from "../components/SupplierShell";
import supplierApi, { errorMessage } from "../supplierApi";
import { fullMoney, shortDate } from "../../shared/format";

/** What the box starts with: the price they last asked for, or the one in use. */
const startOf = (item) => String(item.waitingRate ?? item.rate ?? "");

function Row({ item, value, onChange }) {
  const changed = value.trim() !== startOf(item);
  // Our office's price stands in wherever theirs cannot be used.
  const office = item.officeRate != null && !item.inUse ? `${fullMoney(item.officeRate)} (office price) is used` : "";
  return (
    <li className="px-4 py-3">
      <label className="flex items-center justify-between gap-3">
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-gray-900">{item.name}</span>
          <span className="block text-xs text-gray-500">{[item.brand, item.unit].filter(Boolean).join(" · ")}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-sm text-gray-500">
          ₹
          <input
            type="number" inputMode="decimal" min={0} step="any" aria-label={`Your price for ${item.name}`}
            value={value} onChange={(e) => onChange(e.target.value)} placeholder="0"
            className="w-28 rounded-lg border border-gray-300 px-3 py-2 text-right text-sm font-semibold text-gray-900 outline-none focus:border-gray-500"
          />
        </span>
      </label>
      {changed ? <p className="mt-1 text-xs font-medium text-orange-700">{value.trim() ? "Not sent yet" : item.officeRate != null ? `Your price will be removed, and the office price ${fullMoney(item.officeRate)} used` : "Will be taken off your list"}</p> : null}
      {!changed && item.waitingRate != null ? (
        <p className="mt-1 text-xs font-medium text-amber-700">
          Waiting for approval.{item.inUse ? ` ${fullMoney(item.rate)} is used until then.` : office ? ` ${office} until then.` : ""}
        </p>
      ) : null}
      {!changed && item.rejected ? <p className="mt-1 text-xs text-red-600">{fullMoney(item.rejected.rate)} was not approved: {item.rejected.reason}</p> : null}
      {!changed && item.waitingRate == null && item.rate != null ? (
        <p className={`mt-1 text-xs ${item.inUse ? "text-emerald-700" : "text-red-600"}`}>
          {item.inUse ? `In use. Confirmed ${shortDate(item.confirmedAt)}` : `Too old, so it is not used. Confirm or change it.${office ? ` ${office} now.` : ""}`}
        </p>
      ) : null}
      {!changed && item.waitingRate == null && item.rate == null && office ? (
        <p className="mt-1 text-xs text-gray-600">{office}. If you need a different price, enter it above.</p>
      ) : null}
    </li>
  );
}

/** The supplier's own price list. A new price is used once the office approves it. */
export default function SupplierPrices() {
  const [data, setData] = useState(null);
  const [typed, setTyped] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => { supplierApi.getPrices().then(setData).catch((e) => setError(errorMessage(e, "Could not load your prices"))); }, []);

  const items = data?.items || [];
  const valueOf = (i) => typed[i.materialId] ?? startOf(i);
  const changes = items.filter((i) => valueOf(i).trim() !== startOf(i));
  const wrong = changes.some((i) => valueOf(i).trim() && !(Number(valueOf(i)) > 0));

  const run = async (what, fn, done) => {
    setBusy(what);
    try {
      setData(await fn());
      if (what === "save") setTyped({});
      toast.success(done);
    } catch (e) {
      toast.error(errorMessage(e, "That did not work"));
    } finally {
      setBusy("");
    }
  };
  const save = () => run("save", () => supplierApi.savePrices(changes.map((i) => ({
    materialId: i.materialId, rate: valueOf(i).trim() ? Number(valueOf(i)) : null,
  }))), "Saved. New prices are used once our office approves them.");

  const groups = [...new Set(items.map((i) => i.category))];
  return (
    <SupplierShell title="Your prices">
      {error ? <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : null}
      {!data && !error ? <div className="h-40 animate-pulse rounded-2xl bg-gray-100" /> : null}
      {data && !data.on ? <p className="rounded-xl bg-gray-100 px-4 py-3 text-sm text-gray-700">Price lists are not in use right now. We will ask you for a price when a customer needs something.</p> : null}
      {data?.on && !items.length ? <p className="rounded-xl bg-gray-100 px-4 py-3 text-sm text-gray-700">Add what you sell under Profile, then enter your prices here.</p> : null}
      {data?.on && items.length ? (
        <>
          <p className="text-sm leading-relaxed text-gray-600">
            Enter your price for one unit, <b>with GST and delivery</b> up to {data.deliveryKm} km. Our office checks each new price before it is used.
            {data.validDays > 0 ? ` Please confirm your prices every ${data.validDays} day${data.validDays === 1 ? "" : "s"}.` : ""}
          </p>
          {items.some((i) => i.rate != null) ? (
            <button type="button" disabled={Boolean(busy) || changes.length > 0} onClick={() => run("confirm", supplierApi.confirmPrices, "Thank you. Your prices are confirmed.")} className="w-full rounded-xl border border-gray-300 bg-white py-3 text-sm font-semibold text-gray-700 disabled:opacity-50">
              {busy === "confirm" ? "Saving…" : "My prices are still the same"}
            </button>
          ) : null}
          {groups.map((category) => (
            <section key={category}>
              <h2 className="mb-2 text-sm font-bold text-gray-900">{category}</h2>
              <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
                {items.filter((i) => i.category === category).map((i) => (
                  <Row key={i.materialId} item={i} value={valueOf(i)} onChange={(v) => setTyped((t) => ({ ...t, [i.materialId]: v }))} />
                ))}
              </ul>
            </section>
          ))}
          <button type="button" disabled={Boolean(busy) || !changes.length || wrong} onClick={save} className="sticky bottom-20 w-full rounded-xl bg-orange-500 py-3.5 text-sm font-bold text-white shadow-lg disabled:bg-gray-300 disabled:shadow-none">
            {busy === "save" ? "Sending…" : wrong ? "Check your prices" : changes.length ? `Send ${changes.length} change${changes.length === 1 ? "" : "s"}` : "No changes to send"}
          </button>
        </>
      ) : null}
    </SupplierShell>
  );
}
