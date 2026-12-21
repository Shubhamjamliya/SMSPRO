import { createContext, useContext, useMemo } from "react";
import { StyleSheet } from "react-native";
import { FONTS, useTheme } from "../theme/theme";

// Text style inherited from ancestors, as CSS inherits it.
export const TextStyleContext = createContext(null);
// True inside a native <Text>, where children must be nested text.
export const InTextContext = createContext(false);
// How the parent lays out its children: "block", "row", "wrap", "col".
export const LayoutContext = createContext("block");
// True where the parent has a height of its own, so "h-full" inside it means that height.
export const SizedContext = createContext(false);
// True in a row that does not stretch its children (items-center...).
export const LooseContext = createContext(false);
// Utilities an ancestor sets on the elements inside it ("[&_svg]:size-4").
export const InsideContext = createContext(null);
// Form state shared by inputs and submit buttons.
export const FormContext = createContext(null);
// A <label> activates the control inside it.
export const LabelContext = createContext(null);
// The page's own address and parameters (see router.js).
export const RouteContext = createContext(null);
export const ListContext = createContext(null);
// Space the page can use (window minus bars and the partner shell).
export const PageContext = createContext({ height: undefined, bottomInset: 0 });

export const rootText = (theme) => ({ color: theme.colors.foreground, fontSize: theme.rem || 16, leading: 1.5, fontWeight: 400, fontFamily: theme.fontBody });

const hasKeys = (o) => { for (const k in o) if (o[k] !== undefined) return true; return false; };

export function useInheritedText(...layers) {
  const theme = useTheme();
  const parent = useContext(TextStyleContext);
  const [a, b, c] = layers;
  return useMemo(() => {
    if (parent && ![a, b, c].some((layer) => layer && hasKeys(layer))) return parent;
    const out = { ...(parent || rootText(theme)) };
    for (const layer of [a, b, c]) {
      if (!layer) continue;
      if (layer.lineHeight !== undefined && layer.leading === undefined) out.leading = undefined;
      if (layer.leading !== undefined) out.lineHeight = undefined;
      for (const k in layer) if (layer[k] !== undefined) out[k] = layer[k];
    }
    return out;
  }, [parent, theme, a, b, c]);
}

const textCache = new Map();
/** Inherited CSS text values -> a React Native text style with the right font file. */
export function nativeText(t) {
  const key = `${t.color}|${t.fontSize}|${t.lineHeight}|${t.leading}|${t.fontWeight}|${t.fontFamily}|${t.fontStyle}|${t.textAlign}|${t.tracking}|${t.letterSpacing}|${t.textTransform}|${t.textDecorationLine}|${t.fontVariant ? 1 : 0}`;
  let style = textCache.get(key);
  if (style) return style;
  const table = FONTS[t.fontFamily];
  const weight = Math.min(900, Math.max(100, Math.round((t.fontWeight || 400) / 100) * 100));
  style = StyleSheet.create({
    s: {
      color: t.color,
      fontSize: t.fontSize,
      lineHeight: t.lineHeight ?? (t.leading ? Math.round(t.leading * t.fontSize * 100) / 100 : undefined),
      fontFamily: table ? table[weight] : t.fontFamily,
      fontWeight: table ? undefined : String(weight),
      fontStyle: t.fontStyle,
      textAlign: t.textAlign,
      letterSpacing: t.letterSpacing ?? (t.tracking ? t.tracking * t.fontSize : undefined),
      textTransform: t.textTransform,
      textDecorationLine: t.textDecorationLine,
      fontVariant: t.fontVariant,
      includeFontPadding: false,
    },
  }).s;
  textCache.set(key, style);
  return style;
}

/** The subset of DOM event fields the screens read. */
export function domEvent(target = {}, extra = {}) {
  return {
    target,
    currentTarget: target,
    defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() {},
    persist() {},
    nativeEvent: { stopImmediatePropagation() {} },
    ...extra,
  };
}
