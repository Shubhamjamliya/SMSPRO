import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Eye, FileSignature, MapPin, Phone } from "lucide-react";
import { PageHeader, AdminTable, StatusBadge } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import amcAdminApi from "../services/amcAdminApi";
import AmcQuoteEditor from "../components/AmcQuoteEditor";
import { SiteVisitSection } from "@/modules/construction/admin/components/PackageQuotation";
import { dateTime, fullMoney } from "@/modules/construction/shared/format";
import { CN_ADMIN_PAGE_CLASS, CN_DIALOG_CONTENT_CLASS } from "@/modules/construction/admin/utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
const PAGE_SIZE = 20;

const TABS = [
  { value: "all", label: "All" },
  { value: "awaiting", label: "To review" },
  { value: "sent", label: "Sent" },
  { value: "accepted", label: "Accepted" },
  { value: "rejected", label: "Declined" },
  { value: "cancelled", label: "Cancelled" },
];

const stateOf = (row) => {
  const status = row.contract?.status;
  return !status || status === "none" ? "awaiting" : status;
};

const STATE = {
  awaiting: { label: "To review", tone: "warning" },
  sent: { label: "Awaiting customer", tone: "info" },
  accepted: { label: "Accepted", tone: "success" },
  rejected: { label: "Declined", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

const shortRef = (row) => `#${String(row._id).slice(-6).toUpperCase()}`;

/**
 * AMC quotations. The contractor sends room measurements, the system prices them from the rate card,
 * and the office reviews, edits and approves here — approval sends the contract to the customer.
 */
export default function AmcQuotations() {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, totalPages: 1 });
  const [counts, setCounts] = useState({});
  const [tab, setTab] = useState("all");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const result = await amcAdminApi.getPackageRequests({ segment: "amc", quotation: tab, page, limit: PAGE_SIZE });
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
  }, [tab, page]);

  const tabClass = (active) =>
    "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors " +
    (active ? "border-[#FF6A00] bg-[#FFF3EB] text-[#FF6A00]" : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50");

  const stateChip = (row) => {
    const info = STATE[stateOf(row)];
    return <StatusBadge tone={info.tone} label={info.label} />;
  };

  const priceCell = (row) => {
    const q = row.amcQuote;
    if (q && q.status !== "none" && q.status !== "draft") {
      return (
        <div>
          <p className="font-semibold tabular-nums text-gray-900">{fullMoney(q.total)}</p>
          <p className="text-xs text-gray-500">{q.advancePercent}% advance · {(q.lines || []).length} lines</p>
        </div>
      );
    }
    return <p className="text-sm text-gray-400">Not received</p>;
  };

  const columns = [
    {
      key: "number",
      header: "Quotation",
      cell: (row) => (
        <div>
          <p className="font-semibold text-gray-900">{row.contract?.number || "Not sent yet"}</p>
          <p className="text-xs text-gray-500">{shortRef(row)} · {dateTime(row.amcQuote?.submittedAt || row.updatedAt)}</p>
        </div>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-gray-900">{row.contact?.name}</p>
          <p className="text-xs text-gray-500">{row.contact?.phone}</p>
        </div>
      ),
    },
    {
      key: "plan",
      header: "Plan",
      cell: (row) => (
        <div>
          <p className="text-sm text-gray-900">{row.package?.name}</p>
          <p className="text-xs text-gray-500">{row.site?.city}</p>
        </div>
      ),
    },
    { key: "contractor", header: "Contractor", cell: (row) => <span className="text-sm text-gray-800">{row.assignedContractorId?.businessName || "—"}</span> },
    { key: "price", header: "Total", cell: priceCell },
    { key: "state", header: "Status", cell: stateChip },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (row) => (
        <Button variant="outline" size="sm" onClick={() => setSelected(row)}>
          <Eye className="mr-1.5 h-3.5 w-3.5" /> {stateOf(row) === "awaiting" ? "Review" : "View"}
        </Button>
      ),
    },
  ];

  const renderMobileCard = (row) => (
    <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-gray-900">{row.contract?.number || `Request ${shortRef(row)}`}</p>
          <p className="mt-0.5 text-xs text-gray-500">{row.contact?.name} · {row.site?.city}</p>
        </div>
        {stateChip(row)}
      </div>
      <p className="mt-2 text-xs text-gray-600">{row.package?.name}</p>
      <div className="mt-2">{priceCell(row)}</div>
      <div className="mt-3 border-t border-gray-200/80 pt-2">
        <Button size="sm" variant="outline" className="h-8 w-full text-xs" onClick={() => setSelected(row)}>
          <Eye className="mr-1.5 h-3.5 w-3.5" /> {stateOf(row) === "awaiting" ? "Review quotation" : "View quotation"}
        </Button>
      </div>
    </div>
  );

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="AMC · Quotations"
        title="AMC Quotations"
        description="The contractor measures the rooms; the system prices them from the rate card. Review the lines, change the price, add a discount, choose the advance and approve — the contract then goes to the customer."
      />

      <div className="flex gap-2 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button key={t.value} type="button" className={tabClass(tab === t.value)} onClick={() => { setTab(t.value); setPage(1); }}>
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
        pagination={{ page: meta.page, totalPages: meta.totalPages, total: meta.total, pageSize: PAGE_SIZE, onPageChange: setPage }}
        emptyState={{
          icon: <FileSignature className="h-10 w-10" />,
          title: "No quotations yet",
          description: "A quotation appears here once a contractor has sent the room-wise measurements for a booking.",
        }}
      />

      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className={`${CN_DIALOG_CONTENT_CLASS} max-w-3xl`}>
          <DialogHeader className="shrink-0 border-b border-gray-100 px-4 py-3.5 pr-12 text-left sm:px-5">
            <DialogTitle className="text-base">
              {selected?.contract?.number ? `Quotation ${selected.contract.number}` : `Quotation for request ${selected ? shortRef(selected) : ""}`}
            </DialogTitle>
          </DialogHeader>

          {selected ? (
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
              <div className="grid gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Customer</p>
                  <p className="mt-1 font-semibold text-gray-900">{selected.contact?.name}</p>
                  <a href={`tel:${selected.contact?.phone}`} className="mt-0.5 inline-flex items-center gap-1.5 text-[#FF6A00] hover:underline">
                    <Phone className="h-3.5 w-3.5" /> {selected.contact?.phone}
                  </a>
                </div>
                <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Site</p>
                  <p className="mt-1 flex items-start gap-1.5 text-gray-900">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" />
                    <span>{selected.site?.address || [selected.site?.city, selected.site?.area].filter(Boolean).join(" · ")}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-gray-500">{selected.package?.name} · {selected.assignedContractorId?.businessName || "no contractor"}</p>
                </div>
              </div>

              <AmcQuoteEditor key={selected._id} requestId={selected._id} onChanged={load} />

              <SiteVisitSection request={selected} />
            </div>
          ) : null}

          <DialogFooter className="shrink-0 gap-2 border-t border-gray-100 px-4 py-3 sm:px-5">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setSelected(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
