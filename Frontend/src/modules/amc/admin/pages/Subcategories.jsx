import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { AlertTriangle, ListTree, Pencil, Plus, Search, Trash2, Layers } from "lucide-react";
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
import { serviceIcon } from "../../shared/serviceIcons";
import { CN_ADMIN_PAGE_CLASS, CN_DIALOG_CONTENT_CLASS } from "@/modules/construction/admin/utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

/**
 * The services inside a category — "RO repair", "AC service", "Laptop AMC".
 *
 * The category filter lives in the URL so the office can come straight here from a
 * category and keep that scope while adding several services in a row.
 */
export default function Subcategories() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const categoryId = params.get("categoryId") || "";

  const [rows, setRows] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [deleting, setDeleting] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [subs, cats] = await Promise.all([
        amcAdminApi.getSubcategories(categoryId ? { categoryId } : {}),
        amcAdminApi.getCategories(),
      ]);
      setRows(subs);
      setCategories(cats);
    } catch (error) {
      toast.error(errorMessage(error, "Could not load services"));
    } finally {
      setLoading(false);
    }
  }, [categoryId]);

  useEffect(() => {
    load();
  }, [load]);

  const setCategory = (value) => {
    const next = new URLSearchParams(params);
    if (value) next.set("categoryId", value);
    else next.delete("categoryId");
    setParams(next, { replace: true });
  };

  const toggleStatus = async (row) => {
    const next = row.status === "active" ? "inactive" : "active";
    try {
      await amcAdminApi.setSubcategoryStatus(row._id, next);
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
      await amcAdminApi.deleteSubcategory(deleting._id);
      toast.success(`${deleting.name} deleted`);
      setDeleting(null);
      load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not delete this service"));
    } finally {
      setDeletingBusy(false);
    }
  };

  const term = search.trim().toLowerCase();
  const visible = rows.filter((row) => !term || row.name.toLowerCase().includes(term));

  const addLink = `/admin/amc/services/new${categoryId ? `?categoryId=${categoryId}` : ""}`;

  const columns = [
    {
      key: "name",
      header: "Service",
      cell: (row) => {
        const Icon = serviceIcon(row.icon);
        return (
          <div className="flex items-center gap-3">
            {row.image ? (
              <img src={row.image} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
            ) : (
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <Icon className="h-5 w-5" />
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate font-semibold text-slate-900">{row.name}</p>
              <p className="truncate text-xs text-slate-500">{row.tagline || `/${row.slug}`}</p>
            </div>
          </div>
        );
      },
    },
    {
      key: "category",
      header: "Category",
      cell: (row) => <span className="text-slate-700">{row.categoryId?.name || "—"}</span>,
    },
    {
      key: "planCount",
      header: "Plans",
      align: "center",
      cell: (row) =>
        row.planCount ? (
          <button
            type="button"
            onClick={() => navigate(`/admin/amc/plans?subcategoryId=${row._id}`)}
            className="font-semibold text-blue-600 hover:underline"
          >
            {row.planCount}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => navigate(`/admin/amc/plans/new?subcategoryId=${row._id}`)}
            className="text-xs font-medium text-amber-600 hover:underline"
          >
            Add plans
          </button>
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
            onClick={() => navigate(`/admin/amc/plans?subcategoryId=${row._id}`)}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label={`Plans for ${row.name}`}
          >
            <Layers className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => navigate(`/admin/amc/services/${row._id}/edit`)}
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
        eyebrow="AMC catalogue"
        title="Services"
        description="What sits inside each category — RO repair, AC service, laptop AMC. Plans are priced per service."
        actions={
          <Button onClick={() => navigate(addLink)} disabled={!categories.length}>
            <Plus className="mr-2 h-4 w-4" /> Add service
          </Button>
        }
      />

      {!categories.length && !loading ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Create a category first — every service belongs to one.{" "}
          <button
            type="button"
            onClick={() => navigate("/admin/amc/categories/new")}
            className="font-semibold underline"
          >
            Add a category
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search services"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
        <select
          value={categoryId}
          onChange={(e) => setCategory(e.target.value)}
          className="h-10 min-w-[180px] rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c._id} value={c._id}>
              {c.name}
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
          icon: <ListTree className="h-10 w-10" />,
          title: "No services yet",
          description: "Add the services customers can take cover on, like RO repair or AC service.",
          action: categories.length ? (
            <Button onClick={() => navigate(addLink)}>
              <Plus className="mr-2 h-4 w-4" /> Add service
            </Button>
          ) : null,
        }}
      />

      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className={CN_DIALOG_CONTENT_CLASS}>
          <DialogHeader className="px-6 pt-6">
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-rose-500" /> Delete service
            </DialogTitle>
          </DialogHeader>
          <div className="px-6 py-4 text-sm text-slate-600">
            Delete <b className="text-slate-900">{deleting?.name}</b>? Its plans must be deleted first.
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
