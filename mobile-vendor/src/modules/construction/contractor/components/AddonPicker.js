import { Button, Div, Li, P, Span, Ul } from "@/dom/elements";
import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Minus, Plus } from "@/dom/lucide";
import contractorApi from "@/modules/construction/contractor/services/contractorApi";
import { fullMoney } from "@/modules/construction/shared/format";

function Item({ item, qty, onQty }) {
  const step = "flex h-7 w-7 items-center justify-center rounded-lg border border-gray-300 bg-white";
  return (
    <Li className="flex items-center justify-between gap-3 py-2">
      <Div className="min-w-0">
        <P className="text-[13px] font-semibold text-gray-900">{item.name}</P>
        <P className="text-[11.5px] text-gray-500">You get {fullMoney(item.contractorPrice)}</P>
      </Div>
      {qty ? (
        <Div className="flex shrink-0 items-center gap-2">
          <Button type="button" className={step} onClick={() => onQty(qty - 1)} aria-label={`One less ${item.name}`}><Minus className="h-3.5 w-3.5" /></Button>
          <Span className="w-5 text-center text-[14px] font-bold">{qty}</Span>
          <Button type="button" className={step} onClick={() => onQty(Math.min(20, qty + 1))} aria-label={`One more ${item.name}`}><Plus className="h-3.5 w-3.5" /></Button>
        </Div>
      ) : (
        <Button type="button" onClick={() => onQty(1)} className="shrink-0 rounded-lg border border-orange-400 px-3 py-1.5 text-[12px] font-bold text-orange-600">Add</Button>
      )}
    </Li>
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

  if (failed) return <P className="text-[12.5px] text-red-600">The parts list could not load. Write what is needed in the note.</P>;
  if (!options) return <P className="text-[12.5px] text-gray-400">Loading parts…</P>;

  const setQty = (id) => (qty) => {
    const next = { ...value };
    if (qty > 0) next[id] = qty;
    else delete next[id];
    onChange(next);
  };
  const list = (items) => (
    <Ul className="divide-y divide-gray-100">
      {items.map((item) => <Item key={item.id} item={item} qty={value[item.id] || 0} onQty={setQty(item.id)} />)}
    </Ul>
  );
  const chosen = Object.keys(value).length;

  return (
    <Div className="rounded-xl border border-gray-200 p-3">
      <P className="text-[13px] font-bold text-gray-900">Anything needed? {chosen ? <Span className="text-orange-600">({chosen} added)</Span> : null}</P>
      <P className="text-[11.5px] text-gray-500">Leave empty if all is fine. The office checks before the customer sees a price.</P>

      <P className="mt-2 text-[11px] font-bold uppercase tracking-wide text-gray-400">{serviceName}</P>
      {options.mine.length ? list(options.mine) : <P className="py-2 text-[12.5px] text-gray-400">No parts listed for this service.</P>}

      {options.others.length ? (
        <>
          <Button type="button" onClick={() => setShowOthers((v) => !v)} className="mt-2 flex w-full items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-[12.5px] font-semibold text-gray-700">
            Other services {showOthers ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </Button>
          {showOthers ? options.others.map((group) => (
            <Div key={group.service} className="mt-2">
              <P className="text-[11px] font-bold uppercase tracking-wide text-gray-400">{group.service}</P>
              {list(group.items)}
            </Div>
          )) : null}
        </>
      ) : null}
    </Div>
  );
}
