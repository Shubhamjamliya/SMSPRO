import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@core/context/AuthContext";
import AppMobileFrame from "../components/AppMobileFrame";
import {
  FONT,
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

/** Every enabled service in one grid: "View All" on the hub and the hub's Services tab. */
export default function AllServicesScreen() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { services, loading } = useHubServices();
  const openService = useOpenService();

  const goBack = () => (window.history.length > 1 ? navigate(-1) : navigate("/modules"));

  return (
    <AppMobileFrame bgClassName="bg-[var(--app-bg,#FBF8F3)]">
      <div className="w-full pb-28" style={{ fontFamily: FONT, color: INK }}>
        <header
          className="sticky top-0 z-40 flex items-center gap-3 px-4 pb-3 pt-5 backdrop-blur"
          style={{ backgroundColor: `color-mix(in srgb, ${PAPER} 95%, transparent)` }}
        >
          <button
            type="button"
            aria-label="Back"
            onClick={goBack}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white"
            style={{ border: `1px solid ${LINE}` }}
          >
            <ArrowLeft size={21} />
          </button>
          <h1 className="text-[22px] font-extrabold tracking-[-0.02em]" style={{ fontFamily: SERIF }}>
            All Services
          </h1>
        </header>

        <main className="px-4">
          <p className="mb-4 mt-1 text-[13px]" style={{ color: INK_SOFT }}>
            Everything SMSPRO does for you, in one place.
          </p>
          <div className="grid grid-cols-2 gap-3.5">
            {loading && services.length === 0
              ? [0, 1, 2, 3].map((i) => <ServiceCardSkeleton key={i} />)
              : services.map((item, idx) => (
                  <ServiceCard key={item.id} item={item} index={idx} onClick={() => openService(item)} />
                ))}
          </div>
        </main>
      </div>

      <HubBottomNav active="services" isAuthenticated={isAuthenticated} />
    </AppMobileFrame>
  );
}
