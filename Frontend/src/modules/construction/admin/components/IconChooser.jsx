import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { SERVICE_ICON_KEYS, serviceIcon } from "@/modules/amc/shared/serviceIcons";

/**
 * Pick an icon from the platform's set. Every icon is shown (the page scrolls once; there is no
 * box inside the page to scroll), with a search to narrow them, and the chosen one stays visible
 * even when the search would hide it. Stores the icon KEY, never a component, like the AMC picker
 * this replaces on construction screens.
 */
export default function IconChooser({ label = "Icon", value, onChange, disabled }) {
  const [query, setQuery] = useState("");

  const keys = useMemo(() => {
    const term = query.trim().toLowerCase();
    const all = term ? SERVICE_ICON_KEYS.filter((k) => k.includes(term)) : SERVICE_ICON_KEYS;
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
          placeholder={`Search ${SERVICE_ICON_KEYS.length} icons`}
          disabled={disabled}
          className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#FF6A00] focus:ring-2 focus:ring-[#FF6A00]/20 disabled:bg-slate-50"
        />
      </div>
      <div className="grid grid-cols-6 gap-1.5 rounded-lg border border-slate-200 bg-slate-50/60 p-2 sm:grid-cols-8 lg:grid-cols-10">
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
                  ? "border-[#FF6A00] bg-[#FF6A00] text-white shadow-sm"
                  : "border-slate-200 bg-white text-slate-600 hover:border-orange-300 hover:bg-orange-50"
              } disabled:cursor-not-allowed disabled:opacity-50`}
            >
              <Icon className="h-4 w-4" />
            </button>
          );
        })}
        {!keys.length ? (
          <p className="col-span-full py-3 text-center text-xs text-slate-500">No icon matches "{query}"</p>
        ) : null}
      </div>
    </div>
  );
}
