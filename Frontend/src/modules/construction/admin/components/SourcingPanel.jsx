import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import Button from "@/shared/components/ui/Button";
import constructionAdminApi from "../services/adminApi";
import EnquiryReplyForm from "../../shared/EnquiryReplyForm";
import { dateTime, fullMoney, shortDate } from "../../shared/format";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const STATE = {
  off: "No supplier has been asked for a price yet.",
  asking: "Waiting for suppliers to answer.",
  ready: "Prices are in. Choose a supplier for each item.",
  none: "No nearby supplier has given a price. You can still quote and arrange it yourself.",
};
const ENQUIRY = { asked: "Waiting", answered: "Answered", declined: "Not available", expired: "No answer", won: "Chosen", closed: "Closed" };

/** What the picked suppliers cost: their goods, and each one's transport once. */
export const planCost = (lines, picks) => {
  const transport = new Map();
  let goods = 0;
  lines.forEach((l) => {
    const offer = l.offers.find((o) => o.supplierId === picks[l.line]);
    if (!offer) return;
    goods += offer.rate * l.quantity;
    transport.set(offer.supplierId, offer.transportCharge || 0);
  });
  return { goods: round2(goods), transport: round2([...transport.values()].reduce((s, t) => s + t, 0)) };
};

/**
 * Suppliers' prices for one booking. Picking a supplier per item reports the plan and what it costs
 * to the quotation form beside it, so the office sees its margin before sending.
 */
export default function SourcingPanel({ requestId, onPlan }) {
  const [data, setData] = useState(null);
  const [hidden, setHidden] = useState(false);
  const [picks, setPicks] = useState({});
  const [busy, setBusy] = useState(false);
  const [typing, setTyping] = useState("");

  /** `before` is what was on screen, so a refresh keeps the office's own choices. */
  const show = useCallback((next, before = null) => {
    setData(next);
    setPicks((picked) => Object.fromEntries(next.lines.map((l) => {
      // "I will arrange this" only counts as a choice if there was a price to turn down.
      const hadPrices = before?.lines.find((x) => x.line === l.line)?.offers.length > 0;
      if (hadPrices && picked[l.line] === "") return [l.line, ""];
      const kept = (hadPrices && picked[l.line]) || l.chosen;
      // Otherwise the best price of each item.
      return [l.line, l.offers.some((o) => o.supplierId === kept) ? kept : l.offers[0]?.supplierId || ""];
    })));
  }, []);

  useEffect(() => {
    setData(null);
    setPicks({});
    setHidden(false);
    // Prices need the payments permission; without it the quotation form works as it always did.
    constructionAdminApi.getSourcing(requestId).then((d) => show(d)).catch(() => setHidden(true));
  }, [requestId, show]);

  useEffect(() => {
    if (!data) return onPlan(null);
    const plan = data.lines.filter((l) => picks[l.line]).map((l) => ({ line: l.line, supplierId: picks[l.line] }));
    return onPlan({ plan, ...planCost(data.lines, picks), complete: plan.length === data.lines.length });
  }, [data, picks, onPlan]);

  const run = async (fn, done) => {
    setBusy(true);
    try {
      show(await fn(), data);
      toast.success(done);
      setTyping("");
    } catch (error) {
      toast.error(errorMessage(error, "That did not work"));
    } finally {
      setBusy(false);
    }
  };

  if (hidden) return null;
  if (!data) return <div className="h-24 animate-pulse rounded-xl bg-gray-100" />;

  return (
    <div className="space-y-3 rounded-xl border border-gray-200 p-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Supplier prices</p>
          <p className="mt-0.5 text-xs text-gray-600">
            {data.state === "asking" && data.lines.some((l) => l.offers.length) ? "Some prices are here already. Others may still answer." : STATE[data.state]}
          </p>
        </div>
        {data.canAsk ? (
          <Button size="sm" variant="outline" isLoading={busy && !typing} onClick={() => run(() => constructionAdminApi.askSuppliers(requestId), "Suppliers asked")}>
            {data.enquiries.length ? "Ask more" : "Ask nearby suppliers"}
          </Button>
        ) : null}
      </div>

      {data.lines.some((l) => l.offers.length) ? data.lines.map((l) => (
        <fieldset key={l.line} className="rounded-lg border border-gray-200 p-2.5">
          <legend className="px-1 text-xs font-semibold text-gray-900">{l.name} · {l.quantity} {l.unit}</legend>
          <p className="text-xs text-gray-500">Customer pays {fullMoney(l.customerPays)}</p>
          {l.offers.map((o) => (
            <label key={o.supplierId} className="mt-1.5 flex cursor-pointer items-start gap-2">
              <input type="radio" name={`line-${l.line}`} className="mt-1" checked={picks[l.line] === o.supplierId} onChange={() => setPicks((p) => ({ ...p, [l.line]: o.supplierId }))} />
              <span className="min-w-0 flex-1">
                <span className="flex justify-between gap-2 font-medium text-gray-900">
                  <span>{o.supplierName}</span>
                  <span className={`tabular-nums ${o.rate * l.quantity > l.customerPays ? "text-red-600" : ""}`}>{fullMoney(round2(o.rate * l.quantity))}</span>
                </span>
                <span className="block text-xs text-gray-500">
                  {[`${fullMoney(o.rate)} each`, o.officePrice ? "delivery included" : o.fromList ? "approved price list, delivery included" : `transport ${fullMoney(o.transportCharge)}`, o.deliveryDate ? `by ${shortDate(o.deliveryDate)}` : "", o.distanceKm != null ? `${o.distanceKm} km` : "", o.note].filter(Boolean).join(" · ")}
                </span>
                {o.officePrice ? <span className="block text-xs font-medium text-amber-700">Your buying price. The supplier has not confirmed it.</span> : null}
              </span>
            </label>
          ))}
          <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-gray-600">
            <input type="radio" name={`line-${l.line}`} checked={!picks[l.line]} onChange={() => setPicks((p) => ({ ...p, [l.line]: "" }))} />
            I will arrange this myself
          </label>
        </fieldset>
      )) : null}
      {data.lines.some((l) => l.offers.length) ? <p className="text-xs text-gray-500">Supplier prices include GST.</p> : null}

      {data.enquiries.map((e) => (
        <div key={e.id} className="border-t border-gray-100 pt-2 text-xs text-gray-600">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span><b className="text-gray-900">{e.supplier.name}</b> · {e.supplier.phone} · {ENQUIRY[e.status]}{e.status === "asked" ? ` until ${dateTime(e.expiresAt)}` : ""}{e.declineReason ? `: ${e.declineReason}` : ""}</span>
            {data.canAsk && ["asked", "answered", "expired", "declined"].includes(e.status) && typing !== e.id ? (
              <button type="button" className="font-semibold text-[#FF6A00] hover:underline" onClick={() => setTyping(e.id)}>{e.reply ? "Change price" : "Enter their price"}</button>
            ) : null}
          </div>
          {typing === e.id ? (
            <div className="mt-2">
              <EnquiryReplyForm enquiry={e} busy={busy} submitLabel="Save price" onCancel={() => setTyping("")} onSubmit={(body) => run(() => constructionAdminApi.replyForSupplier(e.id, body), "Price saved")} />
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
