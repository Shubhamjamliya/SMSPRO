// Shared helpers of the grocery screens (web utils/shopOpenState, timeFormat, zoneCatalogParams and
// the product mapping each page repeats).
import { router } from "expo-router";
import { priceOf, variantKeyOf } from "../../api/quick";

export const ORANGE = "#FE5502";
export const BRAND = "#FF6A00";
export const HEADER_COLORS = ["#FE5502", "#FF7A2F", "#FFA765"];
export const ALL_ICON = "https://cdn-icons-png.flaticon.com/128/2321/2321831.png";
export const CATEGORY_ICON = "https://cdn-icons-png.flaticon.com/128/2321/2321801.png";
const FALLBACK_IMAGE = "https://images.unsplash.com/photo-1550989460-0adf9ea622e2?auto=format&fit=crop&w=400&q=70";

export const idOf = (value) => String(value?._id || value?.id || value || "");
export const productIdOf = (p) => String(p?.productId || p?.id || p?._id || "").split("::")[0];
export const cartPath = "/quick/cart";
export const productPath = (p) => `/quick/product/${productIdOf(p)}`;
export const categoryPath = (id) => `/quick/categories/${id}`;

/** Web navigate(-1), with the grocery home as the place to land when there is no history. */
export const goBack = () => (router.canGoBack() ? router.back() : router.replace("/quick"));

const toMinutes = (text) => {
  const m = String(text).trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if (!m) return null;
  let hours = Number(m[1]);
  if (m[3]) hours = (hours % 12) + (/pm/i.test(m[3]) ? 12 : 0);
  return hours * 60 + Number(m[2]);
};
const hoursRange = (text) => {
  const clock = "(\\d{1,2}:\\d{2}(?::\\d{2})?\\s*(?:AM|PM)?)";
  return String(text || "").match(new RegExp(`${clock}\\s*(?:-|–|—|to)\\s*${clock}`, "i"));
};
const isOpenNow = (hours) => {
  const range = hoursRange(hours);
  const from = range && toMinutes(range[1]);
  const to = range && toMinutes(range[2]);
  if (from == null || to == null) return true; // no usable hours: always open
  const now = Math.floor(Date.now() / 60000 + 330) % 1440; // minutes into the day in India
  return to <= from ? now >= from || now < to : now >= from && now < to;
};

/** "09:00 - 21:00" -> "9:00 AM - 9:00 PM" */
export function formatHours(text) {
  const range = /am|pm/i.test(text || "") ? null : hoursRange(text);
  if (!range) return text;
  const show = (t) => {
    const minutes = toMinutes(t);
    const hour = Math.floor(minutes / 60);
    return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${hour >= 12 ? "PM" : "AM"}`;
  };
  return `${show(range[1])} - ${show(range[2])}`;
}

export function shopState(source) {
  const seller = source?.seller && typeof source.seller === "object" ? source.seller : null;
  const hours = String(source?.openingHours || source?.shopOpeningHours || seller?.openingHours || "").trim();
  const flag = [source?.isOpen, source?.isShopOpen, seller?.isOpen].find((v) => typeof v === "boolean");
  const isOpen = flag ?? isOpenNow(hours);
  return {
    isOpen,
    hours,
    message: isOpen
      ? ""
      : hours
        ? `Shop is currently closed. Open hours: ${hours}`
        : "Shop is currently closed. Please try again during opening hours.",
  };
}

export function mapProduct(p) {
  const { price, mrp } = priceOf(p);
  return {
    ...p,
    id: productIdOf(p),
    image: p.selectedVariant?.images?.[0] || p.mainImage || p.image || FALLBACK_IMAGE,
    price,
    originalPrice: mrp || price,
    listPrice: Number(p.price) || 0,
    weight: p.weight || "1 unit",
    deliveryTime: "8-15 mins",
  };
}

export const productsOf = (res) => {
  const result = res?.result;
  const list = [res?.results, result?.items, result].find(Array.isArray) || [];
  return list.map(mapProduct);
};

// The web's search and category pages compare with the selling price, so their cards show no MRP.
export const withoutMrp = (p) => ({ ...p, originalPrice: p.listPrice || p.price });

export const badgeOf = (p) =>
  p.discount || (p.originalPrice > p.price ? `${Math.round(((p.originalPrice - p.price) / p.originalPrice) * 100)}% OFF` : null);

/** Every category of the tree by id, each with its place in the catalogue. */
export function flattenTree(tree) {
  const map = {};
  let order = 0;
  const walk = (list) =>
    (list || []).forEach((c) => {
      map[c._id] = { ...c, order: order++ };
      walk(c.children);
    });
  walk(tree);
  return map;
}

export const sellerIdOf = (p) => idOf(p?.sellerId) || idOf(p?.seller) || "";
export { priceOf, variantKeyOf };
