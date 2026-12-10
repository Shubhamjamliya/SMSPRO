import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { AlertTriangle, Map, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { PageHeader, AdminTable, StatusBadge } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { fieldOpsApi } from "../../services/fieldOpsApi";
import { CN_ADMIN_PAGE_CLASS, CN_DIALOG_CONTENT_CLASS } from "../../utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

/**
 * Service zones — the areas Construction and AMC sell and dispatch in.
 *
 * Rendered in both admin panels from this one file, with `moduleKey` choosing the API
 * prefix and the route base. Zones are shared data, so the two panels must never show
 * different lists; one component is the simplest guarantee of that.
 */
export default function Zones({ moduleKey = "construction" }) {
  const navigate = useNavigate();
  const api = useMemo(() => fieldOpsApi(moduleKey), [moduleKey]);
  const base = `/admin/${moduleKey === "amc" ? "amc" : "construction"}/zones`;

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows((await api.listZones({ limit: 200 }))?.zones || []);
    } catch (error) {
      toast.error(errorMessage(error, "Could not load the zones"));
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => { load(); }, [load]);

  const visible = rows.filter((row) => {
    const term = search.trim().toLowerCase();
    if (term && ![row.name, row.code, row.city].some((v) => String(v || "").toLowerCase().includes(term))) return false;
    if (statusFilter && row.status !== statusFilter) return false;
    return true;
  });

  const remove = async () => {
    setBusy(true);
    try {
      await api.deleteZone(deleting._id);
      toast.success(`${deleting.name} deleted`);
      setDeleting(null);
      load();
    } catch (error) {
      // The server refuses while contractors still cover it, and that message names
      // how many — surface it rather than a generic failure.
      toast.error(errorMessage(error, "Could not delete the zone"));
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    {
      key: "name",
      header: "Zone",
      cell: (row) => (
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-[#FF6A00]">
            <Map className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold text-slate-900">{row.name}</p>
            <p className="truncate text-xs text-slate-500">
              {row.code}
              {row.city ? ` · ${row.city}` : ""}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "shape",
      header: "Area",
      cell: (row) => {
        const points = row.geometry?.coordinates?.[0]?.length;
        return (
          <div className="text-xs text-slate-600">
            {points ? <div>{points - 1}-point outline</div> : <div className="text-slate-400">No outline</div>}
            {row.radiusEnabled && row.radiusKm > 0 ? <div>+ {row.radiusKm} km radius</div> : null}
          </div>
        );
      },
    },
    {
      key: "categories",
      header: "Listed here",
      cell: (row) => (
        <div className="flex flex-wrap gap-1.5">
          <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-700">
            AMC {row.amcCategoryCount}
          </span>
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
            Construction {row.constructionCategoryCount}
          </span>
        </div>
      ),
    },
    { key: "status", header: "Status", align: "center", cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (row) => (
        <div className="flex justify-end gap-1">
          <button
            type="button"
            onClick={() => navigate(`${base}/${row._id}/edit`)}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label={`Edit ${row.name}`}
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setDeleting(row)}
            className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
            aria-label={`Delete ${row.name}`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="Field operations"
        title="Service zones"
        description="The areas you serve. A category is listed only in the zones you add it to, and a booking is offered only to contractors covering the zone it falls in."
        actions={
          <Button onClick={() => navigate(`${base}/new`)}>
            <Plus className="mr-2 h-4 w-4" /> Add zone
          </Button>
        }
      />

      {!loading && !rows.length ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <strong>No zones yet.</strong> Until you add one, every category is listed everywhere
          and bookings are matched on travel distance alone. Zones start applying the moment
          you create the first one.
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, code or city"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
        {["", "active", "inactive"].map((value) => (
          <button
            key={value || "all"}
            type="button"
            onClick={() => setStatusFilter(value)}
            className={`rounded-lg border px-3.5 py-2 text-sm font-medium capitalize transition-colors ${
              statusFilter === value
                ? "border-blue-500 bg-blue-600 text-white"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {value || "All"}
          </button>
        ))}
      </div>

      <AdminTable
        columns={columns}
        data={visible}
        loading={loading}
        getRowId={(row) => row._id}
        emptyState={{
          icon: <Map className="h-10 w-10" />,
          title: "No zones yet",
          description: "Draw your first service area to control where categories are sold.",
        }}
      />

      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className={CN_DIALOG_CONTENT_CLASS}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-rose-500" />
              Delete {deleting?.name}?
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-600">
            Categories listed only in this zone will stop being offered to customers there.
            Contractors must be moved to another zone first.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>Cancel</Button>
            <Button variant="destructive" isLoading={busy} onClick={remove}>Delete zone</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
