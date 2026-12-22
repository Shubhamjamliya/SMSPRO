import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Plus, Search, X } from "lucide-react";

/**
 * Search and pick site materials from the admin's rate card (names only, never prices).
 * Rendered in a portal so it sits outside the report form's <label>, which would otherwise
 * forward taps to the first input inside it.
 *
 *   options    [{ id, name, group, specification, unit }]
 *   pickedIds  rate card ids already on the report (one entry per row), shown as "Added ×N"
 *   onPick     (option) => void   adds a row; the sheet stays open so several can be added.
 *              The same item can be added again, for another floor.
 *   onCustom   () => void         adds an empty row to type by hand
 */
export default function MaterialPicker({ options, pickedIds, onPick, onCustom }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const groups = useMemo(() => {
    const term = query.trim().toLowerCase();
    const shown = term
      ? options.filter((o) => `${o.name} ${o.group} ${o.specification}`.toLowerCase().includes(term))
      : options;
    const byGroup = new Map();
    shown.forEach((o) => byGroup.set(o.group, [...(byGroup.get(o.group) || []), o]));
    return [...byGroup.entries()];
  }, [options, query]);

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 py-2.5 text-[13px] font-semibold text-orange-700"
      >
        <Search className="h-4 w-4" /> Search and add materials
      </button>

      {open
        ? createPortal(
            <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={close}>
              <div
                className="flex max-h-[85vh] w-full max-w-md flex-col rounded-t-2xl bg-white sm:rounded-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-2 border-b border-gray-100 p-3">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <input
                      autoFocus
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search doors, windows, tiles…"
                      className="w-full rounded-lg border border-gray-300 py-2.5 pl-9 pr-3 text-[14px] outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                    />
                  </div>
                  <button type="button" onClick={close} aria-label="Close" className="rounded-lg p-2 text-gray-500">
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-3">
                  {groups.length === 0 ? (
                    <p className="py-8 text-center text-[13px] text-gray-500">
                      {options.length ? "Nothing matches that search." : "No items on the list yet."}
                    </p>
                  ) : (
                    groups.map(([group, items]) => (
                      <div key={group} className="mb-3">
                        <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-gray-400">{group}</p>
                        <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
                          {items.map((o) => {
                            const added = pickedIds.filter((id) => id === o.id).length;
                            return (
                              <li key={o.id}>
                                <button
                                  type="button"
                                  onClick={() => onPick(o)}
                                  className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left"
                                >
                                  <span className="min-w-0">
                                    <span className="block truncate text-[14px] font-semibold text-gray-900">{o.name}</span>
                                    {o.specification || o.unit ? (
                                      <span className="block truncate text-[12px] text-gray-500">
                                        {[o.specification, o.unit && `per ${o.unit}`].filter(Boolean).join(" · ")}
                                      </span>
                                    ) : null}
                                  </span>
                                  <span className="flex shrink-0 items-center gap-2">
                                    {added ? (
                                      <span className="flex items-center gap-1 text-[12px] font-semibold text-emerald-600">
                                        <Check className="h-4 w-4" /> {added > 1 ? `Added ×${added}` : "Added"}
                                      </span>
                                    ) : null}
                                    <Plus className="h-5 w-5 text-orange-600" />
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ))
                  )}
                </div>

                <div className="flex gap-2 border-t border-gray-100 p-3">
                  <button
                    type="button"
                    onClick={() => { onCustom(); close(); }}
                    className="flex-1 rounded-lg border border-dashed border-gray-300 py-2.5 text-[13px] font-semibold text-gray-600"
                  >
                    Can't find it? Type it yourself
                  </button>
                  <button type="button" onClick={close} className="rounded-lg bg-orange-600 px-5 py-2.5 text-[13px] font-semibold text-white">
                    Done
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
