import { fullMoney } from "./format";
import { SUPPLIER_LABEL } from "./supply";

const show = (value, kind) => {
  if (value == null) return "—";
  if (kind === "money") return fullMoney(value);
  if (kind === "days") return `${value} days`;
  return `${value}%`;
};

/** "4 t × ₹60,000" for one side of a changed line. */
const lineText = (line) => `${line.quantity} ${line.unit}${line.rate == null ? "" : ` × ${fullMoney(line.rate)}`}${line.specification ? ` (${line.specification})` : ""}`;

function Row({ label, from, to }) {
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-3">
      <span className="min-w-0">{label}</span>
      <span className="tabular-nums">
        <span className="text-slate-500">{from}</span> → <span className="font-semibold">{to}</span>
      </span>
    </li>
  );
}

/** What differs from the quotation the customer saw before this one. Renders nothing on a first quotation. */
export default function QuoteChanges({ changes, className = "" }) {
  if (!changes) return null;
  const { lines, fields, stages } = changes;
  const difference = Math.round((changes.priceTo - changes.priceFrom) * 100) / 100;

  return (
    <div className={`rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-[13px] text-slate-800 ${className}`}>
      <p className="font-bold">
        What changed{changes.previousNumber ? ` since ${changes.previousNumber}` : ""}
      </p>
      <ul className="mt-2 space-y-1.5">
        {difference !== 0 ? (
          <Row
            label={`Total (${difference > 0 ? "+" : "−"}${fullMoney(Math.abs(difference))})`}
            from={fullMoney(changes.priceFrom)}
            to={fullMoney(changes.priceTo)}
          />
        ) : (
          <li>The total is unchanged.</li>
        )}
        {lines.changed.map((c, i) => (
          <Row key={`c${i}`} label={c.description} from={lineText(c.from)} to={lineText(c.to)} />
        ))}
        {lines.added.map((l, i) => (
          <li key={`a${i}`}><span className="font-semibold text-emerald-700">Added:</span> {l.description} · {lineText(l)}{l.amount == null ? "" : ` = ${fullMoney(l.amount)}`}</li>
        ))}
        {lines.removed.map((l, i) => (
          <li key={`r${i}`}><span className="font-semibold text-red-700">Removed:</span> {l.description}{l.amount == null ? "" : ` · ${fullMoney(l.amount)}`}</li>
        ))}
        {(lines.supplier || []).map((s, i) => (
          <Row key={`s${i}`} label={`Who supplies ${s.description}`} from={SUPPLIER_LABEL[s.from]} to={SUPPLIER_LABEL[s.to]} />
        ))}
        {fields.map((f) => (
          <Row key={f.label} label={f.label} from={show(f.from, f.kind)} to={show(f.to, f.kind)} />
        ))}
        {stages.map((s) => (
          <Row key={s.name} label={`Payment stage: ${s.name}`} from={show(s.from)} to={show(s.to)} />
        ))}
        {[["inclusions", "Included"], ["exclusions", "Not included"]].flatMap(([key, title]) => [
          ...(changes[key]?.added || []).map((item) => <li key={`${key}+${item}`}><span className="font-semibold">{title}, added:</span> {item}</li>),
          ...(changes[key]?.removed || []).map((item) => <li key={`${key}-${item}`}><span className="font-semibold">{title}, removed:</span> {item}</li>),
        ])}
        {changes.scopeChanged ? <li>The scope of work was reworded.</li> : null}
        {changes.termsChanged ? <li>The terms were changed.</li> : null}
      </ul>
      {!changes.itemised ? <p className="mt-2 text-slate-500">Items cannot be compared one by one for a lump-sum quotation.</p> : null}
    </div>
  );
}
