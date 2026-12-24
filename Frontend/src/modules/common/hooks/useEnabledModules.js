import { useCallback, useEffect, useState } from "react";
import {
  getCachedSettings,
  loadBusinessSettings,
} from "@/modules/common/utils/businessSettings";
import {
  DEFAULT_ENABLED_MODULES,
  normalizeEnabledModules,
} from "@/modules/common/utils/enabledModules";

// `{ [moduleKey]: url }` from the admin's Module Management card images.
const toImageMap = (moduleImages) =>
  Object.fromEntries(
    Object.entries(moduleImages || {})
      .filter(([, value]) => value?.url)
      .map(([key, value]) => [key, value.url]),
  );

export function useEnabledModules({ refreshOnMount = true } = {}) {
  const [modules, setModules] = useState(() =>
    normalizeEnabledModules(getCachedSettings()?.modules),
  );
  const [images, setImages] = useState(() =>
    toImageMap(getCachedSettings()?.moduleImages),
  );
  const [loading, setLoading] = useState(refreshOnMount);

  const applyModules = useCallback((settings) => {
    if (settings?.modules) {
      setModules(normalizeEnabledModules(settings.modules));
    }
    if (settings) setImages(toImageMap(settings.moduleImages));
  }, []);

  useEffect(() => {
    let cancelled = false;

    const refresh = async () => {
      if (refreshOnMount) setLoading(true);
      try {
        const settings = await loadBusinessSettings();
        if (!cancelled && settings) {
          applyModules(settings);
        }
      } catch {
        if (!cancelled) {
          setModules(normalizeEnabledModules(getCachedSettings()?.modules));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    refresh();

    const handleSettingsUpdate = (event) => {
      const settings = event?.detail || getCachedSettings();
      if (settings) applyModules(settings);
    };

    window.addEventListener("businessSettingsUpdated", handleSettingsUpdate);
    return () => {
      cancelled = true;
      window.removeEventListener("businessSettingsUpdated", handleSettingsUpdate);
    };
  }, [applyModules, refreshOnMount]);

  return {
    modules,
    images,
    loading,
    defaults: DEFAULT_ENABLED_MODULES,
    isEnabled: (moduleKey) => modules[moduleKey] !== false,
  };
}
