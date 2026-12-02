import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ChevronRight, Loader2, PackageSearch } from "lucide-react";
import amcApi from "../services/api";
import {
  ConstructionPageShell,
  ConstructionPageHeader,
  EmptyState,
  SectionLabel,
} from "@/modules/construction/user/components/ui";
import { serviceIcon } from "../../shared/serviceIcons";

const rupees = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

/** One service inside the category — RO repair, AC service, laptop AMC. */
function ServiceCard({ service, onOpen }) {
  const Icon = serviceIcon(service.icon);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-full items-center gap-3.5 rounded-2xl bg-white p-3.5 text-left shadow-xs ring-1 ring-slate-200 transition-all hover:shadow-md hover:ring-slate-300 active:scale-[0.99]"
    >
      {service.image ? (
        <img src={service.image} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
      ) : (
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
          <Icon className="h-6 w-6" />
        </span>
      )}

      <div className="min-w-0 flex-1">
        <h3 className="truncate text-[15px] font-extrabold text-slate-900">{service.name}</h3>
        {service.tagline ? (
          <p className="line-clamp-1 text-xs font-medium text-slate-500">{service.tagline}</p>
        ) : null}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {service.startingFrom != null ? (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
              from {rupees(service.startingFrom)}
            </span>
          ) : null}
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
            {service.planCount} plan{service.planCount === 1 ? "" : "s"}
          </span>
          {service.maxVisits > 0 ? (
            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
              up to {service.maxVisits} visits
            </span>
          ) : null}
        </div>
      </div>

      <ChevronRight className="h-5 w-5 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-500" />
    </button>
  );
}

/** The services inside one category. Picking one opens its plans. */
export default function AmcCategoryPage() {
  const { categorySlug } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    amcApi
      .getCategory(categorySlug)
      .then((result) => !cancelled && setData(result))
      .catch((error) => {
        if (cancelled) return;
        toast.error(error?.response?.data?.message || "Could not load this category");
        navigate("/amc", { replace: true });
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [categorySlug, navigate]);

  const category = data?.category;
  const services = data?.services || [];

  return (
    <ConstructionPageShell>
      <ConstructionPageHeader
        title={category?.name || "Loading…"}
        subtitle={category?.tagline || "Choose what you want covered"}
        backTo="/amc"
      />

      <div className="space-y-5 px-3.5 py-4 sm:px-4">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
          </div>
        ) : (
          <>
            {category?.description ? (
              <p className="rounded-2xl bg-white p-3.5 text-[13px] leading-relaxed text-slate-600 shadow-xs ring-1 ring-slate-200">
                {category.description}
              </p>
            ) : null}

            <section>
              <SectionLabel>Services</SectionLabel>
              {services.length ? (
                <div className="space-y-2.5">
                  {services.map((service) => (
                    <ServiceCard
                      key={service.id}
                      service={service}
                      onOpen={() => navigate(`/amc/c/${category.slug}/${service.slug}`)}
                    />
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={PackageSearch}
                  title="Nothing here yet"
                  detail="No services have been published under this category."
                />
              )}
            </section>
          </>
        )}
      </div>
    </ConstructionPageShell>
  );
}
