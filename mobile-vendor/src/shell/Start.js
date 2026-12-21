// Opens the panel the partner is signed in to, or the app picker. Also used for unknown addresses.
import { Navigate } from "@/dom/router";
import { localStorage } from "@/dom/browser";
import { screen } from "./screen";

const SESSIONS = {
  restaurant: ["restaurant_accessToken", "/food/restaurant"],
  seller: ["auth_seller", "/seller"],
  provider: ["vendorAccessToken", "/service-provider/dashboard"],
  contractor: ["auth_contractor", "/contractor/dashboard"],
};
export const LAST_ROLE_KEY = "partner_last_role";
export function startPath() {
  const last = localStorage.getItem(LAST_ROLE_KEY);
  const names = [last, ...Object.keys(SESSIONS)].filter((n) => SESSIONS[n]);
  const name = names.find((n) => localStorage.getItem(SESSIONS[n][0]));
  return name ? SESSIONS[name][1] : "/partners";
}
export const roleOf = (pathname) => ({ food: "restaurant", seller: "seller", "service-provider": "provider", contractor: "contractor" })[pathname.split("/")[1]];

export default screen(function Start() { return <Navigate to={startPath()} replace />; }, { scroll: false, frame: { top: "#FBF8F3" } });
