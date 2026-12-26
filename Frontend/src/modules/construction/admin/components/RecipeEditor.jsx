import { Plus, Trash2 } from "lucide-react";
import Button from "@/shared/components/ui/Button";
import { fullMoney } from "../../shared/format";
import { recipeCost } from "../utils/rateCard";

const EMPTY = { name: "", category: "", unit: "", quantity: "", rate: "" };
const box = "w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm outline-none focus:border-[#FF6A00]";
const FIELDS = [["name", "Material", ""], ["category", "Category", ""], ["unit", "Unit", ""], ["quantity", "Quantity", "decimal"], ["rate", "Usual price (₹)", "decimal"]];

/**
 * The materials in ONE unit of a work item. `materialShare` is what the customer pays for them per
 * unit, so a price that cannot cover its own materials shows up here, before a job is sold at it.
 */
export default function RecipeEditor({ recipe, unit, checked, materialShare, disabled, onChange, onChecked }) {
  // New quantities have not been checked by anybody yet.
  const edit = (next) => { onChange(next); if (checked) onChecked(false); };
  const cost = recipeCost(recipe);
  const short = materialShare != null && recipe.length > 0 && cost > materialShare;
  return (
    <div className="space-y-2 rounded-xl border border-gray-200 p-3">
      <p className="text-sm font-medium text-gray-700">Materials in 1 {unit || "unit"}</p>
      {recipe.map((row, index) => (
        <div key={index} className="grid grid-cols-2 items-end gap-2 border-t border-gray-100 pt-2 sm:grid-cols-[1.4fr_1fr_0.7fr_0.8fr_0.9fr_auto]">
          {FIELDS.map(([key, label, mode]) => (
            <label key={key} className="text-xs text-gray-600">{label}
              <input className={box} disabled={disabled} inputMode={mode || undefined} value={row[key] ?? ""} onChange={(e) => edit(recipe.map((r, i) => (i === index ? { ...r, [key]: e.target.value } : r)))} />
            </label>
          ))}
          <button type="button" aria-label={`Remove ${row.name || "material"}`} disabled={disabled} onClick={() => edit(recipe.filter((_, i) => i !== index))} className="p-2 text-red-600"><Trash2 className="h-4 w-4" /></button>
        </div>
      ))}
      <Button size="sm" variant="outline" disabled={disabled} onClick={() => edit([...recipe, { ...EMPTY }])}><Plus className="mr-1.5 h-3.5 w-3.5" /> Add material</Button>
      {recipe.length ? (
        <>
          <p className={`text-xs ${short ? "font-semibold text-red-600" : "text-gray-600"}`}>
            These cost about {fullMoney(cost)} per {unit || "unit"}.{materialShare != null ? ` Your price leaves ${fullMoney(materialShare)} for material${short ? ", so this item loses money when you supply it" : ""}.` : ""}
          </p>
          <label className="flex cursor-pointer items-start gap-2 text-sm font-medium text-gray-700">
            <input type="checkbox" className="mt-0.5 h-4 w-4" disabled={disabled} checked={checked} onChange={(e) => onChecked(e.target.checked)} />
            <span>Our engineer has checked these quantities<span className="block text-xs font-normal text-gray-500">Orders and shopping lists use this recipe only once this is ticked.</span></span>
          </label>
        </>
      ) : <p className="text-xs text-gray-500">Without this, a supplier order can only say the name of the work.</p>}
    </div>
  );
}
