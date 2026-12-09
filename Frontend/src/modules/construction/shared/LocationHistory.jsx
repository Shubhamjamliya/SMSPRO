import { ArrowRight, ExternalLink, MapPin } from "lucide-react";
import { dateTime } from "./format";

const SOURCE = {
  registration: { label: "Registered", tone: "bg-blue-50 text-blue-700" },
  contractor: { label: "Changed by contractor", tone: "bg-amber-50 text-amber-800" },
  admin: { label: "Changed by admin", tone: "bg-violet-50 text-violet-700" },
};

const mapUrl = (p) => `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;
const title = (p) => [p.area, p.city].filter(Boolean).join(", ") || p.address || "Pinned location";

function Place({ place, label }) {
  if (!place) return null;
  return (
    <div className="min-w-0 flex-1">
      <p className="text-[10.5px] font-semibold uppercase tracking-wide text-gray-400">{label}</p>
      <p className="truncate text-sm font-semibold text-gray-900">{title(place)}</p>
      <p className="line-clamp-2 text-xs text-gray-500">{place.address}</p>
      {Number.isFinite(place.lat) ? (
        <a href={mapUrl(place)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#FF6A00] hover:underline">
          <MapPin className="h-3 w-3" /> Map <ExternalLink className="h-3 w-3" />
        </a>
      ) : null}
    </div>
  );
}

/** Newest-first list of every change to a contractor's base location. */
export default function LocationHistory({ history = [] }) {
  if (!history.length) {
    return <p className="py-4 text-center text-sm text-gray-400">No location changes recorded yet.</p>;
  }
  return (
    <ol className="space-y-3">
      {history.map((h, i) => {
        const src = SOURCE[h.source] || SOURCE.contractor;
        return (
          <li key={`${h.at}-${i}`} className="rounded-xl border border-gray-200 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${src.tone}`}>
                {src.label}{h.source === "admin" && h.byName ? ` · ${h.byName}` : ""}
              </span>
              <span className="text-xs text-gray-500">{dateTime(h.at)}</span>
            </div>
            <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
              {h.from ? (
                <>
                  <Place place={h.from} label="From" />
                  <ArrowRight className="mt-5 hidden h-4 w-4 shrink-0 text-gray-400 sm:block" />
                </>
              ) : null}
              <Place place={h.to} label={h.from ? "To" : "Set to"} />
            </div>
            {h.movedKm != null ? (
              <p className="mt-2 text-xs font-medium text-gray-600">
                {h.movedKm < 0.1 ? "Moved only a few metres" : `Moved about ${h.movedKm} km`}
              </p>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
