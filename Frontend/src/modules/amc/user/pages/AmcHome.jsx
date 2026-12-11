import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ChevronRight, Loader2, Search, ShieldCheck, Ticket, X } from "lucide-react";
import amcApi from "../services/api";
import MembershipBox from "../components/MembershipBox";
import {
  ConstructionPageShell,
  ConstructionPageHeader,
  EmptyState,
  SectionLabel,
} from "@/modules/construction/user/components/ui";
import { useLocation as useAppLocation } from "@food/hooks/useLocation";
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

/** One service match shown while searching from the AMC home screen. */
function ServiceSearchCard({ service, onOpen }) {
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
          <p className="truncate text-xs font-medium text-slate-500">{service.tagline}</p>
        ) : null}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {service.categoryName ? (
            <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-bold text-orange-700">
              {service.categoryName}
            </span>
          ) : null}
          {service.startingFrom != null ? (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
              from {rupees(service.startingFrom)}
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
  // The customer's chosen service address decides which categories are on sale.
  const { location } = useAppLocation();
  const latitude = location?.latitude;
  const longitude = location?.longitude;

  const [categories, setCategories] = useState([]);
  // The Silver / Gold / Diamond boxes, and the customer's own running plans.
  const [memberships, setMemberships] = useState([]);
  const [myPlans, setMyPlans] = useState([]);
  const [content, setContent] = useState(AMC_CONTENT_FALLBACK);
  const [loading, setLoading] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [servicesIndex, setServicesIndex] = useState(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const searchInputRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    // Sent so the server lists only what is sold in this customer's zone. Re-run when
    // the pin changes, because switching address can change the whole catalogue.
    amcApi
      .getCategories({ latitude, longitude })
      .then((rows) => !cancelled && setCategories(rows))
      .catch((error) => {
        if (cancelled) return;
        toast.error(error?.response?.data?.message || "Could not load AMC plans");
      })
      .finally(() => !cancelled && setLoading(false));

    // The boxes are an addition to the catalogue, not a dependency of it: if they fail the
    // categories below still work, so no error is shown for them — the section just stays out.
    amcApi
      .getMemberships({ latitude, longitude })
      .then((rows) => !cancelled && setMemberships(rows))
      .catch(() => !cancelled && setMemberships([]));

    amcApi
      .getMySubscriptions()
      .then((rows) => !cancelled && setMyPlans(rows))
      .catch(() => {});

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
  }, [latitude, longitude]);

  const openSearch = () => {
    setSearchOpen(true);
    setTimeout(() => searchInputRef.current?.focus(), 0);
    if (servicesIndex === null && categories.length && !searchLoading) {
      setSearchLoading(true);
      Promise.all(
        categories.map((cat) =>
          amcApi
            .getCategory(cat.slug, { latitude, longitude })
            .then((res) => (res?.services || []).map((svc) => ({ ...svc, categoryName: cat.name, categorySlug: cat.slug })))
            .catch(() => []),
        ),
      )
        .then((lists) => setServicesIndex(lists.flat()))
        .finally(() => setSearchLoading(false));
    }
  };

  const closeSearch = () => {
    setSearchQuery("");
    setSearchOpen(false);
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isSearching = searchOpen && normalizedQuery.length > 0;

  const matchedCategories = useMemo(() => {
    if (!normalizedQuery) return categories;
    return categories.filter((c) =>
      [c.name, c.tagline, c.description].some((v) => String(v || "").toLowerCase().includes(normalizedQuery)),
    );
  }, [categories, normalizedQuery]);

  const matchedServices = useMemo(() => {
    if (!normalizedQuery || !servicesIndex) return [];
    return servicesIndex.filter((s) =>
      [s.name, s.tagline, s.description, s.categoryName].some((v) =>
        String(v || "").toLowerCase().includes(normalizedQuery),
      ),
    );
  }, [servicesIndex, normalizedQuery]);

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
        {content.bannerImage ? (
          content.bannerLink ? (
            <button
              type="button"
              onClick={() => {
                const target = String(content.bannerLink || "").trim();
                if (target.startsWith("/")) {
                  navigate(target);
                } else if (/^https?:\/\//i.test(target)) {
                  window.open(target, "_blank", "noopener,noreferrer");
                }
              }}
              className="block w-full overflow-hidden rounded-2xl bg-slate-100 shadow-xs ring-1 ring-slate-200 transition-transform active:scale-[0.99]"
            >
              <img
                src={content.bannerImage}
                alt="Annual Maintenance banner"
                className="aspect-[12/5] w-full object-cover"
              />
            </button>
          ) : (
            <div className="overflow-hidden rounded-2xl bg-slate-100 shadow-xs ring-1 ring-slate-200">
              <img
                src={content.bannerImage}
                alt="Annual Maintenance banner"
                className="aspect-[12/5] w-full object-cover"
              />
            </div>
          )
        ) : null}

        {/* Hidden while searching, so the results are the only thing on the screen. */}
        {!isSearching && myPlans.length ? (
          <button
            type="button"
            onClick={() => navigate("/amc/my-plans")}
            className="flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-xs ring-1 ring-slate-200 transition-all hover:ring-slate-300 active:scale-[0.99]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
              <Ticket className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-extrabold text-slate-900">My plans</p>
              <p className="truncate text-xs font-medium text-slate-500">
                {(() => {
                  const running = myPlans.filter((p) => p.status === "active").length;
                  const unpaid = myPlans.filter((p) => p.status === "pending_payment").length;
                  if (running) return `${running} active plan${running === 1 ? "" : "s"} · see visits left`;
                  if (unpaid) return "Payment pending — tap to finish";
                  return "View your plans";
                })()}
              </p>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-slate-300" />
          </button>
        ) : null}

        {!isSearching && memberships.length ? (
          <section>
            <SectionLabel>Choose your plan</SectionLabel>
            {/* Bleeds to the screen edge so it reads as scrollable, snapping box by box. */}
            <div className="-mx-3.5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-3.5 pb-2 sm:-mx-4 sm:px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {memberships.map((membership) => (
                <MembershipBox
                  key={membership.id}
                  membership={membership}
                  onOpen={() => navigate(`/amc/m/${membership.id}`)}
                />
              ))}
            </div>
            <p className="mt-1 text-[11px] font-medium text-slate-400">
              Each plan bundles several services for a full term — tap one to see what is inside.
            </p>
          </section>
        ) : null}

        <section>
          {searchOpen ? (
            <div className="mb-3 flex items-center gap-2 rounded-2xl bg-white px-3.5 py-2.5 shadow-xs ring-1 ring-orange-400">
              <Search className="h-4 w-4 shrink-0 text-orange-500" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") closeSearch();
                }}
                placeholder="Search categories or services (e.g. AC, RO, IT)..."
                className="min-w-0 flex-1 bg-transparent text-sm font-medium text-slate-900 placeholder:text-slate-400 outline-none"
              />
              {searchLoading ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-slate-400" /> : null}
              <button
                type="button"
                onClick={closeSearch}
                aria-label="Close search"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <SectionLabel
              className="items-center"
              action={
                categories.length ? (
                  <button
                    type="button"
                    onClick={openSearch}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-xs transition-colors hover:border-orange-300 hover:text-orange-600"
                  >
                    <Search className="h-3.5 w-3.5" />
                    <span>Search</span>
                  </button>
                ) : null
              }
            >
              What do you want covered?
            </SectionLabel>
          )}
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
            </div>
          ) : isSearching ? (
            matchedCategories.length || matchedServices.length ? (
              <div className="space-y-2.5">
                {matchedCategories.map((category) => (
                  <CategoryCard
                    key={`cat-${category.id}`}
                    category={category}
                    onOpen={() => navigate(`/amc/c/${category.slug}`)}
                  />
                ))}
                {matchedServices.map((service) => (
                  <ServiceSearchCard
                    key={`svc-${service.id}`}
                    service={service}
                    onOpen={() => navigate(`/amc/c/${service.categorySlug}/${service.slug}`)}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Search}
                title="No matching results"
                detail={`Nothing found for “${searchQuery.trim()}”. Try another keyword like AC, RO or Home AMC.`}
                action={
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    Clear search
                  </button>
                }
              />
            )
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
