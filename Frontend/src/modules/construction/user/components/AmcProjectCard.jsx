import { useNavigate } from "react-router-dom";
import { AlertTriangle, CalendarCheck, CheckCircle2, ChevronRight, Lock, Wallet, Wrench } from "lucide-react";
import { fullMoney, shortDate } from "../../shared/format";

const STATUS = {
  awaiting_funding: { label: "Advance pending", tone: "bg-amber-50 text-amber-800 ring-amber-200" },
  active: { label: "Active", tone: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  on_hold: { label: "On hold", tone: "bg-orange-50 text-orange-800 ring-orange-200" },
  completed: { label: "Completed", tone: "bg-slate-100 text-slate-700 ring-slate-200" },
  closed: { label: "Closed", tone: "bg-slate-100 text-slate-700 ring-slate-200" },
  cancelled: { label: "Cancelled", tone: "bg-rose-50 text-rose-700 ring-rose-200" },
};

const initials = (name = "") => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "C";

/** The maintenance visits as one segment each — filled for the ones that are done. */
function VisitSegments({ total, done }) {
  if (!total) return null;
  if (total > 12) {
    return (
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${(done / total) * 100}%` }} />
      </div>
    );
  }
  return (
    <div className="flex gap-1.5">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`h-2 flex-1 rounded-full ${i < done ? "bg-emerald-500" : "bg-slate-200"}`} />
      ))}
    </div>
  );
}

/**
 * One AMC contract in the customer's list: what it is, who is doing it, how far the visits have got,
 * what has been paid, and the one thing that needs the customer's attention right now (if anything).
 */
export default function AmcProjectCard({ project: p, onOpen }) {
  const navigate = useNavigate();
  const status = STATUS[p.status] || STATUS.active;
  const v = p.amcVisits || { total: 0, done: 0, open: 0, nextDue: null, overdue: 0 };

  const agreed = Number(p.agreedValue) || 0;
  const paid = Number(p.fundedAmount) || 0;
  const balance = Math.max(0, Math.round((agreed - paid) * 100) / 100);
  const advanceLeft = Math.max(0, Math.round(((Number(p.amcAdvanceAmount) || 0) - paid) * 100) / 100);
  const advanceDue = p.status !== "cancelled" && advanceLeft > 0;
  const balanceLocked = !advanceDue && balance > 0 && v.open > 0;
  const balanceDue = !advanceDue && balance > 0 && v.open === 0 && p.status === "active";

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group w-full overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm transition-all hover:border-amber-300 hover:shadow-md active:scale-[0.995]"
    >
      <div className="flex items-start gap-3 p-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-100">
          <Wrench className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-extrabold text-slate-900 group-hover:text-amber-700">
            {p.title || p.serviceId?.name || "AMC plan"}
          </p>
          <p className="mt-0.5 font-mono text-[11px] font-bold text-slate-400">{p.projectNumber}</p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold ring-1 ring-inset ${status.tone}`}>
          {status.label}
        </span>
      </div>

      {/* Who is doing the work */}
      <div className="mx-4 flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[11px] font-bold text-white">
          {initials(p.contractorId?.businessName)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[12.5px] font-bold text-slate-800">{p.contractorId?.businessName || "Contractor"}</p>
          <p className="text-[10.5px] font-medium text-slate-400">Your contractor</p>
        </div>
      </div>

      {/* The maintenance visits */}
      <div className="px-4 pt-4">
        <div className="mb-2 flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-[12px] font-extrabold text-slate-700">
            <CalendarCheck className="h-3.5 w-3.5 text-slate-400" /> Maintenance visits
          </p>
          <p className="text-[12px] font-extrabold tabular-nums text-slate-900">
            {v.total ? `${v.done} of ${v.total} done` : "Not scheduled yet"}
          </p>
        </div>
        <VisitSegments total={v.total} done={v.done} />
        {v.total ? (
          <p className={`mt-2 text-[12px] font-semibold ${v.overdue > 0 ? "text-rose-600" : "text-slate-500"}`}>
            {v.overdue > 0
              ? `${v.overdue} visit${v.overdue === 1 ? "" : "s"} overdue`
              : v.open === 0
                ? "All visits completed"
                : v.nextDue
                  ? `Next visit · ${shortDate(v.nextDue)}`
                  : ""}
          </p>
        ) : null}
      </div>

      {/* Money */}
      <div className="mt-4 grid grid-cols-3 gap-px border-t border-slate-100 bg-slate-100">
        {[
          { label: "Contract", value: fullMoney(agreed), tone: "text-slate-900" },
          { label: "Paid", value: fullMoney(paid), tone: "text-emerald-600" },
          { label: "Balance", value: fullMoney(balance), tone: balance > 0 ? "text-amber-700" : "text-slate-400" },
        ].map((m) => (
          <div key={m.label} className="bg-white px-3 py-3 text-center">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">{m.label}</p>
            <p className={`mt-0.5 text-[14px] font-black tabular-nums ${m.tone}`}>{m.value}</p>
          </div>
        ))}
      </div>

      {/* The one thing that needs the customer now */}
      {advanceDue ? (
        <div className="flex items-center justify-between gap-3 border-t border-amber-200 bg-amber-50 px-4 py-3">
          <span className="flex items-center gap-2 text-[12.5px] font-extrabold text-amber-900">
            <Wallet className="h-4 w-4" /> Pay your advance of {fullMoney(advanceLeft)} to start
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-amber-700" />
        </div>
      ) : v.overdue > 0 ? (
        <div className="flex items-center gap-2 border-t border-rose-200 bg-rose-50 px-4 py-3 text-[12.5px] font-bold text-rose-800">
          <AlertTriangle className="h-4 w-4 shrink-0" /> A visit is overdue — the office has been told.
        </div>
      ) : balanceDue ? (
        <div className="flex items-center justify-between gap-3 border-t border-amber-200 bg-amber-50 px-4 py-3">
          <span className="flex items-center gap-2 text-[12.5px] font-extrabold text-amber-900">
            <Wallet className="h-4 w-4" /> All visits done — pay the balance of {fullMoney(balance)}
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-amber-700" />
        </div>
      ) : balanceLocked ? (
        <div className="flex items-center gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3 text-[12px] font-semibold text-slate-500">
          <Lock className="h-3.5 w-3.5 shrink-0" /> The balance opens once every visit is done.
        </div>
      ) : balance === 0 && agreed > 0 ? (
        <div className="flex items-center gap-2 border-t border-emerald-100 bg-emerald-50 px-4 py-3 text-[12.5px] font-bold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> Fully paid
        </div>
      ) : (
        <div className="px-4 py-2.5">
          <span className="flex items-center justify-end gap-1 text-[12px] font-extrabold text-amber-700">
            View details <ChevronRight className="h-4 w-4" />
          </span>
        </div>
      )}
    </button>
  );
}
