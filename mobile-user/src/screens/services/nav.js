// Where Home Services cards and banners lead. The admin writes web paths (/user/category/…).
import { router } from "expo-router";
import { Linking } from "react-native";
import { idOf } from "../../components/services/ui";

export const openCategory = (c) => router.push(`/services/category/${encodeURIComponent(c.slug || idOf(c))}`);
export const openService = (id) => router.push(`/services/service/${encodeURIComponent(id)}`);

const WEB_PAGES = { home: "/services", "my-bookings": "/services/bookings", checkout: "/services/cart", wallet: "/wallet?from=services", account: "/profile?from=services" };

export function openLink(raw) {
  const link = String(raw || "").trim();
  if (!link) return;
  if (/^https?:/i.test(link)) {
    Linking.openURL(link).catch(() => {});
    return;
  }
  const path = link.replace(/^\/+/, "").replace(/^(user|services)\//, "");
  if (!path.includes("/")) {
    if (WEB_PAGES[path]) router.push(WEB_PAGES[path]);
    else if (link.startsWith("/")) router.push(`/services/${path}`);
    else openCategory({ slug: path });
    return;
  }
  router.push(`/services/${path}`);
}

/** Most-booked and reel cards: the linked service, then the linked category. */
export function openTarget(item, categories, onCategory) {
  const find = (key) => categories.find((c) => c.slug === key || idOf(c) === String(key));
  if (item.targetServiceId) return openService(idOf(item.targetServiceId));
  if (item.slug) {
    const category = !item.targetCategoryId && find(item.slug);
    return category ? onCategory(category) : openService(item.slug);
  }
  if (item.targetCategoryId) {
    const category = find(idOf(item.targetCategoryId));
    return category ? onCategory(category) : openCategory({ slug: idOf(item.targetCategoryId) });
  }
  return null;
}
