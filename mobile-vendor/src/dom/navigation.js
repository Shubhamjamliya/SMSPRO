// Plain-JS navigation shared by the router hooks and code outside React.
import { router } from "expo-router";

let location = { pathname: "/", search: "" };
let epoch = 0;
const listeners = new Set();
const states = new Map();
let stateId = 0;

export const locationNow = () => location;
export const setLocation = (pathname, search) => { location = { pathname, search: search || "" }; };
// Short addresses the website redirects, also used in push notifications.
const ALIASES = [["/restaurant", "/food/restaurant"], ["/vendor", "/service-provider"], ["/all/vendorapps", "/partners"], ["/modules", "/partners"]];
export const fullPath = (path) => {
  for (const [from, to] of ALIASES) if (path === from || path.startsWith(`${from}/`) || path.startsWith(`${from}?`)) return to + path.slice(from.length);
  return path;
};
export const stateFor = (id) => (id ? states.get(String(id)) ?? null : null);
export const historyLength = () => (router.canGoBack() ? 2 : 1);

export const screenEpoch = () => epoch;
export const onReload = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
/** window.location.reload(): mount the current screen again. */
export const reloadScreen = () => { epoch += 1; listeners.forEach((fn) => fn()); };

const normalize = (path) => path.replace(/\/{2,}/g, "/").replace(/(.)\/+(\?|$)/, "$1$2");

export function resolvePath(to, from = location.pathname) {
  if (to && typeof to === "object") return resolvePath(`${to.pathname ?? from}${to.search ? (to.search.startsWith("?") ? to.search : `?${to.search}`) : ""}`, from);
  let path = String(to ?? "");
  if (path.startsWith("?")) return from + path;
  path = path.replace(/#.*$/, "");
  if (path.startsWith("/")) return normalize(path);
  const base = from.split("/").filter(Boolean);
  for (const part of path.split("?")[0].split("/")) {
    if (part === "..") base.pop();
    else if (part && part !== ".") base.push(part);
  }
  return normalize(`/${base.join("/")}${path.includes("?") ? `?${path.split("?")[1]}` : ""}`);
}

/** navigate(to, { replace, state }) / navigate(-1). */
export function go(to, { replace = false, state } = {}) {
  if (typeof to === "number") {
    if (to >= 0) return;
    if (router.canGoBack()) {
      if (to < -1) router.dismiss(-to);
      else router.back();
    } else router.replace(homeOf(location.pathname));
    return;
  }
  let path = fullPath(resolvePath(to));
  if (state !== undefined && state !== null) {
    const id = String(++stateId);
    states.set(id, state);
    if (states.size > 60) states.delete(states.keys().next().value);
    path += `${path.includes("?") ? "&" : "?"}__s=${id}`;
  }
  const [bare] = path.split("?");
  // Same page with other query parameters (tabs, filters): no new history entry.
  if (replace || bare === location.pathname) router.replace(path);
  else router.push(path);
}

export const homeOf = (pathname) => {
  if (pathname.startsWith("/food/restaurant")) return "/food/restaurant";
  for (const p of ["/seller", "/service-provider", "/contractor"]) if (pathname.startsWith(p) && pathname !== p) return p;
  return "/partners";
};

/** Bottom tabs: switching between them never stacks tab on tab; back goes to the first tab. */
export const goTab = (path, tabs) => {
  if (path === location.pathname) return;
  if (path === tabs[0]) router.dismissTo(path);
  else if (tabs.includes(location.pathname) && location.pathname !== tabs[0]) router.replace(path);
  else router.push(path);
};
