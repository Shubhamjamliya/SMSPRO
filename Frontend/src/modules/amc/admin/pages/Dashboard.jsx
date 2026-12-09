import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  AlertTriangle, ArrowRight, CalendarCheck, CheckCircle2, ClipboardCheck, FileSignature,
  IndianRupee, MapPinOff, UserPlus, Users, Wrench,
} from "lucide-react";
import { PageHeader, StatusBadge } from "@/shared/components/admin";
import amcAdminApi from "../services/amcAdminApi";
import { dateTime, fullMoney, shortDate, shortMoney } from "@/modules/construction/shared/format";
import { CN_ADMIN_PAGE_CLASS } from "@/modules/construction/admin/utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
const P = "/admin/amc";

const card = "rounded-xl border border-gray-200 bg-white";

function Kpi({ icon: Icon, label, value, hint, tone = "orange" }) {
  const tones = {
    orange: "bg-orange-50 text-[#FF6A00]",
    blue: "bg-blue-50 text-blue-600",
    green: "bg-emerald-50 text-emerald-600",
    violet: "bg-violet-50 text-violet-600",
  };
  return (
    <div className={`${card} p-4`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p>
          <p className="mt-1.5 truncate text-2xl font-bold tabular-nums text-gray-900">{value}</p>
          {hint ? <p className="mt-0.5 truncate text-xs text-gray-500">{hint}</p> : null}
        </div>
        <span className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${tones[tone]}`}>
          <Icon className="h-5 w-5" />
        </span>
      </div>
    </div>
  );
}

function Section({ title, action, to, children }) {
  return (
    <section className={card}>
      <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
        <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
        {to ? (
          <Link to={to} className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF6A00] hover:underline">
            {action || "View all"} <ArrowRight className="h-3 w-3" />
          </Link>
        ) : null}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

const Empty = ({ children }) => <p className="py-6 text-center text-sm text-gray-400">{children}</p>;

/** Where a booking has got to, in one line. */
const stageOf = (r) => {
  if (r.status === "awaiting_payment") return { label: "Awaiting payment", tone: "warning" };
  if (r.status === "lost") return { label: "Closed", tone: "neutral" };
  if (r.contract === "accepted") return { label: "Contract accepted", tone: "success" };
  if (r.contract === "sent") return { label: "Quote sent", tone: "info" };
  if (r.contract === "rejected") return { label: "Declined", tone: "danger" };
  if (r.quote === "submitted") return { label: "Quote to review", tone: "warning" };
  if (r.visitStage === "report_submitted") return { label: "Report in", tone: "info" };
  if (r.visitStage) return { label: "Visit in progress", tone: "info" };
  if (["no_contractors", "unassigned", "awaiting_admin"].includes(r.dispatch)) return { label: "Needs a contractor", tone: "danger" };
  return { label: "Finding contractor", tone: "warning" };
};

/** The AMC office's home screen: what needs doing now, how bookings are moving, and the money. */
export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    amcAdminApi
      .getDashboard()
      .then((d) => alive && setData(d))
      .catch((e) => toast.error(errorMessage(e, "Could not load the dashboard")))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, []);

  if (loading) {
    return (
      <div className={CN_ADMIN_PAGE_CLASS}>
        <PageHeader eyebrow="AMC · Overview" title="Dashboard" description="How your AMC business is doing today." />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-gray-100" />)}
        </div>
        <div className="h-64 animate-pulse rounded-xl bg-gray-100" />
      </div>
    );
  }
  if (!data) {
    return (
      <div className={CN_ADMIN_PAGE_CLASS}>
        <PageHeader eyebrow="AMC · Overview" title="Dashboard" />
        <Empty>The dashboard could not be loaded.</Empty>
      </div>
    );
  }

  const { requests: rq, money, visits, contractors, trend, recentRequests, quotesToReview, upcomingVisits, newContractors } = data;

  const attention = [
    { n: rq.toReviewQuote, label: "Quotations to review", icon: FileSignature, to: `${P}/quotations`, tone: "amber" },
    { n: rq.needsAssignment, label: "Bookings need a contractor", icon: ClipboardCheck, to: `${P}/requests`, tone: "red" },
    { n: contractors.pending, label: "New contractor requests", icon: UserPlus, to: `${P}/contractor-requests`, tone: "blue" },
    { n: visits.overdue, label: "Overdue maintenance visits", icon: CalendarCheck, to: `${P}/visits`, tone: "red" },
    { n: contractors.approvedNoLocation, label: "Contractors without a location", icon: MapPinOff, to: `${P}/contractors`, tone: "amber" },
  ].filter((a) => a.n > 0);

  const toneClass = {
    amber: "border-amber-200 bg-amber-50 text-amber-900",
    red: "border-red-200 bg-red-50 text-red-900",
    blue: "border-blue-200 bg-blue-50 text-blue-900",
  };

  const pipeline = [
    { label: "Awaiting payment", n: rq.awaitingPayment, color: "bg-gray-400" },
    { label: "Finding a contractor", n: rq.findingContractor, color: "bg-amber-400" },
    { label: "Visit in progress", n: rq.visitInProgress, color: "bg-blue-500" },
    { label: "Quotation to review", n: rq.toReviewQuote, color: "bg-orange-500" },
    { label: "Waiting for the customer", n: rq.awaitingCustomer, color: "bg-violet-500" },
    { label: "Contract accepted", n: rq.accepted, color: "bg-emerald-500" },
    { label: "Declined by customer", n: rq.declined, color: "bg-red-400" },
  ];
  const maxPipe = Math.max(1, ...pipeline.map((p) => p.n));
  const maxTrend = Math.max(1, ...trend.map((t) => t.requests));

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="AMC · Overview"
        title="Dashboard"
        description="Bookings, quotations, maintenance visits and contractors at a glance."
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={ClipboardCheck} label="Bookings" value={rq.total} hint={`${rq.newThisMonth} new this month`} />
        <Kpi icon={IndianRupee} label="Contract value" value={shortMoney(money.contractValue)} hint={`${money.contracts} active contract${money.contracts === 1 ? "" : "s"}`} tone="green" />
        <Kpi icon={CalendarCheck} label="Visits in 7 days" value={visits.upcomingWeek} hint={`${visits.scheduled} scheduled in all`} tone="blue" />
        <Kpi icon={Users} label="Contractors" value={contractors.approved} hint={`${contractors.pending} waiting for approval`} tone="violet" />
      </div>

      {/* What needs the office now */}
      <section className={`${card} p-4`}>
        <h2 className="text-sm font-semibold text-gray-900">Needs your attention</h2>
        {attention.length === 0 ? (
          <p className="mt-2 flex items-center gap-2 text-sm text-emerald-700">
            <CheckCircle2 className="h-4 w-4" /> All clear — nothing is waiting on you.
          </p>
        ) : (
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {attention.map((a) => (
              <Link key={a.label} to={a.to} className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 transition-shadow hover:shadow-sm ${toneClass[a.tone]}`}>
                <span className="text-2xl font-bold tabular-nums">{a.n}</span>
                <span className="min-w-0 flex-1 text-sm font-medium leading-tight">{a.label}</span>
                <a.icon className="h-4 w-4 shrink-0 opacity-70" />
              </Link>
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Booking pipeline" to={`${P}/requests`}>
          <ul className="space-y-2.5">
            {pipeline.map((p) => (
              <li key={p.label}>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-600">{p.label}</span>
                  <span className="font-semibold tabular-nums text-gray-900">{p.n}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-100">
                  <div className={`h-full rounded-full ${p.color}`} style={{ width: `${(p.n / maxPipe) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Bookings, last 6 months">
          <div className="flex h-44 items-end gap-3">
            {trend.map((t) => (
              <div key={t.month} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                <span className="text-xs font-semibold tabular-nums text-gray-700">{t.requests}</span>
                <div className="w-full max-w-[2.75rem] rounded-t-md bg-[#FF6A00]/80" style={{ height: `${Math.max(4, (t.requests / maxTrend) * 100)}%` }} />
                <span className="text-[11px] text-gray-500">{t.label}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-gray-100 pt-3 text-center">
            <div>
              <p className="text-xs text-gray-500">Visit fees paid</p>
              <p className="text-sm font-semibold tabular-nums text-gray-900">{fullMoney(money.visitFees)}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Collected</p>
              <p className="text-sm font-semibold tabular-nums text-gray-900">{fullMoney(money.collected)}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Still to collect</p>
              <p className="text-sm font-semibold tabular-nums text-gray-900">{fullMoney(money.outstanding)}</p>
            </div>
          </div>
        </Section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Quotations waiting for you" to={`${P}/quotations`} action="Review">
          {quotesToReview.length === 0 ? (
            <Empty>No quotation is waiting for approval.</Empty>
          ) : (
            <ul className="divide-y divide-gray-100">
              {quotesToReview.map((q) => (
                <li key={q.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-gray-900">{q.customer}</p>
                    <p className="truncate text-xs text-gray-500">{q.plan} · {q.city} · {q.reference}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold tabular-nums text-gray-900">{fullMoney(q.total)}</p>
                    <p className="text-[11px] text-gray-400">{q.submittedAt ? dateTime(q.submittedAt) : ""}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Upcoming maintenance visits" to={`${P}/visits`}>
          {upcomingVisits.length === 0 ? (
            <Empty>No visits are scheduled.</Empty>
          ) : (
            <ul className="divide-y divide-gray-100">
              {upcomingVisits.map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-gray-900">{v.plan}</p>
                    <p className="truncate text-xs text-gray-500">
                      Visit {v.sequence} of {v.totalVisits} · {v.city || "—"} · {v.contractor || "no contractor"}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold text-gray-900">{shortDate(v.dueDate)}</p>
                    {v.overdue ? <StatusBadge tone="danger" label="Overdue" /> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="New contractor requests" to={`${P}/contractor-requests`} action="Review">
          {newContractors.length === 0 ? (
            <Empty>No contractor is waiting for approval.</Empty>
          ) : (
            <ul className="divide-y divide-gray-100">
              {newContractors.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-gray-900">{c.businessName}</p>
                    <p className="truncate text-xs text-gray-500">{c.ownerName} · {c.phone}{c.city ? ` · ${c.city}` : ""}</p>
                  </div>
                  <div className="shrink-0 text-right text-xs text-gray-500">
                    <p>{c.submittedAt ? shortDate(c.submittedAt) : ""}</p>
                    {!c.hasLocation ? <p className="font-semibold text-amber-600">No location</p> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Recent bookings" to={`${P}/requests`}>
          {recentRequests.length === 0 ? (
            <Empty>No bookings yet.</Empty>
          ) : (
            <ul className="divide-y divide-gray-100">
              {recentRequests.map((r) => {
                const st = stageOf(r);
                return (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-gray-900">{r.customer}</p>
                      <p className="truncate text-xs text-gray-500">{r.plan} · {r.city} · {r.reference}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <StatusBadge tone={st.tone} label={st.label} />
                      <p className="mt-0.5 text-[11px] text-gray-400">{shortDate(r.createdAt)}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Link to={`${P}/services`} className={`${card} flex items-center gap-3 p-3.5 hover:shadow-sm`}>
          <Wrench className="h-5 w-5 text-gray-500" />
          <div><p className="text-sm font-semibold text-gray-900">Services &amp; rate cards</p><p className="text-xs text-gray-500">Set what each kind of work costs</p></div>
        </Link>
        <Link to={`${P}/packages`} className={`${card} flex items-center gap-3 p-3.5 hover:shadow-sm`}>
          <ClipboardCheck className="h-5 w-5 text-gray-500" />
          <div><p className="text-sm font-semibold text-gray-900">Plans</p><p className="text-xs text-gray-500">Silver, Gold, Platinum</p></div>
        </Link>
        <Link to={`${P}/settings`} className={`${card} flex items-center gap-3 p-3.5 hover:shadow-sm`}>
          <AlertTriangle className="h-5 w-5 text-gray-500" />
          <div><p className="text-sm font-semibold text-gray-900">Settings</p><p className="text-xs text-gray-500">Dispatch radius and quotation defaults</p></div>
        </Link>
      </div>
    </div>
  );
}
