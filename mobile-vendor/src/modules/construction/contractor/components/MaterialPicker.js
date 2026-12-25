import { Button, Div, P, Span } from "@/dom/elements";
import { Input } from "@/dom/forms";
import { createPortal } from "@/dom/portal";
import { useMemo, useState } from "react";
import { Check, Plus, Search, X } from "@/dom/lucide";

/**
 * Search and pick site materials from the admin's rate card (names only, never prices).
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
      <Button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 py-2.5 text-[13px] font-semibold text-orange-700"
      >
        <Search className="h-4 w-4" /> Search and add materials
      </Button>

      {open
        ? createPortal(
            <Div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Add materials">
              <Button type="button" aria-label="Close" className="absolute inset-0 bg-black/40" onClick={close} />
              <Div className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[85vh] w-full max-w-md flex-col rounded-t-2xl bg-white">
                <Div className="flex items-center gap-2 border-b border-gray-100 p-3">
                  <Div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-3 z-1 h-4 w-4 text-gray-400" />
                    <Input
                      autoFocus
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search doors, windows, tiles…"
                      className="w-full rounded-lg border border-gray-300 py-2.5 pl-9 pr-3 text-[14px] outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                    />
                  </Div>
                  <Button type="button" onClick={close} aria-label="Close" className="rounded-lg p-2 text-gray-500">
                    <X className="h-5 w-5" />
                  </Button>
                </Div>

                <Div className="flex-1 overflow-y-auto p-3">
                  {groups.length === 0 ? (
                    <P className="py-8 text-center text-[13px] text-gray-500">
                      {options.length ? "Nothing matches that search." : "No items on the list yet."}
                    </P>
                  ) : (
                    groups.map(([group, items]) => (
                      <Div key={group} className="mb-3">
                        <P className="mb-1 text-[11px] font-bold uppercase tracking-wide text-gray-400">{group}</P>
                        <Div className="overflow-hidden rounded-lg border border-gray-200">
                          {items.map((o, index) => {
                            const added = pickedIds.filter((id) => id === o.id).length;
                            return (
                              <Button
                                key={o.id}
                                type="button"
                                onClick={() => onPick(o)}
                                className={`flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left ${index ? "border-t border-gray-100" : ""}`}
                              >
                                <Div className="min-w-0 flex-1">
                                  <P className="truncate text-[14px] font-semibold text-gray-900">{o.name}</P>
                                  {o.specification || o.unit ? (
                                    <P className="truncate text-[12px] text-gray-500">
                                      {[o.specification, o.unit && `per ${o.unit}`].filter(Boolean).join(" · ")}
                                    </P>
                                  ) : null}
                                </Div>
                                <Div className="flex shrink-0 items-center gap-2">
                                  {added ? (
                                    <Div className="flex items-center gap-1">
                                      <Check className="h-4 w-4 text-emerald-600" />
                                      <Span className="text-[12px] font-semibold text-emerald-600">{added > 1 ? `Added ×${added}` : "Added"}</Span>
                                    </Div>
                                  ) : null}
                                  <Plus className="h-5 w-5 text-orange-600" />
                                </Div>
                              </Button>
                            );
                          })}
                        </Div>
                      </Div>
                    ))
                  )}
                </Div>

                <Div className="flex gap-2 border-t border-gray-100 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                  <Button
                    type="button"
                    onClick={() => { onCustom(); close(); }}
                    className="flex-1 rounded-lg border border-dashed border-gray-300 py-2.5 text-[13px] font-semibold text-gray-600"
                  >
                    Can't find it? Type it yourself
                  </Button>
                  <Button type="button" onClick={close} className="rounded-lg bg-orange-600 px-5 py-2.5 text-[13px] font-semibold text-white">
                    Done
                  </Button>
                </Div>
              </Div>
            </Div>,
          )
        : null}
    </>
  );
}
