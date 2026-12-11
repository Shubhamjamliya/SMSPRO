import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { BadgeCheck, CalendarDays, ChevronDown, Loader2, ShieldCheck, X } from "lucide-react";
import amcApi from "../services/api";
import { ConstructionPageShell, ConstructionPageHeader, EmptyState, SectionLabel } from "@/modules/construction/user/components/ui";
import { useLocation as useAppLocation } from "@food/hooks/useLocation";
import { getImageUrl } from "@/shared/utils/getImageUrl";
import { serviceIcon } from "../../shared/serviceIcons";
import { rupees, durationLabel } from "../components/MembershipBox";

const card = "rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200";

/** One service of a membership plan: how many visits, and exactly what it covers. */
export default function AmcMembershipService() {
  const { id, serviceId } = useParams();
  const navigate = useNavigate();
  const { location } = useAppLocation();
  const latitude = location?.latitude;
  const longitude = location?.longitude;
  const backTo = `/amc/m/${id}`;

  const [loading, setLoading] = useState(true);
  const [plan, setPlan] = useState(null);

  useEffect(() => {
    let cancelled = false;
    amcApi
      .getMembership(id, { latitude, longitude })
      .then((row) => !cancelled && setPlan(row || null))
      .catch(() => !cancelled && setPlan(null))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [id, latitude, longitude]);

  const service = plan?.services.find((s) => String(s.id) === serviceId);

  if (loading || !service) {
    return (
      <ConstructionPageShell showBottomNav={false}>
        <ConstructionPageHeader title="Service" backTo={backTo} />
        {loading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
          </div>
        ) : (
          <div className="px-3.5 py-6 sm:px-4">
            <EmptyState icon={ShieldCheck} title="Service not available" detail="It may no longer be part of this plan." />
          </div>
        )}
      </ConstructionPageShell>
    );
  }

  const Icon = serviceIcon(service.icon);
  const payNow = plan.advanceAmount || plan.price;

  return (
    <ConstructionPageShell showBottomNav={false} className="pb-28">
      <ConstructionPageHeader title={service.name} subtitle={`${plan.name} plan`} backTo={backTo} />

      <div className="space-y-5 px-3.5 py-4 sm:px-4">
        {service.image ? (
          <img src={getImageUrl(service.image)} alt={service.name} className="h-44 w-full rounded-2xl object-cover ring-1 ring-slate-200" />
        ) : null}

        <div className={`${card} border-t-[3px] border-orange-500`}>
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Icon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold leading-tight text-slate-900">{service.name}</h1>
              <p className="text-xs font-medium text-slate-500">{service.tagline || service.categoryName}</p>
            </div>
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-[13px] font-bold text-slate-800">
            <CalendarDays className="h-4 w-4 text-orange-500" />
            {service.visits} visit{service.visits === 1 ? "" : "s"} during your {durationLabel(plan.durationMonths)} plan
          </p>
          {service.description ? (
            <p className="mt-2 text-[13px] font-medium leading-relaxed text-slate-600">{service.description}</p>
          ) : null}
        </div>

        {service.highlights?.length ? (
          <section>
            <SectionLabel>What we provide</SectionLabel>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {service.highlights.map((item, i) => {
                const HighlightIcon = serviceIcon(item.icon);
                return (
                  <div key={i} className={`${card} flex items-start gap-3`}>
                    <HighlightIcon className="mt-0.5 h-5 w-5 shrink-0 text-orange-500" />
                    <div>
                      <p className="text-[13px] font-extrabold text-slate-900">{item.title}</p>
                      {item.description ? <p className="text-xs font-medium text-slate-500">{item.description}</p> : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}

        {service.includes?.length ? (
          <section>
            <SectionLabel>What is included</SectionLabel>
            <ul className={`${card} space-y-2`}>
              {service.includes.map((point, i) => (
                <li key={i} className="flex items-start gap-2 text-[13px] font-medium text-slate-700">
                  <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> {point}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {service.exclusions?.length ? (
          <section>
            <SectionLabel>Not included</SectionLabel>
            <ul className={`${card} space-y-2`}>
              {service.exclusions.map((point, i) => (
                <li key={i} className="flex items-start gap-2 text-[13px] font-medium text-slate-600">
                  <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" /> {point}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {service.faqs?.length ? (
          <section>
            <SectionLabel>Common questions</SectionLabel>
            <div className="space-y-2">
              {service.faqs.map((faq, i) => (
                <details key={i} className={`group ${card}`}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-[13px] font-extrabold text-slate-900">
                    {faq.question}
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="mt-2 whitespace-pre-line text-xs font-medium leading-relaxed text-slate-500">{faq.answer}</p>
                </details>
              ))}
            </div>
          </section>
        ) : null}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[650px] border-t border-slate-200 bg-white/95 px-3.5 py-3 backdrop-blur-xl sm:px-4">
        <button
          type="button"
          onClick={() => navigate(`/amc/m/${plan.id}/buy`)}
          className="flex w-full items-center justify-between rounded-xl bg-orange-600 px-4 py-3 text-sm font-extrabold text-white shadow-md hover:bg-orange-500"
        >
          <span>Book {plan.name}</span>
          <span>{plan.advanceAmount ? `${rupees(payNow)} advance` : rupees(payNow)}</span>
        </button>
      </div>
    </ConstructionPageShell>
  );
}
