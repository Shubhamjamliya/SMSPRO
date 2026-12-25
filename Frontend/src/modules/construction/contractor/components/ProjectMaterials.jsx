import { useCallback, useEffect, useState } from "react";
import { Phone } from "lucide-react";
import contractorApi from "../services/contractorApi";
import ReceiveMaterialForm from "../../shared/ReceiveMaterialForm";
import { ORDER_STATUS } from "../../shared/supply";
import { shortDate } from "../../shared/format";

const message = (error, fallback) => error?.response?.data?.message || fallback;

/** The material the company buys for this job: what is coming, and confirming what arrived. No prices. */
export default function ProjectMaterials({ projectId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [receiving, setReceiving] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => contractorApi.getProjectMaterials(projectId)
    .then((d) => { setData(d); setError(""); })
    .catch((e) => setError(message(e, "Could not load the materials"))), [projectId]);
  useEffect(() => { load(); }, [load]);

  const confirm = async (orderId, body) => {
    setBusy(true);
    setError("");
    try {
      setData(await contractorApi.receiveMaterial(projectId, orderId, body));
      setReceiving("");
    } catch (e) {
      setError(message(e, "Could not save the delivery"));
    } finally {
      setBusy(false);
    }
  };

  if (!data) return error ? <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : <div className="h-32 animate-pulse rounded-2xl bg-gray-100" />;

  return (
    <div className="space-y-4">
      {error ? <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : null}
      <section className="rounded-2xl border border-gray-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-gray-900">The company buys these for you</h2>
        {data.lines.map((l) => (
          <div key={l.line} className="mt-3">
            <p className="text-sm font-medium text-gray-900">{l.name}{l.specification ? <span className="text-gray-500"> ({l.specification})</span> : null}</p>
            <p className="text-xs text-gray-600">Needed {l.quantity} {l.unit} · ordered {l.ordered} · arrived {l.received}</p>
          </div>
        ))}
      </section>

      {!data.orders.length ? <p className="rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-600">Nothing has been ordered yet. You will be told when it is.</p> : null}
      {data.orders.map((o) => (
        <section key={o.id} className="space-y-2 rounded-2xl border border-gray-200 bg-white p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-gray-900">{o.number} · {o.supplier.name}</p>
              <p className="text-xs text-gray-500">{o.deliveryDate ? `Expected ${shortDate(o.deliveryDate)}` : "No date given yet"}{o.dispatchNote ? ` · ${o.dispatchNote}` : ""}</p>
            </div>
            <span className="shrink-0 rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-semibold text-gray-700">{ORDER_STATUS[o.status]?.label}</span>
          </div>
          {receiving === o.id ? (
            <ReceiveMaterialForm order={o} reasons={data.issueReasons} photoRequired={data.photoRequired} busy={busy} onCancel={() => setReceiving("")} onSubmit={(body) => confirm(o.id, body)} />
          ) : (
            <>
              {o.items.map((i) => (
                <p key={i.line} className="text-xs text-gray-700">
                  {i.name}: {i.received == null ? `${i.quantity} ${i.unit}` : `${i.received} of ${i.quantity} ${i.unit} arrived${i.damaged > 0 ? `, ${i.damaged} damaged` : ""}`}
                </p>
              ))}
              {o.receipt?.reason ? <p className="text-xs text-amber-700">{o.receipt.reason}{o.receipt.note ? `: ${o.receipt.note}` : ""}</p> : null}
              {o.canReceive ? (
                <div className="flex gap-2 pt-1">
                  {o.supplier.phone ? <a href={`tel:${o.supplier.phone}`} aria-label="Call the supplier" className="rounded-lg border border-gray-300 px-3 py-2.5 text-gray-700"><Phone className="h-4 w-4" /></a> : null}
                  <button type="button" onClick={() => setReceiving(o.id)} className="flex-1 rounded-lg bg-orange-600 py-2.5 text-sm font-semibold text-white">It has arrived</button>
                </div>
              ) : null}
            </>
          )}
        </section>
      ))}
    </div>
  );
}
