import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { AlertTriangle, LayoutGrid, Pencil, Plus, Search, Trash2 } from "lucide-react";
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
 * The top level of the AMC catalogue — Home AMC, Onsite AMC, IT AMC.
 *
 * Add and edit happen on their own page rather than in a dialog: a category carries
 * artwork and copy, and a cramped modal is where those get skipped.
 */
export default function Categories() {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [deleting, setDeleting] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await amcAdminApi.getCategories());
    } catch (error) {
      toast.error(errorMessage(error, "Could not load categories"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggleStatus = async (row) => {
    const next = row.status === "active" ? "inactive" : "active";
    try {
      await amcAdminApi.setCategoryStatus(row._id, next);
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
      await amcAdminApi.deleteCategory(deleting._id);
      toast.success(`${deleting.name} deleted`);
      setDeleting(null);
      load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not delete this category"));
    } finally {
      setDeletingBusy(false);
    }
  };

  const term = search.trim().toLowerCase();
  const visible = rows.filter(
    (row) =>
      (!statusFilter || row.status === statusFilter) &&
      (!term || row.name.toLowerCase().includes(term) || (row.slug || "").includes(term)),
  );

  const columns = [
    {
      key: "name",
      header: "Category",
      cell: (row) => {
        const Icon = serviceIcon(row.icon);
        return (
          <div className="flex items-center gap-3">
            {row.image ? (
              <img src={row.image} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
            ) : (
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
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
      key: "subcategoryCount",
      header: "Services",
      align: "center",
      cell: (row) => <span className="font-semibold text-slate-700">{row.subcategoryCount}</span>,
    },
    {
      key: "planCount",
      header: "Plans",
      align: "center",
      cell: (row) => <span className="font-semibold text-slate-700">{row.planCount}</span>,
    },
    { key: "displayOrder", header: "Order", align: "center" },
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
            onClick={() => navigate(`/admin/amc/categories/${row._id}/edit`)}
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
        title="Categories"
        description="The top level customers browse — Home AMC, Onsite AMC, IT AMC. Each holds the services beneath it."
        actions={
          <Button onClick={() => navigate("/admin/amc/categories/new")}>
            <Plus className="mr-2 h-4 w-4" /> Add category
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search categories"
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
          icon: <LayoutGrid className="h-10 w-10" />,
          title: "No categories yet",
          description: "Add Home AMC, Onsite AMC or IT AMC to start building the catalogue.",
          action: (
            <Button onClick={() => navigate("/admin/amc/categories/new")}>
              <Plus className="mr-2 h-4 w-4" /> Add category
            </Button>
          ),
        }}
      />

      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className={CN_DIALOG_CONTENT_CLASS}>
          <DialogHeader className="px-6 pt-6">
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-rose-500" /> Delete category
            </DialogTitle>
          </DialogHeader>
          <div className="px-6 py-4 text-sm text-slate-600">
            Delete <b className="text-slate-900">{deleting?.name}</b>? Customers will no longer see it.
            Any service still inside it has to be removed first.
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
