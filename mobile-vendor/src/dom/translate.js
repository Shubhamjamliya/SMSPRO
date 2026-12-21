// Text translation for screens inside a TranslateProvider (the provider panel's language switch).
// Same service and cache as the web: POST /public/translate, saved per language on the phone.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { API_BASE_URL } from "../config";
import { localStorage } from "./storage";

const TranslateContext = createContext(null);
const same = (text) => text;
/** (text) => translated text; English until the translation arrives. */
export const useTranslate = () => useContext(TranslateContext) || same;
export const NoTranslate = ({ children }) => <TranslateContext.Provider value={null}>{children}</TranslateContext.Provider>;

const keyOf = (lang) => `i18nCache_${lang}`;
const load = (lang) => {
  try { return new Map(Object.entries(JSON.parse(localStorage.getItem(keyOf(lang)) || "{}"))); } catch { return new Map(); }
};
async function request(texts, targetLang) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 20000);
  try {
    const res = await fetch(`${API_BASE_URL}/public/translate`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texts, targetLang }), signal: abort.signal });
    if (!res.ok) return [];
    const { translations } = await res.json();
    return Array.isArray(translations) ? translations : [];
  } finally {
    clearTimeout(timer);
  }
}

export function TranslateProvider({ lang, children }) {
  const cache = useMemo(() => (lang === "en" ? null : load(lang)), [lang]);
  const waiting = useRef(new Set());
  const timer = useRef(null);
  const [version, setVersion] = useState(0);
  useEffect(() => () => clearTimeout(timer.current), [lang]);

  const flush = useCallback(async () => {
    const texts = [...waiting.current];
    waiting.current.clear();
    await Promise.all(Array.from({ length: Math.ceil(texts.length / 100) }, async (_, i) => {
      const part = texts.slice(i * 100, i * 100 + 100);
      const out = await request(part, lang).catch(() => []);
      // A failed batch stays in English until the app is opened again.
      part.forEach((t, j) => cache.set(t, out[j] || t));
    }));
    localStorage.setItem(keyOf(lang), JSON.stringify(Object.fromEntries([...cache].filter(([k, v]) => k !== v))));
    setVersion((v) => v + 1);
  }, [cache, lang]);

  const translate = useMemo(() => cache && ((text) => {
    const source = String(text).trim();
    if (!/[a-zA-Z]/.test(source)) return text;
    const found = cache.get(source);
    if (found) return String(text).replace(source, () => found);
    waiting.current.add(source);
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 60);
    return text;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version redraws the text
  }), [cache, flush, version]);
  return <TranslateContext.Provider value={translate}>{children}</TranslateContext.Provider>;
}
