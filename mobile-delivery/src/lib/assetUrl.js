// Relative upload paths ("/uploads/x.jpg") are served from the API host.
import { ASSET_ORIGIN } from "../config";

export default function assetUrl(src) {
  if (!src || typeof src !== "string") return null;
  if (/^(https?:|data:|file:)/i.test(src)) return src;
  return `${ASSET_ORIGIN}${src.startsWith("/") ? "" : "/"}${src}`;
}
