import React, { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CarTaxiFront,
  ConciergeBell,
  Fan,
  HardHat,
  Home,
  LayoutGrid,
  QrCode,
  ShoppingCart,
  Truck,
  User,
  Wrench,
} from "lucide-react";
import { useEnabledModules } from "../hooks/useEnabledModules";
import { rememberUserModulePath } from "../utils/enabledModules";
import constructionCardImage from "../../../assets/cardimage/Contractors.png";
import securityCardImage from "../../../assets/cardimage/qrsecurity.svg";
import foodCardImage from "../../../assets/cardimage/food.png";
import groceriesCardImage from "../../../assets/cardimage/groceries.png";
import taxiCardImage from "../../../assets/cardimage/Taxi.png";
import porterCardImage from "../../../assets/cardimage/transport.png";

/**
 * Shared pieces of the super-app hub (/modules and /all-services): the service list,
 * the photo card, and the bottom navigation. Mirrored by mobile-user/src/components/hub.
 */

export const INK = "var(--app-text, #1C1A17)";
export const INK_SOFT = "var(--app-muted, #6B635A)";
export const PAPER = "var(--app-bg, #FBF8F3)";
export const LINE = "#ECE5DA";
export const GOLD = "var(--app-primary, #C9A04A)";
export const GOLD_DEEP = "var(--app-accent, #A97E2C)";
export const FONT = "'Inter', sans-serif";
export const SERIF = "'Manrope', 'Inter', sans-serif";

const unsplash = (id, w = 600) => `https://images.unsplash.com/photo-${id}?w=${w}&q=70&auto=format&fit=crop`;

// Order here is the order on screen. `image` is the bundled fallback; the admin can
// replace it per module from Module Management (settings.moduleImages).
export const ALL_MODULE_DEFINITIONS = [
  { id: "security", moduleKey: "security", title: "QR Security", tagline: "Scan. Secure. Pay.", icon: QrCode, path: "/security", image: securityCardImage },
  { id: "construction", moduleKey: "construction", title: "Construction", tagline: "Build Better Tomorrow", icon: HardHat, path: "/construction", image: constructionCardImage },
  { id: "serviceProvider", moduleKey: "serviceProvider", title: "Home Services", tagline: "Fix. Maintain. Care.", icon: Wrench, path: "/services", image: unsplash("1621905251189-08b45d6a269e") },
  { id: "amc", moduleKey: "amc", title: "AMC", tagline: "Annual Care. Always Cool.", icon: Fan, path: "/amc", image: unsplash("1504328345606-18bbc8c9d7d1") },
  { id: "food", moduleKey: "food", title: "Food Delivery", tagline: "Fresh Food. Fast.", icon: ConciergeBell, path: "/food/user", image: foodCardImage },
  { id: "quickCommerce", moduleKey: "quickCommerce", title: "Groceries", tagline: "Daily Essentials.", icon: ShoppingCart, path: "/quick", image: groceriesCardImage },
  { id: "taxi", moduleKey: "taxi", title: "Taxi", tagline: "Ride Anytime.", icon: CarTaxiFront, path: "/taxi", image: taxiCardImage },
  { id: "porter", moduleKey: "porter", title: "Porter", tagline: "Send Anything.", icon: Truck, path: "/porter", image: porterCardImage },
];

/** Enabled services in screen order, each with the admin's photo when one is set. */
export function useHubServices() {
  const { modules, images, loading } = useEnabledModules();
  const services = useMemo(
    () =>
      ALL_MODULE_DEFINITIONS.filter((m) => modules[m.moduleKey] !== false).map((m) =>
        images[m.moduleKey] ? { ...m, image: images[m.moduleKey] } : m,
      ),
    [modules, images],
  );
  return { services, loading };
}

/** Opens a service the way every hub entry point does, so back/switcher return to it. */
export function useOpenService() {
  const navigate = useNavigate();
  return (moduleItem) => {
    rememberUserModulePath(moduleItem.path);
    try {
      localStorage.setItem("selected_module", moduleItem.moduleKey);
    } catch {
      /* ignore */
    }
    navigate(moduleItem.path);
  };
}

export const ServiceCardSkeleton = () => (
  <div className="aspect-[0.93] animate-pulse rounded-[20px]" style={{ backgroundColor: "#EEE7DC" }} />
);

