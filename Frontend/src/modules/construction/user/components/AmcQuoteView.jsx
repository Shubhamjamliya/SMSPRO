import { CalendarDays, CheckCircle2 } from "lucide-react";
import { fullMoney, shortDate } from "../../shared/format";

function Block({ title, children }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-400">{title}</p>
      <div className="mt-2">{children}</div>
    </div>
  );
}

function Row({ label, children, strong }) {
  return (
    <div className="flex items-start justify-between gap-4 border-t border-slate-100 px-3 py-2.5 first:border-t-0">
      <span className="text-slate-500">{label}</span>
      <span className={`text-right ${strong ? "font-black tabular-nums text-slate-900" : "tabular-nums text-slate-900"}`}>{children}</span>
    </div>
  );
}

const VISIT_STATUS = {
  planned: { label: "Planned", tone: "bg-slate-100 text-slate-700" },
  scheduled: { label: "Scheduled", tone: "bg-blue-50 text-blue-700" },
  completed: { label: "Done", tone: "bg-emerald-50 text-emerald-700" },
  cancelled: { label: "Cancelled", tone: "bg-slate-100 text-slate-500" },
};

/** The visit dates of an AMC contract: tentative before it starts, real after. */
export function AmcVisitSchedule({ visits = [], planned = false, title = "Maintenance visits" }) {
  if (!visits.length) return null;
  const done = visits.filter((v) => v.status === "completed").length;
  return (
    <Block title={title}>
      <p className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-slate-500">
        <CalendarDays className="h-3.5 w-3.5" />
        {planned
          ? "Planned evenly across your plan. Dates are confirmed once the contractor starts, and we remind you before each visit."
          : `${done} of ${visits.length} visits done. We remind you the day before each visit.`}
      </p>
      <ol className="space-y-1.5">
        {visits.map((v) => {
          const status = v.overdue && v.status === "scheduled" ? { label: "Overdue", tone: "bg-red-50 text-red-700" } : VISIT_STATUS[v.status] || VISIT_STATUS.scheduled;
          return (
            <li key={v.sequence} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2 text-sm">
              <span className="min-w-0">
                <span className="font-bold text-slate-900">Visit {v.sequence}</span>
                <span className="ml-2 text-slate-600">{shortDate(v.dueDate)}</span>
                {v.rescheduled ? <span className="ml-2 text-[11px] text-amber-700">rescheduled</span> : null}
              </span>
              <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${status.tone}`}>
                {v.status === "completed" ? <CheckCircle2 className="h-3 w-3" /> : null}
                {v.started && v.status === "scheduled" ? "In progress" : status.label}
              </span>
              {v.otp?.code ? (
                <div className="basis-full rounded-lg border-2 border-dashed border-amber-300 bg-amber-50 px-3 py-2 text-center">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700">Your visit OTP</p>
                  <p className="font-mono text-[24px] font-black tracking-[0.3em] text-slate-900">{v.otp.code}</p>
                  <p className="text-[11px] text-slate-500">Tell this to the contractor when they arrive. It starts the visit.</p>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
    </Block>
  );
}

/** The approved room-wise quotation: what was measured, what each costs, and how it is paid. */
export function AmcQuoteBreakdown({ quote }) {
  if (!quote) return null;
  return (
    <Block title={`${quote.serviceTypeName || "Maintenance"} · ${quote.durationMonths} months · ${quote.totalVisits} visits`}>
      <div className="overflow-hidden rounded-lg border border-slate-200 text-sm">
        {quote.lines.map((l, i) => (
          <div key={i} className="flex items-start justify-between gap-3 border-t border-slate-100 px-3 py-2.5 first:border-t-0">
            <div className="min-w-0">
              <p className="font-semibold text-slate-900">{l.label || l.spaceType}</p>
              <p className="text-[12px] text-slate-500">
                {l.label ? `${l.spaceType} · ` : ""}
                {l.areaSqft ? `${l.lengthFt && l.widthFt ? `${l.lengthFt} × ${l.widthFt} ft = ` : ""}${l.areaSqft} sq.ft` : `${fullMoney(l.unitPrice)} each`}
                {l.quantity > 1 ? ` × ${l.quantity}` : ""}
              </p>
            </div>
            <span className="shrink-0 font-bold tabular-nums text-slate-900">{fullMoney(l.amount)}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 overflow-hidden rounded-lg border border-slate-200 text-sm">
        <Row label="Subtotal">{fullMoney(quote.subtotal)}</Row>
        {quote.discount > 0 ? <Row label="Discount">− {fullMoney(quote.discount)}</Row> : null}
        <Row label="Total" strong>{fullMoney(quote.total)}</Row>
        <Row label={quote.advancePercent >= 100 ? "Pay now (full advance)" : `Advance to start (${quote.advancePercent}%)`}>{fullMoney(quote.advanceAmount)}</Row>
        {quote.balanceAmount > 0 ? <Row label="Balance, after all visits are done">{fullMoney(quote.balanceAmount)}</Row> : null}
      </div>
    </Block>
  );
}
