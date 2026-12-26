import { useEffect, useState } from "react";
import constructionApi from "../services/api";

/**
 * "With material or without?", asked while booking. Appears only for the kinds of project where the
 * office lets the customer buy the material; anywhere else there is nothing to choose, and it stays hidden.
 * The answer is a wish: the office settles it in the quotation.
 */
export default function MaterialChoice({ segment, value, onChange }) {
  const [offered, setOffered] = useState([]);
  useEffect(() => {
    // Not being able to ask must never stop a booking.
    constructionApi.getSettings().then((s) => setOffered(s?.materialChoiceFor || [])).catch(() => {});
  }, []);

  if (!offered.includes(segment)) return null;
  return (
    <fieldset>
      <legend className="mb-1.5 block text-sm font-medium text-slate-700">Do you want it with material?</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {[
          ["with", "With material", "We arrange cement, steel, tiles and the rest"],
          ["without", "Without material", "You buy the material, we do the work"],
        ].map(([option, title, text]) => (
          <button
            key={option}
            type="button"
            aria-pressed={value === option}
            onClick={() => onChange(value === option ? "" : option)}
            className={`rounded-xl border px-3.5 py-3 text-left ${value === option ? "border-amber-500 bg-amber-50 ring-1 ring-amber-500" : "border-slate-200 bg-white"}`}
          >
            <span className="block text-sm font-semibold text-slate-900">{title}</span>
            <span className="mt-0.5 block text-xs text-slate-500">{text}</span>
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-xs text-slate-500">
        {value === "without"
          ? "The estimate includes material. Your quotation after the site visit will leave out what you buy yourself."
          : "Not sure? Leave it. We will settle it with you after the site visit."}
      </p>
    </fieldset>
  );
}
