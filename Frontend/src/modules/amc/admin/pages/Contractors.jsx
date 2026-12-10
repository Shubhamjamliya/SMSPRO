import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { BriefcaseBusiness, ExternalLink, History, MapPin, Pencil, Phone, Search, Users } from "lucide-react";
import { PageHeader, AdminTable, StatusBadge } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import ContractorCoverageDialog from "@/modules/construction/admin/components/ContractorCoverageDialog";
import amcAdminApi from "../services/amcAdminApi";
import ZoneAttention from "../components/ZoneAttention";
import BaseLocationField from "@/modules/construction/shared/BaseLocationField";
import LocationHistory from "@/modules/construction/shared/LocationHistory";
import { CN_ADMIN_PAGE_CLASS, CN_DIALOG_CONTENT_CLASS } from "@/modules/construction/admin/utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
const PAGE_SIZE = 20;

const TABS = [
  { value: "approved", label: "Approved" },
  { value: "pending_approval", label: "Pending" },
  { value: "onboarding", label: "Registering" },
  { value: "rejected", label: "Rejected" },
  { value: "", label: "All" },
];

const STATUS_TONE = { approved: "success", pending_approval: "warning", onboarding: "neutral", rejected: "danger" };
const STATUS_LABEL = { approved: "Approved", pending_approval: "Pending", onboarding: "Registering", rejected: "Rejected" };

const mapsUrl = (loc) => `https://www.google.com/maps/search/?api=1&query=${loc.lat},${loc.lng}`;

/**
 * Every contractor (the pool Construction and AMC share): who they are, where they work from, and how
 * far they will travel. A booking goes to contractors whose pin is within the dispatch radius of the
 * customer, so a contractor with no pin gets nothing — those are flagged here for the office to fix.
 */
