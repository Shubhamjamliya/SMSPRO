import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ClipboardList, UserCheck } from "lucide-react";
import { PageHeader, AdminTable, StatusBadge } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import Input from "@/shared/components/ui/Input";
import constructionAdminApi from "../services/adminApi";
import AssignContractorDialog from "../components/AssignContractorDialog";
import { STATE, canAssign } from "../utils/bookingState";
import { whenLabel } from "../../../amc/shared/schedule";
import { dateTime, fullMoney } from "../../shared/format";
import { CN_ADMIN_PAGE_CLASS } from "../utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
const PAGE_SIZE = 20;

const VIEWS = [
  ["all", "All bookings"],
  ["unassigned", "No contractor yet"],
  ["needs_admin", "Needs you"],
];


/**
 * Every construction and AMC booking in one place: who booked it, and who is doing it.
 * A booking no contractor has accepted can be given to one from here, without opening
 * the module it came from.
 */
export default function AllBookings() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const view = VIEWS.some(([v]) => v === searchParams.get("view")) ? searchParams.get("view") : "all";
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ rows: [], meta: { total: 0, page: 1, totalPages: 1 }, counts: {} });
  const [loading, setLoading] = useState(true);

  // { row, serviceId, serviceName } while the contractor picker is open.
  const [target, setTarget] = useState(null);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      setData(await constructionAdminApi.getAllBookings({
        view, page, limit: PAGE_SIZE, search: search.trim() || undefined,
      }));
    } catch (error) {
      if (!quiet) toast.error(errorMessage(error, "Could not load bookings"));
    } finally {
      setLoading(false);
    }
  }, [view, page, search]);

  useEffect(() => {
    const debounce = setTimeout(() => load(), 250);
    // New bookings appear without a reload.
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") load(true);
    }, 20000);
    return () => {
      clearTimeout(debounce);
      clearInterval(timer);
    };
  }, [load]);

  const openPicker = (row, service = null) => (
    setTarget({ row, serviceId: service?.id || "", serviceName: service?.name || "" })
  );
  // A click on the booking opens its own page; buttons and phone links inside it do their own thing.
  const openBooking = (row) => navigate(`${row.kind}/${row.id}`);

  const assignButtons = (row) => {
    if (!canAssign(row)) return null;
    if (row.kind === "visit") {
      return (
        <Button size="sm" onClick={(e) => { e.stopPropagation(); openPicker(row); }}>
          <UserCheck className="mr-1.5 h-3.5 w-3.5" /> Assign
        </Button>
      );
    }
    const open = row.services.filter((s) => !s.contractorName);
    return (
      <div className="flex flex-col items-end gap-1">
        {open.map((s) => (
          <Button key={s.id} size="sm" onClick={(e) => { e.stopPropagation(); openPicker(row, s); }}>
            <UserCheck className="mr-1.5 h-3.5 w-3.5" /> Assign{open.length > 1 ? ` ${s.name}` : ""}
          </Button>
        ))}
      </div>
    );
  };

  const bookedBy = (row) => {
    const name = row.bookedBy.name || row.contact.name || "Customer";
    const phone = row.bookedBy.phone || row.contact.phone;
    const other = row.contact.phone && row.bookedBy.phone && !row.bookedBy.phone.endsWith(row.contact.phone.slice(-10));
    return (
      <div className="min-w-0">
        <p className="truncate font-medium text-gray-900">{name}</p>
        {phone ? <a href={`tel:${phone}`} onClick={(e) => e.stopPropagation()} className="text-xs text-[#FF6A00] hover:underline">{phone}</a> : null}
        {other ? <p className="text-[11px] text-gray-500">Visit for {row.contact.name} · {row.contact.phone}</p> : null}
      </div>
    );
  };

  const stateChip = (row) => <StatusBadge tone={STATE[row.state]?.tone} label={STATE[row.state]?.label || row.state} />;

  const columns = [
    {
      key: "ref",
      header: "Booking",
      cell: (row) => (
        <div>
          <p className="font-semibold text-gray-900">{row.reference}</p>
          <p className="text-xs text-gray-500">{dateTime(row.createdAt)}</p>
        </div>
      ),
    },
    { key: "user", header: "Booked by", cell: bookedBy },
    {
      key: "what",
      header: "Service",
      cell: (row) => (
        <div>
          <p className="text-sm text-gray-900">{row.title}</p>
          <p className="text-xs text-gray-500">{[row.type, row.city].filter(Boolean).join(" · ")}</p>
          {row.schedule ? (
            <p className="text-xs font-semibold text-[#FF6A00]">{whenLabel(row.schedule.at, row.schedule.mode)}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: "paid",
      header: "Payment",
      cell: (row) => (
        <p className="text-sm text-gray-900">
          {row.amount ? fullMoney(row.amount) : "—"}
          <span className="block text-xs capitalize text-gray-500">{row.paymentStatus.replace(/_/g, " ")}</span>
        </p>
      ),
    },
    {
      key: "contractor",
      header: "Contractor",
      cell: (row) => <p className="text-sm text-gray-900">{row.contractors.join(", ") || "—"}</p>,
    },
    {
      key: "state",
      header: "Status",
      cell: (row) => (
        <div>
          {stateChip(row)}
          {row.note ? <p className="mt-1 text-[11px] text-gray-500">{row.note}</p> : null}
        </div>
      ),
    },
    { key: "actions", header: "", align: "right", cell: assignButtons },
  ];

  const renderMobileCard = (row) => (
    <div role="link" tabIndex={0} onClick={() => openBooking(row)} onKeyDown={(e) => e.key === "Enter" && openBooking(row)} className="cursor-pointer rounded-xl border border-gray-200 bg-gray-50/60 p-3">
      <div className="flex items-start justify-between gap-2">
        {bookedBy(row)}
        {stateChip(row)}
      </div>
      <p className="mt-2 text-xs text-gray-600">{row.reference} · {row.title} · {row.type} · {row.city}</p>
      <p className="mt-1 text-xs text-gray-600">Contractor: {row.contractors.join(", ") || "—"}</p>
      <div className="mt-2 flex justify-end">{assignButtons(row)}</div>
    </div>
  );

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="Construction and AMC"
        title="All bookings"
        description="Every booking and who booked it. When no contractor accepts one, assign it from here."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2 overflow-x-auto">
          {VIEWS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => { setSearchParams(value === "all" ? {} : { view: value }, { replace: true }); setPage(1); }}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                view === value ? "border-[#FF6A00] bg-[#FFF3EB] text-[#FF6A00]" : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
              }`}
            >
              {label} ({data.counts[value] || 0})
            </button>
          ))}
        </div>
        <div className="w-full sm:w-72">
          <Input
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search name, phone, city, service"
          />
        </div>
      </div>

      <AdminTable
        columns={columns}
        data={data.rows}
        loading={loading}
        skeletonRows={6}
        getRowId={(row) => `${row.kind}-${row.id}`}
        onRowClick={openBooking}
        renderMobileCard={renderMobileCard}
        pagination={{
          page: data.meta.page,
          totalPages: data.meta.totalPages,
          total: data.meta.total,
          pageSize: PAGE_SIZE,
          onPageChange: setPage,
        }}
        emptyState={{
          icon: <ClipboardList className="h-10 w-10" />,
          title: view === "all" ? "No bookings yet" : "Nothing waiting",
          description: view === "all" ? "Bookings appear here as customers make them." : "Every booking has a contractor.",
        }}
      />

      <AssignContractorDialog target={target} onClose={() => setTarget(null)} onDone={() => load(true)} />
    </div>
  );
}
