import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  AlertTriangle, CalendarDays, Layers, Pencil, Plus, Repeat, Search, Trash2, Wallet,
} from "lucide-react";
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
import { tierTheme } from "../../shared/serviceIcons";
import { CN_ADMIN_PAGE_CLASS, CN_DIALOG_CONTENT_CLASS } from "@/modules/construction/admin/utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
const rupees = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

const CYCLE_LABEL = {
  monthly: "Monthly",
  quarterly: "Quarterly",
  half_yearly: "Half-yearly",
  yearly: "Yearly",
  one_time: "One time",
};

/**
 * The sellable plans — Silver, Gold, Diamond under each service.
 *
 * The table leads with the two prices, because that pair is the whole point of a
 * plan: what direct booking costs, and what an inspection-first booking costs.
 */
export default function Plans() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const subcategoryId = params.get("subcategoryId") || "";

  const [rows, setRows] = useState([]);
  const [subcategories, setSubcategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [deleting, setDeleting] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [plans, subs] = await Promise.all([
        amcAdminApi.getPlans(subcategoryId ? { subcategoryId } : {}),
        amcAdminApi.getSubcategories(),
      ]);
      setRows(plans);
      setSubcategories(subs);
    } catch (error) {
      toast.error(errorMessage(error, "Could not load plans"));
    } finally {
      setLoading(false);
    }
  }, [subcategoryId]);

  useEffect(() => {
    load();
  }, [load]);

  const setSubcategory = (value) => {
    const next = new URLSearchParams(params);
    if (value) next.set("subcategoryId", value);
    else next.delete("subcategoryId");
    setParams(next, { replace: true });
  };

  const toggleStatus = async (row) => {
    const next = row.status === "active" ? "inactive" : "active";
    try {
      await amcAdminApi.setPlanStatus(row._id, next);
      toast.success(`${row.name} is now ${next}`);
      load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not change the status"));
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeletingBusy(true);
    try {
      await amcAdminApi.deletePlan(deleting._id);
      toast.success(`${deleting.name} deleted`);
      setDeleting(null);
      load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not delete this plan"));
    } finally {
      setDeletingBusy(false);
    }
  };

  const term = search.trim().toLowerCase();
  const visible = rows.filter((row) => !term || row.name.toLowerCase().includes(term));

  const stats = useMemo(() => {
    const active = rows.filter((r) => r.status === "active");
    const directPrices = active.filter((r) => r.directEnabled && r.directPrice != null).map((r) => r.directPrice);
    return {
      total: rows.length,
      active: active.length,
      cheapest: directPrices.length ? Math.min(...directPrices) : null,
      visits: active.reduce((sum, r) => sum + (r.totalVisits || 0), 0),
    };
  }, [rows]);

  const addLink = `/admin/amc/plans/new${subcategoryId ? `?subcategoryId=${subcategoryId}` : ""}`;

  const columns = [
    {
      key: "name",
      header: "Plan",
      cell: (row) => {
        const theme = tierTheme(row.tier);
        return (
          <div className="flex items-center gap-3">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${theme.head} text-xs font-extrabold text-white`}>
              {String(row.name || "?").slice(0, 2).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold text-slate-900">
                {row.name}
                {row.badge ? (
                  <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                    {row.badge}
                  </span>
                ) : null}
              </p>
              <p className="truncate text-xs text-slate-500">{row.subcategoryId?.name || "—"}</p>
            </div>
          </div>
        );
      },
    },
    {
      key: "cover",
      header: "Cover",
      cell: (row) => (
        <div className="text-xs text-slate-600">
          <p className="font-semibold text-slate-800">
            {row.totalVisits} visit{row.totalVisits === 1 ? "" : "s"}
          </p>
          <p>
            {row.durationMonths} months · {CYCLE_LABEL[row.billingCycle] || row.billingCycle}
          </p>
        </div>
      ),
    },
    {
      key: "directPrice",
      header: "Direct booking",
      align: "right",
      cell: (row) =>
        row.directEnabled ? (
          <div>
            <p className="font-bold text-slate-900">{rupees(row.directPrice)}</p>
            {row.directMrp > row.directPrice ? (
              <p className="text-xs text-slate-400 line-through">{rupees(row.directMrp)}</p>
            ) : null}
          </div>
        ) : (
          <span className="text-xs text-slate-400">Off</span>
        ),
    },
    {
      key: "inspectionFee",
      header: "Inspection first",
      align: "right",
      cell: (row) =>
        row.inspectionEnabled ? (
          <div>
            <p className="font-bold text-slate-900">
              {row.inspectionFee > 0 ? rupees(row.inspectionFee) : "Free"}
            </p>
            {row.inspectionFromPrice ? (
              <p className="text-xs text-slate-500">then from {rupees(row.inspectionFromPrice)}</p>
            ) : (
              <p className="text-xs text-slate-500">quoted after</p>
            )}
          </div>
        ) : (
          <span className="text-xs text-slate-400">Off</span>
        ),
    },
    {
      key: "status",
      header: "Status",
      align: "center",
      cell: (row) => (
        <button type="button" onClick={() => toggleStatus(row)} title="Click to switch">
          <StatusBadge status={row.status} />
        </button>
      ),
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (row) => (
        <div className="flex justify-end gap-1">
          <button
            type="button"
            onClick={() => navigate(`/admin/amc/plans/${row._id}/edit`)}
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

  const tiles = [
    { label: "Plans", value: stats.total, icon: Layers, tone: "bg-blue-50 text-blue-600" },
    { label: "Active", value: stats.active, icon: Repeat, tone: "bg-emerald-50 text-emerald-600" },
    {
      label: "Cheapest direct",
      value: stats.cheapest == null ? "—" : rupees(stats.cheapest),
      icon: Wallet,
      tone: "bg-amber-50 text-amber-600",
    },
    { label: "Visits offered", value: stats.visits, icon: CalendarDays, tone: "bg-violet-50 text-violet-600" },
  ];

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="AMC catalogue"
        title="Plans"
        description="Silver, Gold and Diamond under each service — the visit count and both prices."
        actions={
          <Button onClick={() => navigate(addLink)} disabled={!subcategories.length}>
            <Plus className="mr-2 h-4 w-4" /> Add plan
          </Button>
        }
      />

      {!subcategories.length && !loading ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Create a service first — every plan belongs to one.{" "}
          <button type="button" onClick={() => navigate("/admin/amc/services/new")} className="font-semibold underline">
            Add a service
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-3">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tile.tone}`}>
                <tile.icon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{tile.label}</p>
                <p className="truncate text-lg font-bold text-slate-900">{tile.value}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search plans"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
        <select
          value={subcategoryId}
          onChange={(e) => setSubcategory(e.target.value)}
          className="h-10 min-w-[200px] rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
        >
          <option value="">All services</option>
          {subcategories.map((s) => (
            <option key={s._id} value={s._id}>
              {s.categoryId?.name ? `${s.categoryId.name} — ` : ""}
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <AdminTable
        columns={columns}
        data={visible}
        loading={loading}
        getRowId={(row) => row._id}
        emptyState={{
          icon: <Layers className="h-10 w-10" />,
          title: "No plans yet",
          description: "Add Silver, Gold and Diamond with their visit counts and prices.",
          action: subcategories.length ? (
            <Button onClick={() => navigate(addLink)}>
              <Plus className="mr-2 h-4 w-4" /> Add plan
            </Button>
          ) : null,
        }}
      />

      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className={CN_DIALOG_CONTENT_CLASS}>
          <DialogHeader className="px-6 pt-6">
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-rose-500" /> Delete plan
            </DialogTitle>
          </DialogHeader>
          <div className="px-6 py-4 text-sm text-slate-600">
            Delete <b className="text-slate-900">{deleting?.name}</b>? Customers will no longer be able to buy it.
            Contracts already sold on it are not affected.
          </div>
          <DialogFooter className="gap-2 border-t border-slate-200 px-6 py-4">
            <Button variant="outline" onClick={() => setDeleting(null)} disabled={deletingBusy}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirmDelete} isLoading={deletingBusy}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
