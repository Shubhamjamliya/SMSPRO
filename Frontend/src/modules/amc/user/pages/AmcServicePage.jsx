import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  BadgeCheck, Check, ChevronDown, ClipboardCheck, Clock, Loader2, PackageSearch,
  ShieldCheck, Sparkles, X,
} from "lucide-react";
import amcApi from "../services/api";
import {
  ConstructionPageShell,
  ConstructionPageHeader,
  EmptyState,
  SectionLabel,
} from "@/modules/construction/user/components/ui";
import { serviceIcon, tierTheme } from "../../shared/serviceIcons";
import { AMC_CONTENT_FALLBACK } from "../../shared/amcContent";

const rupees = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

const CYCLE_LABEL = {
  monthly: "per month",
  quarterly: "per quarter",
  half_yearly: "per half year",
  yearly: "per year",
  one_time: "one time",
};

/**
 * One buyable plan. A plan can offer two ways in and the customer picks:
 * pay the listed price now, or pay a smaller inspection charge and be quoted after.
 * Whichever ways the office switched on are the ones that appear.
 */
function PlanCard({ plan, onBook }) {
  const theme = tierTheme(plan.tier);
  const [openFeatures, setOpenFeatures] = useState(false);

  const discount =
    plan.direct?.mrp && plan.direct.mrp > plan.direct.price
      ? Math.round(((plan.direct.mrp - plan.direct.price) / plan.direct.mrp) * 100)
      : 0;

  const features = openFeatures ? plan.features : plan.features.slice(0, 4);

  return (
    <article className={`overflow-hidden rounded-2xl bg-white shadow-xs ring-1 ${theme.ring}`}>
      <div className={`bg-gradient-to-br ${theme.head} px-4 py-4 text-white`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
              {theme.label}
            </span>
            <h3 className="mt-2 truncate text-lg font-extrabold leading-tight">{plan.name}</h3>
            {plan.tagline ? <p className="mt-0.5 line-clamp-2 text-xs font-medium text-white/85">{plan.tagline}</p> : null}
          </div>
          {plan.badge ? (
            <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[10px] font-extrabold text-slate-800">
              {plan.badge}
            </span>
          ) : null}
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-bold">
            {plan.totalVisits} visit{plan.totalVisits === 1 ? "" : "s"}
          </span>
          <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-bold">
            {plan.durationMonths} months
          </span>
          {plan.includedCallouts > 0 ? (
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-bold">
              +{plan.includedCallouts} call-outs
            </span>
          ) : null}
        </div>
      </div>

      <div className="space-y-3.5 px-4 py-4">
        {plan.description ? (
          <p className="text-[13px] leading-relaxed text-slate-600">{plan.description}</p>
        ) : null}

        {plan.responseTimeHours > 0 ? (
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            Technician within {plan.responseTimeHours} hours
          </p>
        ) : null}

        {features.length ? (
          <ul className="space-y-1.5">
            {features.map((feature) => (
              <li key={feature} className="flex items-start gap-2 text-[13px] font-medium text-slate-700">
                <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                {feature}
              </li>
            ))}
          </ul>
        ) : null}
        {plan.features.length > 4 ? (
          <button
            type="button"
            onClick={() => setOpenFeatures((v) => !v)}
            className="flex items-center gap-1 text-xs font-bold text-slate-600 underline"
          >
            {openFeatures ? "Show less" : `Show all ${plan.features.length}`}
            <ChevronDown className={`h-3 w-3 transition-transform ${openFeatures ? "rotate-180" : ""}`} />
          </button>
        ) : null}

        <div className="space-y-2.5 border-t border-slate-100 pt-3.5">
          {plan.direct ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                    Book directly
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-end gap-1.5">
                    <span className="text-xl font-extrabold text-slate-900">{rupees(plan.direct.price)}</span>
                    {discount > 0 ? (
                      <>
                        <span className="pb-0.5 text-xs text-slate-400 line-through">{rupees(plan.direct.mrp)}</span>
                        <span className="pb-0.5 text-[11px] font-extrabold text-emerald-600">{discount}% off</span>
                      </>
                    ) : null}
                  </div>
                  <p className="text-[11px] font-medium text-slate-500">
                    {CYCLE_LABEL[plan.billingCycle] || ""} · cover starts straight away
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onBook(plan, "direct")}
                className={`mt-2.5 w-full rounded-xl ${theme.button} px-4 py-2.5 text-sm font-bold text-white transition-colors active:scale-[0.99]`}
              >
                Book now · {rupees(plan.direct.price)}
              </button>
            </div>
          ) : null}

          {plan.inspection ? (
            <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700">
                Or get it inspected first
              </p>
              <div className="mt-0.5 flex flex-wrap items-end gap-1.5">
                <span className="text-xl font-extrabold text-slate-900">
                  {plan.inspection.fee > 0 ? rupees(plan.inspection.fee) : "Free"}
                </span>
                <span className="pb-0.5 text-[11px] font-medium text-slate-500">
                  {plan.inspection.fromPrice
                    ? `then from ${rupees(plan.inspection.fromPrice)}`
                    : "then priced for your needs"}
                </span>
              </div>
              <p className="text-[11px] font-medium text-slate-500">
                A technician checks first, then we send you an exact price.
              </p>
              <button
                type="button"
                onClick={() => onBook(plan, "inspection")}
                className="mt-2.5 w-full rounded-xl border border-blue-300 bg-white px-4 py-2.5 text-sm font-bold text-blue-700 transition-colors hover:bg-blue-50 active:scale-[0.99]"
              >
                Book inspection
                {plan.inspection.fee > 0 ? ` · ${rupees(plan.inspection.fee)}` : ""}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}

/**
 * The service page: what the cover provides, then every plan that can be bought.
 * This is where "RO repair" turns into Silver / Gold / Diamond with real prices.
 */
export default function AmcServicePage() {
  const { categorySlug, serviceSlug } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [openFaq, setOpenFaq] = useState(null);
  const [footerNote, setFooterNote] = useState(AMC_CONTENT_FALLBACK.serviceFooterNote);

  // The note under the plans is office-editable; fetched on its own so a failure
  // leaves the built-in wording in place instead of breaking the page.
  useEffect(() => {
    let cancelled = false;
    amcApi
      .getContent()
      .then((content) => {
        if (!cancelled && content?.serviceFooterNote) setFooterNote(content.serviceFooterNote);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    amcApi
      .getService(serviceSlug, categorySlug ? { category: categorySlug } : {})
      .then((result) => !cancelled && setData(result))
      .catch((error) => {
        if (cancelled) return;
        toast.error(error?.response?.data?.message || "Could not load this service");
        navigate(categorySlug ? `/amc/c/${categorySlug}` : "/amc", { replace: true });
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [serviceSlug, categorySlug, navigate]);

  const service = data?.service;
  const plans = data?.plans || [];

  // Booking runs through vendor assignment, which is being built zone-wise and is not
  // wired up yet. The choice is captured here so the next step only has to consume it.
  const book = (plan, mode) => {
    toast.info(
      mode === "direct"
        ? `${plan.name} selected at ${rupees(plan.direct.price)}. Booking opens once technician assignment is live.`
        : `${plan.name} inspection selected. Booking opens once technician assignment is live.`,
    );
  };

  const Icon = serviceIcon(service?.icon);

  return (
    <ConstructionPageShell>
      <ConstructionPageHeader
        title={service?.name || "Loading…"}
        subtitle={data?.category?.name || ""}
        backTo={categorySlug ? `/amc/c/${categorySlug}` : "/amc"}
      />

      <div className="space-y-5 px-3.5 py-4 sm:px-4">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
          </div>
        ) : !service ? (
          <EmptyState icon={PackageSearch} title="Service not found" detail="It may have been removed." />
        ) : (
          <>
            <section className="overflow-hidden rounded-2xl bg-white shadow-xs ring-1 ring-slate-200">
              {service.image ? (
                <img src={service.image} alt="" className="h-40 w-full object-cover" />
              ) : null}
              <div className="flex items-start gap-3.5 p-4">
                {!service.image ? (
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 text-white">
                    <Icon className="h-5 w-5" />
                  </span>
                ) : null}
                <div className="min-w-0">
                  <h2 className="text-lg font-extrabold leading-tight text-slate-900">{service.name}</h2>
                  {service.tagline ? (
                    <p className="mt-0.5 text-xs font-medium text-slate-500">{service.tagline}</p>
                  ) : null}
                  {service.description ? (
                    <p className="mt-2 text-[13px] leading-relaxed text-slate-600">{service.description}</p>
                  ) : null}
                </div>
              </div>
            </section>

            {service.highlights.length ? (
              <section>
                <SectionLabel>What we provide</SectionLabel>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {service.highlights.map((item, index) => {
                    const HighlightIcon = serviceIcon(item.icon);
                    return (
                      <div
                        key={`${item.title}-${index}`}
                        className="flex items-start gap-3 rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                          <HighlightIcon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[13px] font-bold text-slate-900">{item.title}</p>
                          {item.description ? (
                            <p className="mt-0.5 text-xs font-medium leading-relaxed text-slate-500">
                              {item.description}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ) : null}

            <section>
              <SectionLabel>
                Choose your plan
                {plans.length ? (
                  <span className="ml-1.5 text-[11px] font-bold text-slate-400">{plans.length} available</span>
                ) : null}
              </SectionLabel>
              {plans.length ? (
                <div className="space-y-3">
                  {plans.map((plan) => (
                    <PlanCard key={plan.id} plan={plan} onBook={book} />
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={Sparkles}
                  title="No plans yet"
                  detail="Plans for this service have not been published. Please check back soon."
                />
              )}
            </section>

            {service.inclusions.length || service.exclusions.length ? (
              <section>
                <SectionLabel>What's covered</SectionLabel>
                <div className="space-y-2.5">
                  {service.inclusions.length ? (
                    <div className="rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200">
                      <p className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                        <ShieldCheck className="h-3.5 w-3.5" /> Included
                      </p>
                      <ul className="space-y-1.5">
                        {service.inclusions.map((item) => (
                          <li key={item} className="flex items-start gap-2 text-[13px] font-medium text-slate-700">
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {service.exclusions.length ? (
                    <div className="rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200">
                      <p className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-rose-600">
                        <X className="h-3.5 w-3.5" /> Not included
                      </p>
                      <ul className="space-y-1.5">
                        {service.exclusions.map((item) => (
                          <li key={item} className="flex items-start gap-2 text-[13px] font-medium text-slate-600">
                            <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              </section>
            ) : null}

            {service.faqs.length ? (
              <section>
                <SectionLabel>Common questions</SectionLabel>
                <div className="space-y-2">
                  {service.faqs.map((faq, index) => (
                    <div key={index} className="overflow-hidden rounded-2xl bg-white shadow-xs ring-1 ring-slate-200">
                      <button
                        type="button"
                        onClick={() => setOpenFaq(openFaq === index ? null : index)}
                        className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left"
                      >
                        <span className="text-[13px] font-bold text-slate-900">{faq.question}</span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                            openFaq === index ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                      {openFaq === index && faq.answer ? (
                        <p className="border-t border-slate-100 px-3.5 py-3 text-[13px] leading-relaxed text-slate-600">
                          {faq.answer}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {footerNote ? (
              <div className="flex items-start gap-2.5 rounded-2xl bg-slate-100 p-3.5 text-xs font-medium text-slate-600">
                <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <span>{footerNote}</span>
              </div>
            ) : null}
          </>
        )}
      </div>
    </ConstructionPageShell>
  );
}
