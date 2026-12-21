import { useEffect, useState } from "react";
import { getCachedSettings, loadBusinessSettings, normalizeEnabledModules } from "../api/settings";

// Cached modules first, then the live settings; a failed fetch keeps the cache.
export function useEnabledModules() {
  const [modules, setModules] = useState(() => normalizeEnabledModules());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cached = await getCachedSettings();
      if (!cancelled && cached?.modules) setModules(normalizeEnabledModules(cached.modules));
      try {
        const live = await loadBusinessSettings();
        if (!cancelled && live?.modules) setModules(normalizeEnabledModules(live.modules));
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

  return { modules, loading };
}
