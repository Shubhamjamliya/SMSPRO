import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { AlertTriangle, BriefcaseBusiness, Pencil, Plus, Search, Trash2, Users } from "lucide-react";
import { PageHeader, AdminTable, StatusBadge } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { fieldOpsApi } from "../../services/fieldOpsApi";
import { CN_ADMIN_PAGE_CLASS, CN_DIALOG_CONTENT_CLASS } from "../../utils/adminTheme";
import { serviceIcon } from "@/modules/amc/shared/serviceIcons";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

/**
 * Professions — the trades that decide which bookings reach which contractor.
 *
 * One list for Construction and AMC together, because one contractor works in both.
 * Attaching a category here is what makes that category's bookings reachable at all,
 * so the "no contractors" warning below is the most useful thing on the page.
 */
export default function Professions({ moduleKey = "construction" }) {
  const navigate = useNavigate();
  const api = useMemo(() => fieldOpsApi(moduleKey), [moduleKey]);
  const base = `/admin/${moduleKey === "amc" ? "amc" : "construction"}/professions`;

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows((await api.listProfessions({ limit: 200 }))?.professions || []);
    } catch (error) {
      toast.error(errorMessage(error, "Could not load the professions"));
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => { load(); }, [load]);

  const visible = rows.filter((row) =>
    !search.trim() || row.name.toLowerCase().includes(search.trim().toLowerCase()));

  const unstaffed = rows.filter((r) => r.contractorCount === 0 && r.status === "active").length;

  const remove = async () => {
    setBusy(true);
    try {
      await api.deleteProfession(deleting._id);
      toast.success(`${deleting.name} deleted`);
      setDeleting(null);
      load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not delete the profession"));
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    {
      key: "name",
      header: "Profession",
      cell: (row) => {
        const Icon = serviceIcon(row.icon);
        return (
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-[#FF6A00]">
              <Icon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold text-slate-900">{row.name}</p>
              {row.description ? (
                <p className="truncate text-xs text-slate-500">{row.description}</p>
              ) : null}
            </div>
          </div>
        );
      },
    },
    {
      key: "covers",
      header: "Covers",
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
    {
      key: "contractors",
      header: "Contractors",
      align: "center",
      cell: (row) => (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
            row.contractorCount ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-700"
          }`}
          title={row.contractorCount ? "" : "Nobody holds this profession, so its bookings reach no one"}
        >
          <Users className="h-3 w-3" />
          {row.contractorCount}
        </span>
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
        title="Professions"
        description="A trade, and the AMC and Construction categories it covers. A booking is offered to contractors who hold a profession covering its category — so this is what connects your catalogue to your network."
        actions={
          <Button onClick={() => navigate(`${base}/new`)}>
            <Plus className="mr-2 h-4 w-4" /> Add profession
          </Button>
        }
      />

      {unstaffed > 0 ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          <strong>{unstaffed} active profession{unstaffed === 1 ? " has" : "s have"} no contractors.</strong>{" "}
          Bookings for the categories they cover will reach nobody until a contractor is given them.
        </div>
      ) : null}

      <div className="relative min-w-[200px]">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search professions"
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
        />
      </div>

      <AdminTable
        columns={columns}
        data={visible}
        loading={loading}
        getRowId={(row) => row._id}
        emptyState={{
          icon: <BriefcaseBusiness className="h-10 w-10" />,
          title: "No professions yet",
          description: "Add a trade like Electrician or Plumber, then attach the categories it covers.",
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
            Bookings for the {(deleting?.amcCategoryCount || 0) + (deleting?.constructionCategoryCount || 0)}{" "}
            categories it covers will stop reaching contractors through this trade.
            Contractors holding it must have it removed first.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>Cancel</Button>
            <Button variant="destructive" isLoading={busy} onClick={remove}>Delete profession</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
