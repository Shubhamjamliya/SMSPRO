import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Award, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { PageHeader, AdminTable, StatusBadge } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import Input from "@/shared/components/ui/Input";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import constructionAdminApi from "../services/adminApi";
import BrandDialog from "../components/BrandDialog";
import BrandLogo from "../components/BrandLogo";
import { CN_ADMIN_PAGE_CLASS, CN_DIALOG_CONTENT_CLASS } from "../utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

/**
 * The brands of construction materials: a name and a logo, picked on each material. Renaming a
 * brand here renames it on every material that uses it. A brand in use cannot be deleted, only
 * switched off (which hides its name and logo from customers and stops it being picked again).
 */
export default function Brands() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState({ open: false, brand: null });
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      setRows(await constructionAdminApi.getBrands());
    } catch (error) {
      toast.error(errorMessage(error, "Could not load brands"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? rows.filter((r) => r.name.toLowerCase().includes(q)) : rows;
  }, [rows, search]);

  const remove = async () => {
    setBusy(true);
    try {
      await constructionAdminApi.deleteBrand(deleting._id);
      toast.success("Brand deleted");
      setDeleting(null);
      load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not delete this brand"));
    } finally {
      setBusy(false);
    }
  };

  const switchOff = async () => {
    setBusy(true);
    try {
      await constructionAdminApi.updateBrand(deleting._id, { status: "inactive" });
      toast.success("Brand switched off");
      setDeleting(null);
      load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not switch this brand off"));
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    {
      key: "name",
      header: "Brand",
      cell: (row) => (
        <div className="flex min-w-0 items-center gap-3">
          <BrandLogo brand={row} />
          <p className="truncate font-semibold text-gray-900">{row.name}</p>
        </div>
      ),
    },
    {
      key: "materials",
      header: "Materials",
      align: "center",
      cell: (row) => <span className="font-semibold tabular-nums text-gray-900">{row.materialCount ?? 0}</span>,
    },
    { key: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (row) => (
        <div className="flex justify-end gap-1.5">
          <Button variant="outline" size="sm" onClick={() => setDialog({ open: true, brand: row })} title="Edit brand">
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setDeleting(row)} title="Delete brand" className="border-red-200 text-red-600 hover:bg-red-50">
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  const renderMobileCard = (row) => (
    <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <BrandLogo brand={row} />
          <div className="min-w-0">
            <p className="truncate font-semibold text-gray-900">{row.name}</p>
            <p className="text-xs text-gray-500">{row.materialCount ?? 0} material{row.materialCount === 1 ? "" : "s"}</p>
          </div>
        </div>
        <StatusBadge status={row.status} />
      </div>
      <div className="mt-3 flex gap-1.5 border-t border-gray-200/80 pt-2">
        <Button size="sm" variant="outline" className="h-8 flex-1 text-xs" onClick={() => setDialog({ open: true, brand: row })}>
          <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit
        </Button>
        <Button size="sm" variant="outline" className="h-8 border-red-200 px-2.5 text-red-600" onClick={() => setDeleting(row)}>
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );

  const inUse = (deleting?.materialCount || 0) > 0;

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="Construction · Material Services"
        title="Brands"
        description="The makers of the materials you sell. Pick a brand on each material; rename it here once and every material follows."
        actions={
          <Button onClick={() => setDialog({ open: true, brand: null })}>
            <Plus className="mr-1.5 h-4 w-4" /> Add brand
          </Button>
        }
      />

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <Input className="pl-9" placeholder="Search brands…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <AdminTable
        columns={columns}
        data={filtered}
        loading={loading}
        skeletonRows={5}
        getRowId={(row) => row._id}
        renderMobileCard={renderMobileCard}
        emptyState={{
          icon: <Award className="h-10 w-10" />,
          title: search ? "No brands match" : "No brands yet",
          description: search
            ? "Try a different search."
            : "Add the brands you sell, such as UltraTech or ACC, then pick them on your materials.",
        }}
      />

      <BrandDialog
        open={dialog.open}
        brand={dialog.brand}
        onClose={() => setDialog({ open: false, brand: null })}
        onSaved={() => { setDialog({ open: false, brand: null }); load(); }}
      />

      <Dialog open={Boolean(deleting)} onOpenChange={(o) => !o && !busy && setDeleting(null)}>
        <DialogContent className={`${CN_DIALOG_CONTENT_CLASS} max-w-md`}>
          <DialogHeader className="shrink-0 border-b border-gray-100 px-4 py-3.5 pr-12 text-left sm:px-5">
            <DialogTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-5 w-5 text-red-500" /> {inUse ? "This brand is in use" : "Delete brand"}
            </DialogTitle>
          </DialogHeader>
          <div className="px-4 py-4 sm:px-5">
            {inUse ? (
              <p className="text-sm text-gray-600">
                <strong className="text-gray-900">{deleting?.name}</strong> is used by {deleting.materialCount} material
                {deleting.materialCount === 1 ? "" : "s"}, so it can't be deleted. You can switch it off instead: its name
                and logo are hidden from customers and it can't be picked for new materials. Those materials stay on sale.
              </p>
            ) : (
              <p className="text-sm text-gray-600">
                Delete <strong className="text-gray-900">{deleting?.name}</strong>? No material uses it. This cannot be undone.
              </p>
            )}
          </div>
          <DialogFooter className="shrink-0 gap-2 border-t border-gray-100 px-4 py-3 sm:px-5">
            <Button variant="outline" onClick={() => setDeleting(null)} disabled={busy}>Cancel</Button>
            {inUse ? (
              <Button isLoading={busy} onClick={switchOff} disabled={deleting?.status === "inactive"}>
                {deleting?.status === "inactive" ? "Already switched off" : "Switch it off"}
              </Button>
            ) : (
              <Button variant="danger" isLoading={busy} onClick={remove}>Delete</Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
