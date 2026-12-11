import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Download, Search } from "lucide-react";
import { AdminTable, PageHeader, StatusBadge } from "@/shared/components/admin";
import { CN_ADMIN_PAGE_CLASS } from "@/modules/construction/admin/utils/adminTheme";
import { fullMoney, shortDate } from "@/modules/construction/shared/format";
import amcAdminApi from "../../services/amcAdminApi";
import { DateRangeBar, card, downloadCsv, errorMessage, useDateRange } from "./shared";

const KINDS = {
  payment: { label: "Payment", tone: "success", sign: "+", color: "text-emerald-700" },
  refund: { label: "Refund", tone: "danger", sign: "−", color: "text-red-600" },
  payout: { label: "Paid to contractor", tone: "info", sign: "−", color: "text-blue-700" },
};
const TABS = [["", "All"], ["payment", "Payments"], ["refund", "Refunds"], ["payout", "Contractor payments"]];
const SOURCES = [
  ["", "All sources"],
  ["membership", "Memberships"],
  ["plan", "Single plans"],
  ["inspection", "Inspection fees"],
  ["site_visit", "Site-visit fees"],
  ["contract", "Maintenance contracts"],
  ["contractor_fee", "Contractor job fees"],
];

/** Every rupee in and out. The Refunds page is the same list held to refunds only. */
export default function FinanceTransactions({ refundsOnly = false }) {
  const range = useDateRange();
  const [params] = useSearchParams();
  const kind = refundsOnly ? "refund" : params.get("kind") || "";
  const source = params.get("source") || "";

  const [search, setSearch] = useState("");
  const [needle, setNeedle] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const { from, to } = range.query;

  useEffect(() => {
    const timer = setTimeout(() => setNeedle(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => { setPage(1); }, [from, to, kind, source, needle, limit]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    amcAdminApi
      .listFinanceTransactions({ from, to, kind, source, search: needle, page, limit })
      .then((d) => alive && setData(d))
      .catch((e) => alive && toast.error(errorMessage(e, "Could not load the transactions")))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [from, to, kind, source, needle, page, limit]);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const all = await amcAdminApi.listFinanceTransactions({ from, to, kind, source, search: needle, page: 1, limit: 5000 });
      if (!all.rows.length) return toast.error("There is nothing to export");
      downloadCsv(`amc-${refundsOnly ? "refunds" : "transactions"}-${new Date().toISOString().slice(0, 10)}.csv`, [
        ["Date", "Reference", "Type", "Source", "Name", "Phone", "For", "Note", "Method", "Amount", "GST %", "GST"],
        ...all.rows.map((r) => [
          shortDate(r.date), r.reference, KINDS[r.kind].label, r.sourceLabel, r.customer, r.phone, r.label, r.note,
          r.method, r.amount, r.gstPercent, r.gst,
        ]),
      ]);
      if (all.total > all.rows.length) toast.warning(`Only the newest ${all.rows.length} of ${all.total} were exported. Choose a shorter period.`);
    } catch (e) {
      toast.error(errorMessage(e, "Could not export"));
    } finally {
      setExporting(false);
    }
  };

  const columns = [
    { key: "date", header: "Date", cell: (r) => <span className="whitespace-nowrap">{shortDate(r.date)}</span> },
    {
      key: "customer",
      header: refundsOnly ? "Refunded to" : "Name",
      cell: (r) => (
        <div>
          <p className="font-semibold">{r.customer || "Customer"}</p>
          <p className="text-xs text-muted-foreground">{r.phone}</p>
        </div>
      ),
    },
    {
      key: "label",
      header: "For",
      cell: (r) => (
        <div className="max-w-xs">
          <p className="truncate font-medium" title={r.label}>{r.label}</p>
          <p className="truncate text-xs text-muted-foreground" title={r.note}>
            {r.sourceLabel} · <Link to={r.link} className="text-[#FF6A00] hover:underline">{r.reference}</Link>
            {r.note ? ` · ${r.note}` : ""}
          </p>
        </div>
      ),
    },
    ...(refundsOnly ? [] : [{ key: "kind", header: "Type", cell: (r) => <StatusBadge tone={KINDS[r.kind].tone} label={KINDS[r.kind].label} /> }]),
    { key: "method", header: refundsOnly ? "Returned to" : "Method" },
    {
      key: "gst",
      header: "GST inside",
      align: "right",
      cell: (r) => (r.kind === "payout" ? "—" : <span className="tabular-nums">{fullMoney(r.gst)}</span>),
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      cell: (r) => <span className={`whitespace-nowrap font-bold tabular-nums ${KINDS[r.kind].color}`}>{KINDS[r.kind].sign} {fullMoney(r.amount)}</span>,
    },
  ];

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="AMC · Finance"
        title={refundsOnly ? "Refunds" : "Transactions"}
        description={refundsOnly
          ? "Money given back, with the reason and the GST reversed with it."
          : "Every payment, refund and contractor payment, newest first."}
        actions={
          <button type="button" onClick={exportCsv} disabled={exporting} className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF6A00] px-3 py-2 text-sm font-semibold text-white hover:bg-[#e65f00] disabled:opacity-60">
            <Download className="h-4 w-4" /> {exporting ? "Exporting…" : "Export CSV"}
          </button>
        }
      />
      <DateRangeBar range={range} />

      <div className={`${card} flex flex-col gap-3 p-3 lg:flex-row lg:items-center lg:justify-between`}>
        {refundsOnly ? <span className="text-sm font-semibold text-gray-900">All refunds</span> : (
          <div className="flex flex-wrap gap-1">
            {TABS.map(([key, label]) => (
              <button key={key || "all"} type="button" onClick={() => range.set({ kind: key })} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${kind === key ? "bg-orange-50 text-[#FF6A00]" : "text-gray-600 hover:bg-gray-100"}`}>
                {label}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          <select aria-label="Source" value={source} onChange={(e) => range.set({ source: e.target.value })} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700">
            {SOURCES.map(([key, label]) => <option key={key || "all"} value={key}>{label}</option>)}
          </select>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, phone, plan or #ref" className="w-full rounded-lg border border-gray-200 py-2 pl-8 pr-3 text-sm sm:w-64" />
          </div>
        </div>
      </div>

      {kind && data ? (
        <p className="text-sm text-gray-600">
          {data.total} {data.total === 1 ? "entry" : "entries"} · total <b className="text-gray-900">{fullMoney(data.sums.amount)}</b>
          {kind !== "payout" ? <> · GST inside <b className="text-gray-900">{fullMoney(data.sums.gst)}</b></> : null}
        </p>
      ) : null}

      <AdminTable
        columns={columns}
        data={data?.rows || []}
        loading={loading}
        getRowId={(r) => r.id}
        emptyState={{
          title: refundsOnly ? "No refunds" : "No transactions",
          description: "Nothing matches this period and filter.",
        }}
        pagination={data && data.total > 0 ? {
          page,
          totalPages: data.totalPages,
          total: data.total,
          pageSize: limit,
          onPageChange: setPage,
          onPageSizeChange: setLimit,
        } : undefined}
      />
    </div>
  );
}
