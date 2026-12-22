const LISTS = [
  ["inclusions", "Included", "✓", "text-emerald-600"],
  ["exclusions", "Not included", "✕", "text-red-500"],
];

/** What the price covers and what it does not. Renders nothing when neither was written. */
export default function QuoteScope({ inclusions = [], exclusions = [], className = "" }) {
  const values = { inclusions, exclusions };
  if (!inclusions.length && !exclusions.length) return null;

  return (
    <div className={`space-y-3 text-[13px] text-slate-700 ${className}`}>
      {LISTS.filter(([key]) => values[key].length).map(([key, title, mark, tone]) => (
        <div key={key}>
          <p className="font-bold text-slate-900">{title}</p>
          <ul className="mt-1 space-y-0.5">
            {values[key].map((item, index) => (
              <li key={index} className="flex gap-2">
                <span aria-hidden="true" className={tone}>{mark}</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
