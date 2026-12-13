// The material request basket, handed from the Materials page to checkout (web materialCart.js
// used sessionStorage; in-memory is enough here — checkout re-fetches prices and the server re-checks).
let lines = [];

export const setMaterialCart = (next) => {
  lines = Array.isArray(next) ? next.filter((l) => Number(l.quantity) > 0) : [];
};
export const getMaterialCart = () => lines;
export const clearMaterialCart = () => {
  lines = [];
};
