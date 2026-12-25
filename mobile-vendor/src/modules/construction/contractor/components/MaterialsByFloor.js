import { Button, Div, P, Span } from "@/dom/elements";
import { Input } from "@/dom/forms";
import { useState } from "react";
import { ChevronDown, ChevronUp } from "@/dom/lucide";
import MaterialPicker from "@/modules/construction/contractor/components/MaterialPicker";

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
 */
export default function MaterialsByFloor({ materials, onChange, floorsPlanned, options, locked, showQtyErrors }) {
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

  const addRow = (floor, row) => onChange((list) => [...list, { ...row, floor }]);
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
    <Div>
      <P className="mb-1 text-[13px] font-semibold text-gray-700">
        Materials needed{materials.length ? ` (${materials.length})` : ""}
      </P>

      <Div className="space-y-2">
        {sections.map((floor) => {
          const rows = rowsOf(floor);
          const isOpen = locked || open === floor;
          return (
            <Div key={floor || "whole"} className="rounded-xl border border-gray-200 bg-gray-50/60">
              <Button
                type="button"
                onClick={() => setOpen(isOpen && !locked ? null : floor)}
                className="flex w-full items-center justify-between px-3 py-2.5 text-left"
              >
                <P className="text-[14px] font-bold text-gray-900">
                  {labelOf(floor)}
                  <Span className="text-[12px] font-medium text-gray-500">
                    {"  "}{rows.length} {rows.length === 1 ? "item" : "items"}
                  </Span>
                </P>
                {locked ? null : isOpen ? <ChevronUp className="h-4 w-4 text-gray-400" /> : <ChevronDown className="h-4 w-4 text-gray-400" />}
              </Button>

              {isOpen ? (
                <Div className="space-y-2 px-2 pb-2">
                  {rows.map(({ m, index }) => (
                    <MaterialRow
                      key={index}
                      m={m}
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
                </Div>
              ) : null}
            </Div>
          );
        })}
      </Div>

      {!locked ? (
        <Div className="mt-2">
          {pending ? (
            <Div className="rounded-xl border border-orange-200 bg-orange-50 p-3">
              <P className="mb-2 text-[13px] font-semibold text-gray-800">Add {pending}</P>
              <Div className="flex gap-2">
                <Button type="button" className="flex-1 rounded-lg bg-orange-600 py-2.5 text-[13px] font-semibold text-white"
                  onClick={() => startFloor(pending, previousFloor)}>
                  Copy from {labelOf(previousFloor).toLowerCase()}
                </Button>
                <Button type="button" className="flex-1 rounded-lg border border-gray-300 bg-white py-2.5 text-[13px] font-semibold text-gray-700"
                  onClick={() => startFloor(pending, null)}>
                  Start empty
                </Button>
              </Div>
              <Button type="button" className="mt-2 self-start text-[12px] font-semibold text-gray-500" onClick={() => setPending(null)}>Cancel</Button>
              <P className="mt-1 text-[11px] text-gray-500">After copying, check the quantities for this floor.</P>
            </Div>
          ) : (
            <Div className="flex flex-wrap gap-2">
              {nextFloor ? (
                <Button type="button" className="rounded-lg border border-dashed border-gray-300 px-3 py-2 text-[13px] font-semibold text-gray-600"
                  onClick={() => requestFloor(nextFloor)}>
                  + Add {nextFloor}
                </Button>
              ) : null}
              {!wholeShown ? (
                <Button type="button" className="rounded-lg border border-dashed border-gray-300 px-3 py-2 text-[13px] font-semibold text-gray-600"
                  onClick={() => { setAdded((a) => [...a, WHOLE]); setOpen(WHOLE); }}>
                  + Whole-building items
                </Button>
              ) : null}
            </Div>
          )}
        </Div>
      ) : null}

      <P className="mt-1 text-[11px] text-gray-400">
        Doors, windows, tiles and so on, with how many, floor by floor. Do not add prices; the office sets those.
      </P>
    </Div>
  );
}

function MaterialRow({ m, locked, qtyMissing, onPatch, onRemove }) {
  const picked = Boolean(m.itemId);
  const noteOpen = m.notes || m.noteOpen;
  return (
    <Div className="rounded-xl border border-gray-200 bg-white px-3 py-2.5">
      <Div className="flex items-start justify-between gap-2">
        {picked ? (
          <P className="flex-1 text-[14px] font-semibold text-gray-900">{m.description}</P>
        ) : (
          <Div className="flex-1">
            <Input className={inputClass} placeholder="Item, e.g. Main door 3x7 ft teak" disabled={locked}
              value={m.description} onChange={(e) => onPatch({ description: e.target.value })} />
          </Div>
        )}
        {!locked ? (
          <Button type="button" aria-label="Remove item" className="shrink-0 rounded-md p-1 text-[16px] leading-none text-gray-400" onClick={onRemove}>
            ✕
          </Button>
        ) : null}
      </Div>
      <Div className="mt-2 flex items-center gap-2">
        <Div className="w-24">
          <Input
            inputMode="decimal"
            placeholder="Qty"
            disabled={locked}
            className={`${inputClass} ${qtyMissing ? "border-red-400 ring-2 ring-red-100" : ""}`}
            value={m.quantity}
            onChange={(e) => onPatch({ quantity: e.target.value })}
          />
        </Div>
        {picked ? (
          <Span className="text-[13px] text-gray-500">{m.unit}</Span>
        ) : (
          <Div className="w-28">
            <Input className={inputClass} placeholder="Unit" disabled={locked}
              value={m.unit} onChange={(e) => onPatch({ unit: e.target.value })} />
          </Div>
        )}
        {qtyMissing ? <Span className="text-[12px] font-semibold text-red-600">Enter a quantity</Span> : null}
      </Div>
      {noteOpen ? (
        <Input className={`${inputClass} mt-2`} placeholder="Note, e.g. teak, polished finish" maxLength={300} disabled={locked}
          value={m.notes || ""} onChange={(e) => onPatch({ notes: e.target.value })} />
      ) : !locked ? (
        <Button type="button" className="mt-1.5 self-start text-[12px] font-semibold text-orange-600" onClick={() => onPatch({ noteOpen: true })}>
          + Add note
        </Button>
      ) : null}
    </Div>
  );
}
