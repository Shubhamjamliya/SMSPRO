import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  AlertTriangle, Award, CalendarDays, Clock, Pencil, Plus, Search, Trash2, Users,
} from "lucide-react";
import { PageHeader } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import amcAdminApi from "../services/amcAdminApi";
import { serviceIcon, tierTheme } from "../../shared/serviceIcons";
import { CN_ADMIN_PAGE_CLASS, CN_DIALOG_CONTENT_CLASS } from "@/modules/construction/admin/utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
const rupees = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

const duration = (months) => {
  if (months % 12 === 0) {
    const years = months / 12;
    return `${years} year${years === 1 ? "" : "s"}`;
  }
  return `${months} month${months === 1 ? "" : "s"}`;
};

/**
 * One membership drawn the way the customer sees it: a coloured box with its services
 * inside. The office is building exactly this, so the list shows it rather than a table
 * that makes them imagine it.
 */
function MembershipCard({ row, onEdit, onDelete, onToggle }) {
  const theme = tierTheme(row.tier);
  const off = row.status !== "active";

  return (
    <div className={`flex flex-col overflow-hidden rounded-2xl border bg-white shadow-sm ${off ? "border-slate-200 opacity-75" : "border-slate-200"}`}>
      <div className={`bg-gradient-to-br ${theme.head} px-4 py-4 text-white`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
              {theme.label}
            </span>
            <h3 className="mt-2 truncate text-lg font-extrabold">{row.name}</h3>
            {row.tagline ? <p className="truncate text-xs text-white/85">{row.tagline}</p> : null}
          </div>
          {row.badge ? (
            <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[10px] font-extrabold text-slate-800">
              {row.badge}
            </span>
          ) : null}
        </div>
        <div className="mt-3 flex items-end gap-2">
          <p className="text-2xl font-extrabold">{rupees(row.price)}</p>
          {row.mrp > row.price ? <p className="pb-1 text-sm text-white/70 line-through">{rupees(row.mrp)}</p> : null}
        </div>
        <p className="mt-1 flex items-center gap-3 text-xs text-white/85">
          <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {duration(row.durationMonths)}</span>
          <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" /> {row.totalVisits} visits</span>
        </p>
      </div>

      <div className="flex-1 space-y-3 px-4 py-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Includes {row.serviceCount} service{row.serviceCount === 1 ? "" : "s"}
        </p>
        <ul className="space-y-1.5">
          {row.services.map((s) => {
            const Icon = serviceIcon(s.icon);
            return (
              <li key={s.subcategoryId} className="flex items-center gap-2 text-sm">
                <Icon className={`h-4 w-4 shrink-0 ${s.available ? "text-slate-500" : "text-rose-400"}`} />
                <span className={`min-w-0 flex-1 truncate ${s.available ? "text-slate-800" : "text-rose-600 line-through"}`}>
                  {s.name}
                </span>
                <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                  {s.visits}×
                </span>
              </li>
            );
          })}
        </ul>

        {row.unavailableCount > 0 ? (
          <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {row.unavailableCount} service{row.unavailableCount === 1 ? " is" : "s are"} switched off in the catalogue,
            so customers cannot see this plan until {row.unavailableCount === 1 ? "it is" : "they are"} back on.
          </p>
        ) : null}

        {(() => {
          const names = [...new Set((row.services || []).map((s) => s.categoryName).filter(Boolean))];
          return names.length > 1 && !(row.zoneIds || []).length ? (
            <p className="flex items-start gap-2 rounded-lg bg-sky-50 px-3 py-2 text-xs font-medium text-sky-900">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Uses {names.join(", ")}. Customers see this plan only in areas (zones) that serve all of these categories.
            </p>
          ) : null;
        })()}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-4 py-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onToggle(row)}
            title="Click to switch on or off"
            className={`inline-flex h-6 w-11 items-center rounded-full px-0.5 transition-colors ${off ? "bg-slate-300" : "bg-emerald-500"}`}
            aria-label={off ? "Switch on" : "Switch off"}
          >
            <span className={`h-5 w-5 rounded-full bg-white shadow transition-transform ${off ? "" : "translate-x-5"}`} />
          </button>
          <span className="text-xs font-semibold text-slate-600">{off ? "Hidden" : "Live"}</span>
          <span className="inline-flex items-center gap-1 text-xs text-slate-500" title="Plans sold">
            <Users className="h-3.5 w-3.5" /> {row.soldCount} sold
          </span>
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => onEdit(row)}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label={`Edit ${row.name}`}
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(row)}
            className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
            aria-label={`Delete ${row.name}`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * The Silver / Gold / Diamond boxes on the AMC home screen.
 *
 * Each box bundles several catalogue services under one price and one term. What the
 * office builds here is exactly what a customer opens and buys.
 */
export default function Memberships() {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [deleting, setDeleting] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await amcAdminApi.getMemberships());
    } catch (error) {
      toast.error(errorMessage(error, "Could not load the plans"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (row) => {
    const next = row.status === "active" ? "inactive" : "active";
    try {
      await amcAdminApi.setMembershipStatus(row._id, next);
      toast.success(next === "active" ? `${row.name} is now live` : `${row.name} is hidden from customers`);
      load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not change the status"));
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeletingBusy(true);
    try {
      await amcAdminApi.deleteMembership(deleting._id);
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
  const visible = useMemo(
    () => rows.filter((r) => !term || r.name.toLowerCase().includes(term)),
    [rows, term],
  );

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="AMC memberships"
        title="Membership plans"
        description="The boxes customers see on the AMC home screen — pick the services inside each one, how many visits, how long it runs and what it costs."
        actions={
          <Button onClick={() => navigate("/admin/amc/memberships/new")}>
            <Plus className="mr-2 h-4 w-4" /> Add plan
          </Button>
        }
      />

      {rows.length > 3 ? (
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search plans"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
      ) : null}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-72 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      ) : visible.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((row) => (
            <MembershipCard
              key={row._id}
              row={row}
              onEdit={(r) => navigate(`/admin/amc/memberships/${r._id}/edit`)}
              onDelete={setDeleting}
              onToggle={toggle}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-50 text-violet-600">
            <Award className="h-6 w-6" />
          </span>
          <h3 className="mt-4 text-base font-bold text-slate-900">
            {rows.length ? "No plan matches that search" : "No membership plans yet"}
          </h3>
          <p className="mt-1 max-w-md text-sm text-slate-500">
            {rows.length
              ? "Try a different name."
              : "Create a Silver, Gold or Diamond box: choose the services it includes and the visits for each, set the duration and price, and it appears on the customer's AMC home."}
          </p>
          {!rows.length ? (
            <Button className="mt-5" onClick={() => navigate("/admin/amc/memberships/new")}>
              <Plus className="mr-2 h-4 w-4" /> Create your first plan
            </Button>
          ) : null}
        </div>
      )}

      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className={CN_DIALOG_CONTENT_CLASS}>
          <DialogHeader className="px-6 pt-6">
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-rose-500" /> Delete plan
            </DialogTitle>
          </DialogHeader>
          <div className="px-6 py-4 text-sm text-slate-600">
            Delete <b className="text-slate-900">{deleting?.name}</b>? Customers will no longer see or buy it.
            {deleting?.soldCount ? (
              <> The {deleting.soldCount} customer{deleting.soldCount === 1 ? "" : "s"} who already bought it keep their
              cover until it ends.</>
            ) : null}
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
