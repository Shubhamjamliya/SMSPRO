// Customer food cart, stored on the server per user. Web: foodCartAPI.
// Every call answers data.cart: {items, restaurantId, restaurantName, couponCode,
// adjustedQuantities, removedAddons, ...}.
import { api } from "./client";

const line = (id) => `/food/cart/items/${encodeURIComponent(String(id))}`;

export const getFoodCart = () => api.get("/food/cart");
// Body: {itemId, variantId, quantity, addons: [{addonId, quantity}]}
export const addFoodCartItem = (body) => api.post("/food/cart/items", body ?? {});
export const updateFoodCartItem = (lineId, body) => api.patch(line(lineId), body ?? {});
export const removeFoodCartItem = (lineId) => api.delete(line(lineId));
export const clearFoodCart = () => api.delete("/food/cart/clear");
export const setFoodCartCoupon = (couponCode) => api.put("/food/cart/coupon", { couponCode: couponCode || "" });
