import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { CheckCircle2, ClipboardList, FileSignature, HardHat, MapPin, Phone, XCircle } from "lucide-react";
import { useFlavor } from "../flavor";
import { ConstructionPageShell, ConstructionPageHeader } from "../components/ui";
import { dateTime, fullMoney, shortDate } from "../../shared/format";
import { AmcQuoteBreakdown, AmcVisitSchedule } from "../components/AmcQuoteView";
import AdvancePayCard from "../components/AdvancePayCard";
import { saveBlob } from "../../shared/downloadFile";
import QuoteChanges from "../../shared/QuoteChanges";
import QuoteScope from "../../shared/QuoteScope";

const COST_SECTIONS = [
  ["material", "Materials required"],
  ["composite", "Work items (materials and labour included)"],
  ["labour", "Labour"],
  ["other", "Equipment, transport and other"],
];

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

const yesNo = (v) => (v === true ? "Yes" : v === false ? "No" : "—");

const STATUS = {
  sent: { label: "Awaiting your answer", tone: "bg-amber-50 text-amber-800 ring-amber-200" },
  accepted: { label: "Accepted", tone: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  awaiting_contractor: { label: "Awaiting contractor", tone: "bg-amber-50 text-amber-800 ring-amber-200" },
  rejected: { label: "Declined", tone: "bg-slate-100 text-slate-700 ring-slate-200" },
  cancelled: { label: "Cancelled", tone: "bg-slate-100 text-slate-700 ring-slate-200" },
  expired: { label: "Expired", tone: "bg-slate-100 text-slate-700 ring-slate-200" },
};

function Row({ label, children, strong }) {
  return (
    <div className="flex items-start justify-between gap-4 border-t border-slate-100 px-3 py-2.5 first:border-t-0">
      <span className="text-slate-500">{label}</span>
      <span className={`text-right ${strong ? "font-black tabular-nums text-slate-900" : "text-slate-900"}`}>{children}</span>
    </div>
  );
}

function Block({ title, children }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-400">{title}</p>
      <div className="mt-2">{children}</div>
    </div>
  );
}

/**
 * One quotation in full — the price and terms the office sent after the site visit, and
 * the site findings they are based on. The customer accepts or declines it here.
 */
