// Helpers ported from Frontend/src/modules/Food/utils (foodVariants.js, restaurantAvailability.js,
// common.js) and the inline helpers of RestaurantDetails.jsx.
import { resolveMediaUrl } from "../../components/ui";
import { WEB_ORIGIN } from "../../config";
import { getFoodDisplayPrice, getFoodVariants } from "../../lib/foodVariants";

export const RUPEE = "₹";

// Public web origin used in share links (window.location.origin on web).
export { WEB_ORIGIN };

export {
  buildCartLineId,
  getDefaultFoodVariant,
  getFoodDisplayPrice,
  getFoodVariantLabel,
  getFoodVariants,
  hasFoodVariants,
  normalizeFoodVariants,
} from "../../lib/foodVariants";

// ---- common.js ----
export const normalizeImageUrl = (value) => {
  if (typeof value !== "string") return "";
  return resolveMediaUrl(value) || "";
};

export const extractImages = (source) => {
  if (!source) return [];
  const normalize = (val) => {
    if (!val) return "";
    if (typeof val === "string") return normalizeImageUrl(val);
    if (Array.isArray(val)) return val.length === 0 ? "" : normalize(val[0]);
    if (typeof val === "object") {
      const src = val.url || val.secure_url || val.imageUrl || val.image || val.src || "";
      return typeof src === "string" ? normalizeImageUrl(src) : "";
    }
    return "";
  };
  const candidates = Array.isArray(source) ? source.map(normalize) : [normalize(source)];
  return candidates.filter(Boolean);
};

// Straight-line distance, shown until the road distance arrives.
export const calculateDistanceKm = (lat1, lng1, lat2, lng2) => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

export const formatDistanceKm = (km) =>
  km >= 1 ? `${km.toFixed(1)} km` : `${Math.round(km * 1000)} m`;

export { getNextOpeningInfo, getRestaurantAvailabilityStatus } from "../../components/restaurant-cards/restaurantAvailability";

// ---- RestaurantDetails.jsx helpers ----
export const isRecommendedItem = (item) => item?.isRecommended === true;

export const isRecommendedSection = (section) => {
  const name = section?.name || section?.title || "";
  if (typeof name !== "string") return false;
  const n = name.trim().toLowerCase();
  return n === "recommended for you" || n === "result for your search";
};

export const getSectionDisplayName = (section) => {
  if (isRecommendedSection(section)) return "Recommended for you";
  if (section?.name && typeof section.name === "string" && section.name.trim()) return section.name.trim();
  if (section?.title && typeof section.title === "string" && section.title.trim()) return section.title.trim();
  return "Unnamed Section";
};

export const normalizeMenuCategoryId = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const toRenderableArray = (value) => {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return [];
  return Object.values(value).filter((entry) => entry && typeof entry === "object");
};

export const getSectionCategoryImage = (section) => {
  const direct = typeof section?.image === "string" ? section.image.trim() : "";
  if (direct) return direct;
  const first = toRenderableArray(section?.items).find((i) => typeof i?.image === "string" && i.image.trim())?.image;
  if (first) return first;
  return (
    toRenderableArray(section?.subsections)
      .flatMap((sub) => toRenderableArray(sub?.items))
      .find((i) => typeof i?.image === "string" && i.image.trim())?.image || ""
  );
};

// The price the "under 250" filter and the price sort work with.
export const getFinalPrice = (item) => {
  const off = Number(item?.discountAmount) || 0;
  const original = Number(item?.originalPrice) || 0;
  if (original > 0 && off > 0) {
    if (item.discountType === "Percent") return Math.max(0, original - (original * off) / 100);
    if (item.discountType === "Fixed") return Math.max(0, original - off);
    return original;
  }
  return Math.max(0, Number(item?.price) || 0);
};

// Struck-through price of a dish; with variants, the lowest one given.
export const getItemPricing = (item) => {
  const variants = getFoodVariants(item);
  const price = getFoodDisplayPrice(item);
  const variantOthers = variants.map((v) => Number(v.otherPrice) || 0).filter((v) => v > 0);
  const otherPrice = variantOthers.length > 0 ? Math.min(...variantOthers) : Number(item?.otherPrice) || 0;
  return { price, otherPrice, saving: otherPrice > price ? otherPrice - price : 0 };
};

export function formatRestaurantAddress(loc) {
  if (!loc) return "Location";
  if (typeof loc === "string") return loc;
  const isCoords = (s) => /^-?\d+\.\d+,\s*-?\d+\.\d+$/.test(s.trim());
  const stripPlusCode = (s) => s.replace(/^[A-Z0-9]+\+[A-Z0-9]+,\s*/i, "");
  const fa = typeof loc.formattedAddress === "string" ? loc.formattedAddress.trim() : "";
  if (fa && fa !== "Select location" && !isCoords(fa)) {
    if (/\b\d{6}\b/.test(fa) || fa.split(",").length >= 3) return stripPlusCode(fa);
  }
  const parts = [];
  const push = (v) => {
    if (v && String(v).trim() !== "") parts.push(String(v).trim());
  };
  push(loc.addressLine1);
  push(loc.addressLine2);
  push(loc.area);
  push(loc.city);
  push(loc.state);
  push(loc.pincode || loc.zipCode || loc.postalCode);
  if (parts.length >= 2) return parts.join(", ");
  if (fa && fa !== "Select location" && !isCoords(fa)) return stripPlusCode(fa);
  if (typeof loc.address === "string" && loc.address.trim()) return loc.address.trim();
  return loc.area || loc.city || "Location";
}
