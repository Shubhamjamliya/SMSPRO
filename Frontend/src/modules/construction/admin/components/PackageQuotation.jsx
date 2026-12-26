import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { StatusBadge } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import Input from "@/shared/components/ui/Input";
import { Textarea } from "@/components/ui/textarea";
import constructionAdminApi from "../services/adminApi";
import { dateTime, fullMoney } from "../../shared/format";
import { CN_ADMIN_SELECT_CLASS } from "../utils/adminTheme";
import { saveBlob } from "../../shared/downloadFile";
import QuoteChanges from "../../shared/QuoteChanges";
import QuoteScope from "../../shared/QuoteScope";
import { MATERIAL_CHOICE_LABEL, SUPPLIER_LABEL } from "../../shared/supply";
import { bandFor, canSplit, splitIntoHalves } from "../utils/rateCard";

import SelectBox from "./SelectBox";
export const COST_TYPE_SECTIONS = [
  ["material", "Materials required"],
  ["composite", "Work items (materials and labour included)"],
  ["labour", "Labour"],
  ["other", "Equipment, transport and other"],
];

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

export const VISIT_STAGE_TEXT = {
  assigned: "Visit not started",
  on_the_way: "On the way",
  arrived: "At the site",
  report_submitted: "Report received",
};

const DEFAULT_TERMS =
  "1. The price above is for the scope of work described and is fixed unless the scope changes in writing.\n" +
  "2. The advance is due before work starts; the balance is paid in stages as work is completed.\n" +
  "3. Any change to the scope is agreed in writing before it is carried out.\n" +
  "4. The contractor is responsible for materials and labour unless stated otherwise.";

/** What the lump-sum form starts with: the contractor's own scope and duration, and the package estimate as a price to adjust. */
const contractDefaults = (row, terms) => ({
  price: String(row.contract?.price || Math.round(row.estimatedCost || 0) || ""),
  advanceAmount: row.contract?.advanceAmount ? String(row.contract.advanceAmount) : "",
  durationDays: String(row.contract?.durationDays || row.visit?.report?.estimatedDurationDays || ""),
  scope: row.contract?.scope || row.visit?.report?.recommendedScope || "",
  terms: row.contract?.terms || terms || DEFAULT_TERMS,
  inclusions: (row.contract?.inclusions || []).join("\n"),
  exclusions: (row.contract?.exclusions || []).join("\n"),
  validDays: "",
});

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/**
 * The totals of an itemised quotation. The server recomputes every figure from quantity and
 * rate when it is sent, so this is only the live preview, but it follows the same order:
 * discount on the item total, contingency on what is left, GST on both. What the customer buys
 * is never priced; what the company supplies is divided from the contractor's part.
 */
export const calcQuotation = ({ lines, discountPercent, contingencyPercent, gstPercent, stages, discountBearer }) => {
  const priced = lines.filter((l) => l.suppliedBy !== "customer").map((l) => ({ ...l, amount: round2((Number(l.quantity) || 0) * (Number(l.rate) || 0)) }));
  const subtotal = round2(priced.reduce((sum, l) => sum + l.amount, 0));
  const discount = round2((subtotal * (Number(discountPercent) || 0)) / 100);
  const net = round2(subtotal - discount);
  const contingency = round2((net * (Number(contingencyPercent) || 0)) / 100);
  const gst = round2(((net + contingency) * (Number(gstPercent) || 0)) / 100);
  const total = round2(net + contingency + gst);

  const contractorLines = round2(priced.reduce((sum, l) => sum + (l.suppliedBy === "company" ? 0 : l.amount), 0));
  const mixed = contractorLines < subtotal;
  const contractorValue = !mixed
    ? total
    : discountBearer === "company" && discount > 0
      ? round2(contractorLines * (1 + (Number(contingencyPercent) || 0) / 100) * (1 + (Number(gstPercent) || 0) / 100))
      : round2((total * contractorLines) / subtotal);

  let allocated = 0;
  const planned = stages.map((st, i) => {
    const last = i === stages.length - 1;
    const amount = last ? round2(total - allocated) : round2((total * (Number(st.percentage) || 0)) / 100);
    allocated = round2(allocated + amount);
    return { ...st, amount };
  });
  const pct = round2(stages.reduce((sum, st) => sum + (Number(st.percentage) || 0), 0));
  return { lines: priced, subtotal, discount, contingency, gst, total, stages: planned, pct, mixed, contractorValue, companyMaterial: round2(total - contractorValue) };
};

const yesNo = (v) => (v === true ? "Yes" : v === false ? "No" : "—");

