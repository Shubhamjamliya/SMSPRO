import {
  Award,
  Building2,
  Crown,
  HardHat,
  Home,
  Layers,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

/**
 * Presentation for admin-managed packages.
 *
 * The back end stores only a `theme` and an `icon` KEY per package. The real
 * class names live here, written out in full: Tailwind finds classes by scanning
 * source text, so building them from a variable ("bg-" + colour) would ship none
 * of them. Keep every class as a literal string.
 */

export const PACKAGE_ICONS = {
  shield: { label: "Shield", Icon: ShieldCheck },
  crown: { label: "Crown", Icon: Crown },
  sparkles: { label: "Sparkles", Icon: Sparkles },
  award: { label: "Award", Icon: Award },
  building: { label: "Building", Icon: Building2 },
  hardhat: { label: "Hard hat", Icon: HardHat },
  layers: { label: "Layers", Icon: Layers },
  home: { label: "Home", Icon: Home },
};

export const PACKAGE_THEME_OPTIONS = [
  { value: "slate", label: "Slate", swatch: "bg-slate-500" },
  { value: "amber", label: "Amber (highlighted)", swatch: "bg-amber-500" },
  { value: "cyan", label: "Cyan", swatch: "bg-cyan-500" },
  { value: "purple", label: "Purple", swatch: "bg-purple-600" },
  { value: "blue", label: "Blue", swatch: "bg-blue-600" },
  { value: "emerald", label: "Emerald", swatch: "bg-emerald-500" },
];

/** Residential cards: calm white surfaces with soft accent chips. */
const RESIDENTIAL_THEMES = {
  slate: {
    badgeColor: "bg-slate-100 text-slate-700 border-slate-200 font-semibold",
    cardBg: "bg-white border-slate-200 hover:border-slate-300",
    priceBg: "bg-slate-50/80 border-slate-200/80 text-slate-900",
    iconBg: "bg-slate-100 text-slate-700",
    btnStyle: "bg-slate-900 text-white hover:bg-slate-800 font-bold",
    checkColor: "text-slate-500",
  },
  amber: {
    badgeColor: "bg-amber-50 text-amber-800 border-amber-200 font-bold",
    cardBg: "bg-white border-amber-300/90 hover:border-amber-400",
    priceBg: "bg-slate-50/80 border-slate-200/80 text-slate-900",
    iconBg: "bg-amber-50 text-amber-700",
    btnStyle: "bg-slate-900 text-white hover:bg-slate-800 font-bold",
    checkColor: "text-amber-600",
  },
  cyan: {
    badgeColor: "bg-cyan-50 text-cyan-800 border-cyan-200 font-semibold",
    cardBg: "bg-white border-slate-200 hover:border-cyan-300",
    priceBg: "bg-slate-50/80 border-slate-200/80 text-slate-900",
    iconBg: "bg-cyan-50 text-cyan-700",
    btnStyle: "bg-slate-900 text-white hover:bg-slate-800 font-bold",
    checkColor: "text-cyan-600",
  },
  purple: {
    badgeColor: "bg-purple-50 text-purple-800 border-purple-200 font-semibold",
    cardBg: "bg-white border-slate-200 hover:border-purple-300",
    priceBg: "bg-slate-50/80 border-slate-200/80 text-slate-900",
    iconBg: "bg-purple-50 text-purple-700",
    btnStyle: "bg-slate-900 text-white hover:bg-slate-800 font-bold",
    checkColor: "text-purple-600",
  },
  blue: {
    badgeColor: "bg-blue-50 text-blue-800 border-blue-200 font-semibold",
    cardBg: "bg-white border-slate-200 hover:border-blue-300",
    priceBg: "bg-slate-50/80 border-slate-200/80 text-slate-900",
    iconBg: "bg-blue-50 text-blue-700",
    btnStyle: "bg-slate-900 text-white hover:bg-slate-800 font-bold",
    checkColor: "text-blue-600",
  },
  emerald: {
    badgeColor: "bg-emerald-50 text-emerald-800 border-emerald-200 font-semibold",
    cardBg: "bg-white border-slate-200 hover:border-emerald-300",
    priceBg: "bg-slate-50/80 border-slate-200/80 text-slate-900",
    iconBg: "bg-emerald-50 text-emerald-700",
    btnStyle: "bg-slate-900 text-white hover:bg-slate-800 font-bold",
    checkColor: "text-emerald-600",
  },
};

/** Commercial cards: matching clean white surfaces with soft badges. */
const COMMERCIAL_THEMES = {
  slate: {
    badgeColor: "bg-slate-100 text-slate-700 border-slate-200",
    cardBg: "bg-white border-slate-200 hover:border-slate-300",
    btnStyle: "bg-slate-900 text-white hover:bg-slate-800 font-bold",
  },
  amber: {
    badgeColor: "bg-amber-50 text-amber-800 border-amber-200",
    cardBg: "bg-white border-slate-200 hover:border-amber-300",
    btnStyle: "bg-slate-900 text-white hover:bg-slate-800 font-bold",
  },
  cyan: {
    badgeColor: "bg-cyan-50 text-cyan-800 border-cyan-200",
    cardBg: "bg-white border-slate-200 hover:border-cyan-300",
    btnStyle: "bg-slate-900 text-white hover:bg-slate-800 font-bold",
  },
  purple: {
    badgeColor: "bg-purple-50 text-purple-800 border-purple-200",
    cardBg: "bg-white border-slate-200 hover:border-purple-300",
    btnStyle: "bg-slate-900 text-white hover:bg-slate-800 font-bold",
  },
  blue: {
    badgeColor: "bg-blue-50 text-blue-800 border-blue-200",
    cardBg: "bg-white border-slate-200 hover:border-blue-300",
    btnStyle: "bg-slate-900 text-white hover:bg-slate-800 font-bold",
  },
  emerald: {
    badgeColor: "bg-emerald-50 text-emerald-800 border-emerald-200",
    cardBg: "bg-white border-slate-200 hover:border-emerald-300",
    btnStyle: "bg-slate-900 text-white hover:bg-slate-800 font-bold",
  },
};

const formatRupees = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

/**
 * Turns a package from the API into the object the customer screens render.
 *
 * `price` becomes a display string ("₹1,650") on purpose: the requirement builder
 * parses the rate back out of it, and prices are whole rupees by validation, so
 * the round trip is exact.
 */
export function toDisplayPackage(pkg) {
  const themes = pkg.segment === "commercial" ? COMMERCIAL_THEMES : RESIDENTIAL_THEMES;
  const theme = themes[pkg.theme] || themes.slate;
  const icon = PACKAGE_ICONS[pkg.icon] || PACKAGE_ICONS.building;
  return {
    ...theme,
    id: pkg._id,
    segment: pkg.segment,
    name: pkg.name,
    tagline: pkg.tagline || "",
    price: formatRupees(pkg.price),
    unit: pkg.unit || "per sq.ft",
    visitingFee: Number(pkg.visitingFee) || 0,
    badge: pkg.badge || "",
    popular: Boolean(pkg.isPopular),
    features: pkg.features || [],
    description: pkg.description || "",
    icon: icon.Icon,
  };
}

export { formatRupees };