export default function Contractors() {
  const [rows, setRows] = useState([]);
  // Which contractor's professions and zones are being edited, if any.
  const [coverageFor, setCoverageFor] = useState(null);
  const [meta, setMeta] = useState({ total: 0, page: 1, totalPages: 1 });
  const [tab, setTab] = useState("approved");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [radiusKm, setRadiusKm] = useState(null);
  const [historyOf, setHistoryOf] = useState(null);
  const [history, setHistory] = useState(null);
  const [editing, setEditing] = useState(null);
  const [location, setLocation] = useState(null);
  const [savingLocation, setSavingLocation] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const result = await amcAdminApi.getContractors({ status: tab || undefined, search: query || undefined, page, limit: PAGE_SIZE });
      setRows(result.rows);
      setMeta(result.meta);
    } catch (error) {
      toast.error(errorMessage(error, "Could not load contractors"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, query, page]);

  useEffect(() => {
    amcAdminApi
      .getSettings()
      .then((d) => setRadiusKm(d?.dispatch?.radiusKm ?? null))
      .catch(() => {});
  }, []);

  const openHistory = async (row) => {
    setHistoryOf(row);
    setHistory(null);
    try {
      const data = await amcAdminApi.getContractor(row._id || row.id);
      setHistory(data?.contractor?.locationHistory || []);
    } catch (error) {
      toast.error(errorMessage(error, "Could not load the location history"));
      setHistoryOf(null);
    }
  };

  const openLocation = (row) => {
    setEditing(row);
    setLocation(row.baseLocation || null);
  };

  const saveLocation = async () => {
    if (!location || location.lat == null) return toast.error("Pin the location on the map");
    if (!String(location.address || "").trim()) return toast.error("Add the address");
    setSavingLocation(true);
    try {
      await amcAdminApi.setContractorLocation(editing._id || editing.id, location);
      toast.success("Base location saved");
      setEditing(null);
      load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not save the location"));
    } finally {
      setSavingLocation(false);
    }
  };

  const tabClass = (active) =>
    "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors " +
    (active ? "border-[#FF6A00] bg-[#FFF3EB] text-[#FF6A00]" : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50");

  const locationCell = (row) =>
    row.baseLocation ? (
      <div className="min-w-0 max-w-xs">
        <p className="line-clamp-2 text-sm text-gray-900">{row.baseLocation.address}</p>
        <a href={mapsUrl(row.baseLocation)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF6A00] hover:underline">
          <MapPin className="h-3 w-3" /> Open on map <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    ) : (
      <span className="text-xs font-semibold text-amber-600">Location not set — gets no bookings</span>
    );

  const columns = [
    {
      key: "name",
      header: "Contractor",
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-gray-900">{row.businessName}</p>
          <p className="truncate text-xs text-gray-500">{row.ownerName}{row.contractorCode ? ` · ${row.contractorCode}` : ""}</p>
        </div>
      ),
    },
    {
      key: "phone",
      header: "Contact",
      cell: (row) => (
        <div className="text-sm">
          {row.phone ? <a href={`tel:${row.phone}`} className="inline-flex items-center gap-1 text-[#FF6A00] hover:underline"><Phone className="h-3 w-3" />{row.phone}</a> : "—"}
          {row.email ? <p className="truncate text-xs text-gray-500">{row.email}</p> : null}
        </div>
      ),
    },
    { key: "address", header: "Base location", cell: locationCell },
    {
      key: "radius",
      header: "Travels",
      cell: (row) => <span className="text-sm text-gray-800">{row.travelRadiusKm ? `${row.travelRadiusKm} km` : "Office range"}</span>,
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => (
        <div>
          <StatusBadge tone={STATUS_TONE[row.status] || "neutral"} label={STATUS_LABEL[row.status] || row.status} />
          {row.isActive === false ? <p className="mt-0.5 text-[11px] font-semibold text-red-600">Suspended</p> : null}
        </div>
      ),
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (row) => (
        <div className="flex justify-end gap-1.5">
          <Button variant="outline" size="sm" onClick={() => openHistory(row)} title="Location history">
            <History className="h-3.5 w-3.5" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => openLocation(row)} title="Set base location">
            <Pencil className="mr-1.5 h-3.5 w-3.5" /> Location
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCoverageFor(row)}
            title="Professions and zones — what work reaches this contractor"
          >
            <BriefcaseBusiness className="mr-1.5 h-3.5 w-3.5" /> Coverage
          </Button>
        </div>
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
        <StatusBadge tone={STATUS_TONE[row.status] || "neutral"} label={STATUS_LABEL[row.status] || row.status} />
      </div>
      <div className="mt-2">{locationCell(row)}</div>
      <p className="mt-1 text-xs text-gray-500">Travels: {row.travelRadiusKm ? `${row.travelRadiusKm} km` : "office range"}</p>
      <div className="mt-3 flex gap-1.5 border-t border-gray-200/80 pt-2">
        <Button size="sm" variant="outline" className="h-8 flex-1 text-xs" onClick={() => openLocation(row)}>
          <Pencil className="mr-1.5 h-3.5 w-3.5" /> Set location
        </Button>
        <Button size="sm" variant="outline" className="h-8 px-2.5 text-xs" onClick={() => openHistory(row)} title="Location history">
          <History className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );

  const missing = rows.filter((r) => !r.baseLocation && r.status === "approved").length;

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="AMC · Contractors"
        title="Contractors"
        description="Every contractor on the platform (Construction and AMC share the same ones), with where they work from. A booking is sent to approved contractors whose location is within the dispatch radius of the customer."
      />

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-600">
        <span>
          A site-visit booking goes to contractors within <strong className="text-gray-900">{radiusKm ?? "…"} km</strong> of the customer.
        </span>
        <Link to="/admin/amc/settings" className="text-xs font-semibold text-[#FF6A00] hover:underline">Change in Settings</Link>
      </div>

      <ZoneAttention onChanged={load} />

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-1 gap-2 overflow-x-auto pb-1">
          {TABS.map((t) => (
            <button key={t.label} type="button" className={tabClass(tab === t.value)} onClick={() => { setTab(t.value); setPage(1); }}>
              {t.label}
            </button>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => { e.preventDefault(); setPage(1); setQuery(search.trim()); }}
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, phone, code"
              className="h-9 w-52 rounded-lg border border-gray-200 bg-white pl-8 pr-2 text-sm outline-none focus:border-[#FF6A00]"
            />
          </div>
          <Button type="submit" variant="outline" size="sm">Search</Button>
        </form>
      </div>

      {missing > 0 ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
          {missing} approved contractor{missing === 1 ? " has" : "s have"} no base location on this page, so they will not receive any booking. Set it with the Location button, or ask them to pin it in their profile.
        </p>
      ) : null}

      <AdminTable
        columns={columns}
        data={rows}
        loading={loading}
        skeletonRows={6}
        getRowId={(row) => row._id || row.id}
        renderMobileCard={renderMobileCard}
        pagination={{ page: meta.page, totalPages: meta.totalPages, total: meta.total, pageSize: PAGE_SIZE, onPageChange: setPage }}
        emptyState={{
          icon: <Users className="h-10 w-10" />,
          title: "No contractors here",
          description: "Contractors appear once they register from the contractor app.",
        }}
      />

      <Dialog open={Boolean(historyOf)} onOpenChange={(open) => !open && setHistoryOf(null)}>
        <DialogContent className={`${CN_DIALOG_CONTENT_CLASS} max-w-xl`}>
          <DialogHeader className="shrink-0 border-b border-gray-100 px-4 py-3.5 pr-12 text-left sm:px-5">
            <DialogTitle className="text-base">Location history — {historyOf?.businessName}</DialogTitle>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
            {history === null ? (
              <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-gray-100" />)}</div>
            ) : (
              <LocationHistory history={history} />
            )}
          </div>
          <DialogFooter className="shrink-0 gap-2 border-t border-gray-100 px-4 py-3 sm:px-5">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setHistoryOf(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className={`${CN_DIALOG_CONTENT_CLASS} max-w-xl`}>
          <DialogHeader className="shrink-0 border-b border-gray-100 px-4 py-3.5 pr-12 text-left sm:px-5">
            <DialogTitle className="text-base">Base location — {editing?.businessName}</DialogTitle>
          </DialogHeader>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
            <p className="text-xs text-gray-500">
              Search the address and pin it on the map. Bookings are sent to this contractor when the customer is within {radiusKm ?? "the"} km of this pin.
            </p>
            {editing ? <BaseLocationField value={location} onChange={setLocation} disabled={savingLocation} /> : null}
          </div>
          <DialogFooter className="shrink-0 gap-2 border-t border-gray-100 px-4 py-3 sm:px-5">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setEditing(null)} disabled={savingLocation}>Cancel</Button>
            <Button className="w-full sm:w-auto" isLoading={savingLocation} onClick={saveLocation}>Save location</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {coverageFor ? (
        <ContractorCoverageDialog
          contractor={coverageFor}
          moduleKey="amc"
          onClose={() => setCoverageFor(null)}
          onSaved={load}
        />
      ) : null}
    </div>
  );
}
