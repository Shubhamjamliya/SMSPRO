import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { CalendarDays, ChevronRight, Loader2, Ticket } from "lucide-react";
import amcApi from "../services/api";
import { ConstructionPageShell, ConstructionPageHeader, EmptyState } from "@/modules/construction/user/components/ui";
import { rupees, memberTheme } from "../components/MembershipBox";

const HOME_PATH = "/amc";

export const longDate = (value) =>
  value ? new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";

export const STATUS_CHIP = {
  active: { label: "Active", className: "bg-emerald-50 text-emerald-700" },
  expired: { label: "Expired", className: "bg-slate-100 text-slate-600" },
  pending_payment: { label: "Payment pending", className: "bg-amber-50 text-amber-700" },
  cancelled: { label: "Cancelled", className: "bg-rose-50 text-rose-700" },
};

/** How far through its term a plan is, as a 0-100 number for the bar. */
export const elapsedPercent = (plan) =>
  plan.totalDays ? Math.min(100, Math.max(0, Math.round(((plan.totalDays - plan.daysLeft) / plan.totalDays) * 100))) : 0;

function PlanCard({ plan, onOpen }) {
  const theme = memberTheme(plan.plan?.tier);
  const chip = STATUS_CHIP[plan.status] || STATUS_CHIP.expired;
  const running = plan.status === "active";
  const dim = plan.status === "expired" || plan.status === "cancelled";

  return (
    <button
      type="button"
      onClick={onOpen}
      className={`block w-full overflow-hidden rounded-2xl bg-white text-left shadow-xs ring-1 ring-slate-200 transition-all hover:shadow-md active:scale-[0.99] ${dim ? "opacity-80" : ""}`}
    >
      <div className={`border-t-[3px] px-4 pt-3 ${dim ? "border-slate-300" : "border-orange-500"}`}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="truncate text-[15px] font-extrabold text-slate-900">{plan.plan?.name}</h3>
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${chip.className}`}>{chip.label}</span>
        </div>
        <p className="text-[11px] font-medium text-slate-500">
          {theme.label} · {plan.reference} · {rupees(plan.plan?.price)}
        </p>
      </div>

      <div className="space-y-2.5 px-4 pb-3 pt-2.5">
        {plan.status === "pending_payment" ? (
          <p className="text-xs font-semibold text-amber-700">Pay to start your cover — tap to finish.</p>
        ) : plan.status === "cancelled" ? (
          <p className="text-xs font-semibold text-rose-700">
            Cancelled{plan.cancellation?.refunded > 0 ? ` · ₹${plan.cancellation.refunded} refunded to your wallet` : ""}
            {plan.cancellation?.reason ? <span className="block font-medium text-slate-500">Reason: {plan.cancellation.reason}</span> : null}
          </p>
        ) : (
          <div>
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-700">
                {running ? `${plan.daysLeft} day${plan.daysLeft === 1 ? "" : "s"} left` : "Ended"}
              </span>
              <span className="text-slate-400">until {longDate(plan.endsAt)}</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full ${dim ? "bg-slate-400" : plan.daysLeft <= 30 ? "bg-amber-500" : "bg-emerald-500"}`}
                style={{ width: `${elapsedPercent(plan)}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600">
            <CalendarDays className="h-3.5 w-3.5 text-orange-500" />
            {plan.services.reduce((n, s) => n + s.visitsLeft, 0)} of {plan.visitsTotal} visits left
          </span>
          <ChevronRight className="h-4 w-4 text-slate-300" />
        </div>
      </div>
    </button>
  );
}

/** The customer's own plans: running, expired and unpaid, newest first. */
export default function AmcMyPlans() {
  const navigate = useNavigate();
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    amcApi
      .getMySubscriptions()
      .then((rows) => !cancelled && setPlans(rows))
      .catch((error) => !cancelled && toast.error(error?.response?.data?.message || "Could not load your plans"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <ConstructionPageShell showBottomNav={false}>
      <ConstructionPageHeader title="My plans" subtitle="Your AMC cover and visits" backTo={HOME_PATH} />
      <div className="space-y-3 px-3.5 py-4 sm:px-4">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
          </div>
        ) : plans.length ? (
          plans.map((plan) => (
            <PlanCard key={plan.id} plan={plan} onOpen={() => navigate(`/amc/my-plans/${plan.id}`)} />
          ))
        ) : (
          <EmptyState
            icon={Ticket}
            title="No plans yet"
            detail="When you buy a Silver, Gold or Diamond plan it shows up here with its visits and validity."
            action={
              <button
                type="button"
                onClick={() => navigate(HOME_PATH)}
                className="rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-orange-500"
              >
                See plans
              </button>
            }
          />
        )}
      </div>
    </ConstructionPageShell>
  );
}
