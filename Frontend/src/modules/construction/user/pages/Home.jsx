import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import {
  Building2,
  Home as HomeIcon,
  HardHat,
  MapPin,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
  ChevronRight,
  Receipt,
  CheckCircle2,
  ArrowRight,
  Layers,
  ChevronDown,
} from "lucide-react";
import { useLocation as useAppLocation } from "@food/hooks/useLocation";
import { useLocationSelector } from "@food/components/user/UserLayout";
import constructionApi from "../services/api";
import { ConstructionPageShell } from "../components/ui";
import MaterialsSection from "../components/MaterialsSection";
import BannerCarousel from "../components/BannerCarousel";
import { CONSTRUCTION_HOME_PATH, pathForServiceType, selectPackagePath, selectServicePath } from "../serviceTypes";
import { fullMoney, PROJECT_STATUS_LABEL } from "../../shared/format";
import { toDisplayPackage } from "../../shared/packageTheme";
import useModuleBackHandler from "@/modules/common/hooks/useModuleBackHandler";

/** Shown in place of the package cards while they load, when search matches none, or when admin has added none. */
function PackagesEmpty({ loading, label, searching = false }) {
  return (
    <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-xs">
      <Building2 className="mx-auto h-10 w-10 text-slate-300 mb-2" />
      <p className="text-sm font-bold text-slate-800">
        {loading
          ? "Loading packages…"
          : searching
            ? `No ${label} packages match your search`
            : `No ${label} packages are available right now`}
      </p>
      {!loading && (
        <p className="text-xs text-slate-500 mt-1">
          {searching
            ? "Try a different word, or clear the search."
            : "Please check back soon, or send us an enquiry and we will help you directly."}
        </p>
      )}
    </div>
  );
}

/**
 * The Budget Friendly section. These come from their own admin-managed list, not
 * the general catalogue. Tapping "Book a site visit" runs the SAME booking flow as
 * a Residential/Commercial package (`BudgetServiceBooking.jsx`): fill in the site
 * details, pay the visiting fee if there is one, and the request goes straight to
 * contractors near the site.
 */
