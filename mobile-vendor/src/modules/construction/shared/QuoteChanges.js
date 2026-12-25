import { Div, P, Span } from "@/dom/elements";
import { fullMoney } from "@/modules/construction/shared/format";

const show = (value, kind) => {
  if (value == null) return "—";
  if (kind === "money") return fullMoney(value);
  if (kind === "days") return `${value} days`;
  return `${value}%`;
};

/** "4 t × ₹60,000" for one side of a changed line. */
const lineText = (line) => `${line.quantity} ${line.unit} × ${fullMoney(line.rate)}${line.specification ? ` (${line.specification})` : ""}`;

function Row({ label, from, to }) {
  return (
    <Div className="flex flex-row flex-wrap items-baseline justify-between gap-x-3">
      <P className="min-w-0 shrink">{label}</P>
      <P className="tabular-nums">
        <Span className="text-slate-500">{from}</Span> → <Span className="font-semibold">{to}</Span>
      </P>
    </Div>
  );
}

/** What differs from the quotation the customer saw before this one. Renders nothing on a first quotation. */
export default function QuoteChanges({ changes, className = "" }) {
  if (!changes) return null;
  const { lines = { changed: [], added: [], removed: [] }, fields = [], stages = [] } = changes;
  const difference = Math.round((changes.priceTo - changes.priceFrom) * 100) / 100;

  return (
    <Div className={`rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-[13px] text-slate-800 ${className}`}>
      <P className="text-[13px] font-bold text-slate-800">
        What changed{changes.previousNumber ? ` since ${changes.previousNumber}` : ""}
      </P>
      <Div className="mt-2 space-y-1.5">
        {difference !== 0 ? (
          <Row
            label={`Total (${difference > 0 ? "+" : "−"}${fullMoney(Math.abs(difference))})`}
            from={fullMoney(changes.priceFrom)}
            to={fullMoney(changes.priceTo)}
          />
        ) : (
          <P>The total is unchanged.</P>
        )}
        {lines.changed.map((c, i) => (
          <Row key={`c${i}`} label={c.description} from={lineText(c.from)} to={lineText(c.to)} />
        ))}
        {lines.added.map((l, i) => (
          <P key={`a${i}`}><Span className="font-semibold text-emerald-700">Added:</Span> {l.description} · {lineText(l)} = {fullMoney(l.amount)}</P>
        ))}
        {lines.removed.map((l, i) => (
          <P key={`r${i}`}><Span className="font-semibold text-red-700">Removed:</Span> {l.description} · {fullMoney(l.amount)}</P>
        ))}
        {fields.map((f) => (
          <Row key={f.label} label={f.label} from={show(f.from, f.kind)} to={show(f.to, f.kind)} />
        ))}
        {stages.map((s) => (
          <Row key={s.name} label={`Payment stage: ${s.name}`} from={show(s.from)} to={show(s.to)} />
        ))}
        {[["inclusions", "Included"], ["exclusions", "Not included"]].flatMap(([key, title]) => [
          ...(changes[key]?.added || []).map((item) => <P key={`${key}+${item}`}><Span className="font-semibold">{title}, added:</Span> {item}</P>),
          ...(changes[key]?.removed || []).map((item) => <P key={`${key}-${item}`}><Span className="font-semibold">{title}, removed:</Span> {item}</P>),
        ])}
        {changes.scopeChanged ? <P>The scope of work was reworded.</P> : null}
        {changes.termsChanged ? <P>The terms were changed.</P> : null}
      </Div>
      {!changes.itemised ? <P className="mt-2 text-slate-500">Items cannot be compared one by one for a lump-sum quotation.</P> : null}
    </Div>
  );
}
