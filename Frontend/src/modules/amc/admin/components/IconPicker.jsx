import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { SERVICE_ICON_KEYS, serviceIcon } from "../../shared/serviceIcons";

/**
 * Pick the icon a category, service or highlight is drawn with. Stores the icon KEY
 * (a lowercase lucide name), never a component — the customer app resolves it the same
 * way, so an icon removed from the set degrades to a wrench instead of crashing a page.
 */
export default function IconPicker({ label = "Icon", value, onChange, disabled, error }) {
  const [query, setQuery] = useState("");

  const keys = useMemo(() => {
    const term = query.trim().toLowerCase();
    const all = term ? SERVICE_ICON_KEYS.filter((k) => k.includes(term)) : SERVICE_ICON_KEYS;
    // The chosen icon stays visible even when the search would filter it out.
    return value && !all.includes(value) ? [value, ...all] : all;
  }, [query, value]);

  return (
    <div>
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>

      <div className="relative mb-2">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search icons"
          disabled={disabled}
          className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50"
        />
      </div>

      <div className="just-order-scroll grid max-h-44 grid-cols-6 gap-1.5 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/60 p-2 sm:grid-cols-8">
        {keys.map((key) => {
          const Icon = serviceIcon(key);
          const active = key === value;
          return (
            <button
              key={key}
              type="button"
              title={key}
              disabled={disabled}
              onClick={() => onChange(key)}
              className={`flex h-10 items-center justify-center rounded-lg border transition-colors ${
                active
                  ? "border-blue-500 bg-blue-600 text-white shadow-sm"
                  : "border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:bg-blue-50"
              } disabled:cursor-not-allowed disabled:opacity-50`}
            >
              <Icon className="h-4 w-4" />
            </button>
          );
        })}
        {!keys.length && (
          <p className="col-span-full py-3 text-center text-xs text-slate-500">No icon matches "{query}"</p>
        )}
      </div>

      {error ? <p className="mt-1.5 text-xs font-medium text-rose-600">{error}</p> : null}
    </div>
  );
}
