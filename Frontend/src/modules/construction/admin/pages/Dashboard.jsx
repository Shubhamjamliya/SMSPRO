import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight, ArrowUpRight, Briefcase, CheckCircle2, ClipboardList,
  HardHat, Package, PiggyBank, RefreshCw, ShieldCheck, Users, Wallet,
} from "lucide-react";
import constructionAdminApi from "../services/adminApi";
import { fullMoney, shortDate, shortMoney } from "../../shared/format";

import SelectBox from "../components/SelectBox";
/**
 * BRD A1 — the construction dashboard.
 *
 * "The whole picture at a glance… the screen your operations team will keep open all day."
 *
 * So it is a WORK QUEUE first and a report second. Top to bottom:
 *   1. Four numbers     — bookings, quotations won, money held, commission earned.
 *   2. Needs attention  — ONE list, most urgent first: what will become a phone call if nobody
 *                         touches it today. Items that differ only by project type are merged.
 *   3. Bookings trend   — paid site visits per day, beside a short list of the other pipelines.
 *   4. Everything else  — money, contractors, stages due, top contractors.
 *
 * The booking-to-quotation funnel is a report, not a to-do: it lives on the Reports page.
 *
 * When there is nothing to do the queue says so plainly rather than showing a grid of zeroes.
 */

const BRAND = "#FF6A00";

/** Severity is reserved for the queue: it always ships with a label, never colour alone. */
const SEVERITY = {
  critical: { ring: "border-rose-200 bg-rose-50/50 hover:bg-rose-50/80", dot: "bg-rose-500", count: "text-rose-700", badge: "bg-rose-100/80 text-rose-700", tag: "Urgent" },
  high: { ring: "border-amber-200 bg-amber-50/40 hover:bg-amber-50/70", dot: "bg-amber-500", count: "text-amber-700", badge: "bg-amber-100/80 text-amber-700", tag: "High" },
  medium: { ring: "border-blue-200 bg-blue-50/40 hover:bg-blue-50/70", dot: "bg-blue-500", count: "text-blue-700", badge: "bg-blue-100/80 text-blue-700", tag: "Medium" },
  low: { ring: "border-gray-200 bg-white hover:bg-gray-50", dot: "bg-gray-400", count: "text-gray-700", badge: "bg-gray-100 text-gray-600", tag: "Low" },
};

/** Subtle icon chip tones for neutral white headline cards. */
const TONES = {
  orange: { chip: "bg-orange-50 text-[#FF6A00]" },
  amber: { chip: "bg-amber-50 text-amber-600" },
  violet: { chip: "bg-violet-50 text-violet-600" },
  blue: { chip: "bg-blue-50 text-blue-600" },
  emerald: { chip: "bg-emerald-50 text-emerald-600" },
  teal: { chip: "bg-teal-50 text-teal-600" },
};

const COMPACT_PAGE_CLASS =
  "just-order-theme-scope mx-auto max-w-7xl space-y-5 px-1 py-1 pb-8 sm:px-2 overflow-x-hidden";

const num = (v) => Number(v) || 0;

const SEVERITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };

/**
 * The attention list as one row per thing to do. The server sends "Residential visits need a
 * contractor" and "Commercial visits need a contractor" separately; the person doing the work
 * wants one line that says "2 visits need a contractor (1 residential · 1 commercial)".
 */
const MERGE = {
  needs_contractor: { label: "Visits need a contractor", detail: "Paid for, nobody has taken them", link: "requests" },
  to_quote: { label: "Site reports to quote", detail: "The contractor has visited. The customer is waiting for a price", link: "quotations" },
};

