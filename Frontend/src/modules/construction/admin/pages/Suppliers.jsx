import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Pencil, Plus, Search, Trash2, Truck } from "lucide-react";
import { PageHeader, AdminTable, StatusBadge } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import Input from "@/shared/components/ui/Input";
import constructionAdminApi from "../services/adminApi";
import SupplierDialog from "../components/SupplierDialog";
import SelectBox from "../components/SelectBox";
import { CN_ADMIN_PAGE_CLASS, CN_ADMIN_SELECT_CLASS } from "../utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

const stateOf = (s) => {
  if (s.status === "registering") return { label: "Not finished registering", tone: "neutral" };
  if (s.status === "pending") return { label: "Waiting for approval", tone: "warning" };
  if (s.status === "rejected") return { label: "Not approved", tone: "danger" };
  return s.isActive ? { label: "Active", tone: "success" } : { label: "Switched off", tone: "neutral" };
};

const place = (s) => [s.baseLocation?.area, s.baseLocation?.city].filter(Boolean).join(", ") || "No shop location";

/** The shops the company buys material from. Orders to them are placed from a project or a customer's material request. */
export default function Suppliers() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [dialog, setDialog] = useState({ open: false, supplier: null });
  const [toCheck, setToCheck] = useState(0);
  useEffect(() => {
    // Needs the payments permission; without it the page is simply as before.
    constructionAdminApi.getSupplierPrices("waiting").then((d) => setToCheck(d.on ? d.prices.length : 0)).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    try {
      setRows(await constructionAdminApi.getSuppliers({ search: search.trim() || undefined, status: status || undefined }));
    } catch (error) {
      toast.error(errorMessage(error, "Could not load suppliers"));
    } finally {
      setLoading(false);
    }
  }, [search, status]);

  // Searching runs on the server (it also finds suppliers by material name), so wait for a pause in typing.
  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  const change = async (supplier, patch, done) => {
    try {
      await constructionAdminApi.updateSupplier(supplier._id, patch);
      toast.success(done);
      load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not save"));
    }
  };

  const remove = async (supplier) => {
    if (!window.confirm(`Delete ${supplier.businessName}? Orders already made stay on record.`)) return;
    try {
      await constructionAdminApi.deleteSupplier(supplier._id);
      toast.success("Supplier deleted");
      load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not delete this supplier"));
    }
  };

  const actions = (row) => (
    <div className="flex flex-wrap justify-end gap-1.5">
      {row.status === "pending" ? (
        <Button size="sm" variant="outline" onClick={() => {
          const rejectionReason = window.prompt("What should the supplier put right? They will see this.");
          if (rejectionReason?.trim()) change(row, { status: "rejected", rejectionReason: rejectionReason.trim() }, "Sent back to the supplier");
        }}>
          Send back
        </Button>
      ) : null}
      {["pending", "rejected"].includes(row.status) ? (
        <Button size="sm" onClick={() => change(row, { status: "approved" }, "Supplier approved")}>Approve</Button>
      ) : row.status === "registering" ? null : (
        <Button size="sm" variant="outline" onClick={() => change(row, { isActive: !row.isActive }, row.isActive ? "Supplier switched off" : "Supplier switched on")}>
          {row.isActive ? "Switch off" : "Switch on"}
        </Button>
      )}
      <Button size="sm" variant="outline" title="Edit supplier" onClick={() => setDialog({ open: true, supplier: row })}>
        <Pencil className="h-3.5 w-3.5" />
      </Button>
      <Button size="sm" variant="outline" title="Delete supplier" className="border-red-200 text-red-600 hover:bg-red-50" onClick={() => remove(row)}>
        <Trash2 className="h-3.5 w-3.5" />
      </Button>
    </div>
  );

  const sells = (row) => [
    ...(row.categories || []),
    ...(row.materials?.length ? [`${row.materials.length} single material${row.materials.length === 1 ? "" : "s"}`] : []),
  ].join(", ") || "Not set";

  const columns = [
    {
      key: "name",
      header: "Supplier",
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-gray-900">{row.businessName}</p>
          <p className="text-xs text-gray-500">{[row.ownerName, row.phone].filter(Boolean).join(" · ")}</p>
        </div>
      ),
    },
    { key: "place", header: "Shop", cell: (row) => <span className="text-gray-700">{place(row)}<span className="block text-xs text-gray-500">delivers up to {row.deliveryRadiusKm} km</span></span> },
    { key: "sells", header: "Sells", cell: (row) => <span className="line-clamp-2 text-gray-700">{sells(row)}</span> },
    { key: "open", header: "Open orders", align: "center", cell: (row) => <span className="font-semibold tabular-nums">{row.openOrders}</span> },
    { key: "status", header: "Status", cell: (row) => <StatusBadge {...stateOf(row)} /> },
    { key: "actions", header: "", align: "right", cell: actions },
  ];

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="Construction · Material Services"
        title="Suppliers"
        description="The shops the company buys material from. They never see what the customer pays."
        actions={<Button onClick={() => setDialog({ open: true, supplier: null })}><Plus className="mr-1.5 h-4 w-4" /> Add supplier</Button>}
      />
      {toCheck ? (
        <Link to="/admin/construction/supplier-prices" className="block rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
          {toCheck} supplier price{toCheck === 1 ? " is" : "s are"} waiting for your approval. Check {toCheck === 1 ? "it" : "them"} →
        </Link>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input className="pl-9" placeholder="Search by name, phone, area or material…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <SelectBox className={`${CN_ADMIN_SELECT_CLASS} sm:w-52`} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All suppliers</option>
          <option value="approved">Approved</option>
          <option value="pending">Waiting for approval</option>
          <option value="rejected">Not approved</option>
        </SelectBox>
      </div>
      <AdminTable
        columns={columns}
        data={rows}
        loading={loading}
        skeletonRows={5}
        getRowId={(row) => row._id}
        renderMobileCard={(row) => (
          <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-semibold text-gray-900">{row.businessName}</p>
                <p className="text-xs text-gray-500">{row.phone} · {place(row)}</p>
                <p className="mt-1 text-xs text-gray-600">{sells(row)}</p>
              </div>
              <StatusBadge {...stateOf(row)} />
            </div>
            <div className="mt-3 border-t border-gray-200/80 pt-2">{actions(row)}</div>
          </div>
        )}
        emptyState={{
          icon: <Truck className="h-10 w-10" />,
          title: search || status ? "No suppliers match" : "No suppliers yet",
          description: search || status ? "Try a different search." : "Add the shops you buy cement, steel, tiles and other material from.",
        }}
      />
      <SupplierDialog
        open={dialog.open}
        supplier={dialog.supplier}
        onClose={() => setDialog({ open: false, supplier: null })}
        onSaved={() => { setDialog({ open: false, supplier: null }); load(); }}
      />
    </div>
  );
}
