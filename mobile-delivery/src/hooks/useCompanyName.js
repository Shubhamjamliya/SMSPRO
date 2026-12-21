// Web: Frontend/src/modules/Food/hooks/useCompanyName.js — business settings companyName,
// cached so the login screen shows it straight away on the next launch.
import { useEffect, useState } from "react";
import { getPublicSettings } from "../api/delivery";
import { KEYS, store } from "../storage";

const FALLBACK = "SMSPRO";

export default function useCompanyName() {
  const [name, setName] = useState(FALLBACK);
  useEffect(() => {
    let active = true;
    store.get(KEYS.settings).then((cached) => {
      if (active && cached?.companyName) setName(cached.companyName);
    });
    getPublicSettings()
      .then(async (settings) => {
        if (!settings) return;
        await store.set(KEYS.settings, settings);
        if (active && settings.companyName) setName(settings.companyName);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return name;
}
