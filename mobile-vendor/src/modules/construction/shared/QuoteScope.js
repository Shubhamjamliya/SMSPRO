import { Div, P, Span } from "@/dom/elements";

const LISTS = [
  ["inclusions", "Included", "✓", "text-emerald-600"],
  ["exclusions", "Not included", "✕", "text-red-500"],
];

/** What the price covers and what it does not. Renders nothing when neither was written. */
export default function QuoteScope({ inclusions = [], exclusions = [], className = "" }) {
  const values = { inclusions: inclusions || [], exclusions: exclusions || [] };
  if (!values.inclusions.length && !values.exclusions.length) return null;

  return (
    <Div className={`space-y-3 text-[13px] text-slate-700 ${className}`}>
      {LISTS.filter(([key]) => values[key].length).map(([key, title, mark, tone]) => (
        <Div key={key}>
          <P className="text-[13px] font-bold text-slate-900">{title}</P>
          <Div className="mt-1 space-y-0.5">
            {values[key].map((item, index) => (
              <Div key={index} className="flex flex-row gap-2">
                <Span className={`text-[13px] ${tone}`}>{mark}</Span>
                <P className="flex-1 text-[13px] text-slate-700">{item}</P>
              </Div>
            ))}
          </Div>
        </Div>
      ))}
    </Div>
  );
}