export function ServiceCard({ item, index, onClick }) {
  const Icon = item.icon;
  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.03 * index, duration: 0.3 }}
      onClick={onClick}
      aria-label={item.title}
      className="group relative aspect-[0.93] overflow-hidden rounded-[20px] bg-[#3a332c] text-left shadow-[0_4px_14px_rgba(0,0,0,0.14)] transition duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97]"
      // Text, badge and arrow are sized in container units so they fit any card width.
      style={{ containerType: "inline-size" }}
    >
      <img
        src={item.image}
        alt=""
        loading="lazy"
        className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
      />
      <span className="absolute inset-0 bg-[linear-gradient(to_top,rgba(20,14,8,0.9)_0%,rgba(20,14,8,0.55)_35%,rgba(0,0,0,0)_65%)]" />
      <span className="absolute inset-x-0 bottom-0 block text-white" style={{ padding: "0 7cqw 7cqw" }}>
        {Icon ? (
          <span
            className="mb-[6cqw] flex items-center justify-center"
            style={{ width: "22cqw", height: "22cqw", minWidth: 28, minHeight: 28, borderRadius: "6.5cqw", backgroundColor: "#FBF1DC" }}
          >
            <Icon className="h-[55%] w-[55%]" style={{ color: "#3A2A14" }} strokeWidth={1.9} />
          </span>
        ) : null}
        <span className="flex items-end justify-between" style={{ gap: "3cqw" }}>
          <span className="min-w-0">
            <span
              className="block truncate font-bold leading-[1.15] tracking-[-0.01em]"
              style={{ fontSize: "clamp(10px, 9.5cqw, 18px)" }}
            >
              {item.title}
            </span>
            <span
              className="mt-[1.5cqw] block truncate leading-[1.2] text-white/90"
              style={{ fontSize: "clamp(8px, 6.6cqw, 13px)" }}
            >
              {item.tagline || ""}
            </span>
          </span>
          <span
            className="flex shrink-0 items-center justify-center rounded-full border border-white/90 bg-black/25 transition-colors group-hover:bg-white/15"
            style={{ width: "18cqw", height: "18cqw", minWidth: 22, minHeight: 22 }}
          >
            <ArrowRight className="h-[55%] w-[55%]" strokeWidth={2.2} />
          </span>
        </span>
      </span>
    </motion.button>
  );
}

/** Home / Services / Account, as in the mobile app's hub bar. */
export function HubBottomNav({ active, onHome, isAuthenticated }) {
  const navigate = useNavigate();
  const items = [
    { key: "home", label: "Home", icon: Home, fill: true, onClick: onHome || (() => navigate("/modules")) },
    { key: "services", label: "Services", icon: LayoutGrid, onClick: () => navigate("/all-services") },
    { key: "account", label: "Account", icon: User, fill: true, onClick: () => navigate(isAuthenticated ? "/profile" : "/user/auth/login") },
  ];
  return (
    <nav className="fixed bottom-0 left-1/2 z-50 w-full max-w-[650px] -translate-x-1/2 px-3 pb-3" style={{ fontFamily: FONT }}>
      <div
        className="flex items-end justify-around rounded-[22px] bg-white px-2 pb-2 pt-2 shadow-[0_-4px_24px_rgba(0,0,0,0.08)]"
        style={{ border: `1px solid ${LINE}` }}
      >
        {items.map(({ key, label, icon: Icon, fill, onClick }) => {
          const on = key === active;
          return (
            <button key={key} type="button" onClick={onClick} className="flex w-16 flex-col items-center gap-1 pt-1">
              <Icon
                size={22}
                style={{ color: on ? GOLD_DEEP : INK, fill: on && fill ? GOLD : "none" }}
                strokeWidth={on ? (fill ? 1.8 : 2.2) : 1.6}
              />
              <span className="text-[11px]" style={{ color: on ? GOLD_DEEP : INK_SOFT, fontWeight: on ? 600 : 400 }}>
                {label}
              </span>
              <span className="h-[3px] w-8 rounded-full" style={{ backgroundColor: on ? GOLD : "transparent" }} />
            </button>
          );
        })}
      </div>
    </nav>
  );
}
