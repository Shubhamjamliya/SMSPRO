// Data of the grocery home (web hooks/useQuickHomeData.js): categories and zone in one call, then the
// zone's products for the chosen tab. Kept for a minute so returning to the tab is instant.
import { useCallback, useEffect, useMemo, useState } from "react";
import quick from "../../api/quick";
import { useAppLocation } from "../../context/LocationContext";
import { ALL_ICON, idOf, productsOf } from "./lib";

const CACHE_MS = 60 * 1000;
export const ALL_TAB = { id: "all", name: "All" };
const cache = { key: "", at: 0, boot: null, products: new Map(), banners: new Map() };
const parentOf = (c) => idOf(c?.parentId) || idOf(c?.headerId) || idOf(c?.parent) || idOf(c?.header);
const imageOf = (c) => c.image?.url || c.image || c.icon || c.thumbnail || c.imageUrl || c.iconUrl || ALL_ICON;

export default function useQuickHome() {
  const { location } = useAppLocation();
  const lat = Number(location?.latitude);
  const lng = Number(location?.longitude);
  const hasPoint = Number.isFinite(lat) && Number.isFinite(lng);
  const key = hasPoint ? `${lat.toFixed(3)},${lng.toFixed(3)}` : "none";
  const cached = cache.key === key ? cache.boot : null;

  const [boot, setBoot] = useState(cached);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState(ALL_TAB);
  const [products, setProducts] = useState(() => (cached && cache.products.get("all")) || null);
  const [banners, setBanners] = useState([]);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (cache.key === key && cache.boot && Date.now() - cache.at < CACHE_MS) return undefined;
    let active = true;
    quick.getBootstrap(hasPoint ? { lat, lng } : {}).then(
      (res) => {
        if (!active) return;
        const result = res?.result || {};
        Object.assign(cache, { key, at: Date.now(), boot: result, products: new Map(), banners: new Map() });
        setBoot(result);
        setFailed(false);
      },
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [key, hasPoint, lat, lng, refreshKey]);

  const zoneId = boot?.zoneId || null;
  const zoneType = boot?.zoneType || null;
  useEffect(() => {
    if (!boot) return undefined;
    const saved = cache.products.get(tab.id);
    setProducts(saved || null);
    if (saved) return undefined;
    if (!zoneType) {
      setProducts([]);
      return undefined;
    }
    let active = true;
    const store = cache.products;
    quick.getProducts({ limit: 100, ...(tab.id === "all" ? {} : { headerId: tab.id }), ...(zoneId ? { zoneId } : {}) }, zoneId ? {} : { lat, lng }).then(
      (res) => {
        const list = productsOf(res);
        store.set(tab.id, list);
        if (active) setProducts(list);
      },
      () => active && setProducts([]),
    );
    return () => {
      active = false;
    };
  }, [boot, tab.id, zoneId, zoneType, lat, lng]);

  useEffect(() => {
    if (!boot) return undefined;
    let active = true;
    const store = cache.banners;
    const bannerKey = zoneId || "global";
    const load = store.has(bannerKey) ? Promise.resolve(store.get(bannerKey)) : quick.getBanners(zoneId ? { zoneId } : {}).then((res) => res?.results || res?.result || []);
    load
      .catch(() => [])
      .then((list) => {
        const all = Array.isArray(list) ? list : [];
        store.set(bannerKey, all);
        if (active) setBanners(all);
      });
    return () => {
      active = false;
    };
  }, [boot, zoneId]);

  const { tabs, categories } = useMemo(() => {
    const all = boot?.categories || [];
    return {
      tabs: [ALL_TAB, ...all.filter((c) => c.type === "header" && c.name?.trim().toLowerCase() !== "all").map((c) => ({ ...c, id: idOf(c) }))].slice(0, 10),
      categories: all.filter((c) => c.type === "category").map((c) => ({ id: idOf(c), name: c.name, image: imageOf(c), headerId: parentOf(c) })),
    };
  }, [boot]);

  // "All" shows every banner; a tab shows its own, falling back to the default one.
  const shownBanners = useMemo(() => {
    if (tab.id === "all") return banners;
    const mine = banners.filter((b) => (b.headerCategoryIds || []).map(String).includes(tab.id));
    const timed = mine.filter((b) => b.isDefault !== true);
    return timed.length ? timed : mine;
  }, [banners, tab.id]);

  const shownCategories = useMemo(() => (tab.id === "all" ? categories : categories.filter((c) => c.headerId === tab.id)), [categories, tab.id]);
  const sections = useMemo(
    () =>
      shownCategories
        .map((c) => ({ ...c, products: (products || []).filter((p) => idOf(p.categoryId) === c.id || idOf(p.subcategoryId) === c.id) }))
        .filter((c) => c.products.length),
    [shownCategories, products],
  );

  const retry = useCallback(() => {
    cache.at = 0;
    setFailed(false);
    setRefreshKey((n) => n + 1);
  }, []);

  return { loading: !boot && !failed, failed: failed && !boot, tab, setTab, tabs, categories: shownCategories, banners: shownBanners, products, sections, retry };
}

/** Zone found by the home page for this session; other pages scope their products to it. */
export const currentZoneId = () => cache.boot?.zoneId || null;
export const clearQuickHomeCache = () => {
  cache.at = 0;
};
