import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ChevronRight, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import amcApi from "../services/api";
import {
  ConstructionPageShell,
  ConstructionPageHeader,
  EmptyState,
  SectionLabel,
} from "@/modules/construction/user/components/ui";
import { serviceIcon } from "../../shared/serviceIcons";
import { AMC_CONTENT_FALLBACK } from "../../shared/amcContent";

const rupees = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

/** One category card: Home AMC, Onsite AMC, IT AMC. */
function CategoryCard({ category, onOpen }) {
  const Icon = serviceIcon(category.icon);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-full items-center gap-3.5 rounded-2xl bg-white p-3.5 text-left shadow-xs ring-1 ring-slate-200 transition-all hover:shadow-md hover:ring-slate-300 active:scale-[0.99]"
    >
      {category.image ? (
        <img src={category.image} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
      ) : (
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 text-white">
          <Icon className="h-6 w-6" />
        </span>
      )}

      <div className="min-w-0 flex-1">
        <h3 className="truncate text-[15px] font-extrabold text-slate-900">{category.name}</h3>
        {category.tagline ? (
          <p className="truncate text-xs font-medium text-slate-500">{category.tagline}</p>
        ) : null}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
            {category.serviceCount} service{category.serviceCount === 1 ? "" : "s"}
          </span>
          {category.startingFrom != null ? (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
              from {rupees(category.startingFrom)}
            </span>
          ) : null}
        </div>
      </div>

      <ChevronRight className="h-5 w-5 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-500" />
    </button>
  );
}

/**
 * The AMC home screen: the categories the office has published.
 *
 * Nothing is bought here — a category leads to its services, and a service to the
 * plans. Prices shown are the cheapest way in, so "from" is honest rather than
 * the headline of the most expensive plan.
 */
export default function AmcHome() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [content, setContent] = useState(AMC_CONTENT_FALLBACK);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    amcApi
      .getCategories()
      .then((rows) => !cancelled && setCategories(rows))
      .catch((error) => {
        if (cancelled) return;
        toast.error(error?.response?.data?.message || "Could not load AMC plans");
      })
      .finally(() => !cancelled && setLoading(false));

    // Copy is fetched separately on purpose: if the wording fails to load the
    // catalogue still shows, falling back to the built-in text, and the customer
    // is not shown an error about something they cannot act on.
    amcApi
      .getContent()
      .then((data) => !cancelled && data && setContent(data))
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <ConstructionPageShell>
      <ConstructionPageHeader
        title="Annual Maintenance"
        subtitle={content.homeSubtitle}
        backTo="/"
        right={
          <button
            type="button"
            onClick={() => navigate("/amc/visits")}
            className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200"
          >
            My AMCs
          </button>
        }
      />

      <div className="space-y-5 px-3.5 py-4 sm:px-4">
        <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-orange-500 via-orange-600 to-amber-700 p-5 text-white shadow-sm">
          {content.bannerEyebrow ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider">
              <Sparkles className="h-3 w-3" /> {content.bannerEyebrow}
            </span>
          ) : null}
          <h2 className="mt-2.5 text-xl font-extrabold leading-tight">{content.bannerTitle}</h2>
          <p className="mt-1.5 text-sm font-medium text-white/85">{content.bannerSubtitle}</p>
          {content.badges?.length ? (
            <div className="mt-3.5 flex flex-wrap gap-2">
              {content.badges.map((tag) => (
                <span key={tag} className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold">
                  {tag}
                </span>
              ))}
            </div>
          ) : null}
        </section>

        <section>
          <SectionLabel>What do you want covered?</SectionLabel>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
            </div>
          ) : categories.length ? (
            <div className="space-y-2.5">
              {categories.map((category) => (
                <CategoryCard
                  key={category.id}
                  category={category}
                  onOpen={() => navigate(`/amc/c/${category.slug}`)}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={ShieldCheck}
              title="No plans published yet"
              detail="Our team is setting up the AMC catalogue. Please check back shortly."
            />
          )}
        </section>

        {categories.length && content.steps?.length ? (
          <section>
            <SectionLabel>{content.stepsTitle}</SectionLabel>
            <ol className="space-y-2.5">
              {content.steps.map((step, index) => {
                const StepIcon = serviceIcon(step.icon);
                return (
                  <li
                    key={`${step.title}-${index}`}
                    className="flex items-start gap-3 rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                      <StepIcon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold text-slate-900">
                        <span className="mr-1.5 text-orange-500">{index + 1}.</span>
                        {step.title}
                      </p>
                      {step.text ? (
                        <p className="mt-0.5 text-xs font-medium leading-relaxed text-slate-500">{step.text}</p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        ) : null}
      </div>
    </ConstructionPageShell>
  );
}
