import { hasModuleSession } from "@food/utils/auth";

/**
 * The Material Supplier app's own session. Kept under its own names, and unlike the shared helper it
 * never writes the global `accessToken`, so signing in here leaves every other app's login alone.
 */
const KEY = "material_supplier";
export const SUPPLIER_LOGIN_PATH = "/material-supplier/login";

export const hasSupplierSession = () => hasModuleSession(KEY);

export const getSupplier = () => {
  try {
    return JSON.parse(localStorage.getItem(`${KEY}_user`)) || null;
  } catch {
    return null;
  }
};

export const saveSupplier = (supplier) => {
  if (supplier) localStorage.setItem(`${KEY}_user`, JSON.stringify(supplier));
};

export const startSupplierSession = ({ accessToken, refreshToken, supplier }) => {
  localStorage.setItem(`${KEY}_accessToken`, accessToken);
  localStorage.setItem(`${KEY}_refreshToken`, refreshToken);
  saveSupplier(supplier);
};

export const getSupplierRefreshToken = () => localStorage.getItem(`${KEY}_refreshToken`);

export const endSupplierSession = () => {
  [`${KEY}_accessToken`, `${KEY}_refreshToken`, `${KEY}_user`, `auth_${KEY}`, `fcm_web_registered_token_${KEY}`]
    .forEach((key) => localStorage.removeItem(key));
};

/** Where a supplier belongs, by how far the office's approval has got. */
export const landingPath = (supplier) => {
  if (supplier?.status === "approved") return "/material-supplier/orders";
  if (supplier?.status === "registering") return "/material-supplier/register";
  return "/material-supplier/status";
};
