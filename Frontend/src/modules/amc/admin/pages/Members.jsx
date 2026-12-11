import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Search, Ticket } from "lucide-react";
import { PageHeader, AdminTable, StatusBadge } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import amcAdminApi from "../services/amcAdminApi";
import { tierTheme } from "../../shared/serviceIcons";
import { shortDate, fullMoney } from "@/modules/construction/shared/format";
import { CN_ADMIN_PAGE_CLASS } from "@/modules/construction/admin/utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
const PAGE_SIZE = 20;

const TABS = [
  { value: "active", label: "Active" },
  { value: "needs_contractor", label: "Needs contractor" },
  { value: "to_quote", label: "Price to send" },
  { value: "expired", label: "Expired" },
  { value: "pending", label: "Not paid" },
  { value: "cancelled", label: "Cancelled" },
  { value: "all", label: "All" },
];

const STATUS = {
  active: { tone: "success", label: "Active" },
  expired: { tone: "neutral", label: "Expired" },
  pending_payment: { tone: "warning", label: "Not paid" },
  cancelled: { tone: "danger", label: "Cancelled" },
};

/** How much of the term is gone — the office's quick read on "is this about to lapse". */
function Validity({ row }) {
  if (row.status === "pending_payment") return <span className="text-xs text-slate-400">Starts once paid</span>;
  const pct = row.totalDays ? Math.min(100, Math.round(((row.totalDays - row.daysLeft) / row.totalDays) * 100)) : 100;
  return (
    <div className="min-w-[8rem]">
      <p className="text-xs font-semibold text-slate-800">
        {row.status === "expired" ? "Ended" : "Ends"} {shortDate(row.endsAt)}
      </p>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full ${row.status === "expired" ? "bg-slate-400" : row.daysLeft <= 30 ? "bg-amber-500" : "bg-emerald-500"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {row.status === "active" ? (
        <p className={`mt-0.5 text-[11px] ${row.daysLeft <= 30 ? "font-semibold text-amber-700" : "text-slate-500"}`}>
          {row.daysLeft} day{row.daysLeft === 1 ? "" : "s"} left
        </p>
      ) : null}
    </div>
  );
}

/**
 * Everyone who has bought a membership plan: who, what, until when, and how many visits
 * are left. Expired is worked out from the end date, so the tab is always current.
 */
export default function Members() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const wanted = params.get("tab");
  const [tab, setTab] = useState(TABS.some((t) => t.value === wanted) ? wanted : "active");
  const [rows, setRows] = useState([]);
  const [counts, setCounts] = useState({});
  const [meta, setMeta] = useState({ total: 0, page: 1, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const open = (row) => navigate(`/admin/amc/members/${row.id}`);

  // Wait for a pause in typing so each keystroke is not a request.
  useEffect(() => {
    const t = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await amcAdminApi.getSubscriptions({
        status: tab === "all" ? undefined : tab,
        search: query || undefined,
        page,
        limit: PAGE_SIZE,
      });
      setRows(data.rows);
      setMeta(data.meta);
      setCounts(data.counts);
    } catch (error) {
      toast.error(errorMessage(error, "Could not load the members"));
    } finally {
      setLoading(false);
    }
  }, [tab, query, page]);

  useEffect(() => {
    load();
  }, [load]);

  const columns = [
    {
      key: "customer",
      header: "Customer",
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-slate-900">{row.contact?.name || "—"}</p>
          <p className="truncate text-xs text-slate-500">{row.contact?.phone}{row.site?.city ? ` · ${row.site.city}` : ""}</p>
        </div>
      ),
    },
    {
      key: "plan",
      header: "Plan",
      cell: (row) => {
        const theme = tierTheme(row.plan?.tier);
        return (
          <div className="flex items-center gap-2.5">
            <span className={`h-8 w-8 shrink-0 rounded-lg bg-gradient-to-br ${theme.head}`} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">{row.plan?.name}</p>
              {row.bookingType !== "membership" ? (
                <p className="text-[11px] font-semibold text-[#FF6A00]">{row.bookingType === "inspection" ? "Inspection" : "Single service"}</p>
              ) : null}
              <p className="text-xs text-slate-500">{fullMoney(row.plan?.price)} · {row.plan?.durationMonths} mo</p>
            </div>
          </div>
        );
      },
    },
    { key: "validity", header: "Validity", cell: (row) => <Validity row={row} /> },
    {
      key: "visits",
      header: "Visits used",
      align: "center",
      cell: (row) => (
        <span className="text-sm font-semibold text-slate-800">
          {row.visitsUsed}<span className="text-slate-400"> / {row.visitsTotal}</span>
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      align: "center",
      cell: (row) => (
        <div className="space-y-1">
          <StatusBadge {...(STATUS[row.status] || { tone: "neutral", label: row.status })} />
          {row.needsContractor?.length ? <p className="text-[11px] font-semibold text-red-600">Needs contractor</p> : null}
          {row.money?.refunded > 0 ? <p className="text-[11px] font-semibold text-red-600">{fullMoney(row.money.refunded)} refunded</p> : null}
        </div>
      ),
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (row) => (
        <Button variant="outline" size="sm" onClick={() => open(row)}>Open</Button>
      ),
    },
  ];

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="AMC memberships"
        title="Members and bookings"
        description="Memberships, single-service plans and inspections customers have booked — validity, visits and what needs you."
      />

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex rounded-xl bg-slate-100 p-1">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => { setTab(t.value); setPage(1); }}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                tab === t.value ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {t.label}
              {counts[t.value] != null ? <span className="ml-1.5 text-xs text-slate-400">{counts[t.value]}</span> : null}
            </button>
          ))}
        </div>
        <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, city or plan"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
      </div>

      <AdminTable
        columns={columns}
        data={rows}
        loading={loading}
        getRowId={(row) => row.id}
        onRowClick={open}
        pagination={{
          page: meta.page,
          totalPages: meta.totalPages,
          total: meta.total,
          pageSize: PAGE_SIZE,
          onPageChange: setPage,
        }}
        emptyState={{
          icon: <Ticket className="h-10 w-10" />,
          title: query ? "No member matches that search" : "No members here yet",
          description: query
            ? "Try a different name, phone number or city."
            : "When a customer buys a membership plan they appear here with their visits and validity.",
        }}
      />
    </div>
  );
}
