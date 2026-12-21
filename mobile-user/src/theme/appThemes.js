// Colours of each service, with the admin's changes on top (Admin > Customization > App Theme).
// They arrive in the public business settings as `appThemes[appKey].colors`; same keys and
// defaults as Frontend/src/shared/theme/appThemes.js.
import { useMemo } from "react";
import { useAppSettings } from "../context/AppSettingsContext";

const ORANGE = { primary: "#FF6A00", accent: "#E85D04", background: "#FFFFFF", surface: "#FFFFFF", text: "#1A1A1A", muted: "#64748B", soft: "#FFD9BE" };

const DEFAULTS = {
  home: { primary: "#C9A04A", accent: "#A97E2C", background: "#FBF8F3", surface: "#FFFFFF", text: "#1C1A17", muted: "#6B635A", soft: "#F7F1E4" },
  food: ORANGE,
  quickCommerce: { ...ORANGE, accent: "#0C831F" },
  taxi: ORANGE,
  serviceProvider: ORANGE,
  construction: { primary: "#F59E0B", accent: "#E8590C", background: "#F8FAFC", surface: "#FFFFFF", text: "#0F172A", muted: "#64748B", soft: "#FFD9BE" },
  porter: { primary: "#1257F5", accent: "#F2780C", background: "#F5F9FD", surface: "#FFFFFF", text: "#0B1736", muted: "#5F6B85", soft: "#E8F0FE" },
};

const HEX = /^#[0-9a-f]{6}$/i;

// 14% of the colour over white: the soft background of active tabs and chips.
const softTint = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  const part = (v) => Math.round(v + (255 - v) * 0.86).toString(16).padStart(2, "0");
  return `#${part((n >> 16) & 255)}${part((n >> 8) & 255)}${part(n & 255)}`;
};

export function useAppTheme(key) {
  const saved = useAppSettings().settings?.appThemes?.[key]?.colors;
  return useMemo(() => {
    const theme = { ...(DEFAULTS[key] || ORANGE), customized: false };
    Object.entries(saved || {}).forEach(([field, value]) => {
      if (field in theme && HEX.test(value)) theme[field] = value;
    });
    if (HEX.test(saved?.primary || "")) {
      theme.soft = softTint(saved.primary);
      theme.customized = true;
    }
    return theme;
  }, [key, saved]);
}
