import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarDays, Plus, Trash2 } from "lucide-react";
import Button from "@/shared/components/ui/Button";
import Input from "@/shared/components/ui/Input";
import { Textarea } from "@/components/ui/textarea";
import amcAdminApi from "../services/amcAdminApi";
import { fullMoney, shortDate } from "@/modules/construction/shared/format";
import { CN_ADMIN_SELECT_CLASS } from "@/modules/construction/admin/utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

const DEFAULT_TERMS =
  "1. The price covers the maintenance work and the scheduled visits listed in this quotation.\n" +
  "2. The advance is due now; any balance opens once every scheduled maintenance visit is completed.\n" +
  "3. Visit dates are planned evenly across the plan period and can be rescheduled by the office; you will be told before each one.\n" +
  "4. Work outside the spaces and services listed here is quoted and agreed separately in writing.";

const AVG_MONTH_DAYS = 30.4375;
const DAY = 86400000;

/** Same spacing the server uses: evenly apart, with a margin at both ends. */
const planDates = (months, count) => {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (!n) return [];
  const termDays = Math.max(1, Math.round((Number(months) || 12) * AVG_MONTH_DAYS));
  const start = Date.now();
  return Array.from({ length: n }, (_, i) => new Date(start + Math.round(((i + 1) * termDays) / (n + 1)) * DAY));
};

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const blankLine = (spaceType = "") => ({
  key: `new-${Math.random().toString(36).slice(2)}`,
  spaceType,
  label: "",
  lengthFt: "",
  widthFt: "",
  quantity: 1,
  unitPrice: "",
  manual: false,
  note: "",
});

const fromServerLine = (l) => ({
  key: l._id,
  _id: l._id,
  spaceType: l.spaceType,
  label: l.label || "",
  lengthFt: l.lengthFt ?? "",
  widthFt: l.widthFt ?? "",
  areaSqft: l.areaSqft,
  quantity: l.quantity || 1,
  unitPrice: l.unitPrice ?? "",
  manual: Boolean(l.priceOverridden),
  note: l.note || "",
  frozen: l.basePrice != null
    ? { pricing: l.pricing, baseAreaSqft: l.baseAreaSqft ?? null, basePrice: l.basePrice, extraRatePerSqft: l.extraRatePerSqft || 0 }
    : null,
});

/**
 * The office's review of a contractor's room-wise quotation: change, delete or add lines, set the
 * discount and the advance, then approve — which sends the contract to the customer. Prices come
 * from the rate card (server side); the figures here are a live preview of the same rule.
 */
