import { useCallback, useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import constructionAdminApi from "../services/adminApi";
import { CN_ADMIN_PAGE_CLASS, CN_ADMIN_SELECT_CLASS } from "../utils/adminTheme";
import { fullMoney } from "../../shared/format";

import SelectBox from "../components/SelectBox";
/**
 * BRD A9 — reports.
 *
 * Every table here is built to support one decision: where the business is
 * actually working. Gross value and revenue are deliberately separate columns
 * — the platform earns commission, not contract value — showing ₹2 crore of
 * building work as "revenue" would overstate the business by more than an
 * order of magnitude.
 */
const TABS = [
  ["periods", "By month"],
  ["contractors", "Contractors"],
  ["delays", "Delays"],
];

export default function Reports() {
  const [tab, setTab] = useState("periods");
  const [days, setDays] = useState(90);
  const [segment, setSegment] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const api = {
        periods: constructionAdminApi.getPeriodReport,
        contractors: constructionAdminApi.getContractorReport,
        delays: constructionAdminApi.getDelayReport,
      }[tab];
      setData(await api({ days, segment: tab === "periods" && segment ? segment : undefined }));
    } catch (err) {
      setError(err?.response?.data?.message || "Could not build that report");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [tab, days, segment]);

  useEffect(() => { load(); }, [load]);

  const columns = useMemo(() => COLUMNS[tab] || [], [tab]);
  const rows = data?.rows || [];

  /**
   * CSV export.
   *
   * The whole point of a report is that someone takes it into a meeting, and a
   * spreadsheet is where these numbers actually get argued about. Built from
   * the same rows on screen, so the file can never disagree with the table.
   */
  const downloadCsv = () => {
    const header = columns.map((c) => c.label).join(",");
    const body = rows.map((r) => columns
      .map((c) => {
        const raw = c.raw ? c.raw(r) : r[c.key];
        const text = raw == null ? "" : String(raw);
        return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
      })
      .join(",")).join("\n");

    const totalLine = tab === "periods" && data?.totals
      ? `\n${columns.map((c) => (c.key === "month" ? "Total" : c.totalKey ? data.totals[c.totalKey] ?? "" : "")).join(",")}`
      : "";
    const blob = new Blob([`${header}\n${body}${totalLine}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `construction-${tab}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Reports</h1>
          <p className="mt-1 text-sm text-gray-500">
            Where the demand is, and how much of it converts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tab === "periods" ? (
            <SelectBox
              value={segment}
              onChange={(e) => setSegment(e.target.value)}
              className={`w-auto ${CN_ADMIN_SELECT_CLASS}`}
            >
              <option value="">All project types</option>
              <option value="residential">Residential</option>
              <option value="commercial">Commercial</option>
              <option value="budget_service">Budget friendly</option>
              <option value="amc">AMC</option>
            </SelectBox>
          ) : null}
          <SelectBox
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className={`w-auto ${CN_ADMIN_SELECT_CLASS}`}
          >
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
            <option value={180}>Last 6 months</option>
            <option value={365}>Last year</option>
          </SelectBox>
          <button
            type="button"
            onClick={downloadCsv}
            disabled={rows.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
          >
            <Download className="h-4 w-4" /> CSV
          </button>
        </div>
      </header>

      <div className="mb-4 flex flex-wrap gap-1 border-b border-gray-200">
        {TABS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={`relative px-4 py-2.5 text-sm font-medium transition ${
              tab === value ? "text-gray-900" : "text-gray-500 hover:text-gray-700"
            }`}
          >
            {label}
            {tab === value && (
              <span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-gray-900" />
            )}
          </button>
        ))}
      </div>

      {error && (
        <p className="mb-4 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>
      )}

      {tab === "periods" && data?.totals && !loading ? (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Stat label="Bookings" value={data.totals.bookings} note="Paid site visit requests" />
            <Stat label="Projects started" value={data.totals.projects} />
            <Stat label="Contract value" value={fullMoney(data.totals.grossValue)} note={`Average ${fullMoney(data.totals.averageProjectValue)} a project`} />
            <Stat label="Paid out to contractors" value={fullMoney(data.totals.released)} />
            <Stat label="Commission earned" value={fullMoney(data.totals.revenue)} tone="text-emerald-700" note="What the platform keeps" />
          </div>

          <div className="mb-4 grid gap-4 lg:grid-cols-2">
            <MonthChart rows={rows} />
            <Funnel funnel={data.funnel} />
          </div>
        </>
      ) : null}

      {tab === "delays" && data?.summary && (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat
            label="On time"
            value={`${data.summary.onTimeRate}%`}
            tone={data.summary.onTimeRate >= 80 ? "text-emerald-700" : "text-amber-700"}
          />
          <Stat label="Late stages" value={data.summary.lateStages} tone="text-rose-700" />
          <Stat
            label="Average delay"
            value={`${data.summary.averageDaysLate} days`}
            tone="text-gray-900"
          />
          <Stat
            label="Value held up"
            value={fullMoney(data.summary.valueDelayed)}
            tone="text-amber-700"
            note="Late and still unfinished"
          />
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[48rem] text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                {columns.map((c) => (
                  <th
                    key={c.key}
                    className={`px-4 py-3 font-medium ${c.align === "right" ? "text-right" : ""}`}
                  >
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                [0, 1, 2, 3].map((i) => (
                  <tr key={i}>
                    <td colSpan={columns.length} className="px-4 py-4">
                      <div className="h-4 animate-pulse rounded bg-gray-100" />
                    </td>
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="px-4 py-12 text-center text-gray-500">
                    Nothing in this period.
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => (
                  <tr key={r.contractorId || r.city || r.service || r.month || r.stageId || i}>
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        className={`px-4 py-3 ${c.align === "right" ? "text-right" : ""} ${
                          c.tone ? c.tone(r) : "text-gray-700"
                        }`}
                      >
                        {c.render ? c.render(r) : (r[c.key] ?? "—")}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
            {tab === "periods" && data?.totals && rows.length > 0 && !loading ? (
              <tfoot className="border-t-2 border-gray-200 bg-gray-50 font-semibold text-gray-900">
                <tr>
                  {columns.map((c) => (
                    <td key={c.key} className={`px-4 py-3 ${c.align === "right" ? "text-right" : ""}`}>
                      {c.key === "month" ? "Total" : c.totalKey ? (c.money ? fullMoney(data.totals[c.totalKey]) : data.totals[c.totalKey]) : ""}
                    </td>
                  ))}
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
      </div>

      {data?.from && (
        <p className="mt-3 text-xs text-gray-400">
          {new Date(data.from).toLocaleDateString("en-IN")} to{" "}
          {new Date(data.to).toLocaleDateString("en-IN")}. Commission earned is what the
          platform keeps from contractors, not the contract value.
        </p>
      )}
    </div>
  );
}

const money = (key) => ({
  key,
  align: "right",
  render: (r) => fullMoney(r[key]),
  raw: (r) => r[key],
});

const COLUMNS = {
  periods: [
    { key: "month", label: "Month", render: (r) => monthLabel(r.month), raw: (r) => monthLabel(r.month) },
    { key: "bookings", label: "Bookings", align: "right", totalKey: "bookings" },
    { key: "projects", label: "Projects", align: "right", totalKey: "projects" },
    { ...money("grossValue"), label: "Contract value", totalKey: "grossValue", money: true },
    { ...money("released"), label: "Paid out", totalKey: "released", money: true },
    { ...money("revenue"), label: "Commission earned", totalKey: "revenue", money: true },
  ],
  contractors: [
    { key: "businessName", label: "Contractor" },
    {
      key: "trustScore",
      label: "Score",
      align: "right",
      render: (r) => (r.trustScore == null ? "New" : r.trustScore),
      raw: (r) => (r.trustScore == null ? "New" : r.trustScore),
    },
    {
      key: "rating",
      label: "Rating",
      align: "right",
      render: (r) => (r.totalRatings > 0 ? `${r.rating} (${r.totalRatings})` : "—"),
      raw: (r) => r.rating,
    },
    { key: "projects", label: "Projects", align: "right" },
    { key: "completed", label: "Completed", align: "right" },
    {
      key: "disputesUpheld",
      label: "Complaints",
      align: "right",
      tone: (r) => (r.disputesUpheld > 0 ? "text-rose-700 font-medium" : "text-gray-400"),
      render: (r) => (r.disputes > 0 ? `${r.disputesUpheld}/${r.disputes}` : "—"),
      raw: (r) => r.disputesUpheld,
    },
    { ...money("grossValue"), label: "Contract value" },
  ],
  delays: [
    { key: "stage", label: "Stage" },
    { key: "projectNumber", label: "Project" },
    { key: "contractor", label: "Contractor" },
    {
      key: "daysLate",
      label: "Days late",
      align: "right",
      tone: () => "text-rose-700 font-medium",
    },
    {
      key: "finished",
      label: "State",
      render: (r) => (r.finished ? "Finished late" : "Still outstanding"),
      raw: (r) => (r.finished ? "finished late" : "outstanding"),
    },
    { ...money("amount"), label: "Amount" },
  ],
};

function Stat({ label, value, tone = "text-gray-900", note }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`mt-1 text-xl font-semibold ${tone}`}>{value}</p>
      {note && <p className="mt-0.5 text-[11px] leading-tight text-gray-400">{note}</p>}
    </div>
  );
}

const monthLabel = (key) => {
  const [year, month] = String(key).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
};

/** Money in a short form for a chart label: 86,65,310 -> 86.7L, 2,50,00,000 -> 2.5Cr. */
const short = (n) => {
  const v = Number(n) || 0;
  if (v >= 10000000) return `₹${(v / 10000000).toFixed(1)}Cr`;
  if (v >= 100000) return `₹${(v / 100000).toFixed(1)}L`;
  if (v >= 1000) return `₹${(v / 1000).toFixed(0)}k`;
  return `₹${v}`;
};

/** Contract value and commission earned per month, as plain bars: no chart library for two series. */
function MonthChart({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r.grossValue));
  const empty = rows.every((r) => !r.grossValue && !r.revenue);
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-semibold text-gray-900">Month by month</p>
        <div className="flex gap-3 text-[11px] text-gray-500">
          <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-sky-400" /> Contract value</span>
          <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Commission</span>
        </div>
      </div>
      {empty ? (
        <p className="py-10 text-center text-sm text-gray-400">No projects started in this period.</p>
      ) : (
        <div className="flex h-44 items-end gap-3">
          {rows.map((r) => (
            <div key={r.month} className="flex min-w-0 flex-1 flex-col items-center gap-1" title={`${monthLabel(r.month)}: ${fullMoney(r.grossValue)} contract value, ${fullMoney(r.revenue)} commission`}>
              <span className="text-[10px] font-medium text-gray-500">{r.grossValue ? short(r.grossValue) : ""}</span>
              <div className="flex h-32 w-full items-end justify-center gap-1">
                <div className="w-1/2 max-w-[22px] rounded-t bg-sky-400" style={{ height: `${(r.grossValue / max) * 100}%`, minHeight: r.grossValue ? 3 : 0 }} />
                <div className="w-1/2 max-w-[22px] rounded-t bg-emerald-500" style={{ height: `${(r.revenue / max) * 100}%`, minHeight: r.revenue ? 3 : 0 }} />
              </div>
              <span className="text-[10px] text-gray-500">{monthLabel(r.month).replace(" 20", " ’")}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** How far this period's bookings got: booked, visited, quoted, accepted, started. */
function Funnel({ funnel }) {
  const steps = [
    ["Booked", funnel.bookings, "Paid site visit requests"],
    ["Site report in", funnel.reportsIn, "The contractor has visited"],
    ["Quotation sent", funnel.quotesSent, "The customer has a price"],
    ["Quotation accepted", funnel.accepted, "The customer said yes"],
    ["Project started", funnel.projectsStarted, "Money is in escrow"],
  ];
  const top = Math.max(1, funnel.bookings);
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <p className="mb-3 text-sm font-semibold text-gray-900">How demand converts</p>
      {funnel.bookings === 0 ? (
        <p className="py-10 text-center text-sm text-gray-400">No bookings in this period.</p>
      ) : (
        <ul className="space-y-2.5">
          {steps.map(([label, count, hint], i) => {
            const pct = Math.round((count / top) * 100);
            return (
              <li key={label} title={hint}>
                <div className="mb-0.5 flex items-baseline justify-between text-xs">
                  <span className="font-medium text-gray-700">{label}</span>
                  <span className="tabular-nums text-gray-500">
                    <span className="font-semibold text-gray-900">{count}</span>
                    {i > 0 ? ` · ${pct}% of bookings` : ""}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-gray-100">
                  <div className="h-full rounded-full bg-[#FF6A00]" style={{ width: `${Math.max(pct, count ? 2 : 0)}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
