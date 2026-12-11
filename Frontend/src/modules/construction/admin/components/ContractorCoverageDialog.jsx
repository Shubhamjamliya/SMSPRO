import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { BriefcaseBusiness, Check, Globe, Loader2 } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import Button from "@/shared/components/ui/Button";
import { fieldOpsApi } from "../services/fieldOpsApi";
import { CN_DIALOG_CONTENT_CLASS } from "../utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

function PickList({ icon: Icon, title, hint, options, selected, onToggle, empty, accent }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-2">
        <Icon className="h-4 w-4 text-slate-400" />
        <span className="text-sm font-semibold text-slate-800">{title}</span>
        <span className="ml-auto text-xs text-slate-400">{selected.length} selected</span>
      </div>
      <p className="mb-2 text-xs text-slate-500">{hint}</p>
      {options.length ? (
        <div className="grid max-h-44 grid-cols-1 gap-1.5 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/60 p-2 sm:grid-cols-2">
          {options.map((option) => {
            const on = selected.includes(option._id);
            return (
              <button
                key={option._id}
                type="button"
                onClick={() => onToggle(option._id)}
                className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-sm transition-colors ${
                  on ? `${accent} font-semibold` : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                  on ? "border-current" : "border-slate-300"
                }`}>
                  {on ? <Check className="h-3 w-3" /> : null}
                </span>
                <span className="truncate">{option.name}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-slate-300 px-3 py-2.5 text-xs text-slate-500">{empty}</p>
      )}
    </div>
  );
}

/**
 * Which trades a contractor holds, and which zones they cover — the two halves of
 * whether a booking reaches them.
 *
 * Shown as a dialog rather than a page: it is two tick-lists on an existing record,
 * not a form with its own content, and the office edits it while scanning the list.
 */
export default function ContractorCoverageDialog({ contractor, moduleKey = "construction", onClose, onSaved }) {
  const api = useMemo(() => fieldOpsApi(moduleKey), [moduleKey]);
  const [professions, setProfessions] = useState([]);
  const [zones, setZones] = useState([]);
  const [pickedProfessions, setPickedProfessions] = useState([]);
  const [pickedZones, setPickedZones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const id = contractor?._id;

  useEffect(() => {
    if (!id) return undefined;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const [p, z] = await Promise.all([
          api.listProfessions({ limit: 200, status: "active" }),
          api.listZones({ limit: 200, status: "active" }),
        ]);
        if (cancelled) return;
        setProfessions(p?.professions || []);
        setZones(z?.zones || []);
        // The row may carry either populated objects or bare ids depending on the list.
        setPickedProfessions((contractor.professions || []).map((v) => v?._id || v));
        setPickedZones((contractor.zones || []).map((v) => v?._id || v));
      } catch (error) {
        if (!cancelled) toast.error(errorMessage(error, "Could not load zones and professions"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [api, id, contractor]);

  const toggle = (setter) => (value) =>
    setter((list) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]));

  const save = async () => {
    setSaving(true);
    try {
      await api.updateContractorCoverage(id, { professions: pickedProfessions, zones: pickedZones });
      toast.success("Coverage updated");
      onSaved?.();
      onClose?.();
    } catch (error) {
      toast.error(errorMessage(error, "Could not save the coverage"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={Boolean(contractor)} onOpenChange={(open) => !open && onClose?.()}>
      <DialogContent className={CN_DIALOG_CONTENT_CLASS}>
        <DialogHeader>
          <DialogTitle>Coverage — {contractor?.businessName || "contractor"}</DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
          </div>
        ) : (
          <div className="space-y-5">
            <PickList
              icon={BriefcaseBusiness}
              title="Professions"
              hint="The trades they work in. A booking only reaches them if one of these covers its category — across AMC and Construction both."
              options={professions}
              selected={pickedProfessions}
              onToggle={toggle(setPickedProfessions)}
              empty="No active professions yet. Create one first."
              accent="border-orange-400 bg-orange-50 text-orange-800"
            />

            <PickList
              icon={Globe}
              title="Zones"
              hint="The areas they cover."
              options={zones}
              selected={pickedZones}
              onToggle={toggle(setPickedZones)}
              empty="No active zones yet."
              accent="border-blue-400 bg-blue-50 text-blue-800"
            />

            {!pickedProfessions.length ? (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-900">
                With no profession, this contractor will not be offered any booking.
              </p>
            ) : null}
            {!pickedZones.length ? (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                No zones selected. They are treated as <strong>not zoned yet</strong> and stay
                eligible everywhere, so existing contractors are never cut off by mistake.
                Pick zones to limit them to those areas.
              </p>
            ) : null}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button isLoading={saving} disabled={loading} onClick={save}>Save coverage</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