export default function AmcQuoteEditor({ requestId, onChanged }) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [lines, setLines] = useState([]);
  const [discount, setDiscount] = useState(0);
  const [advancePercent, setAdvancePercent] = useState(50);
  const [durationMonths, setDurationMonths] = useState(12);
  const [totalVisits, setTotalVisits] = useState(0);
  const [terms, setTerms] = useState(DEFAULT_TERMS);
  const [validDays, setValidDays] = useState(7);
  const [busy, setBusy] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  const hydrate = (res) => {
    setData(res);
    const q = res?.quote;
    if (!q) return;
    setLines((q.lines || []).map(fromServerLine));
    setDiscount(q.discount || 0);
    setAdvancePercent(q.advancePercent ?? 50);
    setDurationMonths(q.durationMonths || 12);
    setTotalVisits(q.totalVisits ?? 0);
    // What the office set in Settings: how long the quotation stays open, and the terms text.
    if (res.defaults?.validDays) setValidDays(res.defaults.validDays);
    if (res.defaults?.terms) setTerms(res.defaults.terms);
  };

  useEffect(() => {
    let alive = true;
    setLoading(true);
    amcAdminApi
      .getQuote(requestId)
      .then((res) => alive && hydrate(res))
      .catch((error) => toast.error(errorMessage(error, "Could not load the quotation")))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [requestId]);

  const spaceTypes = data?.spaceTypes || [];
  const rateFor = (line) => {
    const hit = spaceTypes.find((r) => r.spaceType.toLowerCase() === String(line.spaceType).trim().toLowerCase());
    return hit || line.frozen || null;
  };

  const areaOf = (line) => {
    const l = Number(line.lengthFt);
    const w = Number(line.widthFt);
    return l > 0 && w > 0 ? round2(l * w) : Number(line.areaSqft) || 0;
  };

  // A rate with no base size is a flat price per item (plumbing ...): no measuring, just a count.
  const modeOf = (rate) => rate?.pricing || (rate && rate.baseAreaSqft == null ? "unit" : "area");
  const perItem = (line) => modeOf(rateFor(line)) === "unit" && Boolean(rateFor(line));

  const priceOf = (line) => {
    if (line.manual && Number(line.unitPrice) > 0) return round2(line.unitPrice);
    const rate = rateFor(line);
    if (!rate) return 0;
    const mode = modeOf(rate);
    if (mode === "unit") return round2(rate.basePrice);
    if (mode === "sqft") return round2(rate.basePrice * areaOf(line));
    const extra = Math.max(0, areaOf(line) - rate.baseAreaSqft) * (rate.extraRatePerSqft || 0);
    return round2(rate.basePrice + extra);
  };

  const totals = useMemo(() => {
    const subtotal = round2(lines.reduce((sum, l) => sum + priceOf(l) * (Number(l.quantity) || 1), 0));
    const disc = Math.min(subtotal, Math.max(0, round2(discount)));
    const total = round2(subtotal - disc);
    const pct = Math.min(100, Math.max(0, Number(advancePercent) || 0));
    return { subtotal, disc, total, pct, advance: round2((total * pct) / 100) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, discount, advancePercent, data]);

  const setLine = (key, patch) => setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const payload = () => ({
    lines: lines.map((l) => ({
      ...(l._id ? { _id: l._id } : {}),
      spaceType: l.spaceType,
      label: l.label,
      lengthFt: perItem(l) || l.lengthFt === "" ? null : Number(l.lengthFt),
      widthFt: perItem(l) || l.widthFt === "" ? null : Number(l.widthFt),
      areaSqft: perItem(l) || l.lengthFt === "" || l.widthFt === "" ? l.areaSqft : undefined,
      quantity: Number(l.quantity) || 1,
      ...(l.manual && Number(l.unitPrice) > 0 ? { unitPrice: Number(l.unitPrice) } : {}),
      note: l.note,
    })),
    discount: Number(discount) || 0,
    advancePercent: Number(advancePercent) || 0,
    durationMonths: Number(durationMonths) || 12,
    totalVisits: Number(totalVisits) || 0,
  });

  const save = async () => {
    setBusy("save");
    try {
      hydrate(await amcAdminApi.updateQuote(requestId, payload()));
      toast.success("Quotation saved");
      onChanged?.();
    } catch (error) {
      toast.error(errorMessage(error, "Could not save the quotation"));
    } finally {
      setBusy("");
    }
  };

  const approve = async () => {
    if (!lines.length) return toast.error("Add at least one line");
    if (terms.trim().length < 10) return toast.error("Add the terms of the contract");
    setBusy("approve");
    try {
      hydrate(await amcAdminApi.approveQuote(requestId, { ...payload(), terms: terms.trim(), validDays: Number(validDays) || 7 }));
      toast.success("Approved — the quotation has been sent to the customer");
      onChanged?.();
    } catch (error) {
      toast.error(errorMessage(error, "Could not approve the quotation"));
    } finally {
      setBusy("");
    }
  };

  const cancel = async () => {
    if (cancelReason.trim().length < 3) return toast.error("Say why you are cancelling — the customer will see this");
    setBusy("cancel");
    try {
      hydrate(await amcAdminApi.cancelQuote(requestId, { reason: cancelReason.trim() }));
      toast.success("Quotation cancelled");
      setCancelling(false);
      setCancelReason("");
      onChanged?.();
    } catch (error) {
      toast.error(errorMessage(error, "Could not cancel the quotation"));
    } finally {
      setBusy("");
    }
  };

  if (loading) return <p className="text-sm text-gray-500">Loading the quotation…</p>;
  if (!data?.quote) {
    return (
      <p className="rounded-xl border border-dashed border-gray-300 bg-gray-50 px-3 py-4 text-sm text-gray-500">
        The contractor has not sent the room-wise quotation yet.
      </p>
    );
  }

  const q = data.quote;
  const locked = q.contractStatus === "accepted";
  const cancelled = q.status === "cancelled";
  const canCancel = !cancelled && !q.hasProject;
  const visitDates = planDates(durationMonths, totalVisits);
  const unknownType = (l) => l.spaceType && !rateFor(l) && !(l.manual && Number(l.unitPrice) > 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-gray-900">
          {q.serviceTypeName} · <span className="capitalize">{q.tier}</span>
        </p>
        <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold text-gray-700">
          {cancelled
            ? "Cancelled"
            : q.status === "approved"
              ? q.contractStatus === "accepted"
                ? "Accepted by customer"
                : "Sent to customer"
              : "Waiting for your approval"}
        </span>
      </div>

      {q.contractorNote ? (
        <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">
          <span className="font-semibold">Contractor's note:</span> {q.contractorNote}
        </p>
      ) : null}
      {cancelled ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">
          <span className="font-semibold">Cancelled by the office.</span>
          {q.cancelReason ? ` Reason: ${q.cancelReason}.` : ""} The customer can no longer accept it. You can change it
          below and approve it again to send a fresh quotation.
        </p>
      ) : null}
      {locked ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          The customer has accepted this quotation, so it cannot be changed. You can still cancel it until the
          contractor confirms.
        </p>
      ) : null}
      {q.contractStatus === "sent" ? (
        <p className="rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800">
          This quotation is with the customer. If you save changes it is pulled back until you approve it again, so the
          customer cannot accept the old price.
        </p>
      ) : null}

      {/* Lines */}
      <div className="space-y-2">
        {lines.map((l, i) => (
          <div key={l.key} className="rounded-xl border border-gray-200 p-2.5">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1.2fr_1fr_5rem_5rem_4.5rem]">
              <label className="col-span-2 block text-xs sm:col-span-1">
                <span className="mb-1 block font-medium text-gray-500">Space</span>
                <select
                  className={CN_ADMIN_SELECT_CLASS}
                  value={l.spaceType}
                  disabled={locked}
                  onChange={(e) => setLine(l.key, { spaceType: e.target.value })}
                >
                  <option value="">Select</option>
                  {spaceTypes.map((r) => <option key={r.spaceType} value={r.spaceType}>{r.spaceType}</option>)}
                  {l.spaceType && !spaceTypes.some((r) => r.spaceType === l.spaceType) ? (
                    <option value={l.spaceType}>{l.spaceType} (not on rate card)</option>
                  ) : null}
                </select>
              </label>
              <Input label="Name" placeholder="Master bedroom" value={l.label} disabled={locked} onChange={(e) => setLine(l.key, { label: e.target.value })} />
              {perItem(l) ? (
                <>
                  <span className="hidden sm:block" />
                  <span className="hidden sm:block" />
                </>
              ) : (
                <>
                  <Input label="Length ft" type="number" min={0} value={l.lengthFt} disabled={locked} onChange={(e) => setLine(l.key, { lengthFt: e.target.value })} />
                  <Input label="Width ft" type="number" min={0} value={l.widthFt} disabled={locked} onChange={(e) => setLine(l.key, { widthFt: e.target.value })} />
                </>
              )}
              <Input label="Qty" type="number" min={1} value={l.quantity} disabled={locked} onChange={(e) => setLine(l.key, { quantity: e.target.value })} />
            </div>
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <div className="w-32">
                <Input
                  label="Price each (₹)"
                  type="number"
                  min={0}
                  value={l.manual ? l.unitPrice : priceOf(l)}
                  disabled={locked}
                  onChange={(e) => setLine(l.key, { unitPrice: e.target.value, manual: e.target.value !== "" })}
                />
              </div>
              {l.manual ? (
                <button
                  type="button"
                  disabled={locked}
                  className="mb-2.5 text-xs font-semibold text-[#FF6A00] hover:underline"
                  onClick={() => setLine(l.key, { manual: false, unitPrice: "" })}
                >
                  Use rate card price
                </button>
              ) : null}
              <p className="mb-2.5 text-xs text-gray-500">
                {perItem(l) ? "per item" : `${areaOf(l)} sq.ft`}{Number(l.quantity) > 1 ? ` × ${l.quantity}` : ""}
                {l.manual ? " · price changed by you" : ""}
              </p>
              <p className="mb-2.5 ml-auto text-sm font-semibold tabular-nums text-gray-900">
                {fullMoney(priceOf(l) * (Number(l.quantity) || 1))}
              </p>
              <button
                type="button"
                title={`Remove line ${i + 1}`}
                disabled={locked}
                className="mb-2 text-red-500 hover:text-red-700"
                onClick={() => setLines((prev) => prev.filter((x) => x.key !== l.key))}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            {unknownType(l) ? (
              <p className="mt-1 text-xs text-red-600">This space is not on the rate card — type a price, or pick another space.</p>
            ) : null}
          </div>
        ))}
        {!locked ? (
          <Button variant="outline" size="sm" onClick={() => setLines((prev) => [...prev, blankLine(spaceTypes[0]?.spaceType || "")])}>
            <Plus className="mr-1.5 h-3.5 w-3.5" /> Add line
          </Button>
        ) : null}
      </div>

      {/* Money */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Input label="Discount (₹)" type="number" min={0} value={discount} disabled={locked} onChange={(e) => setDiscount(e.target.value)} />
        <Input
          label="Advance (%)"
          type="number"
          min={0}
          max={100}
          helperText="100 = the customer pays everything up front"
          value={advancePercent}
          disabled={locked}
          onChange={(e) => setAdvancePercent(e.target.value)}
        />
        <Input label="Valid for (days)" type="number" min={1} max={90} value={validDays} disabled={locked} onChange={(e) => setValidDays(e.target.value)} />
      </div>
      <div className="overflow-hidden rounded-xl border border-gray-200 text-sm">
        <div className="flex justify-between px-3 py-2"><span className="text-gray-500">Subtotal</span><span className="tabular-nums">{fullMoney(totals.subtotal)}</span></div>
        {totals.disc > 0 ? (
          <div className="flex justify-between border-t border-gray-100 px-3 py-2"><span className="text-gray-500">Discount</span><span className="tabular-nums">− {fullMoney(totals.disc)}</span></div>
        ) : null}
        <div className="flex justify-between border-t border-gray-100 bg-gray-50 px-3 py-2 font-semibold"><span>Total</span><span className="tabular-nums">{fullMoney(totals.total)}</span></div>
        <div className="flex justify-between border-t border-gray-100 px-3 py-2"><span className="text-gray-500">Advance ({totals.pct}%)</span><span className="tabular-nums">{fullMoney(totals.advance)}</span></div>
        <div className="flex justify-between border-t border-gray-100 px-3 py-2"><span className="text-gray-500">After all visits are done</span><span className="tabular-nums">{fullMoney(round2(totals.total - totals.advance))}</span></div>
      </div>

      {/* Visits */}
      <div className="rounded-xl border border-gray-200 p-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Plan period (months)" type="number" min={1} max={60} value={durationMonths} disabled={locked} onChange={(e) => setDurationMonths(e.target.value)} />
          <Input label="Maintenance visits" type="number" min={0} max={60} value={totalVisits} disabled={locked} onChange={(e) => setTotalVisits(e.target.value)} />
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">
          <CalendarDays className="h-3.5 w-3.5" /> Visit schedule (tentative — fixed when the contract starts)
        </p>
        {visitDates.length === 0 ? (
          <p className="mt-1 text-xs text-gray-500">No scheduled visits.</p>
        ) : (
          <ol className="mt-1.5 flex flex-wrap gap-2">
            {visitDates.map((d, i) => (
              <li key={i} className="rounded-lg bg-gray-50 px-2.5 py-1 text-xs text-gray-700">
                Visit {i + 1}: <strong>{shortDate(d)}</strong>
              </li>
            ))}
          </ol>
        )}
      </div>

      {!locked ? (
        <>
          <label className="block text-sm">
            <span className="mb-1.5 block text-sm font-medium text-gray-700">Contract terms</span>
            <Textarea rows={5} value={terms} onChange={(e) => setTerms(e.target.value)} />
          </label>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" isLoading={busy === "save"} disabled={Boolean(busy)} onClick={save}>
              Save changes
            </Button>
            <Button isLoading={busy === "approve"} disabled={Boolean(busy)} onClick={approve}>
              {q.status === "approved" ? "Approve and send again" : "Approve and send to customer"}
            </Button>
          </div>
        </>
      ) : null}

      {canCancel ? (
        <div className="rounded-xl border border-red-200 bg-red-50/40 p-3">
          {!cancelling ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-gray-600">
                Not going ahead with this quotation? Cancel it and the customer is told. The visiting fee is not refunded
                automatically — use Refund on the request if you want to return it.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="border-red-300 text-red-700 hover:bg-red-50"
                onClick={() => setCancelling(true)}
                disabled={Boolean(busy)}
              >
                Cancel quotation
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-sm font-semibold text-red-800">Cancel this quotation?</p>
              <Textarea
                rows={2}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Why? The customer and the contractor will see this."
              />
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => { setCancelling(false); setCancelReason(""); }} disabled={busy === "cancel"}>
                  Keep it
                </Button>
                <Button variant="danger" size="sm" isLoading={busy === "cancel"} onClick={cancel}>
                  Yes, cancel quotation
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
