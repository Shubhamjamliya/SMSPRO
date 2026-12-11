import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Minus, Plus } from "lucide-react";
import contractorApi from "../services/contractorApi";
import { fullMoney } from "../../shared/format";

function Item({ item, qty, onQty }) {
  const step = "flex h-7 w-7 items-center justify-center rounded-lg border border-gray-300 bg-white";
  return (
    <li className="flex items-center justify-between gap-3 py-2">
      <div className="min-w-0">
        <p className="text-[13px] font-semibold text-gray-900">{item.name}</p>
        <p className="text-[11.5px] text-gray-500">You get {fullMoney(item.contractorPrice)}</p>
      </div>
      {qty ? (
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" className={step} onClick={() => onQty(qty - 1)} aria-label={`One less ${item.name}`}><Minus className="h-3.5 w-3.5" /></button>
          <span className="w-5 text-center text-[14px] font-bold">{qty}</span>
          <button type="button" className={step} onClick={() => onQty(Math.min(20, qty + 1))} aria-label={`One more ${item.name}`}><Plus className="h-3.5 w-3.5" /></button>
        </div>
      ) : (
        <button type="button" onClick={() => onQty(1)} className="shrink-0 rounded-lg border border-orange-400 px-3 py-1.5 text-[12px] font-bold text-orange-600">Add</button>
      )}
    </li>
  );
}

/** What the inspection found: this service's add-ons first, other services' behind one tap. */
export default function AddonPicker({ visitId, serviceName, value, onChange }) {
  const [options, setOptions] = useState(null);
  const [failed, setFailed] = useState(false);
  const [showOthers, setShowOthers] = useState(false);

  useEffect(() => {
    let alive = true;
    contractorApi
      .getVisitAddons(visitId)
      .then((data) => alive && setOptions(data))
      .catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [visitId]);

  if (failed) return <p className="text-[12.5px] text-red-600">The parts list could not load. Write what is needed in the note.</p>;
  if (!options) return <p className="text-[12.5px] text-gray-400">Loading parts…</p>;

  const setQty = (id) => (qty) => {
    const next = { ...value };
    if (qty > 0) next[id] = qty;
    else delete next[id];
    onChange(next);
  };
  const list = (items) => (
    <ul className="divide-y divide-gray-100">
      {items.map((item) => <Item key={item.id} item={item} qty={value[item.id] || 0} onQty={setQty(item.id)} />)}
    </ul>
  );
  const chosen = Object.keys(value).length;

  return (
    <div className="rounded-xl border border-gray-200 p-3">
      <p className="text-[13px] font-bold text-gray-900">Anything needed? {chosen ? <span className="text-orange-600">({chosen} added)</span> : null}</p>
      <p className="text-[11.5px] text-gray-500">Leave empty if all is fine. The office checks before the customer sees a price.</p>

      <p className="mt-2 text-[11px] font-bold uppercase tracking-wide text-gray-400">{serviceName}</p>
      {options.mine.length ? list(options.mine) : <p className="py-2 text-[12.5px] text-gray-400">No parts listed for this service.</p>}

      {options.others.length ? (
        <>
          <button type="button" onClick={() => setShowOthers((v) => !v)} className="mt-2 flex w-full items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-[12.5px] font-semibold text-gray-700">
            Other services {showOthers ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          {showOthers ? options.others.map((group) => (
            <div key={group.service} className="mt-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-gray-400">{group.service}</p>
              {list(group.items)}
            </div>
          )) : null}
        </>
      ) : null}
    </div>
  );
}
