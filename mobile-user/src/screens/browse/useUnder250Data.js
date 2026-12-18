// Data of the Under 250 page: banners, categories and every restaurant's dishes up to ₹250.
// Menus are loaded a few restaurants at a time, so the first ones show quickly.
import { useEffect, useState } from "react";
import { getMenuByRestaurantId, getPublicCategories, getRestaurants, getUnder250Banners } from "../../api";
import { calculateDistanceKm, flattenMenuItems, formatDistanceKm, getMenuFromResponse, normalizeImageUrl } from "./lib";

const MAX_PRICE = 250;
const BATCH = 4;

const firstImage = (r) =>
  [r?.coverImages?.[0], r?.menuImages?.[0], r?.profileImage].map((v) => v?.url || v).find((v) => typeof v === "string" && v) || "";

function toRestaurant(restaurant, menuResponse, index, location) {
  const id = String(restaurant.restaurantId || restaurant._id);
  const name = restaurant.restaurantName || restaurant.name || "Restaurant";
  const menuItems = flattenMenuItems(getMenuFromResponse(menuResponse))
    .filter((item) => Number(item.price) <= MAX_PRICE && item.isAvailable)
    .map((item) => {
      const type = String(item.foodType || "").toLowerCase();
      return {
        ...item,
        id: item.id || `${id}-${item.name}`,
        price: Number(item.price) || 0,
        isVeg: type.includes("veg") && !type.includes("non"),
        image: item.image || firstImage(restaurant),
      };
    });
  if (menuItems.length === 0) return null;
  const at = restaurant.location;
  const points = [location?.latitude, location?.longitude, at?.latitude ?? at?.coordinates?.[1], at?.longitude ?? at?.coordinates?.[0]].map(Number);
  const km = points.every((v) => Number.isFinite(v) && v !== 0) ? calculateDistanceKm(...points) : null;
  const minutes = Number(restaurant.estimatedDeliveryTimeMinutes) || Number(restaurant.estimatedDeliveryTime) || null;
  return {
    id,
    index,
    name,
    slug: restaurant.slug || name.toLowerCase().replace(/\s+/g, "-"),
    rating: Number(restaurant.rating) || 0,
    totalRatings: Number(restaurant.totalRatings || restaurant.ratingCount) || 0,
    deliveryTime: restaurant.estimatedDeliveryTime || (minutes ? `${minutes} mins` : "30 mins"),
    distance: km !== null ? formatDistanceKm(km) : typeof restaurant.distance === "number" ? formatDistanceKm(restaurant.distance) : restaurant.distance || "",
    distanceInKm: km,
    menuItems,
  };
}

const toBanner = (b, i) => ({ ...b, _id: b._id || b.id || `banner-${i}`, imageUrl: normalizeImageUrl(b.imageUrl || b.image || b.url || "") });

export default function useUnder250Data({ zoneId, location }) {
  const [banners, setBanners] = useState({ list: [], loading: true });
  const [categories, setCategories] = useState({ list: [], loading: true });
  const [restaurants, setRestaurants] = useState({ list: [], loading: true });

  useEffect(() => {
    let active = true;
    getUnder250Banners()
      .then((res) => {
        const raw = Array.isArray(res?.data?.banners) ? res.data.banners : Array.isArray(res?.data) ? res.data : [];
        return raw
          .filter((b) => b && b.isActive !== false)
          .map(toBanner)
          .filter((b) => b.imageUrl)
          .sort((a, b) => Number(a.sortOrder ?? a.order ?? 0) - Number(b.sortOrder ?? b.order ?? 0));
      })
      .catch(() => [])
      .then((list) => active && setBanners({ list, loading: false }));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    getPublicCategories(zoneId)
      .then((res) =>
        (Array.isArray(res?.categories) ? res.categories : [])
          .map((c, i) => ({
            id: String(c?.id || c?._id || c?.slug || `cat-${i}`),
            name: String(c?.name || "").trim(),
            image: c?.imageUrl || c?.image || c?.icon || "",
          }))
          .filter((c) => c.name),
      )
      .catch(() => [])
      .then((list) => active && setCategories({ list, loading: false }));
    return () => {
      active = false;
    };
  }, [zoneId]);

  const latitude = location?.latitude;
  const longitude = location?.longitude;
  useEffect(() => {
    let active = true;
    (async () => {
      const found = [];
      try {
        const res = await getRestaurants(zoneId ? { zoneId } : {});
        const raw = (Array.isArray(res?.data?.restaurants) ? res.data.restaurants : []).filter((r) => r?.restaurantId || r?._id);
        for (let start = 0; active && start < raw.length; start += BATCH) {
          const part = await Promise.all(
            raw.slice(start, start + BATCH).map((r, i) =>
              getMenuByRestaurantId(r.restaurantId || r._id)
                .then((menu) => toRestaurant(r, menu, start + i, { latitude, longitude }))
                .catch(() => null),
            ),
          );
          found.push(...part.filter(Boolean));
          if (active && found.length > 0) setRestaurants({ list: [...found], loading: false });
        }
      } catch {
        // Shown as "No dishes found".
      }
      if (active) setRestaurants({ list: found, loading: false });
    })();
    return () => {
      active = false;
    };
  }, [zoneId, latitude, longitude]);

  return { banners, categories, restaurants };
}
