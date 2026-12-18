// The material request basket, handed from the Materials page to checkout (web materialCart.js kept
// it in sessionStorage). In memory is enough: checkout re-fetches prices and the server re-checks.
let lines = [];

/** `{ [materialId]: quantity }` -> the lines the API wants. */
export const setMaterialCart = (basket) => {
  lines = Object.entries(basket)
    .map(([materialId, quantity]) => ({ materialId, quantity: Number(quantity) }))
    .filter((l) => l.quantity > 0);
};
export const getMaterialCart = () => lines;
export const clearMaterialCart = () => {
  lines = [];
};

/** A tenth of the minimum order, so "minimum 100 kg" does not need a hundred taps. */
export const stepFor = (m) => Math.max(1, Math.floor((m.minOrderQty || 1) / 10));
/** Why a line can't be sent yet, or null. */
export const qtyProblem = (m, qty) => {
  if (!(qty > 0)) return "Enter a quantity";
  return qty < (m.minOrderQty || 0) ? `Minimum ${m.minOrderQty}` : null;
};
export const cleanQty = (v) => v.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1");