const buildQueue = (attention) => {
  const merged = new Map();
  const rest = [];
  for (const item of attention) {
    const match = /^(residential|commercial)_(needs_contractor|to_quote)$/.exec(item.key);
    if (!match) { rest.push(item); continue; }
    const [, segment, kind] = match;
    const group = merged.get(kind) || { key: kind, count: 0, severity: item.severity, parts: [], best: null };
    group.count += item.count;
    group.parts.push(`${item.count} ${segment}`);
    if (!group.best || item.count > group.best.count) group.best = { count: item.count, segment };
    merged.set(kind, group);
  }
  for (const [kind, g] of merged) {
    const info = MERGE[kind];
    rest.push({
      key: kind,
      label: info.label,
      count: g.count,
      severity: g.severity,
      detail: `${info.detail} · ${g.parts.join(" · ")}`,
      // Open the list that has the most waiting.
      link: `/admin/construction/end-to-end/${g.best.segment}/${info.link}`,
    });
  }
  return rest
    .filter((item) => item.count > 0)
    .sort((a, b) => (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9) || b.count - a.count);
};
const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** "3 online · 1 suspended · 2 awaiting review": only the parts that are not zero. */
const contractorCaption = (c) => {
  if (!c) return "";
  const parts = [
    `${num(c.online)} online`,
    num(c.suspended) ? `${num(c.suspended)} suspended` : "",
    num(c.pendingApproval) ? `${num(c.pendingApproval)} awaiting review` : "",
  ].filter(Boolean);
  return parts.join(" · ");
};

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await constructionAdminApi.getDashboard({ days }));
      setError("");
    } catch (err) {
      setError(err?.response?.data?.message || "Could not load the dashboard");
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  // The screen is kept open all day: refresh quietly every couple of minutes.
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 120000);
    return () => clearInterval(timer);
  }, [load]);

  const packages = data?.packages;
  const totals = packages?.totals;
  const attention = useMemo(() => buildQueue(data?.attention || []), [data]);

  if (loading && !data) {
    return (
      <div className={COMPACT_PAGE_CLASS}>
        <div className="space-y-3">
          <div className="h-9 w-64 animate-pulse rounded-lg bg-gray-100" />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-[74px] animate-pulse rounded-xl bg-gray-100" />
            ))}
          </div>
          <div className="h-36 animate-pulse rounded-xl bg-gray-100" />
        </div>
      </div>
    );
  }

  return (
    <div className={COMPACT_PAGE_CLASS}>
      {/* ------------------------------------------------------------ header */}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#FF6A00]">Construction</p>
          <h1 className="mt-0.5 text-lg font-extrabold tracking-tight text-gray-900 sm:text-[22px]">Operations overview</h1>
          <p className="mt-0.5 text-[12px] leading-snug text-gray-500">
            Site visits, quotations and money — what needs your team today, and how the module is performing.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <SelectBox
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            style={{ minHeight: 0 }}
            className="h-8 min-w-0 rounded-lg border border-gray-200 bg-white px-2.5 text-[12px] font-medium text-gray-700 outline-none focus:border-[#FF6A00] focus:ring-2 focus:ring-[#FF6A00]/20"
            aria-label="Period"
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </SelectBox>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="flex h-8 w-8 min-h-0 items-center justify-center rounded-lg border border-gray-300 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40"
            aria-label="Refresh"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </header>

      {error ? <p className="rounded-lg bg-rose-50 px-3 py-2 text-[12px] text-rose-700">{error}</p> : null}
      {data && !packages ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-900">
          The site visit figures are not in this response. Restart the backend so it serves the latest dashboard, then refresh.
        </p>
      ) : null}

      {/* -------------------------------------------------- the four numbers */}
      <section aria-label="Headline figures">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-3 xl:grid-cols-5">
          <StatCard
            tone="orange" icon={ClipboardList} label="Site visits booked"
            value={num(totals?.inPeriod)}
            caption={`${num(totals?.booked)} all time · last ${data?.periodDays ?? days} days`}
            onClick={() => navigate("/admin/construction/end-to-end/residential/requests")}
          />
          <StatCard
            tone="emerald" icon={CheckCircle2} label="Quotations accepted"
            value={num(totals?.accepted)}
            caption={`${shortMoney(num(totals?.acceptedValue))} won`}
            onClick={() => navigate("/admin/construction/end-to-end/residential/quotations")}
          />
          <StatCard
            tone="teal" icon={PiggyBank} label="Held in escrow"
            value={shortMoney(num(data?.money?.currentlyHeld))}
            caption="Customer funds, not yet released"
            onClick={() => navigate("/admin/construction/payments")}
          />
          <StatCard
            tone="violet" icon={Users} label="Contractors"
            value={`${num(data?.contractors?.active)} active`}
            caption={contractorCaption(data?.contractors)}
            onClick={() => navigate("/admin/construction/contractors")}
          />
          <StatCard
            tone="blue" icon={Wallet} label="Commission earned"
            value={shortMoney(num(data?.money?.commissionEarned))}
            caption="What the platform has kept so far"
            onClick={() => navigate("/admin/construction/reports")}
          />
        </div>
      </section>

      {/* ---------------------------------------------------- needs attention */}
      <section>
        <SectionTitle title="Needs attention" count={attention.length || null} />
        {attention.length === 0 ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
            <p className="text-[12px] text-emerald-900">
              <span className="font-semibold">Nothing waiting</span>
              <span className="text-emerald-800"> — no visits without a contractor, reports to quote, open disputes, or unverified contractors.</span>
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {attention.map((item) => {
              const tone = SEVERITY[item.severity] || SEVERITY.low;
              return (
                <li key={item.key}>
                  <button
                    type="button"
                    onClick={() => navigate(item.link)}
                    className={`group flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition hover:shadow-sm ${tone.ring}`}
                  >
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${tone.dot}`} />
                    <span className={`w-9 shrink-0 text-2xl font-extrabold leading-none tabular-nums ${tone.count}`}>{item.count}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-[13.5px] font-semibold text-gray-900">{item.label}</span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${tone.badge}`}>{tone.tag}</span>
                      </span>
                      <span className="mt-0.5 block text-[12px] leading-snug text-gray-600">
                        {item.detail}
                        {item.amount > 0 ? <span className="ml-2 font-semibold text-rose-700">{fullMoney(item.amount)}</span> : null}
                      </span>
                    </span>
                    <span className="hidden shrink-0 items-center gap-1 text-[12px] font-semibold text-gray-500 group-hover:text-gray-800 sm:flex">
                      Open <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* ---------------------------------------- trend & other pipelines */}
      <section className="grid gap-3 lg:grid-cols-12">
        <div className="flex flex-col lg:col-span-8">
          <SectionTitle title="Site visit bookings" note={`Paid bookings per day, last ${data?.periodDays ?? days} days`} stacked />
          <div className="flex-1 rounded-xl border border-gray-200 bg-white p-3">
            <BookingsChart trend={packages?.trend || []} />
          </div>
        </div>

        <div className="flex flex-col lg:col-span-4">
          <SectionTitle title="Pipeline" note="Other work waiting in the system" stacked />
          <div className="grid flex-1 gap-2 sm:grid-cols-3 lg:grid-cols-1">
            <MiniStat
              icon={Package} label="Budget Friendly requests"
              value={num(data?.budget?.total)}
              note={`${num(data?.budget?.open)} open · ${num(data?.budget?.inPeriod)} new in period`}
              onClick={() => navigate("/admin/construction/budget-friendly/requests")}
            />
            <MiniStat
              icon={Briefcase} label="Material quote requests"
              value={num(data?.materials?.total)}
              note={`${num(data?.materials?.new)} new`}
              onClick={() => navigate("/admin/construction/material-requests")}
            />
            <MiniStat
              icon={HardHat} label="Active projects"
              value={num(data?.projects?.active)}
              note={`${num(data?.projects?.completed)} completed`}
              onClick={() => navigate("/admin/construction/projects")}
            />
          </div>
        </div>
      </section>

      <p className="-mt-1 text-[12px] text-gray-500">
        How far bookings get, from booked to accepted quotation, is on the{" "}
        <button type="button" onClick={() => navigate("/admin/construction/reports")} className="font-semibold text-[#FF6A00] hover:underline">
          Reports page
        </button>.
      </p>

      {/* ---------------------------------------------- money & contractors */}
      <section>
        <div className="flex flex-col">
          <SectionTitle title="Money" note="Held funds are customers' money, not platform revenue" />
          <div className="grid flex-1 grid-cols-2 gap-px overflow-hidden rounded-xl border border-gray-200 bg-gray-100 sm:grid-cols-4">
            <Stat label="Held right now" value={fullMoney(data?.money?.currentlyHeld)} tone="text-blue-700" note="Customer funds in escrow" />
            <Stat label="Released to date" value={fullMoney(data?.money?.totalReleased)} tone="text-emerald-700" />
            <Stat label="Returned to customers" value={fullMoney(data?.money?.totalRefunded)} />
            <Stat label="Visiting fees collected" value={fullMoney(totals?.feesCollected)} tone="text-[#FF6A00]" note="From site visit bookings" />
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------------- lists */}
      <section className="grid gap-3 lg:grid-cols-2">
        <div>
          <SectionTitle title="Stages due in the next week" />
          {(data?.stagesDueSoon || []).length === 0 ? (
            <p className="rounded-xl border border-dashed border-gray-300 bg-white px-3 py-3.5 text-center text-[12px] text-gray-500">
              Nothing falls due this week.
            </p>
          ) : (
            <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
              {data.stagesDueSoon.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => s.projectId && navigate(`/admin/construction/projects/${s.projectId}`)}
                    className="flex min-h-0 w-full items-center justify-between gap-2.5 px-3 py-2 text-left hover:bg-gray-50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[12.5px] font-medium text-gray-900">{s.name}</span>
                      <span className="block truncate text-[11px] text-gray-500">
                        {s.projectNumber} · due {shortDate(s.targetDate)}
                      </span>
                    </span>
                    <span className="shrink-0 text-[12.5px] font-semibold tabular-nums text-gray-700">{fullMoney(s.amount)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <SectionTitle title="Top contractors by value" />
          {(data?.topContractors || []).length === 0 ? (
            <p className="rounded-xl border border-dashed border-gray-300 bg-white px-3 py-3.5 text-center text-[12px] text-gray-500">
              No completed projects yet.
            </p>
          ) : (
            <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
              {data.topContractors.map((c, i) => (
                <li key={c.contractorId}>
                  <button
                    type="button"
                    onClick={() => navigate(`/admin/construction/contractors/${c.contractorId}`)}
                    className="flex min-h-0 w-full items-center justify-between gap-2.5 px-3 py-2 text-left hover:bg-gray-50"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-[11px] font-bold text-gray-600">
                        {i + 1}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[12.5px] font-medium text-gray-900">{c.businessName}</span>
                        <span className="block truncate text-[11px] text-gray-500">
                          {c.projects} completed{c.rating > 0 ? ` · ${c.rating.toFixed(1)}★` : ""}
                        </span>
                      </span>
                    </span>
                    <span className="shrink-0 text-[12.5px] font-semibold tabular-nums text-gray-700">{fullMoney(c.value)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <p className="text-[11px] text-gray-400">
        {data?.generatedAt ? `Figures as at ${new Date(data.generatedAt).toLocaleString("en-IN")}. ` : ""}
        Computed live from the records — there is no cached rollup to go stale.
      </p>
    </div>
  );
}

/* ================================================================ pieces */

function SectionTitle({ title, note, count, stacked }) {
  return (
    <div className={`mb-2 flex gap-x-2 gap-y-0.5 ${stacked ? "flex-col" : "flex-wrap items-baseline justify-between"}`}>
      <h2 className="flex items-center gap-2 text-[13.5px] font-bold tracking-tight text-gray-900">
        {title}
        {count ? (
          <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-white">{count}</span>
        ) : null}
      </h2>
      {note ? <p className="text-[11px] text-gray-500">{note}</p> : null}
    </div>
  );
}

/** A clean headline metric card that opens the screen where it is worked. */
function StatCard({ tone, icon: Icon, label, value, caption, onClick }) {
  const t = TONES[tone];
  return (
    <button
      type="button"
      onClick={onClick}
      title={caption}
      className="group relative flex h-full min-h-0 flex-col justify-between rounded-xl border border-gray-200 bg-white p-3 text-left transition hover:-translate-y-0.5 hover:border-gray-300 hover:shadow-sm"
    >
      <div className="flex w-full items-center justify-between gap-2">
        <span className="text-xl font-extrabold leading-none tracking-tight tabular-nums text-gray-900">{value}</span>
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${t.chip}`}>
          <Icon className="h-3.5 w-3.5" />
        </span>
      </div>
      <div className="mt-2.5 min-w-0">
        <span className="block truncate text-[11.5px] font-semibold leading-tight text-gray-800">{label}</span>
        <span className="mt-0.5 block truncate text-[10.5px] leading-tight text-gray-500">{caption}</span>
      </div>
      <ArrowUpRight className="pointer-events-none absolute bottom-2 right-2 h-3 w-3 text-gray-400 opacity-0 transition group-hover:opacity-100" />
    </button>
  );
}

function MiniStat({ icon: Icon, label, value, note, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex min-h-0 items-center gap-2.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-left transition hover:border-gray-300 hover:shadow-sm"
    >
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-600">
        <Icon className="h-3.5 w-3.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12px] font-semibold leading-tight text-gray-800">{label}</span>
        <span className="block truncate text-[10.5px] leading-tight text-gray-500">{note}</span>
      </span>
      <span className="shrink-0 text-base font-extrabold tabular-nums text-gray-900">{value}</span>
      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-gray-300 transition group-hover:text-gray-500" />
    </button>
  );
}

function Stat({ label, value, tone = "text-gray-900", note }) {
  return (
    <div className="bg-white px-3 py-2">
      <p className="text-[11px] font-medium text-gray-500">{label}</p>
      <p className={`mt-0.5 text-[15px] font-bold leading-tight tabular-nums ${tone}`}>{value}</p>
      {note ? <p className="mt-0.5 text-[10px] leading-tight text-gray-400">{note}</p> : null}
    </div>
  );
}

/**
 * Bookings per day. One series, so no legend: the section title names it. Thin bars with
 * rounded tops anchored on the baseline, a recessive grid, and only the axis extremes labelled.
 * Each column is a full-height hit target so a short bar is still easy to hover, and a screen
 * reader gets the same numbers as a table.
 */
function BookingsChart({ trend }) {
  const [hover, setHover] = useState(null);

  const { max, ticks } = useMemo(() => {
    const peak = Math.max(0, ...trend.map((d) => d.total));
    // A "nice" ceiling so the top gridline is a round number and small counts do not fill the plot.
    const ceiling = peak <= 4 ? 4 : Math.ceil(peak / 5) * 5;
    return { max: ceiling, ticks: [0, ceiling / 2, ceiling] };
  }, [trend]);

  const total = trend.reduce((s, d) => s + d.total, 0);
  if (!trend.length || total === 0) {
    return (
      <div className="flex h-full min-h-[92px] flex-col items-center justify-center text-center">
        <ClipboardList className="h-5 w-5 text-gray-300" />
        <p className="mt-1 text-[12.5px] font-semibold text-gray-700">No paid bookings in this period</p>
        <p className="mt-0.5 text-[11px] text-gray-500">They appear here as customers book and pay for a site visit.</p>
      </div>
    );
  }

  const labelEvery = trend.length > 45 ? 14 : trend.length > 20 ? 7 : trend.length > 10 ? 3 : 1;
  const active = hover !== null ? trend[hover] : null;

  return (
    <div>
      <div className="mb-2 flex items-baseline gap-1.5">
        <span className="text-lg font-extrabold leading-none tabular-nums text-gray-900">{total}</span>
        <span className="text-[11.5px] font-medium text-gray-500">{total === 1 ? "booking" : "bookings"} in this period</span>
      </div>

      <div className="relative flex gap-2.5">
        {/* y axis: 0, half, top only */}
        <div className="flex h-[88px] flex-col-reverse justify-between text-[9.5px] font-medium tabular-nums text-gray-400">
          {ticks.map((t) => (
            <span key={t} className="leading-none">{t}</span>
          ))}
        </div>

        <div className="relative min-w-0 flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-0 flex h-[88px] flex-col justify-between">
            {ticks.map((t) => (
              <div key={t} className={`border-t ${t === 0 ? "border-gray-300" : "border-dashed border-gray-200"}`} />
            ))}
          </div>

          <div className="relative flex h-[88px] items-end gap-[2px]" onMouseLeave={() => setHover(null)}>
            {trend.map((d, i) => (
              <button
                key={d.date}
                type="button"
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                aria-label={`${shortDate(d.date)}: ${d.total} booking${d.total === 1 ? "" : "s"}`}
                className="group relative flex h-full min-h-0 min-w-0 flex-1 items-end justify-center outline-none"
              >
                <span
                  className="block w-full max-w-[18px] rounded-t-[3px] transition-opacity"
                  style={{
                    height: `${(d.total / max) * 100}%`,
                    minHeight: d.total > 0 ? 3 : 0,
                    backgroundColor: BRAND,
                    opacity: hover === null || hover === i ? 1 : 0.45,
                  }}
                />
              </button>
            ))}
          </div>

          {active ? (
            <div
              className="pointer-events-none absolute -top-2 z-10 -translate-y-full whitespace-nowrap rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[11px] shadow-lg"
              style={{
                left: `${((hover + 0.5) / trend.length) * 100}%`,
                transform: `translate(${hover > trend.length * 0.7 ? "-100%" : hover < trend.length * 0.3 ? "0%" : "-50%"}, -100%)`,
              }}
            >
              <p className="font-bold text-gray-900">{shortDate(active.date)}</p>
              <p className="mt-0.5 text-gray-700">
                Residential <span className="font-semibold tabular-nums">{active.residential}</span>
                {" · "}
                Commercial <span className="font-semibold tabular-nums">{active.commercial}</span>
              </p>
              <p className="text-gray-500">
                Total <span className="font-semibold tabular-nums text-gray-900">{active.total}</span>
              </p>
            </div>
          ) : null}

          <div className="mt-1.5 flex gap-[2px] text-[10px] font-medium text-gray-400">
            {trend.map((d, i) => {
              const isTick = i % labelEvery === 0 && trend.length - 1 - i >= Math.ceil(labelEvery / 2);
              const show = isTick || i === trend.length - 1;
              return (
                <span key={d.date} className="min-w-0 flex-1 whitespace-nowrap text-center">
                  {show
                    ? new Date(`${d.date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })
                    : ""}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {/* The same numbers for screen readers. */}
      <table className="sr-only">
        <caption>Paid site visit bookings per day</caption>
        <thead>
          <tr><th>Date</th><th>Residential</th><th>Commercial</th><th>Total</th></tr>
        </thead>
        <tbody>
          {trend.map((d) => (
            <tr key={d.date}><td>{d.date}</td><td>{d.residential}</td><td>{d.commercial}</td><td>{d.total}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
