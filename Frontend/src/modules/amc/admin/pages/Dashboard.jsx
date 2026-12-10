import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  AlertTriangle, ArrowRight, Award, CalendarCheck, CheckCircle2, ClipboardCheck, FileSignature,
  IndianRupee, MapPinOff, Plus, Ticket, TrendingDown, TrendingUp, UserPlus, Users, Wrench,
} from "lucide-react";
import { PageHeader, StatusBadge } from "@/shared/components/admin";
import amcAdminApi from "../services/amcAdminApi";
import { dateTime, fullMoney, shortDate, shortMoney } from "@/modules/construction/shared/format";
import { CN_ADMIN_PAGE_CLASS } from "@/modules/construction/admin/utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
const P = "/admin/amc";

const card = "rounded-xl border border-gray-200 bg-white";

function Kpi({ icon: Icon, label, value, hint, tone = "orange", extra }) {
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
          {extra}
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

/** "+12% vs last month" in green/red; hidden when there is nothing to compare with. */
function Delta({ now, before }) {
  if (!before) return now ? <p className="mt-1 text-xs font-medium text-emerald-600">New this month</p> : null;
  const pct = Math.round(((now - before) / before) * 100);
  const up = pct >= 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <p className={`mt-1 inline-flex items-center gap-1 text-xs font-semibold ${up ? "text-emerald-600" : "text-red-600"}`}>
      <Icon className="h-3.5 w-3.5" /> {up ? "+" : ""}{pct}% vs last month
    </p>
  );
}

