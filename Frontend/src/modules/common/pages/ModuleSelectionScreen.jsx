import React, { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { MapPin, ChevronDown, ChevronRight, Bell, ShoppingCart, Search } from "lucide-react";
import { useAuth } from "@core/context/AuthContext";
import { loadStoredLocation, onLocationChange } from "@core/location/locationService";
import { buildAddressSelectorNavigation } from "@food/utils/addressSelectorNavigation";
import AppMobileFrame from "../components/AppMobileFrame";
import {
  FONT,
  GOLD,
  GOLD_DEEP,
  HubBottomNav,
  INK,
  INK_SOFT,
  LINE,
  PAPER,
  SERIF,
  ServiceCard,
  ServiceCardSkeleton,
  useHubServices,
  useOpenService,
} from "../components/HubServices";

/**
 * The service picker / super-app home: warm cream background, dark ink, gold accent,
 * Manrope for headings and Inter for everything else (the app-wide type scale).
 * Photo cards per service (images set by the admin in Module Management), in the
 * order of ALL_MODULE_DEFINITIONS.
 */

// The app-wide address (shared by every module), shown as a short label.
const toLocationLabel = (stored) => {
  if (!stored) return "";
  const label =
    [stored.city, stored.state].filter(Boolean).join(", ") ||
    stored.area ||
    stored.formattedAddress ||
    "";
  return label !== "Current Location" ? label : "";
};

export default function ModuleSelectionScreen() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { services: activeModules, loading: modulesLoading } = useHubServices();
  const openService = useOpenService();
  const [searchQuery, setSearchQuery] = useState("");
  const [locationLabel, setLocationLabel] = useState(() => toLocationLabel(loadStoredLocation()));

  useEffect(() => onLocationChange((loc) => setLocationLabel(toLocationLabel(loc))), []);

  // Opens the shared address picker; whatever is chosen there becomes every module's address.
  const openAddressPicker = () => {
    const { pathname, search, state } = buildAddressSelectorNavigation({ from: "/modules", module: "hub" });
    navigate(`${pathname}${search}`, { state });
  };

  const filteredModules = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return activeModules;
    return activeModules.filter((m) => [m.title, m.tagline].some((text) => (text || "").toLowerCase().includes(query)));
  }, [activeModules, searchQuery]);

  const searching = searchQuery.trim().length > 0;

  return (
    <AppMobileFrame bgClassName="bg-[var(--app-bg,#FBF8F3)]">
      <div className="w-full pb-28" style={{ fontFamily: FONT, color: INK }}>
        {/* Header */}
        <header
          className="sticky top-0 z-40 px-4 pb-3 pt-5 backdrop-blur"
          style={{ backgroundColor: `color-mix(in srgb, ${PAPER} 95%, transparent)` }}
        >
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => navigate("/modules")} className="min-w-0 text-left">
              <span className="block text-[28px] font-extrabold leading-none tracking-[-0.03em] min-[400px]:text-[32px]">
                SMS<span style={{ color: GOLD }}>PRO</span>
              </span>
              <span className="mt-1 block whitespace-nowrap text-[11px] font-medium min-[400px]:text-[12px]" style={{ color: INK_SOFT }}>
                Your Needs. Our Services.
              </span>
            </button>

            <div className="flex shrink-0 items-center gap-0.5 min-[400px]:gap-1.5">
              <button
                type="button"
                onClick={openAddressPicker}
                className="flex max-w-[120px] items-center gap-1.5 rounded-full bg-[#F4F1EC] px-3 py-2 text-[12px] font-medium shadow-[0_2px_6px_rgba(0,0,0,0.06)] min-[400px]:max-w-[170px]"
              >
                <MapPin size={16} style={{ color: GOLD, fill: GOLD }} strokeWidth={1.5} className="shrink-0" />
                <span className="truncate">{locationLabel || "Set location"}</span>
                <ChevronDown size={15} className="shrink-0" />
              </button>
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => navigate(isAuthenticated ? "/food/user/notifications" : "/user/auth/login")}
                className="rounded-full p-2 transition hover:bg-black/5"
              >
                <Bell size={23} strokeWidth={1.8} />
              </button>
              <button
                type="button"
                aria-label="Cart"
                onClick={() => navigate("/cart")}
                className="rounded-full p-2 transition hover:bg-black/5"
              >
                <ShoppingCart size={23} strokeWidth={1.8} />
              </button>
            </div>
          </div>

          {activeModules.length > 3 ? (
            <label
              className="mt-4 flex h-[52px] items-center gap-3 rounded-full bg-white px-5 shadow-[0_3px_12px_rgba(0,0,0,0.06)]"
              style={{ border: `1px solid ${LINE}` }}
            >
              <Search size={20} className="shrink-0" />
              <span className="sr-only">Search services</span>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search for food, groceries, construction…"
                className="w-full bg-transparent text-[14px] outline-none placeholder:text-[#9A9088]"
              />
            </label>
          ) : null}
        </header>

        <main className="px-4">
          {/* Our Services */}
          <section className="mt-5">
            <div className="mb-4 flex items-center justify-between">
              <h2
                className="text-[24px] font-extrabold leading-none tracking-[-0.02em] min-[400px]:text-[26px]"
                style={{ fontFamily: SERIF, color: INK }}
              >
                {searching ? "Results" : "Our Services"}
              </h2>
              {searching ? null : (
                <button
                  type="button"
                  onClick={() => navigate("/all-services")}
                  className="flex items-center gap-0.5 text-[14px] font-semibold"
                  style={{ color: GOLD_DEEP }}
                >
                  View All
                  <ChevronRight size={17} strokeWidth={2.4} />
                </button>
              )}
            </div>

            {modulesLoading && activeModules.length === 0 ? (
              <div className="grid grid-cols-2 gap-3.5">
                {[0, 1, 2, 3].map((i) => (
                  <ServiceCardSkeleton key={i} />
                ))}
              </div>
            ) : filteredModules.length === 0 ? (
              <div className="rounded-2xl bg-white p-8 text-center" style={{ border: `1px solid ${LINE}` }}>
                <p className="text-[15px] font-semibold">No service matches “{searchQuery}”</p>
                <p className="mt-1 text-[13px]" style={{ color: INK_SOFT }}>
                  Try another word, or clear the search to see everything.
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="mt-4 rounded-full px-4 py-2 text-[13px] font-medium text-white"
                  style={{ backgroundColor: INK }}
                >
                  Show all services
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3.5">
                {filteredModules.map((item, idx) => (
                  <ServiceCard key={item.id} item={item} index={idx} onClick={() => openService(item)} />
                ))}
              </div>
            )}
          </section>

          <p className="mt-8 text-center text-[11px]" style={{ color: INK_SOFT }}>
            &copy; 2026 SMSPRO. All rights reserved.
          </p>
        </main>
      </div>

      <HubBottomNav
        active="services"
        isAuthenticated={isAuthenticated}
        onHome={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      />
    </AppMobileFrame>
  );
}
