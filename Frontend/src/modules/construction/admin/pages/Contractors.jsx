import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Eye, HardHat, MapPin, Search, ShieldAlert, Star } from "lucide-react";
import { PageHeader, AdminTable, StatusBadge } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import Input from "@/shared/components/ui/Input";
import constructionAdminApi from "../services/adminApi";
import { CN_ADMIN_PAGE_CLASS } from "../utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

const STATUS_LABEL = {
  onboarding: "Registering",
  pending_approval: "Awaiting review",
  approved: "Approved",
  rejected: "Rejected",
};
/** StatusBadge has no alias for `pending_approval`, so map tone + label here. */
const STATUS_TONE = {
  onboarding: "info",
  pending_approval: "warning",
  approved: "success",
  rejected: "danger",
};

/**
 * The views of the register, as tabs with their counts. `status` and `view` are what the server
 * is asked for; "Expiring documents" and "Suspended" are not plain statuses, so they are views.
 */
const TABS = [
  { key: "pending_approval", label: "Awaiting review", status: "pending_approval", sort: "oldest", count: (s) => s.pendingApproval, tone: "warn", always: true },
  { key: "approved", label: "Approved", status: "approved", count: (s) => s.approved, always: true },
  { key: "onboarding", label: "Still registering", status: "onboarding", count: (s) => s.onboarding },
  { key: "expiring", label: "Expiring documents", view: "expiring", count: (s) => s.contractorsWithExpiringDocuments, tone: "bad" },
  { key: "suspended", label: "Suspended", view: "suspended", count: (s) => s.suspended },
  { key: "rejected", label: "Rejected", status: "rejected", count: (s) => s.rejected },
  { key: "all", label: "All", count: (s) => s.all ?? 0, always: true },
];

const tabStyle = (tab, active, count) => {
  if (active) return "border-[#FF6A00] bg-[#FFF3EB] text-[#FF6A00]";
  if (count > 0 && tab.tone === "warn") return "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100";
  if (count > 0 && tab.tone === "bad") return "border-red-200 bg-red-50 text-red-700 hover:bg-red-100";
  return "border-gray-200 bg-white text-gray-600 hover:bg-gray-50";
};

const initials = (name = "") =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";

const daysSince = (date) => (date ? Math.floor((Date.now() - new Date(date).getTime()) / 86400000) : null);

/**
 * BRD A2 / A4 — the contractor approval queue and full register.
 *
 * Opens on applications awaiting review, because that is the queue your team
 * actually works. Rows surface document counts so it is obvious at a glance
 * whether an application is ready to decide on.
 */
