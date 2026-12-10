import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download } from "lucide-react";
import { PageHeader } from "@/shared/components/admin";
import { CN_ADMIN_PAGE_CLASS } from "@/modules/construction/admin/utils/adminTheme";
import { fullMoney, shortDate } from "@/modules/construction/shared/format";
import amcAdminApi from "../../services/amcAdminApi";
import { DateRangeBar, card, downloadCsv, errorMessage, monthLabel, td, th, useDateRange } from "./shared";

const COLUMNS = [
  ["net", "Sales after refunds"],
  ["taxable", "Value before GST"],
  ["gstCollected", "GST collected"],
  ["gstReversed", "GST returned"],
  ["gst", "GST to pay"],
];

function GstTable({ title, firstHeading, rows, total }) {
  return (
    <section className={`${card} overflow-hidden`}>
      <h2 className="border-b border-gray-100 px-4 py-3 text-sm font-semibold text-gray-900">{title}</h2>
      {rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-400">No sales in this period.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px]">
            <thead className="bg-gray-50">
              <tr>
                <th className={`${th} text-left`}>{firstHeading}</th>
                {COLUMNS.map(([key, label]) => <th key={key} className={`${th} text-right`}>{label}</th>)}
              </tr>
            </thead>
            <tbody>
              {[...rows, { key: "total", label: "Total", ...total }].map((row) => (
                <tr key={row.key} className={`border-t border-gray-100 ${row.key === "total" ? "bg-gray-50 font-bold" : ""}`}>
                  <td className={td}>{row.label}</td>
                  {COLUMNS.map(([key]) => (
                    <td key={key} className={`${td} text-right ${key === "gst" ? "font-bold" : ""}`}>{fullMoney(row[key])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** GST by where it was charged and by month, plus the rate itself. */
export default function GstReport() {
  const range = useDateRange();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rate, setRate] = useState("");
  const [saving, setSaving] = useState(false);
  const [version, setVersion] = useState(0);
  const { from, to } = range.query;

  useEffect(() => {
    let alive = true;
    setLoading(true);
    amcAdminApi
      .getFinanceSummary({ from, to })
      .then((d) => {
        if (!alive) return;
        setData(d);
        setRate(String(d.gstPercent));
      })
      .catch((e) => toast.error(errorMessage(e, "Could not load the GST report")))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [from, to, version]);

  const saveRate = async (event) => {
    event.preventDefault();
    const value = Number(rate);
    if (rate === "" || !(value >= 0 && value <= 50)) return toast.error("GST must be between 0 and 50%");
    setSaving(true);
    try {
      await amcAdminApi.saveSettings({ payout: { taxPercent: value } });
      toast.success(`GST is now ${value}% on new sales`);
      setVersion((v) => v + 1);
    } catch (e) {
      toast.error(errorMessage(e, "Could not save the GST rate"));
    } finally {
      setSaving(false);
    }
  };

  const sources = data?.bySource.filter((s) => s.collected || s.refunded) || [];
  const months = data?.byMonth.filter((m) => m.collected || m.refunded).map((m) => ({ ...m, key: m.month, label: monthLabel(m.month) })) || [];

  const exportSummary = () => {
    const line = (r) => [r.label, ...COLUMNS.map(([key]) => r[key])];
    const headings = COLUMNS.map(([, label]) => label);
    downloadCsv(`amc-gst-summary-${new Date().toISOString().slice(0, 10)}.csv`, [
      ["Period", range.label],
      [],
      ["Source", ...headings],
      ...sources.map(line),
      line({ label: "Total", ...data.totals }),
      [],
      ["Month", ...headings],
      ...months.map(line),
    ]);
  };

  const exportEntries = async () => {
    try {
      const all = await amcAdminApi.listFinanceTransactions({ from, to, page: 1, limit: 5000 });
      const rows = all.rows.filter((r) => r.kind !== "payout");
      if (!rows.length) return toast.error("There is nothing to export");
      downloadCsv(`amc-gst-entries-${new Date().toISOString().slice(0, 10)}.csv`, [
        ["Date", "Reference", "Type", "Source", "Name", "Phone", "For", "Amount", "GST %", "Value before GST", "GST"],
        ...rows.map((r) => {
          const sign = r.kind === "refund" ? -1 : 1;
          return [
            shortDate(r.date), r.reference, r.kind === "refund" ? "Refund" : "Payment", r.sourceLabel, r.customer, r.phone,
            r.label, sign * r.amount, r.gstPercent, sign * Math.round((r.amount - r.gst) * 100) / 100, sign * r.gst,
          ];
        }),
      ]);
      if (all.total > all.rows.length) toast.warning("The period is too long to export in one file. Choose a shorter one.");
    } catch (e) {
      toast.error(errorMessage(e, "Could not export"));
    }
  };

  const button = "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold";

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="AMC · Finance"
        title="GST report"
        description="GST charged on every kind of AMC sale, and how much was reversed on refunds."
        actions={data ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={exportEntries} className={`${button} border border-gray-200 bg-white text-gray-700 hover:bg-gray-50`}>
              <Download className="h-4 w-4" /> Every entry
            </button>
            <button type="button" onClick={exportSummary} className={`${button} bg-[#FF6A00] text-white hover:bg-[#e65f00]`}>
              <Download className="h-4 w-4" /> Summary
            </button>
          </div>
        ) : null}
      />
      <DateRangeBar range={range} />

      {loading && !data ? (
        <div className="h-48 animate-pulse rounded-xl bg-gray-100" />
      ) : !data ? (
        <p className="py-8 text-center text-sm text-gray-400">The report could not be loaded.</p>
      ) : (
        <div className={`space-y-4 ${loading ? "opacity-60" : ""}`}>
          <form onSubmit={saveRate} className={`${card} flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between`}>
            <div className="max-w-xl">
              <h2 className="text-sm font-semibold text-gray-900">GST rate</h2>
              <p className="mt-0.5 text-xs text-gray-500">
                GST is counted as already included in your prices, so the customer pays the same. A new rate applies to sales
                from now on; earlier sales keep the rate they were made at.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input type="number" min={0} max={50} step="0.5" aria-label="GST rate in percent" value={rate} onChange={(e) => setRate(e.target.value)} className="w-24 rounded-lg border border-gray-200 px-3 py-2 text-sm" />
              <span className="text-sm text-gray-500">%</span>
              <button type="submit" disabled={saving || rate === String(data.gstPercent)} className={`${button} bg-gray-900 text-white disabled:opacity-40`}>
                {saving ? "Saving…" : "Save rate"}
              </button>
            </div>
          </form>

          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ["GST collected", data.totals.gstCollected, "On payments received", "text-gray-900"],
              ["GST returned", data.totals.gstReversed, "Reversed with refunds", "text-red-600"],
              ["GST to pay", data.totals.gst, "Collected minus returned", "text-violet-700"],
            ].map(([label, value, hint, color]) => (
              <div key={label} className={`${card} p-4`}>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p>
                <p className={`mt-1.5 text-2xl font-bold tabular-nums ${color}`}>{fullMoney(value)}</p>
                <p className="text-xs text-gray-500">{hint}</p>
              </div>
            ))}
          </div>

          <GstTable title="GST by source" firstHeading="Source" rows={sources} total={data.totals} />
          <GstTable title="GST month by month" firstHeading="Month" rows={months} total={data.totals} />
        </div>
      )}
    </div>
  );
}