/** Where the site visit is, and what the contractor reported. */
export function SiteVisitSection({ request }) {
  const selected = request;
  return (
    <>
              {/* Site visit: where it is, and what the contractor reported */}
              {selected.assignedContractorId ? (
                <div className="overflow-hidden rounded-xl border border-gray-200 text-sm">
                  <div className="flex items-center justify-between px-3 py-2.5">
                    <span className="font-semibold text-gray-700">Site visit</span>
                    <span className="text-xs font-semibold text-[#FF6A00]">
                      {VISIT_STAGE_TEXT[selected.visit?.stage || "assigned"]}
                    </span>
                  </div>
                  {selected.visit?.startedAt ? (
                    <div className="flex justify-between border-t border-gray-100 px-3 py-2">
                      <span className="text-gray-500">Journey started</span>
                      <span className="text-gray-900">{dateTime(selected.visit.startedAt)}</span>
                    </div>
                  ) : null}
                  {selected.visit?.arrivedAt ? (
                    <div className="flex justify-between border-t border-gray-100 px-3 py-2">
                      <span className="text-gray-500">Arrival confirmed (OTP)</span>
                      <span className="text-gray-900">{dateTime(selected.visit.arrivedAt)}</span>
                    </div>
                  ) : null}

                  {selected.visit?.report && selected.visit.stage !== "assigned" ? (
                    <div className="space-y-2 border-t border-gray-100 px-3 py-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Site visit report {selected.visit.report.status === "submitted" ? "" : "(draft — not sent yet)"}
                      </p>
                      <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                        <div><dt className="text-gray-500">Plot area</dt><dd className="text-gray-900">{selected.visit.report.plotAreaSqft ?? "—"} sq.ft</dd></div>
                        <div><dt className="text-gray-500">Built-up area</dt><dd className="text-gray-900">{selected.visit.report.builtUpAreaSqft ?? "—"} sq.ft</dd></div>
                        <div><dt className="text-gray-500">Floors planned</dt><dd className="text-gray-900">{selected.visit.report.floorsPlanned ?? "—"}</dd></div>
                        <div><dt className="text-gray-500">Access</dt><dd className="capitalize text-gray-900">{selected.visit.report.access || "—"}</dd></div>
                        <div><dt className="text-gray-500">Water</dt><dd className="text-gray-900">{yesNo(selected.visit.report.waterAvailable)}</dd></div>
                        <div><dt className="text-gray-500">Electricity</dt><dd className="text-gray-900">{yesNo(selected.visit.report.electricityAvailable)}</dd></div>
                        <div><dt className="text-gray-500">Contractor's duration estimate</dt><dd className="text-gray-900">{selected.visit.report.estimatedDurationDays ?? "—"} days</dd></div>
                      </dl>
                      {[
                        ["Measurements", selected.visit.report.measurements],
                        ["Site condition", selected.visit.report.siteCondition],
                        ["Recommended scope", selected.visit.report.recommendedScope],
                        ["Observations", selected.visit.report.observations],
                        ["Note for the office", selected.visit.report.notesForOffice],
                      ].map(([label, value]) =>
                        value ? (
                          <div key={label}>
                            <p className="text-xs text-gray-500">{label}</p>
                            <p className="whitespace-pre-wrap text-gray-900">{value}</p>
                          </div>
                        ) : null
                      )}
                      {selected.visit.report.materials?.length ? (
                        <div>
                          <p className="mb-1 text-xs text-gray-500">Materials listed by the contractor (no prices)</p>
                          <ul className="list-disc pl-4 text-gray-900">
                            {selected.visit.report.materials.map((m, i) => (
                              <li key={i}>{m.description} — {m.quantity} {m.unit}{m.floor ? ` · ${m.floor}` : ""}{m.notes ? ` (${m.notes})` : ""}{m.suggestedSupplier ? ` · suggests: ${SUPPLIER_LABEL[m.suggestedSupplier].toLowerCase()} supplies` : ""}</li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                      {selected.visit.report.photos?.length ? (
                        <div>
                          <p className="mb-1 text-xs text-gray-500">Photos ({selected.visit.report.photos.length})</p>
                          <div className="grid grid-cols-4 gap-2">
                            {selected.visit.report.photos.map((url) => (
                              <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                                <img src={url} alt="Site" className="h-16 w-full rounded-lg border border-gray-200 object-cover" />
                              </a>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}

    </>
  );
}

const CONTRACT_STATE = {
  pending_contractor: { label: "Waiting for contractor", tone: "warning" },
  sent: { label: "Awaiting customer", tone: "warning" },
  accepted: { label: "Accepted", tone: "success" },
  rejected: { label: "Declined", tone: "danger" },
};

const hasQuotation = (request) => Boolean(request.contract?.status && request.contract.status !== "none");

function DetailRow({ label, children, strong }) {
  return (
    <div className="flex items-start justify-between gap-4 border-t border-gray-100 px-3 py-2.5 first:border-t-0">
      <span className="text-gray-500">{label}</span>
      <span className={`text-right ${strong ? "font-bold tabular-nums text-gray-900" : "text-gray-900"}`}>{children}</span>
    </div>
  );
}

/** The itemised lines, the arithmetic and the payment plan of a quotation that was sent. */
function Breakdown({ c }) {
  const sections = COST_TYPE_SECTIONS
    .map(([type, title]) => ({ title, lines: (c.lineItems || []).filter((l) => (l.costType || "composite") === type) }))
    .filter((x) => x.lines.length);
  return (
    <>
      <div className="border-t border-gray-100 px-3 py-2.5">
        <div className="space-y-3">
          {sections.map((g) => (
            <div key={g.title}>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{g.title}</p>
              {g.lines.map((line, i) => (
                <div key={i} className="mt-1 flex items-start justify-between gap-3 text-xs">
                  <span className="min-w-0 text-gray-900">
                    {line.description}
                    {line.specification ? <span className="ml-1 text-gray-500">({line.specification})</span> : null}
                    <span className="block text-gray-500">
                      {line.quantity} {line.unit} × {fullMoney(line.rate)}
                      {line.outOfBand ? <span className="ml-1.5 font-semibold text-amber-600">· outside rate range</span> : null}
                      {line.suppliedBy === "company" ? <span className="ml-1.5 font-semibold text-sky-700">· company supplies</span> : null}
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums text-gray-900">{fullMoney(line.amount)}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      {c.customerMaterials?.length ? (
        <div className="border-t border-gray-100 px-3 py-2.5 text-xs">
          <p className="font-semibold uppercase tracking-wide text-gray-500">Customer buys (not in the price)</p>
          {c.customerMaterials.map((m, i) => (
            <p key={i} className="mt-1 text-gray-900">{m.description} — {m.quantity} {m.unit}</p>
          ))}
        </div>
      ) : null}
      <DetailRow label="Item total">{fullMoney(c.subtotal)}</DetailRow>
      {c.discountAmount > 0 ? <DetailRow label={`Discount (${c.discountPercent}%)`}>− {fullMoney(c.discountAmount)}</DetailRow> : null}
      {c.contingencyAmount > 0 ? <DetailRow label={`Contingency (${c.contingencyPercent}%)`}>{fullMoney(c.contingencyAmount)}</DetailRow> : null}
      {c.gstPercent > 0 ? <DetailRow label={`GST (${c.gstPercent}%)`}>{fullMoney(c.gstAmount)}</DetailRow> : null}
      {c.stages?.length ? (
        <div className="border-t border-gray-100 px-3 py-2.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Payment stages</p>
          {c.stages.map((st, i) => (
            <div key={i} className="mt-1 flex items-center justify-between gap-3 text-xs">
              <span className="text-gray-900">
                {i + 1}. {st.name}
                <span className="ml-1.5 text-gray-500">{st.percentage}%</span>
                {st.isAdvance ? <span className="ml-1.5 font-semibold text-[#FF6A00]">advance</span> : null}
              </span>
              <span className="tabular-nums text-gray-900">{fullMoney(st.amount)}</span>
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}

/** Everything about the quotation that was sent: the money, the dates, the customer's answer, the words. */
export function QuotationDetails({ request }) {
  const c = request.contract;
  if (!hasQuotation(request)) return null;

  const expired = c.status === "sent" && c.validUntil && new Date(c.validUntil) < new Date();
  const state = CONTRACT_STATE[c.status];
  const itemised = c.lineItems?.length > 0;
  const balance = Math.max(0, (c.price || 0) - (c.advanceAmount || 0));

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
        <span className="font-semibold text-gray-700">
          Quotation {c.number}
          {c.revision > 1 ? <span className="ml-1.5 text-xs font-normal text-gray-400">revision {c.revision}</span> : null}
        </span>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              try {
                saveBlob(await constructionAdminApi.downloadQuotationPdf(request._id), `${c.number}.pdf`);
              } catch (error) {
                toast.error(errorMessage(error, "Could not download the quotation"));
              }
            }}
          >
            PDF
          </Button>
          <StatusBadge tone={expired ? "neutral" : state?.tone} label={expired ? "Expired" : state?.label} />
        </div>
      </div>

      <div className="border-t border-gray-100">
        {itemised ? <Breakdown c={c} /> : null}
        <DetailRow label={itemised ? "Total payable" : "Quoted price"} strong>{fullMoney(c.price)}</DetailRow>
        {c.contractorValue != null ? (
          <>
            <DetailRow label="Contractor's part (before commission)">{fullMoney(c.contractorValue)}</DetailRow>
            <DetailRow label="Company material">{fullMoney(c.companyMaterialValue)}</DetailRow>
          </>
        ) : null}
        <DetailRow label="Package estimate at booking">{fullMoney(request.estimatedCost)}</DetailRow>
        {c.advanceAmount > 0 ? <DetailRow label="Advance to start">{fullMoney(c.advanceAmount)}</DetailRow> : null}
        {c.advanceAmount > 0 && !itemised ? <DetailRow label="Balance, paid in stages">{fullMoney(balance)}</DetailRow> : null}
        {c.durationDays ? <DetailRow label="Duration">{c.durationDays} days</DetailRow> : null}
        {request.visitingFee > 0 ? <DetailRow label="Visiting fee paid">{fullMoney(request.visitingFee)}</DetailRow> : null}
        <DetailRow label="Sent">{c.sentAt && c.status !== "pending_contractor" ? dateTime(c.sentAt) : "—"}</DetailRow>
        <DetailRow label="Valid until">{c.validUntil && c.status !== "pending_contractor" ? dateTime(c.validUntil) : "—"}</DetailRow>
        {c.respondedAt ? (
          <DetailRow label={c.status === "accepted" ? "Accepted on" : "Declined on"}>{dateTime(c.respondedAt)}</DetailRow>
        ) : null}
      </div>

      {c.changesFromPrevious ? <QuoteChanges changes={c.changesFromPrevious} className="m-3" /> : null}
      {c.status === "pending_contractor" ? (
        <div className="border-t border-gray-100 bg-amber-50/60 px-3 py-2.5 text-xs text-amber-800">
          {c.contractorConfirmation?.status === "declined"
            ? `The contractor sent this back${c.contractorConfirmation.declineNote ? `: ${c.contractorConfirmation.declineNote}` : "."} Revise it and send it again.`
            : "The customer will see this once the contractor confirms."}
        </div>
      ) : null}
      {c.status === "rejected" && c.responseNote ? (
        <div className="border-t border-gray-100 bg-red-50/60 px-3 py-2.5 text-xs text-red-800">
          Customer's reason: {c.responseNote}
        </div>
      ) : null}
      {c.status === "accepted" ? (
        <div className="border-t border-gray-100 bg-emerald-50/60 px-3 py-2.5 text-xs text-emerald-800">
          The customer accepted this quotation. The request is marked Won.
        </div>
      ) : null}

      {c.scope ? (
        <div className="border-t border-gray-100 px-3 py-2.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Scope of work</p>
          <p className="mt-1 whitespace-pre-wrap text-gray-900">{c.scope}</p>
        </div>
      ) : null}
      <QuoteScope inclusions={c.inclusions} exclusions={c.exclusions} className="border-t border-gray-100 px-3 py-2.5" />
      <div className="border-t border-gray-100 px-3 py-2.5">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Terms</p>
        <p className="mt-1 whitespace-pre-wrap text-gray-900">{[c.terms, c.supplyTerms].filter(Boolean).join("\n")}</p>
      </div>

      {c.history?.length ? (
        <div className="border-t border-gray-100 px-3 py-2.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Earlier revisions</p>
          {c.history.map((h) => (
            <div key={h.number} className="mt-1 flex items-center justify-between gap-3 text-xs text-gray-600">
              <span>
                {h.number} · {h.sentAt ? dateTime(h.sentAt) : "—"}
                {h.status === "rejected" ? " · declined" : ""}
              </span>
              <span className="tabular-nums">{fullMoney(h.price)}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

const EMPTY_LINE = { itemId: null, group: "", costType: "composite", specification: "", description: "", unit: "sq.ft", quantity: "1", rate: "", suppliedBy: "contractor" };

/**
 * The itemised builder: pick work from the admin's rate card, set quantities, and the
 * totals and payment stages follow. All the numbers it starts from (GST, contingency,
 * stage plan, terms) are the admin's own defaults from Quotation Setup.
 */
function ItemisedBuilder({ config, state, setState, report }) {
  const itemById = useMemo(() => new Map(config.items.map((i) => [String(i._id), i])), [config.items]);
  const groups = useMemo(() => {
    const m = new Map();
    config.items.forEach((i) => m.set(i.group, [...(m.get(i.group) || []), i]));
    return [...m];
  }, [config.items]);

  const d = config.defaults;
  const supply = config.supply || { allowed: ["contractor"], defaultSupplier: "contractor" };
  const canChoose = supply.allowed.length > 1;
  // What the customer asked for when booking comes before the usual supplier of this kind of project.
  const usual = supply.startSupplier || supply.defaultSupplier;
  const materialLines = state.lines.filter((l) => l.costType === "material");
  const cardOf = (line) => (line.itemId ? itemById.get(String(line.itemId)) : null);
  // Work items whose price without material is known: they can follow the choice below by themselves.
  const splittable = state.lines.filter((l) => l.costType === "composite" && canSplit(cardOf(l)));
  // The one supplier every material line shares, or "" when they differ.
  const jobSupplier = materialLines.length && materialLines.every((l) => l.suppliedBy === materialLines[0].suppliedBy)
    ? materialLines[0].suppliedBy
    : "";
  const calc = calcQuotation({ ...state, discountBearer: supply.discountBearer });
  const stagesOk = Math.abs(calc.pct - 100) <= 0.01;

  const setLine = (i, patch) => setState((s) => ({ ...s, lines: s.lines.map((l, idx) => (idx === i ? { ...l, ...patch } : l)) }));
  const setCostType = (i, costType) =>
    setLine(i, { costType, suppliedBy: costType === "material" ? usual : "contractor" });
  const setJobSupplier = (by) =>
    setState((s) => ({
      ...s,
      lines: s.lines.flatMap((l) => {
        if (l.costType === "material") return [{ ...l, suppliedBy: by }];
        // The contractor supplying everything needs no split: their rate already includes the material.
        return by !== "contractor" && l.costType === "composite" && canSplit(cardOf(l)) ? splitIntoHalves(l, cardOf(l), by) : [l];
      }),
    }));
  const splitLine = (i) =>
    setState((s) => ({
      ...s,
      lines: s.lines.flatMap((l, idx) => {
        if (idx !== i) return [l];
        const by = !supply.startSupplier && supply.allowed.includes(l.suggested) ? l.suggested : usual;
        return splitIntoHalves(l, cardOf(l), by);
      }),
    }));
  const setStage = (i, patch) => setState((s) => ({ ...s, stages: s.stages.map((x, idx) => (idx === i ? { ...x, ...patch } : x)) }));

  const addFromCard = (id) => {
    const item = itemById.get(id);
    if (!item) return;
    const line = { itemId: item._id, group: item.group, costType: item.costType || "composite", specification: item.specification || "", description: item.name, unit: item.unit, quantity: "1", rate: String(item.rate), suppliedBy: item.costType === "material" ? usual : "contractor" };
    // Where someone else usually supplies the material, a work item arrives already split.
    const lines = usual !== "contractor" && canSplit(item) ? splitIntoHalves(line, item, usual) : [line];
    setState((s) => ({ ...s, lines: [...s.lines, ...lines] }));
  };

  const band = (line) => {
    const item = bandFor(cardOf(line), line.costType);
    if (!item || line.rate === "" || line.suppliedBy === "customer") return null;
    const r = Number(line.rate);
    if (item.minRate != null && r < item.minRate) return `Below ₹${item.minRate}`;
    if (item.maxRate != null && r > item.maxRate) return `Above ₹${item.maxRate}`;
    return null;
  };

  return (
    <div className="space-y-4">
      {report?.builtUpAreaSqft ? (
        <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">
          From the site visit report: built-up area <b>{report.builtUpAreaSqft} sq.ft</b>
          {report.floorsPlanned ? <>, {report.floorsPlanned} floor(s) planned</> : null}.
        </p>
      ) : null}

      {canChoose ? (
        <div className="rounded-xl border border-gray-200 px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-gray-700">Material for the whole job</span>
            {supply.allowed.map((by) => (
              <button
                key={by}
                type="button"
                aria-pressed={jobSupplier === by}
                disabled={!materialLines.length && !splittable.length}
                onClick={() => setJobSupplier(by)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold disabled:opacity-50 ${jobSupplier === by ? "border-[#FF6A00] bg-[#FF6A00]/10 text-[#FF6A00]" : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"}`}
              >
                {SUPPLIER_LABEL[by]} supplies
              </button>
            ))}
            {materialLines.length && !jobSupplier ? <span className="text-xs text-gray-500">Mixed: set on each item</span> : null}
          </div>
          {supply.customerChoice ? (
            <p className="mt-1.5 text-xs font-semibold text-sky-700">The customer asked for: {MATERIAL_CHOICE_LABEL[supply.customerChoice].toLowerCase()}. You can change it.</p>
          ) : null}
          <p className="mt-1.5 text-xs text-gray-500">
            {materialLines.length
              ? `Sets every material item${splittable.length ? ", and splits work items whose rate without material is known" : ""}. You can still change one item below.`
              : splittable.length ? "Choose who supplies. Company or customer splits each work item by its two rates."
              : "There are no material items yet. A \"work item\" has material and labour in one rate, so split it first."}
          </p>
        </div>
      ) : null}

      <div className="space-y-2">
        {state.lines.map((line, i) => {
          const warn = band(line);
          const customerBuys = line.suppliedBy === "customer";
          const choices = supply.allowed.includes(line.suppliedBy || "contractor") ? supply.allowed : [...supply.allowed, line.suppliedBy];
          return (
            <div key={i} className="rounded-xl border border-gray-200 p-2.5">
              <div className="grid gap-2 sm:grid-cols-[90px_100px_1fr_auto]">
                {/* Its own row: work item names are long. */}
                <div className="sm:col-span-4">
                  <Input label={i === 0 ? "Work item" : undefined} value={line.description} onChange={(e) => setLine(i, { description: e.target.value })} placeholder="Description" />
                </div>
                <Input label={i === 0 ? "Qty" : undefined} inputMode="decimal" value={line.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} />
                <Input label={i === 0 ? "Unit" : undefined} value={line.unit} onChange={(e) => setLine(i, { unit: e.target.value })} />
                <Input label={i === 0 ? "Rate (₹)" : undefined} inputMode="decimal" disabled={customerBuys} value={customerBuys ? "" : line.rate} onChange={(e) => setLine(i, { rate: e.target.value })} />
                <div className="flex items-end justify-between gap-2 sm:justify-end">
                  <span className="pb-2.5 text-sm font-semibold tabular-nums text-gray-900">
                    {customerBuys ? "Not charged" : fullMoney(round2((Number(line.quantity) || 0) * (Number(line.rate) || 0)))}
                  </span>
                  <Button size="sm" variant="outline" className="h-10 border-red-200 text-red-600" onClick={() => setState((s) => ({ ...s, lines: s.lines.filter((_, idx) => idx !== i) }))} title="Remove line">
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-[200px_1fr]">
                <SelectBox className={CN_ADMIN_SELECT_CLASS} value={line.costType || "composite"} onChange={(e) => setCostType(i, e.target.value)}>
                  {COST_TYPE_SECTIONS.map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </SelectBox>
                <Input value={line.specification || ""} onChange={(e) => setLine(i, { specification: e.target.value })} placeholder="Specification (grade, brand…) — optional" />
              </div>
              {line.costType === "material" && choices.length > 1 ? (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-600">
                  <span>Supplied by</span>
                  <SelectBox className={`${CN_ADMIN_SELECT_CLASS} !w-40`} value={line.suppliedBy || "contractor"} onChange={(e) => setLine(i, { suppliedBy: e.target.value })}>
                    {choices.map((by) => (
                      <option key={by} value={by}>{SUPPLIER_LABEL[by]}</option>
                    ))}
                  </SelectBox>
                  {!supply.allowed.includes(line.suppliedBy || "contractor") ? (
                    <span className="font-semibold text-amber-600">Switched off in Material Supply. Choose another.</span>
                  ) : null}
                </div>
              ) : null}
              {canChoose && line.costType === "composite" && line.description.trim() ? (
                <button type="button" onClick={() => splitLine(i)} className="mt-2 text-xs font-semibold text-[#FF6A00] hover:underline">
                  Split into material and labour
                  {line.suggested && line.suggested !== "contractor" ? ` (contractor suggests: ${SUPPLIER_LABEL[line.suggested].toLowerCase()} supplies)` : ""}
                </button>
              ) : null}
              {canSplit(cardOf(line)) && line.costType === "material" && line.suppliedBy !== "contractor" ? (
                <p className={`mt-1.5 text-xs ${cardOf(line).recipeChecked ? "text-gray-600" : "font-semibold text-amber-600"}`}>
                  {cardOf(line).recipeChecked
                    ? `To buy: ${cardOf(line).recipe.map((r) => `${round2(r.quantity * (Number(line.quantity) || 0))} ${r.unit} ${r.name}`).join(", ")}, plus the allowance for waste`
                    : "No checked recipe, so the order can only say the name of this work. Add the recipe on the rate card, or add cement, steel and so on as their own items."}
                </p>
              ) : null}
              {line.splitFrom && line.rate === "" && !customerBuys ? (
                <p className="mt-1.5 text-xs font-semibold text-amber-600">Enter a rate. Material and labour together were {fullMoney(line.splitFrom)} per {line.unit || "unit"}.</p>
              ) : null}
              {line.group || warn ? (
                <p className="mt-1.5 text-xs text-gray-500">
                  {line.group}
                  {warn ? (
                    <span className="ml-2 font-semibold text-amber-600">
                      {warn} (rate card range){d.enforceRateBands ? " · will be refused" : ""}
                    </span>
                  ) : null}
                </p>
              ) : null}
            </div>
          );
        })}
        {!state.lines.length ? <p className="rounded-lg border border-dashed border-gray-300 px-3 py-4 text-center text-xs text-gray-500">No items yet. Add work from the rate card or a custom line.</p> : null}
      </div>

      <div className="flex flex-wrap gap-2">
        <SelectBox
          className={`${CN_ADMIN_SELECT_CLASS} sm:w-72`}
          value=""
          onChange={(e) => addFromCard(e.target.value)}
        >
          <option value="">+ Add from rate card…</option>
          {groups.map(([group, items]) => (
            <optgroup key={group} label={group}>
              {items.map((i) => (
                <option key={i._id} value={i._id}>
                  {i.name} · {fullMoney(i.rate)}/{i.unit}
                </option>
              ))}
            </optgroup>
          ))}
        </SelectBox>
        <Button size="sm" variant="outline" onClick={() => setState((s) => ({ ...s, lines: [...s.lines, { ...EMPTY_LINE }] }))}>
          <Plus className="mr-1.5 h-3.5 w-3.5" /> Custom line
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Input label={`Discount (%) · max ${d.maxDiscountPercent ?? 0}`} inputMode="decimal" value={state.discountPercent} onChange={(e) => setState((s) => ({ ...s, discountPercent: e.target.value }))} />
        <Input label="Contingency (%)" inputMode="decimal" value={state.contingencyPercent} onChange={(e) => setState((s) => ({ ...s, contingencyPercent: e.target.value }))} />
        <Input label="GST (%)" inputMode="decimal" value={state.gstPercent} onChange={(e) => setState((s) => ({ ...s, gstPercent: e.target.value }))} />
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-gray-50/60 text-sm">
        <DetailRow label="Item total">{fullMoney(calc.subtotal)}</DetailRow>
        {calc.discount > 0 ? <DetailRow label="Discount">− {fullMoney(calc.discount)}</DetailRow> : null}
        {calc.contingency > 0 ? <DetailRow label="Contingency">{fullMoney(calc.contingency)}</DetailRow> : null}
        {calc.gst > 0 ? <DetailRow label="GST">{fullMoney(calc.gst)}</DetailRow> : null}
        <DetailRow label="Total payable" strong>{fullMoney(calc.total)}</DetailRow>
        {calc.mixed ? (
          <>
            <DetailRow label="Contractor's part (before commission)">{fullMoney(calc.contractorValue)}</DetailRow>
            <DetailRow label="Company material">{fullMoney(calc.companyMaterial)}</DetailRow>
          </>
        ) : null}
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold text-gray-700">Payment stages</p>
        <div className="space-y-2">
          {state.stages.map((st, i) => (
            <div key={i} className="grid items-end gap-2 sm:grid-cols-[1fr_90px_auto_110px_auto]">
              <Input value={st.name} onChange={(e) => setStage(i, { name: e.target.value })} placeholder="Stage name" />
              <Input inputMode="decimal" value={st.percentage} onChange={(e) => setStage(i, { percentage: e.target.value })} placeholder="%" />
              <label className="flex h-10 cursor-pointer items-center gap-1.5 text-xs font-medium text-gray-700">
                <input type="checkbox" checked={Boolean(st.isAdvance)} onChange={(e) => setStage(i, { isAdvance: e.target.checked })} className="h-4 w-4 rounded border-gray-300 text-[#FF6A00]" />
                Advance
              </label>
              <span className="pb-2.5 text-right text-sm tabular-nums text-gray-900">{fullMoney(calc.stages[i]?.amount)}</span>
              <Button size="sm" variant="outline" className="h-10 border-red-200 text-red-600" disabled={state.stages.length <= 1} onClick={() => setState((s) => ({ ...s, stages: s.stages.filter((_, idx) => idx !== i) }))} title="Remove stage">
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between">
          <Button size="sm" variant="outline" onClick={() => setState((s) => ({ ...s, stages: [...s.stages, { name: "", percentage: "0", description: "", isAdvance: false }] }))}>
            <Plus className="mr-1.5 h-3.5 w-3.5" /> Add stage
          </Button>
          <span className={`text-sm font-semibold tabular-nums ${stagesOk ? "text-emerald-600" : "text-red-600"}`}>
            {calc.pct}% {stagesOk ? "✓" : "· must be 100%"}
          </span>
        </div>
      </div>
    </div>
  );
}

/** Rebuild the builder's state from a quotation that was already sent (a revision starts from it). */
const stateFromContract = (c) => ({
  // What the customer buys comes back as unpriced lines, so the office can still change who supplies it.
  lines: [...c.lineItems, ...(c.customerMaterials || []).map((m) => ({ ...m, costType: "material", suppliedBy: "customer" }))].map((l) => ({
    itemId: l.itemId || null,
    group: l.group || "",
    costType: l.costType || "composite",
    specification: l.specification || "",
    description: l.description,
    unit: l.unit || "",
    quantity: String(l.quantity),
    rate: l.rate == null ? "" : String(l.rate),
    suppliedBy: l.suppliedBy || "contractor",
  })),
  discountPercent: String(c.discountPercent || 0),
  contingencyPercent: String(c.contingencyPercent || 0),
  gstPercent: String(c.gstPercent ?? 0),
  stages: (c.stages || []).map((st) => ({ name: st.name, percentage: String(st.percentage), description: st.description || "", isAdvance: Boolean(st.isAdvance) })),
});

/**
 * The quotation for a request: its full details once one has been sent, and the form to write
 * or revise it. Give it a `key` that changes when the request or its revision does, so the
 * form starts from the right values.
 *
 * Nothing shows until the contractor's site visit report is in — there is nothing to price yet.
 */
export function ContractPanel({ request, onChanged, api = constructionAdminApi }) {
  const selected = request;
  const existing = hasQuotation(selected);
  const [contractForm, setContractForm] = useState(contractDefaults(request));
  const [contractBusy, setContractBusy] = useState(false);
  // With no quotation yet the form is the whole point; once one exists it is opened on purpose.
  const [editing, setEditing] = useState(false);
  // The rate card and the admin's defaults. APIs without a builder (none today) stay lump-sum only.
  const [config, setConfig] = useState(null);
  const [mode, setMode] = useState("itemised");
  const [builder, setBuilder] = useState(null);

  const ready = selected.assignedContractorId && selected.visit?.stage === "report_submitted";
  const canEdit = selected.contract?.status !== "accepted";
  const showForm = canEdit && (!existing || editing);
  const segment = selected.package?.segment || "";

  useEffect(() => {
    if (!ready || !showForm || config || !api.getQuotationConfig) return;
    let live = true;
    api
      .getQuotationConfig(segment, selected._id)
      .then((cfg) => {
        if (!live) return;
        const d = cfg.defaults || {};
        setConfig(cfg);
        setBuilder(
          selected.contract?.lineItems?.length
            ? stateFromContract(selected.contract)
            : {
                // The contractor's site materials arrive as lines: priced from the rate card when picked from it, blank when typed.
                lines: (selected.visit?.report?.materials || []).flatMap((m) => {
                  // Picked from the rate card: carry its group, type and current rate (the admin can change it).
                  const card = m.itemId ? (cfg.items || []).find((i) => String(i._id) === String(m.itemId)) : null;
                  const costType = card?.costType || "material";
                  const suggested = m.suggestedSupplier || "";
                  const allowed = cfg.supply?.allowed || ["contractor"];
                  const by = cfg.supply?.startSupplier || (allowed.includes(suggested) ? suggested : cfg.supply?.defaultSupplier || "contractor");
                  const line = {
                    suggested,
                    // Start from what the customer asked for, else the contractor's suggestion, else the usual supplier.
                    suppliedBy: costType === "material" ? by : "contractor",
                    itemId: card ? String(card._id) : null,
                    group: card?.group || "",
                    costType,
                    specification: [m.notes || card?.specification, m.floor].filter(Boolean).join(" · ").slice(0, 200),
                    description: m.description,
                    unit: m.unit || card?.unit || "",
                    quantity: m.quantity ? String(m.quantity) : "",
                    rate: card ? String(card.rate) : "",
                  };
                  return by !== "contractor" && canSplit(card) ? splitIntoHalves(line, card, by) : [line];
                }),
                discountPercent: "0",
                contingencyPercent: String(d.contingencyPercent ?? 0),
                gstPercent: String(d.gstPercent ?? 0),
                stages: (d.stages || []).map((st) => ({ name: st.name, percentage: String(st.percentage), description: st.description || "", isAdvance: Boolean(st.isAdvance) })),
              },
        );
        // A first quotation starts from the plan's features and the usual exclusions; a revision keeps its own.
        const fresh = !hasQuotation(selected);
        setContractForm((f) => ({
          ...f,
          terms: selected.contract?.terms || d.defaultTerms || f.terms,
          inclusions: fresh ? (d.inclusions || []).join("\n") : f.inclusions,
          exclusions: fresh ? (d.defaultExclusions || []).join("\n") : f.exclusions,
        }));
        if (existing && !selected.contract?.lineItems?.length) setMode("lump_sum");
      })
      .catch(() => {
        if (live) setMode("lump_sum");
      });
    return () => {
      live = false;
    };
  }, [ready, showForm, config, api, segment, selected.contract, existing]);

  if (!ready) return null;

  const itemisedAvailable = Boolean(config && builder);
  const useItemised = itemisedAvailable && mode === "itemised";

  const sendContract = async () => {
    let body;
    if (useItemised) {
      if (!builder.lines.length) return toast.error("Add at least one line item");
      const bad = builder.lines.findIndex((l) => !l.description.trim() || !(Number(l.quantity) > 0) || (l.suppliedBy !== "customer" && (l.rate === "" || Number(l.rate) < 0)));
      if (bad >= 0) return toast.error(`Line ${bad + 1}: fill in the description, a quantity above zero and a rate`);
      const calc = calcQuotation({ ...builder, discountBearer: config.supply?.discountBearer });
      if (!(calc.contractorValue > 0)) return toast.error("The contractor has nothing to earn on this quotation. Add their labour or other work");
      if (calc.companyMaterial < 0) return toast.error("The discount is more than the company material can carry. Lower the discount");
      if (Math.abs(calc.pct - 100) > 0.01) return toast.error(`The payment stages add up to ${calc.pct}%, they must add up to 100%`);
      if (builder.stages.some((st) => !st.name.trim())) return toast.error("Every payment stage needs a name");
      body = {
        lineItems: builder.lines.map((l) => ({
          itemId: l.itemId || null,
          group: l.group,
          costType: l.costType || "composite",
          specification: (l.specification || "").trim(),
          description: l.description.trim(),
          unit: l.unit,
          quantity: Number(l.quantity),
          rate: l.suppliedBy === "customer" ? 0 : Number(l.rate),
          suppliedBy: l.suppliedBy || "contractor",
        })),
        discountPercent: Number(builder.discountPercent) || 0,
        contingencyPercent: Number(builder.contingencyPercent) || 0,
        gstPercent: Number(builder.gstPercent) || 0,
        stages: builder.stages.map((st) => ({ name: st.name.trim(), percentage: Number(st.percentage) || 0, description: st.description || "", isAdvance: Boolean(st.isAdvance) })),
        durationDays: contractForm.durationDays,
        scope: contractForm.scope,
        terms: contractForm.terms,
        validDays: contractForm.validDays || undefined,
      };
    } else {
      body = {
        price: contractForm.price,
        advanceAmount: contractForm.advanceAmount,
        durationDays: contractForm.durationDays,
        scope: contractForm.scope,
        terms: contractForm.terms,
        validDays: contractForm.validDays || undefined,
      };
    }

    if (segment !== "amc") {
      body.inclusions = contractForm.inclusions.split("\n").map((s) => s.trim()).filter(Boolean);
      body.exclusions = contractForm.exclusions.split("\n").map((s) => s.trim()).filter(Boolean);
    }

    setContractBusy(true);
    try {
      await api.sendPackageContract(selected._id, body);
      toast.success(segment === "amc" ? "Quotation sent to the customer" : "Quotation sent to the contractor to confirm");
      setEditing(false);
      await onChanged?.();
    } catch (error) {
      toast.error(errorMessage(error, "Could not send the quotation"));
    } finally {
      setContractBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <QuotationDetails request={selected} />

      {showForm ? (
        <div className="space-y-4 rounded-xl border border-gray-200 px-3 py-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-gray-700">{existing ? "Revise the quotation" : "Write the quotation"}</p>
            {itemisedAvailable ? (
              <div className="flex rounded-lg border border-gray-200 p-0.5 text-xs font-semibold">
                {[
                  ["itemised", "Itemised"],
                  ["lump_sum", "Lump sum"],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setMode(value)}
                    className={`rounded-md px-3 py-1 ${mode === value ? "bg-[#FF6A00] text-white" : "text-gray-600"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <p className="text-xs text-gray-500">
            {existing
              ? "Sending again replaces the quotation above with a revised one and restarts its validity. The earlier one is kept in its history."
              : useItemised
                ? "Price the job from the rate card. The total and the payment stages are worked out for you."
                : `Review the site visit report, set the price and terms, and send it ${segment === "amc" ? "to the customer to accept" : "to the contractor to confirm"}.`}
          </p>

          {useItemised ? (
            <ItemisedBuilder config={config} state={builder} setState={setBuilder} report={selected.visit?.report} />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Agreed price (₹)" inputMode="decimal" value={contractForm.price} onChange={(e) => setContractForm((f) => ({ ...f, price: e.target.value }))} />
              <Input label="Advance to start (₹)" inputMode="decimal" value={contractForm.advanceAmount} onChange={(e) => setContractForm((f) => ({ ...f, advanceAmount: e.target.value }))} />
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Duration (days)" inputMode="numeric" value={contractForm.durationDays} onChange={(e) => setContractForm((f) => ({ ...f, durationDays: e.target.value }))} />
            <Input
              label="Offer valid for (days)"
              inputMode="numeric"
              placeholder={config?.defaults?.defaultValidDays ? `Default ${config.defaults.defaultValidDays}` : "7"}
              value={contractForm.validDays}
              onChange={(e) => setContractForm((f) => ({ ...f, validDays: e.target.value }))}
            />
          </div>
          <label className="block text-sm">
            <span className="mb-1.5 block text-sm font-medium text-gray-700">Scope of work</span>
            <Textarea rows={3} value={contractForm.scope} onChange={(e) => setContractForm((f) => ({ ...f, scope: e.target.value }))} />
          </label>
          {segment !== "amc" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {[["inclusions", "Included (one per line)"], ["exclusions", "Not included (one per line)"]].map(([key, label]) => (
                <label key={key} className="block text-sm">
                  <span className="mb-1.5 block text-sm font-medium text-gray-700">{label}</span>
                  <Textarea rows={5} value={contractForm[key]} onChange={(e) => setContractForm((f) => ({ ...f, [key]: e.target.value }))} />
                </label>
              ))}
            </div>
          ) : null}
          <label className="block text-sm">
            <span className="mb-1.5 block text-sm font-medium text-gray-700">Terms</span>
            <Textarea rows={6} value={contractForm.terms} onChange={(e) => setContractForm((f) => ({ ...f, terms: e.target.value }))} />
            {useItemised && config.supply?.allowed?.length > 1 ? (
              <span className="mt-1 block text-xs text-gray-500">The standard terms for who supplies the material are added after these. Edit them in Material Supply.</span>
            ) : null}
          </label>
          <div className="flex gap-2">
            <Button size="sm" isLoading={contractBusy} onClick={sendContract}>
              {existing ? "Send revised quotation" : segment === "amc" ? "Send quotation to customer" : "Send quotation to contractor"}
            </Button>
            {existing ? (
              <Button size="sm" variant="outline" onClick={() => setEditing(false)} disabled={contractBusy}>
                Cancel
              </Button>
            ) : null}
          </div>
        </div>
      ) : canEdit && existing ? (
        <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
          Revise and resend
        </Button>
      ) : null}
    </div>
  );
}