export default function SiteQuotationDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const flavor = useFlavor();
  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [declining, setDeclining] = useState(false);
  const [declineNote, setDeclineNote] = useState("");

  const load = useCallback(async () => {
    try {
      setRequest(await flavor.api.getMySiteVisit(id));
    } catch (error) {
      toast.error(errorMessage(error, "Could not load this quotation"));
    } finally {
      setLoading(false);
    }
  }, [id, flavor]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (name, fn, success) => {
    setBusy(name);
    try {
      setRequest(await fn());
      toast.success(success);
      return true;
    } catch (error) {
      toast.error(errorMessage(error, "That did not work. Please try again."));
      await load();
      return false;
    } finally {
      setBusy("");
    }
  };

  const accept = () => run(
    "accept",
    () => flavor.api.acceptSiteVisitContract(id),
    request?.contract?.contractorConfirmation?.status === "accepted"
      ? "Accepted — your project is ready"
      : "Accepted — waiting for the contractor to confirm",
  );
  const decline = async () => {
    const ok = await run("decline", () => flavor.api.declineSiteVisitContract(id, declineNote.trim()), "Quotation declined");
    if (ok) {
      setDeclining(false);
      setDeclineNote("");
    }
  };

  const back = flavor.quotes;

  if (loading) {
    return (
      <ConstructionPageShell showBottomNav={false}>
        <ConstructionPageHeader title="Quotation" backTo={back} />
        <div className="space-y-3 px-4 py-5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-200/80" />
          ))}
        </div>
      </ConstructionPageShell>
    );
  }

  const contract = request?.contract;
  if (!request || !contract) {
    return (
      <ConstructionPageShell showBottomNav={false}>
        <ConstructionPageHeader title="Quotation" backTo={back} />
        <p className="px-4 py-16 text-center text-sm text-slate-500">
          {request ? "The office has not sent a quotation for this booking yet." : "We could not find this quotation."}
        </p>
      </ConstructionPageShell>
    );
  }

  const state = contract.expired
    ? "expired"
    : contract.status === "accepted" && (!contract.contractorConfirmation || contract.contractorConfirmation.status === "pending")
      ? "awaiting_contractor"
      : contract.status;
  const status = STATUS[state] || STATUS.sent;
  const canAnswer = contract.status === "sent" && !contract.expired;
  const report = request.visit?.report;
  const amc = request.amc;
  const balance = Math.max(0, (contract.price || 0) - (contract.advanceAmount || 0));
  const itemised = contract.lineItems?.length > 0;
  const lineGroups = COST_SECTIONS
    .map(([type, key]) => ({ key, lines: (contract.lineItems || []).filter((l) => (l.costType || "composite") === type) }))
    .filter((g) => g.lines.length);

  const downloadPdf = async () => {
    try {
      saveBlob(await flavor.api.downloadSiteVisitQuotation(id), `${contract.number}.pdf`);
    } catch (error) {
      toast.error(errorMessage(error, "Could not download the quotation"));
    }
  };

  return (
    <ConstructionPageShell showBottomNav={false}>
      <ConstructionPageHeader title="Quotation" subtitle={`${contract.number} · ${request.package?.name || ""}`} backTo={back} />

      <div className="space-y-4 px-4 py-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-[13px] font-extrabold text-slate-500">
                <FileSignature className="h-4 w-4 text-amber-500" /> Total quoted price
              </p>
              <p className="mt-1 text-[30px] font-black leading-none tabular-nums text-slate-900">{fullMoney(contract.price)}</p>
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold ring-1 ring-inset ${status.tone}`}>
              {status.label}
            </span>
          </div>
          <p className="mt-3 text-[12px] font-medium text-slate-500">
            {contract.revision > 1 ? `Revision ${contract.revision} · ` : ""}Sent {contract.sentAt ? dateTime(contract.sentAt) : "—"}
            {canAnswer && contract.validUntil ? ` · valid until ${shortDate(contract.validUntil)}` : ""}
          </p>
        </div>

        <QuoteChanges changes={contract.changes} />

        {amc ? <AmcQuoteBreakdown quote={amc.quote} /> : null}
        {amc ? <AmcVisitSchedule visits={amc.visits} planned={amc.planned} /> : null}

        {itemised ? (
          <Block title="What is included">
            <div className="space-y-3">
              {lineGroups.map((g) => (
                <div key={g.key}>
                  <p className="text-[12px] font-extrabold text-slate-700">{g.key}</p>
                  <div className="mt-1 divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {g.lines.map((line, i) => (
                      <div key={i} className="flex items-start justify-between gap-3 px-3 py-2 text-[13px]">
                        <span className="min-w-0 text-slate-800">
                          {line.description}
                          {line.specification ? <span className="ml-1 text-slate-500">({line.specification})</span> : null}
                          <span className="block text-[12px] text-slate-500">
                            {line.quantity} {line.unit} × {fullMoney(line.rate)}
                          </span>
                          {line.suppliedBy === "company" ? <span className="block text-[12px] font-bold text-sky-700">Supplied by us</span> : null}
                        </span>
                        <span className="shrink-0 font-bold tabular-nums text-slate-900">{fullMoney(line.amount)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Block>
        ) : null}

        {contract.customerMaterials?.length ? (
          <Block title="You will buy">
            <p className="text-[13px] text-slate-600">These are not part of the price. Please have them on site when they are needed.</p>
            <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
              {contract.customerMaterials.map((m, i) => (
                <div key={i} className="flex items-start justify-between gap-3 px-3 py-2 text-[13px]">
                  <span className="min-w-0 text-slate-800">
                    {m.description}
                    {m.specification ? <span className="ml-1 text-slate-500">({m.specification})</span> : null}
                  </span>
                  <span className="shrink-0 font-bold text-slate-900">{m.quantity} {m.unit}</span>
                </div>
              ))}
            </div>
          </Block>
        ) : null}

        {!amc ? (
        <Block title="Price breakdown">
          <div className="overflow-hidden rounded-lg border border-slate-200 text-sm">
            {itemised ? (
              <>
                <Row label="Item total">{fullMoney(contract.subtotal)}</Row>
                {contract.discountAmount > 0 ? <Row label={`Discount (${contract.discountPercent}%)`}>− {fullMoney(contract.discountAmount)}</Row> : null}
                {contract.contingencyAmount > 0 ? <Row label={`Contingency (${contract.contingencyPercent}%)`}>{fullMoney(contract.contingencyAmount)}</Row> : null}
                {contract.gstPercent > 0 ? <Row label={`GST (${contract.gstPercent}%)`}>{fullMoney(contract.gstAmount)}</Row> : null}
                <Row label="Total payable" strong>{fullMoney(contract.price)}</Row>
              </>
            ) : (
              <>
                <Row label="Package estimate at booking">{fullMoney(request.estimatedCost)}</Row>
                <Row label="Quoted price" strong>{fullMoney(contract.price)}</Row>
              </>
            )}
            {contract.advanceAmount > 0 ? <Row label="Advance to start work">{fullMoney(contract.advanceAmount)}</Row> : null}
            {contract.advanceAmount > 0 && !itemised ? <Row label="Balance, paid in stages">{fullMoney(balance)}</Row> : null}
            {request.visitingFee > 0 ? <Row label="Visiting fee already paid">{fullMoney(request.visitingFee)}</Row> : null}
            {contract.durationDays ? <Row label="Estimated duration">{contract.durationDays} days</Row> : null}
          </div>
        </Block>
        ) : null}

        {itemised && contract.stages?.length ? (
          <Block title="Payment schedule">
            <div className="overflow-hidden rounded-lg border border-slate-200 text-sm">
              {contract.stages.map((st, i) => (
                <Row key={i} label={`${i + 1}. ${st.name}${st.isAdvance ? " (advance)" : ""} · ${st.percentage}%`}>{fullMoney(st.amount)}</Row>
              ))}
            </div>
            <p className="mt-2 text-[12px] text-slate-500">The advance starts the work. The rest is released stage by stage, only after you approve each one.</p>
          </Block>
        ) : null}

        {/* The PDF is laid out for a construction quotation; an AMC quote's visits are not in it. */}
        {!amc && flavor.api.downloadSiteVisitQuotation ? (
          <button type="button" onClick={downloadPdf} className="w-full rounded-xl border border-slate-200 bg-white py-3 text-[13px] font-extrabold text-slate-800">
            Download quotation (PDF)
          </button>
        ) : null}

        {contract.scope && !amc ? (
          <Block title="Scope of work">
            <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-slate-700">{contract.scope}</p>
          </Block>
        ) : null}

        <QuoteScope inclusions={contract.inclusions} exclusions={contract.exclusions} className="rounded-xl border border-slate-200 bg-white p-4" />

        <Block title="Terms">
          <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-slate-700">{[contract.terms, contract.supplyTerms].filter(Boolean).join("\n")}</p>
        </Block>

        {report && !amc ? (
          <Block title="Site visit findings">
            <div className="overflow-hidden rounded-lg border border-slate-200 text-sm">
              {report.plotAreaSqft ? <Row label="Plot area">{report.plotAreaSqft} sq.ft</Row> : null}
              {report.builtUpAreaSqft ? <Row label="Built-up area">{report.builtUpAreaSqft} sq.ft</Row> : null}
              {report.floorsPlanned ? <Row label="Floors planned">{report.floorsPlanned}</Row> : null}
              {report.access ? <Row label="Site access"><span className="capitalize">{report.access}</span></Row> : null}
              <Row label="Water available">{yesNo(report.waterAvailable)}</Row>
              <Row label="Electricity available">{yesNo(report.electricityAvailable)}</Row>
              {report.estimatedDurationDays ? <Row label="Contractor's duration estimate">{report.estimatedDurationDays} days</Row> : null}
            </div>
            {[
              ["Measurements", report.measurements],
              ["Site condition", report.siteCondition],
              ["Recommended scope", report.recommendedScope],
              ["Observations", report.observations],
            ].map(([label, value]) =>
              value ? (
                <div key={label} className="mt-3">
                  <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-400">{label}</p>
                  <p className="mt-0.5 whitespace-pre-wrap text-[13px] leading-relaxed text-slate-700">{value}</p>
                </div>
              ) : null
            )}
            {report.materials?.length ? (
              <div className="mt-3">
                <p className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-400">Materials the contractor listed</p>
                {[...new Set(report.materials.map((m) => m.floor || ""))]
                  .sort((a, b) => (a === "" ? 1 : b === "" ? -1 : 0))
                  .map((floor) => (
                    <div key={floor || "whole"} className="mb-2 overflow-hidden rounded-lg border border-slate-200 text-sm">
                      <p className="bg-slate-50 px-3 py-1.5 text-[12px] font-bold text-slate-600">{floor || "Whole building"}</p>
                      {report.materials.filter((m) => (m.floor || "") === floor).map((m, i) => (
                        <div key={i} className="flex items-start justify-between gap-3 border-t border-slate-100 px-3 py-2">
                          <span className="min-w-0">
                            <span className="block text-[13px] font-semibold text-slate-800">{m.description}</span>
                            {m.notes ? <span className="block text-[12px] text-slate-500">{m.notes}</span> : null}
                          </span>
                          <span className="shrink-0 text-[13px] font-semibold text-slate-700">{m.quantity} {m.unit}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                <p className="text-[11px] text-slate-400">Prices are in your quotation above.</p>
              </div>
            ) : null}
            {report.photos?.length ? (
              <div className="mt-3">
                <p className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-400">Site photos</p>
                <div className="grid grid-cols-3 gap-2">
                  {report.photos.map((url) => (
                    <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                      <img src={url} alt="Site" className="h-20 w-full rounded-lg border border-slate-200 object-cover" />
                    </a>
                  ))}
                </div>
              </div>
            ) : null}
          </Block>
        ) : null}

        {request.contractor ? (
          <Block title="Prepared for your visit by">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 ring-1 ring-amber-200">
                <HardHat className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-extrabold text-slate-900">{request.contractor.name}</p>
                {request.visit?.reportSubmittedAt ? (
                  <p className="text-xs font-medium text-slate-500">Report sent {dateTime(request.visit.reportSubmittedAt)}</p>
                ) : null}
              </div>
              {request.contractor.phone ? (
                <a href={`tel:${request.contractor.phone}`} className="flex shrink-0 items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white">
                  <Phone className="h-3.5 w-3.5" /> Call
                </a>
              ) : null}
            </div>
          </Block>
        ) : null}

        <Block title="Your booking">
          <div className="space-y-1.5 text-sm text-slate-600">
            <p className="flex items-start gap-1.5">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>{[request.site?.area, request.site?.city].filter(Boolean).join(", ")}</span>
            </p>
            <p>
              {request.package?.name} · {request.site?.totalBuiltUpArea > 0 ? `${Number(request.site.totalBuiltUpArea).toLocaleString("en-IN")} sq.ft · ` : ""}ref {request.reference}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate(flavor.visitPath(request.id))}
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-700 hover:underline"
          >
            <ClipboardList className="h-3.5 w-3.5" /> View site visit
          </button>
        </Block>

        <AdvancePayCard request={request} flavor={flavor} />

        {contract.status === "accepted" && (!contract.contractorConfirmation || contract.contractorConfirmation.status === "pending") ? (
          <p className="flex items-center gap-1.5 rounded-xl bg-emerald-50 px-4 py-3 text-[13px] font-bold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" /> You accepted this quotation on {dateTime(contract.respondedAt)}. Waiting for the contractor to confirm before work starts.
          </p>
        ) : null}
        {contract.status === "accepted" && contract.contractorConfirmation?.status === "accepted" ? (
          <p className="flex items-center gap-1.5 rounded-xl bg-emerald-50 px-4 py-3 text-[13px] font-bold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" /> The contractor confirmed — your project is live under the Projects tab. Fund it to get started.
          </p>
        ) : null}
        {contract.status === "accepted" && contract.contractorConfirmation?.status === "declined" ? (
          <p className="flex items-start gap-1.5 rounded-xl bg-slate-100 px-4 py-3 text-[13px] font-bold text-slate-700">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>The contractor was unable to take this on. Our team will follow up with you.</span>
          </p>
        ) : null}
        {contract.status === "cancelled" ? (
          <p className="flex items-start gap-1.5 rounded-xl bg-slate-100 px-4 py-3 text-[13px] font-bold text-slate-700">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              The office cancelled this quotation{contract.responseNote ? `: ${contract.responseNote}` : "."}
              {" "}If it is sent again with changes you will be notified.
            </span>
          </p>
        ) : null}
        {contract.status === "rejected" ? (
          <p className="flex items-start gap-1.5 rounded-xl bg-slate-100 px-4 py-3 text-[13px] font-bold text-slate-700">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              You declined this quotation on {dateTime(contract.respondedAt)}.
              {contract.responseNote ? ` “${contract.responseNote}”` : ""} Our team will get in touch.
            </span>
          </p>
        ) : null}
        {contract.expired ? (
          <p className="rounded-xl bg-slate-100 px-4 py-3 text-[13px] font-bold text-slate-700">
            This quotation has expired. Our team can send you a fresh one.
          </p>
        ) : null}

        {canAnswer ? (
          declining ? (
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4">
              <textarea
                rows={3}
                value={declineNote}
                onChange={(e) => setDeclineNote(e.target.value)}
                placeholder="What would you like changed? (optional)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-[14px] outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
              />
              <div className="flex gap-2">
                <button type="button" onClick={() => setDeclining(false)} disabled={Boolean(busy)} className="flex-1 rounded-lg border border-slate-300 py-2.5 text-sm font-bold text-slate-700">
                  Back
                </button>
                <button type="button" onClick={decline} disabled={Boolean(busy)} className="flex-1 rounded-lg bg-slate-900 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                  {busy === "decline" ? "…" : "Decline quotation"}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex gap-2">
              <button type="button" onClick={() => setDeclining(true)} disabled={Boolean(busy)} className="rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50">
                Decline
              </button>
              <button type="button" onClick={accept} disabled={Boolean(busy)} className="flex-1 rounded-lg bg-amber-500 py-3 text-sm font-extrabold text-white hover:bg-amber-600 disabled:opacity-50">
                {busy === "accept" ? "…" : `Accept · ${fullMoney(contract.price)}`}
              </button>
            </div>
          )
        ) : null}
      </div>
    </ConstructionPageShell>
  );
}
