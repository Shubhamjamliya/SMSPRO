// Food search helpers shared by Dining, the search overlay and the results page
// (port of Frontend/src/modules/Food/utils/foodSearchUtils.js and hooks/useFoodSearch.js).
import { useEffect, useState } from "react";
import { unifiedSearch } from "../api";

export const sanitizeSearchQuery = (query) => String(query || "").trim().replace(/\s+/g, " ");
export const normalizeSearchQuery = (query) => sanitizeSearchQuery(query).toLowerCase();

const toText = (value) => {
  if (value == null) return "";
  if (Array.isArray(value)) return value.map(toText).filter(Boolean).join(" ");
  if (typeof value === "object") return toText(value.name || value.title || value.label || value.slug || value.categoryName || "");
  return String(value).trim();
};

const SEARCHED_FIELDS = [
  "name", "restaurantName", "cuisine", "cuisines", "featuredDish", "diningType", "tags",
  "categories", "category", "categoryName", "offer", "description",
];

/** Every word of the query must appear in the text. An empty query matches everything. */
export function textMatchesQuery(haystack, query) {
  const q = normalizeSearchQuery(query);
  if (!q) return true;
  const text = normalizeSearchQuery(haystack);
  return Boolean(text) && q.split(" ").every((word) => text.includes(word));
}

export function filterRestaurantsBySearch(restaurants, query) {
  return (restaurants || []).filter((r) => textMatchesQuery(SEARCHED_FIELDS.map((f) => toText(r?.[f])).join(" "), query));
}

const imageOf = (value) =>
  typeof value === "string" ? value : value?.url || value?.secure_url || value?.imageUrl || value?.image || value?.src || "";

/** Search API rows -> {id, restaurantId, name, subtitle, image, type: "dish"|"restaurant", slug}. */
export function toSuggestions(rows) {
  return (Array.isArray(rows) ? rows : [])
    .map((r, i) => {
      const isDish = r?.matchType === "food";
      const restaurantId = String(r._id || r.id || r.restaurantId || "");
      const restaurantName = String(r.restaurantName || r.name || "").trim();
      return {
        id: isDish ? String(r.matchedDishId || `dish-${i}`) : restaurantId || `rest-${i}`,
        restaurantId,
        name: isDish ? String(r.matchedDish || restaurantName).trim() : restaurantName,
        subtitle: isDish
          ? restaurantName || null
          : (Array.isArray(r.cuisines) && r.cuisines.slice(0, 2).join(", ")) || (typeof r.cuisine === "string" ? r.cuisine : null),
        image: imageOf(isDish ? r.matchedDishImage || r.profileImage || r.image : r.coverImages?.[0] || r.profileImage || r.image),
        type: isDish ? "dish" : "restaurant",
        slug: r.slug || restaurantId,
      };
    })
    .filter((s) => s.name);
}

export function restaurantToSuggestion(r, i = 0) {
  const [mapped] = toSuggestions([{ ...r, matchType: "restaurant", _id: r?._id || r?.id || r?.restaurantId || `rest-${i}` }]);
  return mapped ? { ...mapped, image: imageOf(r.image) || mapped.image } : null;
}

const cache = new Map();

/** Debounced server search over restaurants and dishes; nothing is asked under 2 letters. */
export function useUnifiedSearch(query, { zoneId, lat, lng, limit = 12, delay = 400 } = {}) {
  const term = sanitizeSearchQuery(query);
  const key = term.length >= 2 ? [term.toLowerCase(), zoneId, lat, lng, limit].join("|") : "";
  const [result, setResult] = useState({ key: "", list: [] });

  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    const timer = setTimeout(async () => {
      let list = cache.get(key);
      if (!list) {
        try {
          const params = { q: term, limit };
          if (zoneId) params.zoneId = zoneId;
          if (Number.isFinite(lat) && Number.isFinite(lng)) Object.assign(params, { lat, lng });
          const res = await unifiedSearch(params);
          list = toSuggestions(res?.data?.restaurants);
          if (cache.size > 50) cache.clear();
          cache.set(key, list);
        } catch {
          list = [];
        }
      }
      if (active) setResult({ key, list });
    }, delay);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [key, term, zoneId, lat, lng, limit, delay]);

  const ready = Boolean(key) && result.key === key;
  return { suggestions: ready ? result.list : [], loading: Boolean(key) && !ready };
}