function BudgetFriendlyServices({ services, loading, searching, onBook }) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-44 animate-pulse rounded-2xl bg-slate-200/70" />
        ))}
      </div>
    );
  }

  if (services.length === 0) {
    return (
      <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 sm:p-8 text-center shadow-xs">
        <Receipt className="mx-auto h-9 w-9 text-slate-300" />
        <h2 className="mt-2.5 text-base font-black text-slate-900">
          {searching ? "No budget friendly services match your search" : "No budget friendly services yet"}
        </h2>
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
          {searching
            ? "Try a different word, or clear the search."
            : "We are adding these soon. Please check back shortly."}
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
          <Receipt className="w-4.5 h-4.5 text-emerald-600" />
          Budget Friendly Services
        </h3>
        <p className="text-xs text-slate-500 font-medium">
          Practical construction solutions designed to keep your project within budget
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {services.map((service) => {
          const features = (service.features || []).slice(0, 4);
          return (
            <div
              key={service._id}
              className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition-all hover:border-emerald-400 hover:shadow-md"
            >
              {service.image ? (
                <img src={service.image} alt="" loading="lazy" className="h-28 w-full object-cover" />
              ) : null}

              <div className="flex flex-1 flex-col gap-2 p-3.5 sm:p-4">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {!service.image && (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-100 bg-emerald-50 text-emerald-600">
                        <Receipt className="h-4.5 w-4.5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <h4 className="text-[15px] font-black text-slate-900 leading-tight">{service.name}</h4>
                      {service.tagline ? (
                        <p className="mt-0.5 text-xs font-medium text-slate-500 leading-snug">{service.tagline}</p>
                      ) : null}
                    </div>
                  </div>
                  {service.badge ? (
                    <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
                      {service.badge}
                    </span>
                  ) : null}
                </div>

                {service.description ? (
                  <p className="line-clamp-2 text-xs font-medium leading-snug text-slate-600">
                    {service.description}
                  </p>
                ) : null}

                {features.length > 0 && (
                  <ul className="space-y-1">
                    {features.map((item) => (
                      <li key={item} className="flex items-start gap-1.5 text-[11.5px] font-medium text-slate-700 leading-snug">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-auto space-y-2 border-t border-slate-100 pt-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      {service.price != null ? (
                        <>
                          <span className="text-[11px] font-bold text-slate-500">From </span>
                          <span className="text-lg font-black text-slate-900">{fullMoney(service.price)}</span>
                          {service.unit ? (
                            <span className="ml-1 text-[11px] font-bold text-slate-500">{service.unit}</span>
                          ) : null}
                        </>
                      ) : (
                        <span className="text-xs font-extrabold text-slate-900">Quoted after a site visit</span>
                      )}
                    </div>
                    {service.typicalDurationText ? (
                      <span className="shrink-0 text-[11px] font-semibold text-slate-500">
                        {service.typicalDurationText}
                      </span>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    onClick={() => onBook(service)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2 text-xs font-extrabold text-white shadow-xs transition-all hover:bg-emerald-500 active:scale-[0.98]"
                  >
                    Book a site visit
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/**
 * The construction home screen, and — through `serviceType` — its three sections.
 *
 * Which section is open comes from the address, not from local state: the router
 * renders this component at /construction (no `serviceType`, the section chooser)
 * and at each section's own path. That is what lets a section be linked to and
 * refreshed, and lets the back button return to the chooser.
 */
export default function ConstructionHome({ serviceType = null }) {
  // Back on the chooser leaves the module. Inside a section it must behave as
  // ordinary back — to the chooser — so the module handler is only active there.
  useModuleBackHandler(!serviceType);
  const navigate = useNavigate();
  const { location } = useAppLocation();
  const { openLocationSelector } = useLocationSelector();

  const selectedServiceType = serviceType;
  // Active Category Section: 'residential' | 'commercial'
  const [selectedCategory, setSelectedCategory] = useState("residential");
  // Residential and commercial packages are managed in the admin panel.
  const [packages, setPackages] = useState({ residential: [], commercial: [] });
  const [packagesLoading, setPackagesLoading] = useState(true);
  // Budget Friendly offerings: their own admin-managed list, separate from the catalogue.
  const [budgetItems, setBudgetItems] = useState([]);
  const [budgetLoading, setBudgetLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [live, setLive] = useState({ projects: [] });

  // Searching in one section and then opening another should not carry the words along.
  useEffect(() => {
    setQuery("");
  }, [serviceType]);

  useEffect(() => {
    let cancelled = false;
    constructionApi
      .getBudgetServices()
      .then((rows) => {
        if (!cancelled) setBudgetItems(rows || []);
      })
      .catch((error) => {
        if (!cancelled) {
          toast.error(error?.response?.data?.message || "Could not load budget friendly services");
        }
      })
      .finally(() => {
        if (!cancelled) setBudgetLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    constructionApi
      .getPackages()
      .then((rows) => {
        if (cancelled) return;
        const display = (rows || []).map(toDisplayPackage);
        setPackages({
          residential: display.filter((p) => p.segment === "residential"),
          commercial: display.filter((p) => p.segment === "commercial"),
        });
      })
      .catch((error) => {
        if (!cancelled) {
          toast.error(error?.response?.data?.message || "Could not load packages");
        }
      })
      .finally(() => {
        if (!cancelled) setPackagesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    constructionApi
      .listProjects({ limit: 3 })
      .then((r) => {
        if (!cancelled) setLive((c) => ({ ...c, projects: r.rows || [] }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // The search box at the top narrows Budget Friendly services as well as End-to-End packages.
  const budgetServices = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return budgetItems;
    return budgetItems.filter(
      (s) =>
        s.name?.toLowerCase().includes(q) ||
        s.tagline?.toLowerCase().includes(q) ||
        s.description?.toLowerCase().includes(q)
    );
  }, [budgetItems, query]);

  const filteredPackages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return packages;
    const matches = (pkg) =>
      pkg.name?.toLowerCase().includes(q) ||
      pkg.tagline?.toLowerCase().includes(q) ||
      pkg.description?.toLowerCase().includes(q) ||
      (pkg.features || []).some((feat) => String(feat).toLowerCase().includes(q));
    return {
      residential: packages.residential.filter(matches),
      commercial: packages.commercial.filter(matches),
    };
  }, [packages, query]);

  const serviceTypeOptions = [
    {
      id: "end-to-end",
      title: "End-to-End Service",
      description: "Complete construction management, from planning and design to handover.",
      detail: "Residential and Commercial",
      icon: HardHat,
      tone: "amber",
    },
    {
      id: "budget-friendly",
      title: "Budget Friendly Service",
      description: "Practical construction solutions designed to keep your project within budget.",
      detail: "Value-first planning and execution",
      icon: Receipt,
      tone: "emerald",
    },
    {
      id: "material-services",
      title: "Material Services",
      description: "Source quality construction materials with transparent pricing and reliable delivery.",
      detail: "Cement, steel, tiles and more",
      icon: Layers,
      tone: "blue",
    },
  ];

  const selectedServiceOption = serviceTypeOptions.find(
    (option) => option.id === selectedServiceType
  );

  return (
    <ConstructionPageShell showServiceSwitcher>
      <div className="bg-slate-50 text-slate-900 font-sans selection:bg-amber-500/20">
        
        {/* ── Top Bar: Search Bar ──────────────────────────────────────── */}
        <div className={`bg-white/95 backdrop-blur-xl border-b border-slate-200/80 px-4 py-2.5 shadow-2xs ${!selectedServiceType ? "hidden" : ""}`}>
          <div className="max-w-7xl mx-auto">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search packages, villas, steel..."
                className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-9 text-xs text-slate-900 outline-none placeholder:text-slate-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all font-medium shadow-2xs"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-3 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ── Main Content Area ──────────────────────────────────────────── */}
        {!selectedServiceType && (
          <section className="px-4 pt-3 pb-6 space-y-3.5">
            <BannerCarousel />

            <div className="flex items-end justify-between gap-3">
              <div>
                <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
                  Construction
                </h1>
                <p className="mt-0.5 text-xs font-medium text-slate-500">
                  Turnkey builds, site services &amp; bulk materials
                </p>
              </div>
              {live.projects.length > 0 && (
                <button
                  type="button"
                  onClick={() => navigate("/construction/projects")}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  {live.projects.length} Active
                </button>
              )}
            </div>

            {/* Primary service: End-to-End */}
            <button
              type="button"
              onClick={() => navigate(pathForServiceType("end-to-end"))}
              className="group w-full rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-2xs transition-colors hover:border-slate-300 active:scale-[0.99]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                    <HardHat className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <h2 className="text-base font-extrabold leading-tight text-slate-900">
                      End-to-End Service
                    </h2>
                    <p className="text-[11px] font-medium text-slate-500">
                      Residential &amp; Commercial
                    </p>
                  </div>
                </div>
                <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5" />
              </div>
              <p className="mt-2.5 text-xs font-medium leading-snug text-slate-600">
                Design, execution &amp; milestone escrow from start to handover.
              </p>
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] font-bold">
                <span className="text-slate-600">Full project management</span>
                <span className="text-amber-700">
                  {(() => {
                    const count = packages.residential.length + packages.commercial.length;
                    return count > 0 ? `${count} package${count === 1 ? "" : "s"}` : "Explore";
                  })()}
                </span>
              </div>
            </button>

            {/* Secondary services: 2-column grid */}
            <div className="grid grid-cols-2 gap-2.5">
              {[
                {
                  id: "budget-friendly",
                  title: "Budget Friendly",
                  subtitle: "Plaster, repairs & targeted jobs",
                  footer:
                    budgetItems.length > 0
                      ? `${budgetItems.length} service${budgetItems.length === 1 ? "" : "s"}`
                      : "Book visit",
                  icon: Receipt,
                  iconStyle: "bg-emerald-50 text-emerald-600",
                  hoverBorder: "hover:border-emerald-300",
                  footerColor: "text-emerald-700",
                },
                {
                  id: "material-services",
                  title: "Material Services",
                  subtitle: "Cement, steel, tiles & sand",
                  footer: "Request quote",
                  icon: Layers,
                  iconStyle: "bg-blue-50 text-blue-600",
                  hoverBorder: "hover:border-blue-300",
                  footerColor: "text-blue-700",
                },
              ].map((card) => {
                const CardIcon = card.icon;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => navigate(pathForServiceType(card.id))}
                    className={`group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-2xs transition-all active:scale-[0.99] ${card.hoverBorder}`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.iconStyle}`}>
                          <CardIcon className="h-4.5 w-4.5" />
                        </span>
                        <ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5" />
                      </div>
                      <h2 className="mt-3 text-sm font-extrabold leading-tight text-slate-900">
                        {card.title}
                      </h2>
                      <p className="mt-1 text-[11.5px] font-medium leading-snug text-slate-500">
                        {card.subtitle}
                      </p>
                    </div>
                    <span className={`mt-3 border-t border-slate-100 pt-2 text-[11px] font-bold ${card.footerColor}`}>
                      {card.footer}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Popular Residential Packages strip */}
            {packages.residential.length > 0 && (
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-slate-900">Popular packages</h2>
                  <button
                    type="button"
                    onClick={() => navigate(pathForServiceType("end-to-end"))}
                    className="inline-flex items-center gap-0.5 text-xs font-bold text-amber-700"
                  >
                    See all
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-none">
                  {packages.residential.slice(0, 4).map((pkg) => {
                    const PkgIcon = pkg.icon;
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => navigate(selectPackagePath(pkg.id))}
                        className="w-48 shrink-0 rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-2xs transition-all hover:border-amber-300 active:scale-[0.98]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${pkg.iconBg}`}>
                            <PkgIcon className="h-4 w-4" />
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                        </div>
                        <p className="mt-2.5 truncate text-sm font-extrabold text-slate-900">{pkg.name}</p>
                        {pkg.tagline ? (
                          <p className="mt-0.5 truncate text-[11px] font-medium text-slate-500">{pkg.tagline}</p>
                        ) : null}
                        <p className="mt-2 border-t border-slate-100 pt-2 text-xs font-black text-slate-900">
                          {pkg.price} <span className="text-[10.5px] font-semibold text-slate-500">{pkg.unit}</span>
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Track material requests (only activity screen not in the bottom nav) */}
            <button
              type="button"
              onClick={() => navigate("/construction/material-requests")}
              className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-left shadow-2xs transition-colors hover:border-slate-300 active:scale-[0.99]"
            >
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                  <Layers className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-extrabold text-slate-900">My Material Requests</p>
                  <p className="text-[11px] font-medium text-slate-500">Track material quotes &amp; deliveries</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-400" />
            </button>
          </section>
        )}

        <main className={`max-w-7xl mx-auto px-4 py-3.5 space-y-3.5 ${!selectedServiceType ? "hidden" : ""}`}>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate(CONSTRUCTION_HOME_PATH)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-700 shadow-xs hover:border-amber-400 hover:text-amber-700"
            >
              <ArrowRight className="h-3.5 w-3.5 rotate-180" />
              All Services
            </button>
            <span className="text-xs font-bold text-slate-400">/</span>
            <span className="text-sm font-black text-slate-900">{selectedServiceOption?.title}</span>
          </div>

          {selectedServiceType === "budget-friendly" && (
            <BudgetFriendlyServices
              services={budgetServices}
              loading={budgetLoading}
              searching={Boolean(query.trim())}
              onBook={(service) => navigate(selectServicePath(service._id))}
            />
          )}

          {selectedServiceType === "material-services" && (
            <MaterialsSection query={query} />
          )}

          {selectedServiceType === "end-to-end" && (
            <>
              {/* ── Live Active Projects Strip ────────────────────────────── */}
              {live.projects.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
                        Active Live Projects ({live.projects.length})
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate("/construction/projects")}
                      className="text-xs font-bold text-amber-600 hover:underline flex items-center gap-0.5"
                    >
                      See All <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex gap-3 overflow-x-auto pb-1 scrollbar-none">
                    {live.projects.map((p) => {
                      const agreed = Number(p.agreedValue) || 0;
                      const released = Number(p.releasedAmount) || 0;
                      const pct = agreed > 0 ? Math.round((released / agreed) * 100) : 0;
                      return (
                        <div
                          key={p._id}
                          onClick={() => navigate(`/construction/projects/${p._id}`)}
                          className="w-72 shrink-0 cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 hover:border-amber-400 shadow-xs hover:shadow-md transition-all"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="bg-amber-100 text-amber-900 font-extrabold px-2 py-0.5 rounded-md border border-amber-200">
                              {p.projectNumber || "Project"}
                            </span>
                            <span className="font-bold text-emerald-600">{pct}% Paid</span>
                          </div>
                          <h4 className="font-extrabold text-sm text-slate-900 truncate mt-2">
                            {p.title || p.projectNumber}
                          </h4>
                          <p className="text-xs text-slate-500 truncate mt-0.5">
                            {p.contractorId?.businessName || "Verified Contractor"}
                          </p>
                          <div className="w-full bg-slate-100 h-1.5 rounded-full mt-3 overflow-hidden">
                            <div className="bg-gradient-to-r from-amber-500 to-emerald-500 h-full rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* ── Neutral Escrow Protection Strip ─────────────────────── */}
              <div className="flex items-center gap-2 rounded-xl border border-slate-200/90 bg-white px-3 py-2">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                <p className="text-[11.5px] font-medium leading-snug text-slate-600">
                  <span className="font-bold text-slate-900">100% Price &amp; Escrow Protection</span> · Staged milestone payouts
                </p>
              </div>

              {/* ─────────────────────────────────────────────────────────── */}
              {/* ── TWO CATEGORY SECTIONS: RESIDENTIAL & COMMERCIAL ──────── */}
              {/* ─────────────────────────────────────────────────────────── */}
              <section className="space-y-3">
                <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-200/70 p-1">
                  {[
                    {
                      id: "residential",
                      label: "Residential",
                      count: filteredPackages.residential.length,
                      icon: HomeIcon,
                      activeIcon: "text-amber-600",
                    },
                    {
                      id: "commercial",
                      label: "Commercial",
                      count: filteredPackages.commercial.length,
                      icon: Building2,
                      activeIcon: "text-blue-600",
                    },
                  ].map((tab) => {
                    const TabIcon = tab.icon;
                    const active = selectedCategory === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSelectedCategory(tab.id)}
                        className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition-all ${
                          active
                            ? "bg-white text-slate-900 shadow-xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        <TabIcon className={`h-3.5 w-3.5 ${active ? tab.activeIcon : "text-slate-500"}`} />
                        <span>{tab.label}</span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                            active ? "bg-slate-100 text-slate-700" : "bg-slate-300/60 text-slate-600"
                          }`}
                        >
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* ── Category Display Area ──────────────────────────────── */}
                <AnimatePresence mode="wait">
                  {selectedCategory === "residential" ? (
                    /* ── RESIDENTIAL CARDS (Silver, Gold, Diamond, Platinum) ── */
                    <motion.div
                      key="residential-section"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.16 }}
                      className="space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-base font-black text-slate-900 flex items-center gap-1.5 leading-snug">
                            <HomeIcon className="w-4 h-4 shrink-0 text-amber-600" />
                            <span>Residential Packages</span>
                          </h3>
                          <p className="text-[11.5px] text-slate-500 font-medium">
                            Houses, villas &amp; turnkey builds
                          </p>
                        </div>

                        {packages.residential.length > 0 && (
                          <button
                            type="button"
                            onClick={() => navigate(selectPackagePath())}
                            className="shrink-0 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[11px] font-bold flex items-center gap-1.5 active:scale-95 transition-all"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-600" />
                            <span>Custom Build</span>
                          </button>
                        )}
                      </div>

                      {/* Tier Cards List in App View */}
                      <div className="grid grid-cols-1 gap-3">
                        {filteredPackages.residential.length === 0 && (
                          <PackagesEmpty loading={packagesLoading} label="residential" searching={Boolean(query.trim())} />
                        )}
                        {filteredPackages.residential.map((pkg) => {
                          const IconComponent = pkg.icon;
                          return (
                            <div
                              key={pkg.id}
                              className={`rounded-2xl border ${pkg.cardBg} p-3.5 flex flex-col justify-between shadow-2xs transition-colors duration-200`}
                            >
                              <div className="space-y-2.5">
                                {/* Inline Icon + Name + Badge */}
                                <div className="flex items-start justify-between gap-2.5">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div className={`w-9 h-9 shrink-0 rounded-xl ${pkg.iconBg} flex items-center justify-center`}>
                                      <IconComponent className="w-4.5 h-4.5 stroke-[2]" />
                                    </div>
                                    <div className="min-w-0">
                                      <h4 className="text-[15px] font-extrabold text-slate-900 leading-tight truncate">{pkg.name}</h4>
                                      <p className="text-[11.5px] text-slate-500 font-medium truncate">{pkg.tagline}</p>
                                    </div>
                                  </div>
                                  <span
                                    className={`shrink-0 text-[10px] px-2 py-0.5 rounded-full border ${
                                      pkg.popular
                                        ? "bg-amber-50 text-amber-800 border-amber-200 font-bold"
                                        : pkg.badgeColor
                                    }`}
                                  >
                                    {pkg.badge}
                                  </span>
                                </div>

                                {/* Clean Price Line */}
                                <div className="border-y border-slate-100 py-2">
                                  <span className="text-lg font-black text-slate-900">{pkg.price}</span>
                                  <span className="text-xs font-medium text-slate-500 ml-1">{pkg.unit}</span>
                                </div>

                                {/* Included Features */}
                                <div className="space-y-1">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                    What's included
                                  </span>
                                  <ul className="space-y-1">
                                    {pkg.features.map((feat, idx) => (
                                      <li key={idx} className="flex items-start gap-1.5 text-[11.5px] leading-snug text-slate-700 font-medium">
                                        <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${pkg.checkColor}`} />
                                        <span>{feat}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              </div>

                              {/* Action Button */}
                              <div className="pt-3">
                                <button
                                  type="button"
                                  onClick={() => navigate(selectPackagePath(pkg.id))}
                                  className={`w-full py-2 rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] ${pkg.btnStyle}`}
                                >
                                  Select Package
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </motion.div>
                  ) : (
                    /* ── COMMERCIAL SECTION ────────────────────────────────── */
                    <motion.div
                      key="commercial-section"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.16 }}
                      className="space-y-3"
                    >
                      <div>
                        <h3 className="text-base font-black text-slate-900 flex items-center gap-1.5">
                          <Building2 className="w-4 h-4 text-blue-600" />
                          Commercial &amp; Industrial
                        </h3>
                        <p className="text-[11.5px] text-slate-500 font-medium">
                          Offices, showrooms, warehouses &amp; turnkey fitouts
                        </p>
                      </div>

                      {/* Commercial Cards List in App View */}
                      <div className="grid grid-cols-1 gap-3">
                        {filteredPackages.commercial.length === 0 && (
                          <PackagesEmpty loading={packagesLoading} label="commercial" searching={Boolean(query.trim())} />
                        )}
                        {filteredPackages.commercial.map((comm) => {
                          const IconComp = comm.icon;
                          return (
                            <div
                              key={comm.id}
                              className={`rounded-2xl border ${comm.cardBg} p-3.5 flex flex-col justify-between shadow-2xs transition-colors duration-200`}
                            >
                              <div className="space-y-2.5">
                                <div className="flex items-start justify-between gap-2.5">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-9 h-9 shrink-0 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                                      <IconComp className="w-4.5 h-4.5 stroke-[2]" />
                                    </div>
                                    <div className="min-w-0">
                                      <h4 className="text-[15px] font-extrabold text-slate-900 leading-tight line-clamp-2">{comm.name}</h4>
                                      <p className="text-[11.5px] text-slate-500 font-medium line-clamp-2 mt-0.5">{comm.tagline}</p>
                                    </div>
                                  </div>
                                  <span className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${comm.badgeColor}`}>
                                    {comm.badge}
                                  </span>
                                </div>

                                <div className="border-y border-slate-100 py-2">
                                  <span className="text-lg font-black text-slate-900">{comm.price}</span>
                                  <span className="text-xs font-medium text-slate-500 ml-1">{comm.unit}</span>
                                </div>

                                <p className="text-xs text-slate-600 font-medium leading-snug">
                                  {comm.description}
                                </p>
                              </div>

                              <div className="pt-3">
                                <button
                                  type="button"
                                  onClick={() => navigate(selectPackagePath(comm.id))}
                                  className={`w-full py-2 rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] ${comm.btnStyle}`}
                                >
                                  Request Commercial Estimate
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

              </section>
            </>
          )}

        </main>
      </div>

    </ConstructionPageShell>
  );
}
