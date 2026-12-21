// Dining / table booking. Web: diningAPI (customer part).
// Several of these endpoints return a bare array in `data`.
import { KEYS, store } from "../storage";
import { api } from "./client";

// data: [{_id, name, slug, imageUrl, restaurantCount}]
export function getDiningCategories(params = {}) {
  return api.get("/food/dining/categories/public", { params });
}

// Params: category, city, zoneId. data: [restaurant with categories, diningSettings]
export function getDiningRestaurants(params = {}) {
  return api.get("/food/dining/restaurants/public", { params });
}

// Dining page banners (uncached). data.banners
export function getDiningHeroBanners() {
  return api.get("/food/hero-banners/dining/public");
}

// Same endpoint as restaurants.getRestaurantById; kept under the web's dining name.
export function getRestaurantBySlug(slug, config = {}) {
  return api.get(`/food/restaurant/restaurants/${String(slug)}`, config);
}

// ---------- Table bookings ----------
// The backend has no dining-booking endpoints: the web keeps bookings in the customer's browser
// (diningAPI in Frontend/src/services/api/index.js), so the app keeps them on the device with the
// same record shape. The restaurant is NOT notified by either one.

const byLatest = (a, b) => new Date(b?.createdAt || 0) - new Date(a?.createdAt || 0);
const idOf = (x) => String(x?._id || x?.id || "");
const readBookings = async () => {
  const list = await store.get(KEYS.diningBookings, []);
  return Array.isArray(list) ? list : [];
};

const restaurantShape = (r) => ({
  _id: idOf(r) || null,
  id: idOf(r) || null,
  restaurantId: r?.restaurantId || idOf(r) || null,
  slug: r?.slug || "",
  name: r?.name || r?.restaurantName || "Restaurant",
  restaurantName: r?.restaurantName || r?.name || "Restaurant",
  profileImage: r?.profileImage || null,
  coverImages: r?.coverImages || [],
  menuImages: r?.menuImages || [],
  image:
    r?.coverImages?.[0]?.url || r?.coverImages?.[0] || r?.menuImages?.[0]?.url || r?.menuImages?.[0] || r?.image || r?.profileImage?.url || r?.profileImage || "",
  location: r?.location || null,
});

// data: [booking], newest first, only those made by the signed-in customer.
export async function getBookings() {
  const [bookings, user] = await Promise.all([readBookings(), store.get(KEYS.user)]);
  const userId = idOf(user);
  const data = bookings.filter((b) => (userId ? String(b.userId) === userId : b.user?.phone && b.user.phone === user?.phone)).sort(byLatest);
  return { success: true, data };
}

// Body: {restaurant | restaurantId, guests, date, timeSlot, specialRequest, userRef: {name, phone, email}}
export async function createBooking(payload = {}) {
  const ref = payload.restaurantRef || payload.restaurant;
  const restaurantId = typeof ref === "string" ? ref : idOf(ref) || String(payload.restaurantId || "");
  if (!restaurantId) throw new Error("Restaurant is required");
  let restaurant = ref && typeof ref === "object" ? ref : null;
  if (!restaurant) {
    const res = await getRestaurantBySlug(restaurantId).catch(() => null);
    restaurant = res?.data?.restaurant || res?.data || { _id: restaurantId };
  }
  const user = await store.get(KEYS.user);
  const person = payload.userRef || payload.user || user || {};
  const now = new Date();
  const id = `dbook_${now.getTime()}_${Math.random().toString(36).slice(2, 8)}`;
  const booking = {
    _id: id,
    id,
    bookingId: `TB${String(now.getTime()).slice(-8)}`,
    restaurantId,
    restaurant: restaurantShape(restaurant),
    userId: idOf(user) || idOf(person) || null,
    user: { _id: idOf(user) || null, name: person.name || "Guest", phone: person.phone || "", email: person.email || "" },
    guests: Math.max(1, Number(payload.guests) || 1),
    date: new Date(payload.date || now).toISOString(),
    timeSlot: String(payload.timeSlot || "").trim(),
    specialRequest: String(payload.specialRequest || "").trim(),
    status: "pending",
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
  await store.set(KEYS.diningBookings, [booking, ...(await readBookings())]);
  return { success: true, message: "Booking created successfully", data: booking };
}

// Body: {bookingId, rating, comment}
export async function createReview({ bookingId, rating, comment } = {}) {
  const id = String(bookingId || "");
  const now = new Date().toISOString();
  const bookings = await readBookings();
  const updated = bookings.find((b) => idOf(b) === id);
  if (!updated) throw new Error("Booking not found");
  updated.review = { rating: Number(rating || 0), comment: String(comment || "").trim(), createdAt: now };
  updated.updatedAt = now;
  await store.set(KEYS.diningBookings, bookings);
  return { success: true, data: updated };
}
