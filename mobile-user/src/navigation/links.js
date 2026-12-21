// Map web paths (push payload links, admin-configured banner/CTA links, server
// redirects) to native routes. Food lives under /food on web as /food/user/x; the
// app drops the /user part. Profile, wallet, notifications and login are global.
import { router } from "expo-router";
import { Linking } from "react-native";

const GLOBAL_FOOD_PAGES = /^\/(profile|wallet|notifications|support)(?=\/|$|\?)/;

export function toNativePath(webPath) {
  if (!webPath || typeof webPath !== "string") return "/";
  let p = webPath.trim();
  if (/^https?:\/\//i.test(p)) {
    try {
      const u = new URL(p);
      if (!/smsproventure\.tech$/i.test(u.hostname)) return null; // external link
      p = `${u.pathname}${u.search}`;
    } catch {
      return null;
    }
  }
  if (!p.startsWith("/")) p = `/${p}`;

  // Login (web: /user/auth/login, /login, /food/user/auth/login)
  if (/^(\/food)?(\/user)?\/(auth\/)?(login|sign-in)(?=$|\?)/.test(p)) return p.replace(/^[^?]*/, "/login");

  // /food/user/x -> /food/x, legacy /user/x -> /food/x
  p = p.replace(/^\/food\/user(?=\/|$|\?)/, "/food").replace(/^\/user(?=\/|$|\?)/, "/food");

  // Food's profile / wallet / notifications pages are the global ones.
  const foodTail = p.replace(/^\/food(?=\/|$|\?)/, "");
  if (p.startsWith("/food") && GLOBAL_FOOD_PAGES.test(foodTail)) p = foodTail;

  // Bare Food links from admin banners ("/restaurants/x", "/offers") belong to Food.
  if (/^\/(restaurants|dining|search|orders|cart|under-250|gourmet|complaints|category|categories|collections|offers|bookings|help)(?=\/|$|\?)/.test(p)) {
    p = `/food${p}`;
  }

  p = p.replace(/^\/food\/orders\/([^/?]+)\/tracking/, "/food/orders/$1");
  if (p === "/food/" || p === "/food?") p = "/food";
  return p;
}

// Open a web link the way the web app would: internal paths navigate, external URLs open outside.
export function openLink(link) {
  const path = toNativePath(link);
  if (path === null) {
    Linking.openURL(link).catch(() => {});
    return;
  }
  router.push(path);
}
