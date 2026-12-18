// Matching, filtering and sorting of CategoryPage.jsx.
import { flattenMenuItems } from "./lib";

const normalize = (value) =>
  String(value || "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();

/** "south-indian" -> ["south indian", "south", "indian"] */
export function categoryKeywords(slug) {
  const whole = normalize(slug);
  const words = [whole, ...whole.split(" ")].filter((w) => w && w !== "and");
  if (words.some((w) => w === "samosa" || w === "samosha")) words.push("samosa", "samosha");
  return [...new Set(words)];
}

/** Dishes of a menu whose section, category or name contains one of the words. */
export function categoryDishes(menu, keywords) {
  const matches = (text) => {
    const value = normalize(text);
    return Boolean(value) && keywords.some((k) => value.includes(k));
  };
  return flattenMenuItems(menu).filter((item) =>
    [item.sectionName, item.subsectionName, item.name, item.categoryName, item.category].some(matches),
  );
}

// Values the server fills in by itself say nothing about the restaurant; the web hides them.
const PLACEHOLDERS = {
  offer: ["Flat ₹50 OFF above ₹199", "Flat 50% OFF", "Flat ₹40 OFF above ₹149"],
  deliveryTime: ["25-30 mins", "20-25 mins", "30-35 mins"],
  distance: ["1.2 km", "1 km", "0.8 km"],
  featuredPrice: [249],
};
const real = (field, value) => (value && !PLACEHOLDERS[field].includes(value) ? value : null);

export function toCategoryRestaurant(r) {
  const name = String(r.restaurantName || r.name || "").trim();
  const images = [...(r.coverImages || []), ...(r.menuImages || []), r.profileImage].map((v) => v?.url || v);
  return {
    id: String(r.restaurantId || r._id),
    name,
    slug: r.slug || name.toLowerCase().replace(/\s+/g, "-"),
    cuisine: Array.isArray(r.cuisines) ? r.cuisines.join(", ") : "",
    rating: Number(r.rating) || null,
    deliveryTime: real("deliveryTime", r.estimatedDeliveryTime),
    distance: real("distance", r.distance),
    offer: real("offer", r.offer),
    priceRange: r.priceRange,
    image: images.find((v) => typeof v === "string" && v) || "",
    featuredDish: r.featuredDish || null,
    featuredPrice: real("featuredPrice", r.featuredPrice),
    isAd: Boolean(r.isAd),
    menu: null,
  };
}

/** One row per matching dish, or per restaurant for "all". */
export function categoryRows(restaurants, slug, vegOnly) {
  if (slug === "all") return restaurants;
  const keywords = categoryKeywords(slug);
  return restaurants.flatMap((r) =>
    categoryDishes(r.menu, keywords)
      .filter((dish) => !vegOnly || dish.foodType === "Veg")
      .map((dish) => ({ ...r, id: `${r.id}-${dish.id}`, dishName: dish.name, dishPrice: dish.price, dishImage: dish.image })),
  );
}

const number = (value) => {
  const match = String(value ?? "").match(/\d+(\.\d+)?/);
  return match ? Number(match[0]) : null;
};
const distanceKm = (row) => {
  const value = number(row.distance);
  return value !== null && /\d\s*m\b/i.test(row.distance) ? value / 1000 : value;
};
const price = (row) => number(row.dishPrice ?? row.featuredPrice);
const upTo = (get, max) => (row) => get(row) !== null && get(row) <= max;
const atLeast = (get, min) => (row) => get(row) !== null && get(row) >= min;
const time = (row) => number(row.deliveryTime);
const rating = (row) => row.rating;

const FILTERS = {
  "under-30-mins": upTo(time, 30),
  "delivery-under-45": upTo(time, 45),
  "rating-35-plus": atLeast(rating, 3.5),
  "rating-4-plus": atLeast(rating, 4),
  "rating-45-plus": atLeast(rating, 4.5),
  "distance-under-1km": upTo(distanceKm, 1),
  "distance-under-2km": upTo(distanceKm, 2),
  "price-under-200": upTo(price, 200),
  "under-250": upTo(price, 250),
  "price-under-500": upTo(price, 500),
  "flat-50-off": (row) => /50\s*%/.test(row.offer || ""),
  "price-match": (row) => /price\s*match/i.test(`${row.offer || ""} ${row.priceRange || ""}`),
};

export function filterAndSort(rows, { filters, query, sortBy }) {
  const q = query.trim().toLowerCase();
  const list = rows.filter(
    (row) =>
      filters.every((id) => FILTERS[id]?.(row) ?? true) &&
      (!q || [row.name, row.cuisine, row.featuredDish, row.dishName].some((v) => String(v || "").toLowerCase().includes(q))),
  );
  if (!sortBy) return list;
  const get = sortBy.startsWith("price") ? price : rating;
  const direction = /low$/.test(sortBy) ? 1 : -1;
  return list.sort((a, b) => {
    const [x, y] = [get(a), get(b)];
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1; // unknown goes last
    return (x - y) * direction;
  });
}
