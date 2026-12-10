import { CalendarDays, Clock } from "lucide-react";
import { tierTheme } from "../../shared/serviceIcons";


/**
 * Customer-facing plan colours. The admin picks a tier for labelling, but every plan on the
 * customer side uses white cards with a single SMSPRO-orange accent, like the rest of the app.
 */
export const memberTheme = (tier) => ({
  label: tierTheme(tier).label,
  button: "bg-orange-600 hover:bg-orange-500",
});

export const rupees = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

/** "12 months" -> "1 year", the way people say it; anything else stays in months. */
export const durationLabel = (months) => {
  const m = Number(months);
  if (!Number.isFinite(m) || m < 1) return "";
  if (m % 12 === 0) return `${m / 12} year${m === 12 ? "" : "s"}`;
  return `${m} month${m === 1 ? "" : "s"}`;
};

/**
 * One membership box on the AMC home screen: Silver, Gold, Diamond.
 *
 * Deliberately small and scannable — name, price, and the two numbers that decide a
 * purchase (how long, how many visits). The services inside are one tap away on the
 * detail page, where there is room to read them.
 */
export default function MembershipBox({ membership, onOpen }) {
  const theme = memberTheme(membership.tier);

  return (
    <button
      type="button"
      onClick={onOpen}
      className="relative flex w-[11.5rem] shrink-0 snap-start flex-col rounded-2xl border-t-[3px] border-orange-500 bg-white p-3.5 text-left shadow-xs ring-1 ring-slate-200 transition-all hover:shadow-md active:scale-[0.98]"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-orange-700">
          {theme.label}
        </span>
        {membership.badge ? (
          <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[9px] font-extrabold text-white">
            {membership.badge}
          </span>
        ) : null}
      </div>

      <h3 className="mt-2.5 truncate text-[17px] font-extrabold leading-tight text-slate-900">{membership.name}</h3>
      <p className="mt-0.5 line-clamp-1 min-h-[1rem] text-[11px] font-medium text-slate-500">
        {membership.tagline || `${membership.serviceCount} services included`}
      </p>

      <div className="mt-3 flex items-end gap-1.5">
        <span className="text-xl font-extrabold text-slate-900">{rupees(membership.price)}</span>
        {membership.mrp ? (
          <span className="pb-0.5 text-[11px] font-semibold text-slate-400 line-through">{rupees(membership.mrp)}</span>
        ) : null}
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10px] font-bold text-slate-600">
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5">
          <Clock className="h-3 w-3 text-orange-500" /> {durationLabel(membership.durationMonths)}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5">
          <CalendarDays className="h-3 w-3 text-orange-500" /> {membership.totalVisits} visits
        </span>
      </div>
    </button>
  );
}
