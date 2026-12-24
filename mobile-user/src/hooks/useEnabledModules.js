import { useEffect, useState } from "react";
import { getCachedSettings, loadBusinessSettings, normalizeEnabledModules } from "../api/settings";

// `{ [moduleKey]: url }` from the admin's Module Management card images.
const toImageMap = (moduleImages) =>
  Object.fromEntries(
    Object.entries(moduleImages || {})
      .filter(([, v]) => v?.url)
      .map(([k, v]) => [k, v.url]),
  );

// Cached modules first, then the live settings; a failed fetch keeps the cache.
export function useEnabledModules() {
  const [modules, setModules] = useState(() => normalizeEnabledModules());
  const [images, setImages] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const apply = (settings) => {
      if (cancelled || !settings) return;
      if (settings.modules) setModules(normalizeEnabledModules(settings.modules));
      setImages(toImageMap(settings.moduleImages));
    };
    (async () => {
      apply(await getCachedSettings());
      try {
        apply(await loadBusinessSettings());
      } catch {
        // Keep the cached / default modules.
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { modules, images, loading };
}
