import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import MaterialPicker from "./MaterialPicker";
import { SUPPLIER_LABEL } from "../../shared/supply";

const WHOLE = "";
const WHOLE_LABEL = "Whole building";

const ordinal = (n) => `${n}${[, "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || "th"}`;

/** "Ground floor", "1st floor"... as many as the report says; a blank count offers four. */
const floorNames = (floorsPlanned) => {
  const n = Number(floorsPlanned) > 0 ? Math.min(Number(floorsPlanned), 50) : 4;
  return ["Ground floor", ...Array.from({ length: n - 1 }, (_, i) => `${ordinal(i + 1)} floor`)];
};

const inputClass =
  "w-full rounded-lg border border-gray-300 px-3 py-2.5 text-[14px] outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 disabled:bg-gray-50";

/**
 * The report's materials, grouped by floor. The contractor fills one floor, then adds the next
 * either empty or copied from the floor before it (floors are usually alike). A finished floor
 * collapses to a one-line summary; collapsing never removes anything.
 *
 *   materials  the flat list; each row has a `floor` ("" = whole building)
 *   onChange   (updater) => void   updater receives the list and returns the new one
 *   suppliers  who may supply on this job; empty = the question is not asked
 */
export default function MaterialsByFloor({ materials, onChange, floorsPlanned, options, suppliers = [], locked, showQtyErrors }) {
  const names = floorNames(floorsPlanned);
  const [added, setAdded] = useState(["Ground floor"]);
  const [open, setOpen] = useState("Ground floor");
  const [pending, setPending] = useState(null); // a floor waiting on "empty or copy?"

  // Floors with rows always show, even if the floor count was lowered afterwards.
  const known = [...names, ...materials.map((m) => m.floor).filter((f) => f && !names.includes(f))];
  const shown = [...new Set([...added, ...materials.map((m) => m.floor).filter(Boolean)])]
    .sort((a, b) => known.indexOf(a) - known.indexOf(b));
  const wholeShown = added.includes(WHOLE) || materials.some((m) => !m.floor);
  const all = [...shown, ...(wholeShown ? [WHOLE] : [])];
  // Once the report is sent, only floors that hold something are worth showing.
  const sections = locked ? all.filter((f) => materials.some((m) => (m.floor || "") === f)) : all;

  const rowsOf = (floor) => materials.map((m, index) => ({ m, index })).filter(({ m }) => (m.floor || "") === floor);
  const labelOf = (floor) => floor || WHOLE_LABEL;

  // The supplier every material shares, or "" when they differ or none is chosen.
  const first = materials[0]?.suggestedSupplier || "";
  const jobSupplier = first && materials.every((m) => m.suggestedSupplier === first) ? first : "";
  const setJobSupplier = (value) => onChange((list) => list.map((m) => ({ ...m, suggestedSupplier: value })));

  // A material added after the whole job was set follows it.
  const addRow = (floor, row) => onChange((list) => [...list, { ...row, floor, suggestedSupplier: jobSupplier }]);
  const nextFloor = names.find((n) => !shown.includes(n));
  const previousFloor = shown[shown.length - 1];

  const startFloor = (floor, copyFrom) => {
    setAdded((a) => [...a, floor]);
    if (copyFrom) {
      onChange((list) => [
        ...list,
        ...list.filter((m) => (m.floor || "") === copyFrom).map((m) => ({ ...m, floor })),
      ]);
    }
    setOpen(floor);
    setPending(null);
  };

  const requestFloor = (floor) => {
    if (previousFloor && rowsOf(previousFloor).length) setPending(floor);
    else startFloor(floor, null);
  };

  return (
    <div>
      <span className="mb-1 block text-[13px] font-semibold text-gray-700">
        Materials needed{materials.length ? ` (${materials.length})` : ""}
      </span>

      {suppliers.length && materials.length && !locked ? (
        <div className="mb-2 rounded-xl border border-gray-200 bg-white px-3 py-2.5">
          <p className="text-[13px] font-semibold text-gray-800">Who should supply all the materials? (optional)</p>
          <SupplierChoice label="Supplier for all materials" suppliers={suppliers} value={jobSupplier} onChange={setJobSupplier} />
          <p className="mt-1 text-[11px] text-gray-500">Sets every item. You can still change one below. The office decides in the end.</p>
        </div>
      ) : null}

      <div className="space-y-2">
        {sections.map((floor) => {
          const rows = rowsOf(floor);
          const isOpen = locked || open === floor;
          return (
            <div key={floor || "whole"} className="rounded-xl border border-gray-200 bg-gray-50/60">
              <button
                type="button"
                onClick={() => setOpen(isOpen && !locked ? null : floor)}
                className="flex w-full items-center justify-between px-3 py-2.5 text-left"
              >
                <span className="text-[14px] font-bold text-gray-900">
                  {labelOf(floor)}
                  <span className="ml-2 text-[12px] font-medium text-gray-500">
                    {rows.length} {rows.length === 1 ? "item" : "items"}
                  </span>
                </span>
                {locked ? null : isOpen ? <ChevronUp className="h-4 w-4 text-gray-400" /> : <ChevronDown className="h-4 w-4 text-gray-400" />}
              </button>

              {isOpen ? (
                <div className="space-y-2 px-2 pb-2">
                  {rows.map(({ m, index }) => (
                    <MaterialRow
                      key={index}
                      m={m}
                      suppliers={suppliers}
                      locked={locked}
                      qtyMissing={showQtyErrors && !(Number(m.quantity) > 0)}
                      onPatch={(patch) => onChange((list) => list.map((row, j) => (j === index ? { ...row, ...patch } : row)))}
                      onRemove={() => onChange((list) => list.filter((_, j) => j !== index))}
                    />
                  ))}
                  {!locked ? (
                    <MaterialPicker
                      options={options}
                      pickedIds={rows.map(({ m }) => m.itemId).filter(Boolean)}
                      onPick={(item) => addRow(floor, { itemId: item.id, description: item.name, quantity: "1", unit: item.unit || "nos", notes: item.specification || "" })}
                      onCustom={() => addRow(floor, { itemId: null, description: "", quantity: "", unit: "nos", notes: "" })}
                    />
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {!locked ? (
        <div className="mt-2">
          {pending ? (
            <div className="rounded-xl border border-orange-200 bg-orange-50 p-3">
              <p className="mb-2 text-[13px] font-semibold text-gray-800">Add {pending}</p>
              <div className="flex gap-2">
                <button type="button" className="flex-1 rounded-lg bg-orange-600 py-2.5 text-[13px] font-semibold text-white"
                  onClick={() => startFloor(pending, previousFloor)}>
                  Copy from {labelOf(previousFloor).toLowerCase()}
                </button>
                <button type="button" className="flex-1 rounded-lg border border-gray-300 bg-white py-2.5 text-[13px] font-semibold text-gray-700"
                  onClick={() => startFloor(pending, null)}>
                  Start empty
                </button>
              </div>
              <button type="button" className="mt-2 text-[12px] font-semibold text-gray-500" onClick={() => setPending(null)}>Cancel</button>
              <p className="mt-1 text-[11px] text-gray-500">After copying, check the quantities for this floor.</p>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {nextFloor ? (
                <button type="button" className="rounded-lg border border-dashed border-gray-300 px-3 py-2 text-[13px] font-semibold text-gray-600"
                  onClick={() => requestFloor(nextFloor)}>
                  + Add {nextFloor}
                </button>
              ) : null}
              {!wholeShown ? (
                <button type="button" className="rounded-lg border border-dashed border-gray-300 px-3 py-2 text-[13px] font-semibold text-gray-600"
                  onClick={() => { setAdded((a) => [...a, WHOLE]); setOpen(WHOLE); }}>
                  + Whole-building items
                </button>
              ) : null}
            </div>
          )}
        </div>
      ) : null}

      <span className="mt-1 block text-[11px] text-gray-400">
        Doors, windows, tiles and so on, with how many, floor by floor. Do not add prices; the office sets those.
      </span>
    </div>
  );
}

/** Contractor / Company / Customer, as far as the office allows. Tapping the chosen one again clears it. */
function SupplierChoice({ label, suppliers, value, disabled, onChange }) {
  return (
    <div role="group" aria-label={label} className="mt-1 flex flex-wrap gap-1.5">
      {suppliers.map((option) => {
        const on = value === option;
        return (
          <button
            key={option}
            type="button"
            disabled={disabled}
            aria-pressed={on}
            onClick={() => onChange(on ? "" : option)}
            className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold ${on ? "border-orange-500 bg-orange-50 text-orange-700" : "border-gray-300 bg-white text-gray-600"}`}
          >
            {SUPPLIER_LABEL[option]}
          </button>
        );
      })}
    </div>
  );
}

function MaterialRow({ m, suppliers, locked, qtyMissing, onPatch, onRemove }) {
  const picked = Boolean(m.itemId);
  const noteOpen = m.notes || m.noteOpen;
  return (
    <div className="rounded-xl border border-gray-200 bg-white px-3 py-2.5">
      <div className="flex items-start justify-between gap-2">
        {picked ? (
          <p className="text-[14px] font-semibold text-gray-900">{m.description}</p>
        ) : (
          <input className={inputClass} placeholder="Item, e.g. Main door 3x7 ft teak" disabled={locked}
            value={m.description} onChange={(e) => onPatch({ description: e.target.value })} />
        )}
        {!locked ? (
          <button type="button" aria-label="Remove item" className="shrink-0 rounded-md p-1 text-[16px] leading-none text-gray-400 hover:text-red-600" onClick={onRemove}>
            ✕
          </button>
        ) : null}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <input
          inputMode="decimal"
          placeholder="Qty"
          disabled={locked}
          className={`${inputClass} !w-24 ${qtyMissing ? "!border-red-400 !ring-2 !ring-red-100" : ""}`}
          value={m.quantity}
          onChange={(e) => onPatch({ quantity: e.target.value })}
        />
        {picked ? (
          <span className="text-[13px] text-gray-500">{m.unit}</span>
        ) : (
          <input className={`${inputClass} !w-28`} placeholder="Unit" disabled={locked}
            value={m.unit} onChange={(e) => onPatch({ unit: e.target.value })} />
        )}
        {qtyMissing ? <span className="text-[12px] font-semibold text-red-600">Enter a quantity</span> : null}
      </div>
      {suppliers.length ? (
        <div className="mt-2">
          <span className="text-[12px] text-gray-500">Who should supply it? (optional)</span>
          <SupplierChoice label={`Supplier for ${m.description || "this item"}`} suppliers={suppliers} value={m.suggestedSupplier} disabled={locked} onChange={(value) => onPatch({ suggestedSupplier: value })} />
        </div>
      ) : null}
      {noteOpen ? (
        <input className={`${inputClass} mt-2`} placeholder="Note, e.g. teak, polished finish" maxLength={300} disabled={locked}
          value={m.notes || ""} onChange={(e) => onPatch({ notes: e.target.value })} />
      ) : !locked ? (
        <button type="button" className="mt-1.5 text-[12px] font-semibold text-orange-600" onClick={() => onPatch({ noteOpen: true })}>
          + Add note
        </button>
      ) : null}
    </div>
  );
}