function Initial({ name }) {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-orange-50 text-sm font-bold text-[#FF6A00]">
      {(name || "?").trim().charAt(0).toUpperCase()}
    </span>
  );
}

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
  const [month, setMonth] = useState(null);
  const [params, setParams] = useSearchParams();
  const tab = params.get("view") === "bookings" ? "bookings" : "plans";

  useEffect(() => {
    let alive = true;
    amcAdminApi
      .getDashboard()
      .then((d) => alive && setData(d))
      .catch((e) => toast.error(errorMessage(e, "Could not load the dashboard")))
      .finally(() => alive && setLoading(false));
    const now = new Date();
    amcAdminApi
      .getFinanceSummary({ from: new Date(now.getFullYear(), now.getMonth(), 1).toISOString() })
      .then((d) => alive && setMonth(d))
      // An employee without finance access simply does not see the money strip.
      .catch(() => {});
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

  const m = data.membership;
  const attention = [
    { n: m.members.toQuote, label: "Inspections waiting for a price", icon: FileSignature, to: `${P}/members?tab=to_quote`, tone: "amber" },
    { n: m.members.needsContractor, label: "Plans need a contractor", icon: ClipboardCheck, to: `${P}/members?tab=needs_contractor`, tone: "red" },
    { n: m.members.expiringSoon, label: "Plans expiring in 30 days", icon: CalendarCheck, to: `${P}/members`, tone: "amber" },
    { n: m.members.unpaid, label: "Plans waiting for payment", icon: IndianRupee, to: `${P}/members`, tone: "blue" },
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
  const maxRevenue = Math.max(1, ...m.trend.map((t) => t.revenue));
  const maxSold = Math.max(1, ...m.topPlans.map((p) => p.sold));

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="AMC · Overview"
        title="Dashboard"
        description="Memberships, revenue and day-to-day service work in one place."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to={`${P}/members`} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
              <Ticket className="h-4 w-4" /> Members
            </Link>
            <Link to={`${P}/memberships/new`} className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF6A00] px-3 py-2 text-sm font-semibold text-white hover:bg-[#e65f00]">
              <Plus className="h-4 w-4" /> New membership plan
            </Link>
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={Ticket} label="Active members" value={m.members.active} hint={`${m.members.totalSold} plan${m.members.totalSold === 1 ? "" : "s"} sold in all`} />
        <Kpi
          icon={IndianRupee}
          label="Revenue this month"
          value={shortMoney(m.revenue.thisMonth)}
          hint={`${fullMoney(m.revenue.total)} all time`}
          tone="green"
          extra={<Delta now={m.revenue.thisMonth} before={m.revenue.lastMonth} />}
        />
        <Kpi icon={Award} label="Plans on sale" value={m.plans.live} hint={m.plans.hidden ? `${m.plans.hidden} hidden from customers` : "All plans visible"} tone="violet" />
        <Kpi
          icon={CalendarCheck}
          label="Visits used"
          value={`${m.visits.used}/${m.visits.available}`}
          hint="Across all active plans"
          tone="blue"
          extra={
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
              <div className="h-full rounded-full bg-blue-500" style={{ width: `${m.visits.available ? Math.round((m.visits.used / m.visits.available) * 100) : 0}%` }} />
            </div>
          }
        />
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

      {month ? (
        <Section title="Money this month" to={`${P}/finance/overview?range=month`} action="Open finance">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["Received", month.totals.collected, "transactions?range=month&kind=payment", "text-emerald-700"],
              ["Refunded", month.totals.refunded, "refunds?range=month", "text-red-600"],
              ["GST to pay", month.totals.gst, "gst?range=month", "text-violet-700"],
              ["Your earning", month.totals.earning, "overview?range=month", "text-gray-900"],
            ].map(([label, value, path, color]) => (
              <Link key={label} to={`${P}/finance/${path}`} className="rounded-lg bg-gray-50 px-3 py-3 hover:bg-gray-100">
                <p className="text-xs text-gray-500">{label}</p>
                <p className={`text-xl font-bold tabular-nums ${color}`}>{fullMoney(value)}</p>
              </Link>
            ))}
          </div>
        </Section>
      ) : null}

      <div className="flex gap-1 border-b border-gray-200">
        {[["plans", "Memberships & plans"], ["bookings", "Bookings & contractors"]].map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setParams(key === "plans" ? {} : { view: key }, { replace: true })}
            className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold ${tab === key ? "border-[#FF6A00] text-[#FF6A00]" : "border-transparent text-gray-500 hover:text-gray-800"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "plans" ? (
      <>
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <Section title="Membership revenue, last 6 months" to={`${P}/members`} action="Members">
            <div className="flex h-48 items-end gap-3">
              {m.trend.map((t) => (
                <div key={t.month} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                  <span className="text-xs font-semibold tabular-nums text-gray-700">{t.revenue ? shortMoney(t.revenue) : "—"}</span>
                  <div
                    className={`w-full max-w-[3rem] rounded-t-md ${t.revenue ? "bg-[#FF6A00]" : "bg-gray-100"}`}
                    style={{ height: `${Math.max(4, (t.revenue / maxRevenue) * 100)}%` }}
                    title={`${t.sold} sold`}
                  />
                  <span className="text-[11px] text-gray-500">{t.label}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-gray-100 pt-3 text-center">
              <div><p className="text-xs text-gray-500">Sold this month</p><p className="text-sm font-semibold tabular-nums text-gray-900">{m.revenue.soldThisMonth}</p></div>
              <div><p className="text-xs text-gray-500">Expired plans</p><p className="text-sm font-semibold tabular-nums text-gray-900">{m.members.expired}</p></div>
              <div><p className="text-xs text-gray-500">Last month</p><p className="text-sm font-semibold tabular-nums text-gray-900">{fullMoney(m.revenue.lastMonth)}</p></div>
            </div>
          </Section>
        </div>

        <div className="lg:col-span-2">
          <Section title="Best-selling plans" to={`${P}/memberships`} action="Plans">
            {m.topPlans.length === 0 ? (
              <Empty>No plan has been sold yet.</Empty>
            ) : (
              <ul className="space-y-3.5">
                {m.topPlans.map((p) => (
                  <li key={p.name}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="truncate font-medium text-gray-800">{p.name}</span>
                      <span className="ml-3 shrink-0 text-xs text-gray-500">{p.sold} sold · <b className="text-gray-900">{shortMoney(p.revenue)}</b></span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-gray-100">
                      <div className="h-full rounded-full bg-[#FF6A00]" style={{ width: `${(p.sold / maxSold) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Recent members" to={`${P}/members`}>
          {m.recentMembers.length === 0 ? (
            <Empty>No one has bought a plan yet.</Empty>
          ) : (
            <ul className="divide-y divide-gray-100">
              {m.recentMembers.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <Initial name={r.customer} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-gray-900">{r.customer || "Customer"}</p>
                    <p className="truncate text-xs text-gray-500">{r.plan}{r.phone ? ` · ${r.phone}` : ""}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold tabular-nums text-gray-900">{fullMoney(r.amount)}</p>
                    <p className="text-[11px] text-gray-400">{r.paidAt ? shortDate(r.paidAt) : ""}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Expiring in 30 days" to={`${P}/members`}>
          {m.expiring.length === 0 ? (
            <Empty>No plan is about to expire.</Empty>
          ) : (
            <ul className="divide-y divide-gray-100">
              {m.expiring.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <Initial name={r.customer} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-gray-900">{r.customer || "Customer"}</p>
                    <p className="truncate text-xs text-gray-500">{r.plan}{r.phone ? ` · ${r.phone}` : ""}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <StatusBadge tone={r.daysLeft <= 7 ? "danger" : "warning"} label={`${r.daysLeft} day${r.daysLeft === 1 ? "" : "s"} left`} />
                    <p className="mt-0.5 text-[11px] text-gray-400">{shortDate(r.endsAt)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      </>
      ) : (
      <>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={ClipboardCheck} label="Bookings" value={rq.total} hint={`${rq.newThisMonth} new this month`} />
        <Kpi icon={IndianRupee} label="Contract value" value={shortMoney(money.contractValue)} hint={`${money.contracts} active contract${money.contracts === 1 ? "" : "s"}`} tone="green" />
        <Kpi icon={CalendarCheck} label="Visits in 7 days" value={visits.upcomingWeek} hint={`${visits.scheduled} scheduled in all`} tone="blue" />
        <Kpi icon={Users} label="Contractors" value={contractors.approved} hint={`${contractors.pending} waiting for approval`} tone="violet" />
      </div>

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

      </>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Link to={`${P}/memberships`} className={`${card} flex items-center gap-3 p-3.5 hover:shadow-sm`}>
          <Award className="h-5 w-5 text-gray-500" />
          <div><p className="text-sm font-semibold text-gray-900">Membership plans</p><p className="text-xs text-gray-500">Silver, Gold, Diamond boxes</p></div>
        </Link>
        <Link to={`${P}/services`} className={`${card} flex items-center gap-3 p-3.5 hover:shadow-sm`}>
          <Wrench className="h-5 w-5 text-gray-500" />
          <div><p className="text-sm font-semibold text-gray-900">Services</p><p className="text-xs text-gray-500">What each kind of work includes</p></div>
        </Link>
        <Link to={`${P}/settings`} className={`${card} flex items-center gap-3 p-3.5 hover:shadow-sm`}>
          <AlertTriangle className="h-5 w-5 text-gray-500" />
          <div><p className="text-sm font-semibold text-gray-900">Settings</p><p className="text-xs text-gray-500">Dispatch radius and quotation defaults</p></div>
        </Link>
      </div>
    </div>
  );
}
