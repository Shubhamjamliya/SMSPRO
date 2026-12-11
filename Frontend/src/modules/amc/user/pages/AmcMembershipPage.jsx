import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { BadgeCheck, CalendarDays, CalendarClock, ChevronDown, ChevronRight, Loader2, ShieldCheck } from "lucide-react";
import amcApi from "../services/api";
import { ConstructionPageShell, ConstructionPageHeader, EmptyState, SectionLabel } from "@/modules/construction/user/components/ui";
import { useLocation as useAppLocation } from "@food/hooks/useLocation";
import { serviceIcon } from "../../shared/serviceIcons";
import { rupees, durationLabel, memberTheme } from "../components/MembershipBox";

const HOME_PATH = "/amc";

/**
 * A membership box opened up: every service inside it, how many visits of each, how long
 * the cover lasts and what it costs. This is the page a customer decides on, so it leads
 * with the answer to "what do I get?" and keeps the buy button in reach at the bottom.
 */
export default function AmcMembershipPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { location } = useAppLocation();
  const latitude = location?.latitude;
  const longitude = location?.longitude;

  const [loading, setLoading] = useState(true);
  const [plan, setPlan] = useState(null);
  const [unavailable, setUnavailable] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    amcApi
      .getMembership(id, { latitude, longitude })
      .then((row) => {
        if (cancelled) return;
        setPlan(row || null);
        setUnavailable("");
      })
      .catch((error) => {
        if (cancelled) return;
        setPlan(null);
        // The server says why (switched off, or not sold at this address); show that, not a toast.
        setUnavailable(error?.response?.data?.message || "This plan is not available right now.");
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [id, latitude, longitude]);

  if (loading) {
    return (
      <ConstructionPageShell showBottomNav={false}>
        <ConstructionPageHeader title="Plan" backTo={HOME_PATH} />
        <div className="flex items-center justify-center py-24">
          <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        </div>
      </ConstructionPageShell>
    );
  }

  if (!plan) {
    return (
      <ConstructionPageShell showBottomNav={false}>
        <ConstructionPageHeader title="Plan" backTo={HOME_PATH} />
        <div className="px-3.5 py-6 sm:px-4">
          <EmptyState
            icon={ShieldCheck}
            title="Plan not available"
            detail={unavailable}
            action={
              <button
                type="button"
                onClick={() => navigate(HOME_PATH)}
                className="rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-orange-500"
              >
                See other plans
              </button>
            }
          />
        </div>
      </ConstructionPageShell>
    );
  }

  const theme = memberTheme(plan.tier);

  return (
    <ConstructionPageShell showBottomNav={false} className="pb-28">
      <ConstructionPageHeader title={plan.name} subtitle={`${theme.label} plan`} backTo={HOME_PATH} />

      <div className="space-y-5 px-3.5 py-4 sm:px-4">
        <div className="rounded-2xl border-t-[3px] border-orange-500 bg-white p-4 shadow-xs ring-1 ring-slate-200">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-orange-700">
                {theme.label}
              </span>
              <h1 className="mt-2 text-xl font-extrabold leading-tight text-slate-900">{plan.name}</h1>
              {plan.tagline ? <p className="mt-0.5 text-xs font-medium text-slate-500">{plan.tagline}</p> : null}
            </div>
            {plan.badge ? (
              <span className="shrink-0 rounded-full bg-slate-900 px-2.5 py-1 text-[10px] font-extrabold text-white">
                {plan.badge}
              </span>
            ) : null}
          </div>

          <div className="mt-4 flex items-end gap-2">
            <span className="text-3xl font-extrabold text-slate-900">{rupees(plan.price)}</span>
            {plan.mrp ? (
              <>
                <span className="pb-1 text-sm font-semibold text-slate-400 line-through">{rupees(plan.mrp)}</span>
                <span className="mb-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                  {plan.savePercent}% off
                </span>
              </>
            ) : null}
          </div>
          <p className="mt-1 text-[11px] font-medium text-slate-500">
            {plan.advanceAmount
              ? `Book with ${rupees(plan.advanceAmount)} now. The remaining ${rupees(plan.price - plan.advanceAmount)} is paid ${
                  plan.balanceMode === "at_end" ? "before the last visit" : "in parts, visit by visit"
                }.`
              : "One payment. No renewals until it ends."}
          </p>

          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            {[
              { icon: CalendarClock, value: durationLabel(plan.durationMonths), label: "Valid for" },
              { icon: ShieldCheck, value: plan.serviceCount, label: plan.serviceCount === 1 ? "Service" : "Services" },
              { icon: CalendarDays, value: plan.totalVisits, label: "Visits" },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl bg-slate-50 px-2 py-2.5">
                <stat.icon className="mx-auto h-4 w-4 text-orange-500" />
                <p className="mt-1 text-sm font-extrabold leading-tight text-slate-900">{stat.value}</p>
                <p className="text-[10px] font-semibold text-slate-500">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>

        <section>
          <SectionLabel>What you get</SectionLabel>
          <ul className="space-y-2.5">
            {plan.services.map((service) => {
              const Icon = serviceIcon(service.icon);
              return (
                <li key={service.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/amc/m/${plan.id}/s/${service.id}`)}
                    className="flex w-full items-center gap-3.5 rounded-2xl bg-white p-3.5 text-left shadow-xs ring-1 ring-slate-200 transition-all hover:shadow-md"
                  >
                    {service.image ? (
                      <img src={service.image} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" />
                    ) : (
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                        <Icon className="h-5 w-5" />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-[14px] font-extrabold text-slate-900">{service.name}</h3>
                      <p className="truncate text-xs font-medium text-slate-500">
                        {service.tagline || service.categoryName}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-xl bg-slate-100 px-2.5 py-1.5 text-center">
                      <span className="block text-base font-extrabold leading-none text-slate-900">{service.visits}</span>
                      <span className="block text-[9px] font-bold uppercase tracking-wide text-slate-500">
                        visit{service.visits === 1 ? "" : "s"}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="rounded-2xl bg-emerald-50 p-3.5 ring-1 ring-emerald-100">
          <p className="flex items-start gap-2 text-[13px] font-semibold text-emerald-900">
            <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0" />
            Every service above is yours for {durationLabel(plan.durationMonths)} from the day you book, with the visits
            shown for each.
          </p>
        </section>

        {plan.description ? (
          <p className="text-[13px] font-medium leading-relaxed text-slate-600">{plan.description}</p>
        ) : null}

        {plan.features.length ? (
          <section>
            <SectionLabel>Also included</SectionLabel>
            <ul className="space-y-2 rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200">
              {plan.features.map((feature) => (
                <li key={feature} className="flex items-start gap-2 text-[13px] font-medium text-slate-700">
                  <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> {feature}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {plan.terms ? (
          <details className="group rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200">
            <summary className="flex cursor-pointer list-none items-center justify-between text-[13px] font-extrabold text-slate-900">
              Terms of this plan
              <ChevronDown className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-180" />
            </summary>
            <p className="mt-2 whitespace-pre-line text-xs font-medium leading-relaxed text-slate-500">{plan.terms}</p>
          </details>
        ) : null}
      </div>

      {/* Always in reach: the decision is made on this page, so the button never scrolls away. */}
      <div className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[650px] border-t border-slate-200 bg-white/95 px-3.5 py-3 backdrop-blur-xl sm:px-4">
        <button
          type="button"
          onClick={() => navigate(`/amc/m/${plan.id}/buy`)}
          className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-white shadow-md transition-transform active:scale-[0.99] ${theme.button}`}
        >
          <span className="text-sm font-extrabold">Book {plan.name}</span>
          <span className="text-sm font-extrabold">
            {plan.advanceAmount ? `${rupees(plan.advanceAmount)} advance` : rupees(plan.price)}
          </span>
        </button>
      </div>
    </ConstructionPageShell>
  );
}
