import { useEffect, useState } from "react";
import { toast } from "sonner";
import Button from "@/shared/components/ui/Button";
import Input from "@/shared/components/ui/Input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import constructionAdminApi from "../services/adminApi";
import amcAdminApi from "@/modules/amc/admin/services/amcAdminApi";
import { CN_DIALOG_CONTENT_CLASS } from "../utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

/**
 * Pick a contractor for one booking. `target` is null while closed, otherwise
 * { row, serviceId, serviceName } — a bought plan is assigned service by service.
 * The booking goes through the same endpoint as its own module's page.
 */
export default function AssignContractorDialog({ target, onClose, onDone }) {
  const [contractors, setContractors] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState("");
  const [assigningId, setAssigningId] = useState("");

  useEffect(() => {
    if (!target) return undefined;
    const { row, serviceId } = target;
    let alive = true;
    setContractors([]);
    setFilter("");
    setLoading(true);
    let request;
    if (row.kind === "plan") request = amcAdminApi.getServiceContractors(row.id, serviceId);
    else if (row.segment === "amc") request = amcAdminApi.getAssignableContractors(row.id);
    else request = constructionAdminApi.getAssignableContractors(row.id);
    request
      .then((list) => alive && setContractors(list))
      .catch((error) => toast.error(errorMessage(error, "Could not load contractors")))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [target]);

  const assign = async (contractor) => {
    const { row, serviceId } = target;
    setAssigningId(contractor.id);
    try {
      if (row.kind === "plan") await amcAdminApi.assignServiceContractor(row.id, serviceId, contractor.id);
      else if (row.segment === "amc") await amcAdminApi.assignPackageRequest(row.id, contractor.id);
      else await constructionAdminApi.assignPackageRequest(row.id, contractor.id);
      toast.success(`Sent to ${contractor.businessName || contractor.name}. It is theirs once they accept.`);
      onClose();
    } catch (error) {
      toast.error(errorMessage(error, "Could not assign the contractor"));
    } finally {
      setAssigningId("");
      onDone?.();
    }
  };

  const shown = contractors.filter((c) => {
    const q = filter.trim().toLowerCase();
    return !q || `${c.businessName || c.name} ${c.ownerName || ""} ${c.phone}`.toLowerCase().includes(q);
  });

  return (
    <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={`${CN_DIALOG_CONTENT_CLASS} max-w-lg`}>
        <DialogHeader className="shrink-0 border-b border-gray-100 px-4 py-3.5 pr-12 text-left sm:px-5">
          <DialogTitle className="text-base">
            Assign {target?.serviceName || target?.row.title} · {target?.row.reference}
          </DialogTitle>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-5">
          <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search contractor" />
          {loading ? (
            <p className="py-6 text-center text-sm text-gray-500">Loading contractors…</p>
          ) : shown.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-500">No approved contractor found.</p>
          ) : (
            <ul className="space-y-2">
              {shown.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-gray-900">{c.businessName || c.name}</p>
                    <p className="truncate text-xs text-gray-500">
                      {[c.phone, c.inZone ? "In zone" : "", c.doesService ? "Does this service" : ""].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <Button size="sm" onClick={() => assign(c)} disabled={Boolean(assigningId)}>
                    {assigningId === c.id ? "Assigning…" : "Assign"}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
