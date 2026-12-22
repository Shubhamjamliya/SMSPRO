import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Eye, FileSignature } from "lucide-react";
import { PageHeader, AdminTable, StatusBadge } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import constructionAdminApi from "../services/adminApi";
import { dateTime, fullMoney } from "../../shared/format";
import { CN_ADMIN_PAGE_CLASS } from "../utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

const PAGE_SIZE = 20;

/**
 * A quotation exists once the contractor's site visit report is in. `awaiting` = the report
 * is in and the office has not sent a price yet; the rest follow the quotation's own status.
 */
const TABS = [
  { value: "all", label: "All" },
  { value: "awaiting", label: "To quote" },
  { value: "pending_contractor", label: "With contractor" },
  { value: "sent", label: "Sent" },
  { value: "accepted", label: "Accepted" },
  { value: "rejected", label: "Declined" },
];

const STATE = {
  awaiting: { label: "To quote", tone: "warning" },
  pending_contractor: { label: "With contractor", tone: "warning" },
  sent: { label: "Awaiting customer", tone: "info" },
  accepted: { label: "Accepted", tone: "success" },
  rejected: { label: "Declined", tone: "danger" },
};

const stateOf = (row) => {
  const status = row.contract?.status;
  return !status || status === "none" ? "awaiting" : status;
};

const shortRef = (row) => `#${String(row._id).slice(-6).toUpperCase()}`;

const QUOTATION_TITLE = {
  commercial: "Commercial Quotations",
  budget_service: "Budget Friendly Quotations",
  residential: "Residential Quotations",
  amc: "AMC Quotations",
};

const QUOTATION_SITE_VISIT_LABEL = {
  commercial: "commercial",
  budget_service: "Budget Friendly",
  residential: "residential",
  amc: "AMC inspection",
};

/** Quotations for one segment (see the routes): residential, commercial and budget-friendly each have their own list. */
export default function PackageQuotations({ segment = "residential", api = constructionAdminApi }) {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, totalPages: 1 });
  const [counts, setCounts] = useState({});
  const [tab, setTab] = useState("all");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const load = async () => {
    setLoading(true);
    try {
      const result = await api.getPackageRequests({
        segment,
        quotation: tab,
        page,
        limit: PAGE_SIZE,
      });
      setRows(result.rows);
      setMeta(result.meta);
      setCounts(result.counts?.quotations || {});
    } catch (error) {
      toast.error(errorMessage(error, "Could not load quotations"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, segment, page]);

  const basePath = {
    commercial: "/admin/construction/end-to-end/commercial/quotations",
    budget_service: "/admin/construction/budget-friendly/quotations",
  }[segment] || "/admin/construction/end-to-end/residential/quotations";

  const tabClass = (active) =>
    "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors " +
    (active
      ? "border-[#FF6A00] bg-[#FFF3EB] text-[#FF6A00]"
      : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50");

  // The quotation opens on its own page, with its own address.
  const openQuotation = (row) => navigate(`${basePath}/${row._id}`);

  const stateChip = (row) => {
    const info = STATE[stateOf(row)];
    return <StatusBadge tone={info.tone} label={info.label} />;
  };

  const priceCell = (row) =>
    row.contract?.price ? (
      <div>
        <p className="font-semibold tabular-nums text-gray-900">{fullMoney(row.contract.price)}</p>
        <p className="text-xs text-gray-500">Estimate {fullMoney(row.estimatedCost)}</p>
      </div>
    ) : (
      <div>
        <p className="text-sm text-gray-400">Not quoted</p>
        <p className="text-xs text-gray-500">Estimate {fullMoney(row.estimatedCost)}</p>
      </div>
    );

  const columns = [
    {
      key: "number",
      header: "Quotation",
      cell: (row) => (
        <div>
          <p className="font-semibold text-gray-900">{row.contract?.number || "Not sent yet"}</p>
          <p className="text-xs text-gray-500">
            {shortRef(row)} · {dateTime(row.contract?.sentAt || row.visit?.report?.submittedAt || row.updatedAt)}
          </p>
        </div>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-gray-900">{row.contact?.name}</p>
          <a
            href={`tel:${row.contact?.phone}`}
            className="text-xs text-[#FF6A00] hover:underline"
            onClick={(e) => e.stopPropagation()}
          >
            {row.contact?.phone}
          </a>
        </div>
      ),
    },
    {
      key: "package",
      header: "Package",
      cell: (row) => (
        <div>
          <p className="text-sm text-gray-900">{row.package?.name}</p>
          <p className="text-xs text-gray-500">{row.site?.city}</p>
        </div>
      ),
    },
    {
      key: "contractor",
      header: "Contractor",
      cell: (row) => <span className="text-sm text-gray-800">{row.assignedContractorId?.businessName || "—"}</span>,
    },
    { key: "price", header: "Price", cell: priceCell },
    { key: "state", header: "Status", cell: stateChip },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (row) => (
        <Button variant="outline" size="sm" onClick={() => openQuotation(row)}>
          <Eye className="mr-1.5 h-3.5 w-3.5" /> {stateOf(row) === "awaiting" ? "Create" : "View"}
        </Button>
      ),
    },
  ];

  const renderMobileCard = (row) => (
    <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-gray-900">{row.contract?.number || `Request ${shortRef(row)}`}</p>
          <p className="mt-0.5 text-xs text-gray-500">
            {row.contact?.name} · {row.site?.city}
          </p>
        </div>
        {stateChip(row)}
      </div>
      <p className="mt-2 text-xs text-gray-600">{row.package?.name}</p>
      <div className="mt-2">{priceCell(row)}</div>
      <div className="mt-3 border-t border-gray-200/80 pt-2">
        <Button size="sm" variant="outline" className="h-8 w-full text-xs" onClick={() => openQuotation(row)}>
          <Eye className="mr-1.5 h-3.5 w-3.5" /> {stateOf(row) === "awaiting" ? "Create quotation" : "View quotation"}
        </Button>
      </div>
    </div>
  );

  const title = QUOTATION_TITLE[segment] || QUOTATION_TITLE.residential;

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow={segment === "amc" ? "AMC · Quotations" : segment === "budget_service" ? "Construction · Budget Friendly" : "Construction · End to End"}
        title={title}
        description={`Quotations for ${QUOTATION_SITE_VISIT_LABEL[segment] || segment} site visits. Once a contractor sends the site visit report, write the price and terms here and send them to the customer to accept.`}
      />

      <div className="flex gap-2 overflow-x-auto pb-1">
        {TABS.filter((t) => segment !== "amc" || t.value !== "pending_contractor").map((t) => (
          <button
            key={t.value}
            type="button"
            className={tabClass(tab === t.value)}
            onClick={() => {
              setTab(t.value);
              setPage(1);
            }}
          >
            {t.label} ({counts[t.value] || 0})
          </button>
        ))}
      </div>

      <AdminTable
        columns={columns}
        data={rows}
        loading={loading}
        skeletonRows={6}
        getRowId={(row) => row._id}
        renderMobileCard={renderMobileCard}
        pagination={{
          page: meta.page,
          totalPages: meta.totalPages,
          total: meta.total,
          pageSize: PAGE_SIZE,
          onPageChange: setPage,
        }}
        emptyState={{
          icon: <FileSignature className="h-10 w-10" />,
          title: tab === "all" ? "No quotations yet" : `No ${TABS.find((t) => t.value === tab)?.label.toLowerCase()} quotations`,
          description:
            tab === "all"
              ? "A quotation appears here once a contractor has sent the site visit report for a booking."
              : "Try another tab.",
        }}
      />
    </div>
  );
}