export default function Contractors() {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  // Unset until the counts are in: the page opens on the queue only when something is waiting there.
  const [tab, setTab] = useState(null);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ total: 0, page: 1, totalPages: 1 });

  const loadStats = useCallback(async () => {
    const s = await constructionAdminApi.getContractorStats().catch(() => null);
    if (s) {
      setStats(s);
      setTab((current) => current ?? (s.pendingApproval > 0 ? "pending_approval" : "all"));
    } else {
      setTab((current) => current ?? "all");
    }
  }, []);

  useEffect(() => { loadStats(); }, [loadStats]);

  // A search waits a moment after typing before asking the server.
  useEffect(() => {
    const timer = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const active = TABS.find((t) => t.key === tab);

  const load = useCallback(async () => {
    if (!active) return;
    setLoading(true);
    try {
      const list = await constructionAdminApi.getContractors({
        status: active.status,
        view: active.view,
        sort: active.sort,
        search: query || undefined,
        page,
        limit: 20,
      });
      setRows(list.rows);
      setMeta(list.meta);
    } catch (error) {
      toast.error(errorMessage(error, "Could not load contractors"));
    } finally {
      setLoading(false);
    }
  }, [active, query, page]);

  useEffect(() => { load(); }, [load]);

  const pickTab = (next) => {
    setTab(next);
    setPage(1);
  };

  const open = (row) => navigate(`/admin/construction/contractors/${row._id}`);

  const columns = [
    {
      key: "businessName",
      header: "Contractor",
      cell: (row) => (
        <div className="flex min-w-0 items-center gap-3">
          {row.profileImage ? (
            <img src={row.profileImage} alt="" className="h-9 w-9 shrink-0 rounded-full border border-gray-200 object-cover" />
          ) : (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FFF3EB] text-xs font-bold text-[#FF6A00]">
              {initials(row.businessName || row.ownerName)}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate font-semibold text-gray-900">{row.businessName}</p>
            <p className="truncate text-xs text-gray-500">
              {row.contractorCode ? `${row.contractorCode} · ` : ""}
              {row.ownerName}
            </p>
            <a
              href={`tel:${row.phone}`}
              onClick={(e) => e.stopPropagation()}
              className="text-xs text-[#FF6A00] hover:underline"
            >
              {row.phone}
            </a>
          </div>
        </div>
      ),
    },
    {
      key: "trades",
      header: "Work and area",
      cell: (row) => {
        const trades = row.trades?.length
          ? row.trades.map((t) => t.name).filter(Boolean).join(", ") || `${row.trades.length} trades`
          : "—";
        const area = row.baseLocation?.city || row.serviceAreas?.slice(0, 2).join(", ") || "";
        return (
          <div className="min-w-0 text-xs">
            <p className="text-gray-700">{trades}</p>
            {area ? (
              <p className="mt-0.5 flex items-center gap-1 text-gray-500">
                <MapPin className="h-3 w-3 shrink-0" /> {area}
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "rating",
      header: "Rating",
      cell: (row) =>
        row.totalRatings > 0 ? (
          <div className="text-xs">
            <p className="flex items-center gap-1 font-semibold text-gray-900">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              {Number(row.rating).toFixed(1)}
              <span className="font-normal text-gray-400">({row.totalRatings})</span>
            </p>
            <p className="text-gray-500">{row.completedProjects || 0} projects done</p>
          </div>
        ) : (
          <span className="text-xs text-gray-400">
            {row.completedProjects ? `${row.completedProjects} projects done` : "No ratings yet"}
          </span>
        ),
    },
    {
      key: "documents",
      header: "Documents",
      align: "center",
      cell: (row) => {
        // Verification rests on these: an application with unverified or expired
        // documents cannot be approved, so say so before your team opens it.
        if (!row.documentCount) {
          return <span className="text-xs font-medium text-gray-400">None</span>;
        }
        return (
          <div className="text-xs">
            <span className="font-semibold tabular-nums text-gray-900">{row.verifiedDocumentCount}</span>
            <span className="text-gray-400"> / {row.documentCount} verified</span>
            {row.expiredDocumentCount > 0 ? (
              <p className="mt-0.5 inline-flex items-center gap-1 font-medium text-red-600">
                <ShieldAlert className="h-3 w-3" />
                {row.expiredDocumentCount} expired
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => (
        <div>
          <StatusBadge status={row.status} tone={STATUS_TONE[row.status]} label={STATUS_LABEL[row.status]} />
          {row.isActive === false ? (
            <p className="mt-1 text-[11px] font-semibold text-red-600">Suspended</p>
          ) : null}
        </div>
      ),
    },
    {
      key: "submittedAt",
      header: "Submitted",
      cell: (row) => {
        const waiting = row.status === "pending_approval" ? daysSince(row.submittedAt) : null;
        return (
          <div className="text-xs">
            <p className="text-gray-500">{row.submittedAt ? new Date(row.submittedAt).toLocaleDateString("en-IN") : "—"}</p>
            {waiting !== null ? (
              <p className={waiting >= 3 ? "font-semibold text-amber-700" : "text-gray-400"}>
                {waiting === 0 ? "today" : `waiting ${waiting} day${waiting === 1 ? "" : "s"}`}
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (row) => (
        <Button variant={row.status === "pending_approval" ? "primary" : "outline"} size="sm" onClick={(e) => { e.stopPropagation(); open(row); }}>
          <Eye className="mr-1.5 h-3.5 w-3.5" /> {row.status === "pending_approval" ? "Review" : "View"}
        </Button>
      ),
    },
  ];

  const renderMobileCard = (row) => (
    <button
      type="button"
      onClick={() => navigate(`/admin/construction/contractors/${row._id}`)}
      className="w-full rounded-xl border border-gray-200 bg-gray-50/60 p-3 text-left"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-gray-900">{row.businessName}</p>
          <p className="mt-0.5 truncate text-xs text-gray-500">
            {row.ownerName} · {row.phone}
          </p>
        </div>
        <StatusBadge status={row.status} tone={STATUS_TONE[row.status]} label={STATUS_LABEL[row.status]} />
      </div>
      <p className="mt-2 text-xs text-gray-600">
        {row.verifiedDocumentCount}/{row.documentCount} documents verified
        {row.expiredDocumentCount ? ` · ${row.expiredDocumentCount} expired` : ""}
      </p>
    </button>
  );

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="Construction"
        title="Contractors"
        description="Review new applications and keep track of everyone who works on the platform. Verify licences before a contractor receives any work."
      />

      <div className="flex gap-2 overflow-x-auto pb-1">
        {TABS.map((t) => {
          const count = stats ? t.count(stats) : null;
          const isActive = tab === t.key;
          if (!t.always && !isActive && !count) return null;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => pickTab(t.key)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${tabStyle(t, isActive, count)}`}
            >
              {t.label}
              {count !== null ? <span className="ml-1.5 tabular-nums opacity-70">{count}</span> : null}
            </button>
          );
        })}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <Input
          className="pl-9"
          placeholder="Search by business, owner, code or phone…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <AdminTable
        columns={columns}
        data={rows}
        loading={loading}
        skeletonRows={6}
        getRowId={(row) => row._id}
        onRowClick={open}
        renderMobileCard={renderMobileCard}
        pagination={{
          page: meta.page,
          totalPages: meta.totalPages,
          total: meta.total,
          pageSize: 20,
          onPageChange: setPage,
        }}
        emptyState={{
          icon: <HardHat className="h-10 w-10" />,
          title: tab === "pending_approval" ? "Nothing waiting for review" : "No contractors match",
          description:
            tab === "pending_approval"
              ? `Applications appear here as soon as contractors submit them.${stats?.approved ? ` ${stats.approved} contractors are already approved.` : ""}`
              : query
                ? "Try a different search, or another tab."
                : "Nobody is in this view right now.",
        }}
      />
    </div>
  );
}
