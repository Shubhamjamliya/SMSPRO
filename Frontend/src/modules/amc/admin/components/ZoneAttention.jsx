import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import Button from "@/shared/components/ui/Button";
import amcAdminApi from "../services/amcAdminApi";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

/**
 * Two things the office has to act on: contractors outside every zone (they receive no
 * AMC job until given one) and contractors asking to move to another zone.
 */
export default function ZoneAttention({ onChanged }) {
  const [data, setData] = useState(null);
  const [picked, setPicked] = useState({});
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await amcAdminApi.getZoneAttention());
    } catch (error) {
      toast.error(errorMessage(error, "Could not check contractor zones"));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (key, action, success) => {
    setBusy(key);
    try {
      await action();
      toast.success(success);
      onChanged?.();
    } catch (error) {
      toast.error(errorMessage(error, "That did not work"));
    } finally {
      await load();
      setBusy("");
    }
  };

  if (!data || (!data.requests.length && !data.outsideZones.length)) return null;

  return (
    <div className="space-y-3">
      {data.requests.length ? (
        <section className="rounded-xl border border-blue-200 bg-blue-50/60 p-4">
          <h2 className="text-sm font-bold text-slate-900">Zone change requests</h2>
          <ul className="mt-2 divide-y divide-blue-100">
            {data.requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                <div className="text-sm">
                  <b className="text-slate-900">{r.name}</b> <span className="text-slate-500">{r.phone}</span>
                  <p className="text-xs text-slate-600">
                    {r.from || "No zone"} → <b>{r.to}</b>
                    {r.reason ? ` — “${r.reason}”` : ""}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" disabled={busy === r.id} onClick={() => run(r.id, () => amcAdminApi.decideZoneRequest(r.id, true), "Zone changed")}>Approve</Button>
                  <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => run(r.id, () => amcAdminApi.decideZoneRequest(r.id, false), "Request declined")}>Decline</Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {data.outsideZones.length ? (
        <section className="rounded-xl border border-amber-300 bg-amber-50 p-4">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-amber-900">
            <AlertTriangle className="h-4 w-4" /> {data.outsideZones.length} approved contractor{data.outsideZones.length === 1 ? " is" : "s are"} not in any zone
          </h2>
          <p className="mt-0.5 text-xs text-amber-800">They receive no AMC membership job until you give them a zone.</p>
          <ul className="mt-2 divide-y divide-amber-200">
            {data.outsideZones.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                <div className="min-w-0 text-sm">
                  <b className="text-slate-900">{c.name}</b> <span className="text-slate-500">{c.phone}</span>
                  <p className="truncate text-xs text-slate-600">{c.address || "Location not set"}</p>
                </div>
                <div className="flex gap-2">
                  <select
                    value={picked[c.id] || ""}
                    onChange={(e) => setPicked((p) => ({ ...p, [c.id]: e.target.value }))}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-[#FF6A00]"
                    aria-label={`Zone for ${c.name}`}
                  >
                    <option value="">Choose zone</option>
                    {data.zones.map((z) => <option key={z._id} value={z._id}>{z.name}</option>)}
                  </select>
                  <Button
                    size="sm"
                    disabled={!picked[c.id] || busy === c.id}
                    onClick={() => run(c.id, () => amcAdminApi.setContractorZone(c.id, picked[c.id]), `Zone given to ${c.name}`)}
                  >
                    Assign
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
