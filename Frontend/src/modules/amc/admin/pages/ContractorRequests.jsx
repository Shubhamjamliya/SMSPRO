import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { ExternalLink, FileCheck2, MapPin, Phone, UserPlus } from "lucide-react";
import { PageHeader, AdminTable, StatusBadge } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import amcAdminApi from "../services/amcAdminApi";
import { dateTime } from "@/modules/construction/shared/format";
import { CN_ADMIN_PAGE_CLASS } from "@/modules/construction/admin/utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
const PAGE_SIZE = 20;

const TABS = [
  { value: "pending_approval", label: "Waiting for approval" },
  { value: "onboarding", label: "Still registering" },
  { value: "rejected", label: "Sent back" },
];

const BUSINESS_TYPE = {
  individual: "Individual", proprietorship: "Proprietorship", partnership: "Partnership",
  pvt_ltd: "Private limited", llp: "LLP", other: "Other",
};

/**
 * Contractors who have registered and are waiting for the office. Open one to read their documents,
 * verify them and approve — only approved contractors with a base location are offered bookings.
 */
export default function ContractorRequests() {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, totalPages: 1 });
  const [tab, setTab] = useState("pending_approval");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    amcAdminApi
      .getContractors({ status: tab, page, limit: PAGE_SIZE })
      .then((r) => { if (alive) { setRows(r.rows); setMeta(r.meta); } })
      .catch((e) => toast.error(errorMessage(e, "Could not load contractor requests")))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [tab, page]);

  const tabClass = (active) =>
    "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors " +
    (active ? "border-[#FF6A00] bg-[#FFF3EB] text-[#FF6A00]" : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50");

  const reviewPath = (row) => `/admin/construction/contractors/${row._id || row.id}`;

  const docsCell = (row) => {
    const total = row.documentCount || 0;
    const ok = row.verifiedDocumentCount || 0;
    if (!total) return <span className="text-xs font-semibold text-amber-600">No documents</span>;
    return (
      <span className={`inline-flex items-center gap-1 text-xs font-semibold ${ok === total ? "text-emerald-600" : "text-amber-600"}`}>
        <FileCheck2 className="h-3.5 w-3.5" /> {ok} of {total} verified
      </span>
    );
  };

  const locationCell = (row) => row.baseLocation ? (
    <div className="max-w-xs">
      <p className="line-clamp-2 text-sm text-gray-900">{row.baseLocation.address}</p>
      <a href={`https://www.google.com/maps/search/?api=1&query=${row.baseLocation.lat},${row.baseLocation.lng}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF6A00] hover:underline">
        <MapPin className="h-3 w-3" /> Map <ExternalLink className="h-3 w-3" />
      </a>
    </div>
  ) : <span className="text-xs font-semibold text-amber-600">Not pinned</span>;

  const columns = [
    {
      key: "name",
      header: "Contractor",
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-gray-900">{row.businessName}</p>
          <p className="truncate text-xs text-gray-500">{row.ownerName} · {BUSINESS_TYPE[row.businessType] || row.businessType}</p>
        </div>
      ),
    },
    {
      key: "contact",
      header: "Contact",
      cell: (row) => (
        <div className="text-sm">
          {row.phone ? <a href={`tel:${row.phone}`} className="inline-flex items-center gap-1 text-[#FF6A00] hover:underline"><Phone className="h-3 w-3" />{row.phone}</a> : "—"}
          {row.email ? <p className="truncate text-xs text-gray-500">{row.email}</p> : null}
        </div>
      ),
    },
    {
      key: "work",
      header: "Work",
      cell: (row) => (
        <div className="max-w-[12rem] text-xs text-gray-600">
          <p className="line-clamp-2">{(row.trades || []).map((t) => t.name).filter(Boolean).join(", ") || "—"}</p>
          <p className="text-gray-400">{row.yearsExperience || 0} yrs experience</p>
        </div>
      ),
    },
    { key: "location", header: "Works from", cell: locationCell },
    { key: "docs", header: "Documents", cell: docsCell },
    {
      key: "submitted",
      header: "Registered",
      cell: (row) => <span className="text-xs text-gray-600">{dateTime(row.submittedAt || row.createdAt)}</span>,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (row) => (
        <Link to={reviewPath(row)}>
          <Button size="sm" variant={row.status === "pending_approval" ? undefined : "outline"}>
            {row.status === "pending_approval" ? "Review & approve" : "View"}
          </Button>
        </Link>
      ),
    },
  ];

  const renderMobileCard = (row) => (
    <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-gray-900">{row.businessName}</p>
          <p className="text-xs text-gray-500">{row.ownerName} · {row.phone}</p>
        </div>
        <StatusBadge tone="warning" label={dateTime(row.submittedAt || row.createdAt)} />
      </div>
      <div className="mt-2 space-y-1">
        {locationCell(row)}
        {docsCell(row)}
      </div>
      <div className="mt-3 border-t border-gray-200/80 pt-2">
        <Link to={reviewPath(row)}>
          <Button size="sm" className="h-8 w-full text-xs">{row.status === "pending_approval" ? "Review & approve" : "View"}</Button>
        </Link>
      </div>
    </div>
  );

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="AMC · Contractors"
        title="Contractor Requests"
        description="New contractors who have registered. Check their documents and base location, then approve — only approved contractors with a base location are offered bookings."
      />

      <div className="flex gap-2 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button key={t.value} type="button" className={tabClass(tab === t.value)} onClick={() => { setTab(t.value); setPage(1); }}>
            {t.label}{tab === t.value ? ` (${meta.total})` : ""}
          </button>
        ))}
      </div>

      <AdminTable
        columns={columns}
        data={rows}
        loading={loading}
        skeletonRows={5}
        getRowId={(row) => row._id || row.id}
        renderMobileCard={renderMobileCard}
        pagination={{ page: meta.page, totalPages: meta.totalPages, total: meta.total, pageSize: PAGE_SIZE, onPageChange: setPage }}
        emptyState={{
          icon: <UserPlus className="h-10 w-10" />,
          title: tab === "pending_approval" ? "No contractor is waiting for approval" : "Nothing here",
          description: "New registrations from the contractor app appear here as soon as they are submitted.",
        }}
      />
    </div>
  );
}
