import { Check } from "lucide-react";

/**
 * "Where is this sold": every zone, or only the ones ticked. `value` is the list of chosen
 * zone ids; an empty list means every zone, which is also what unticking the last chip does.
 */
export default function ZoneChooser({ zones, value, onChange, allHint }) {
  const chosen = value || [];
  const some = chosen.length > 0;

  return (
    <div className="space-y-3">
      <div className="flex rounded-lg bg-slate-100 p-1 text-sm font-semibold sm:w-fit">
        <button
          type="button"
          onClick={() => onChange([])}
          className={`rounded-md px-3 py-1.5 ${!some ? "bg-white text-violet-700 shadow-sm" : "text-slate-600"}`}
        >
          All zones
        </button>
        <button
          type="button"
          onClick={() => zones.length && !some && onChange([String(zones[0]._id)])}
          className={`rounded-md px-3 py-1.5 ${some ? "bg-white text-violet-700 shadow-sm" : "text-slate-600"}`}
        >
          Only some zones
        </button>
      </div>

      {!some ? (
        <p className="text-xs font-medium text-slate-500">{allHint}</p>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {zones.map((zone) => {
              const zid = String(zone._id);
              const on = chosen.includes(zid);
              return (
                <button
                  key={zid}
                  type="button"
                  onClick={() => onChange(on ? chosen.filter((z) => z !== zid) : [...chosen, zid])}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold ${
                    on ? "border-violet-600 bg-violet-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-violet-300"
                  }`}
                >
                  {on ? <Check className="h-3.5 w-3.5" /> : null}
                  {zone.name}
                  {zone.city ? <span className={on ? "text-white/80" : "text-slate-400"}>· {zone.city}</span> : null}
                </button>
              );
            })}
          </div>
          <p className="text-xs font-medium text-slate-500">
            Sold only in the selected zones, even if a zone has not switched on this category. Untick all to go back to "All zones".
          </p>
        </div>
      )}
      {!zones.length ? <p className="text-xs font-medium text-amber-700">No zones have been created yet (AMC → Zones).</p> : null}
    </div>
  );
}
