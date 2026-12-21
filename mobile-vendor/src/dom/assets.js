import { ASSET_ORIGIN, WEB_ORIGIN } from "../config";

/** Pictures the website serves from its own folder, bundled so they show offline. */
const LOCAL = {
  "/logo.jpg": require("../../assets/logo.png"),
  "/MapRider.png": require("../../assets/images/map-rider.png"),
};
export const imageSource = (src) => LOCAL[src] || (src && typeof src !== "string" ? src : { uri: assetUrl(src) });

/** Image/file addresses as the web resolves them: uploads live under the API, the rest on the site. */
export function assetUrl(src) {
  if (!src || typeof src !== "string") return undefined;
  if (/^(https?:|data:|file:|content:|blob:|asset:)/i.test(src)) return src;
  const path = src.startsWith("/") ? src : `/${src}`;
  return (/^\/uploads\//i.test(path) ? ASSET_ORIGIN : WEB_ORIGIN) + path;
}
