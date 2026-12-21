// CSS values -> React Native values: lengths, colours, var(), gradients and inline style objects.
import { Dimensions } from "react-native";

const screen = () => Dimensions.get("window");

export function resolveVars(value, theme) {
  let out = String(value);
  for (let i = 0; i < 6 && out.includes("var("); i++) {
    out = out.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*((?:[^()]|\([^()]*\))*))?\)/g, (_, name, fallback) => {
      const own = theme.vars[name];
      if (own) return own;
      const key = name.replace(/^--(color-)?/, "");
      const shade = key.match(/^([a-z]+)-(\d+)$/);
      const color = shade ? theme.colors[shade[1]]?.[shade[2]] : theme.colors[key];
      if (typeof color === "string") return color;
      return fallback ?? "transparent";
    });
  }
  return out.trim();
}

export function withAlpha(color, alpha) {
  if (!color || alpha >= 1) return color;
  if (color === "transparent") return color;
  const hex = color.match(/^#([0-9a-f]{3,8})$/i)?.[1];
  if (hex) {
    const full = hex.length < 6 ? hex.slice(0, 3).split("").map((c) => c + c).join("") : hex.slice(0, 6);
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
    return `rgba(${r},${g},${b},${alpha})`;
  }
  const rgb = color.match(/^rgba?\(([^)]+)\)$/i)?.[1].split(/[\s,/]+/).filter(Boolean);
  if (rgb) return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha * (rgb[3] === undefined ? 1 : parseFloat(rgb[3]))})`;
  return color;
}

export function cssColor(value, theme) {
  const v = resolveVars(value, theme);
  if (v === "currentColor" || v === "currentcolor" || v === "inherit") return undefined;
  const mix = v.match(/^color-mix\(in \w+,\s*(.+?)\s+([\d.]+)%,\s*(\S+?)(?:\s+[\d.]+%)?\)$/);
  if (mix) return withAlpha(cssColor(mix[1], theme), mix[3] === "transparent" ? mix[2] / 100 : 1);
  const spaced = v.match(/^rgba?\(\s*(\d+)\s+(\d+)\s+(\d+)\s*(?:\/\s*([\d.]+%?))?\s*\)$/);
  if (spaced) {
    const a = spaced[4] === undefined ? 1 : spaced[4].endsWith("%") ? parseFloat(spaced[4]) / 100 : +spaced[4];
    return `rgba(${spaced[1]},${spaced[2]},${spaced[3]},${a})`;
  }
  return v;
}

// The root font size: 16, or 15 in the provider panel (theme.rem).
let rem = 16;
export const setRem = (theme) => { rem = theme.rem || 16; return rem / 16; };

function unitToPx(n, unit, fontSize) {
  switch (unit) {
    case "rem": return n * rem;
    case "em": return n * (fontSize || 16);
    case "vh": case "dvh": case "svh": case "lvh": return (n * screen().height) / 100;
    case "vw": return (n * screen().width) / 100;
    default: return n;
  }
}

/** "12px" | "1.5rem" | "50%" | "calc(100vh - 4rem)" -> number or percent string. */
export function cssLength(value, theme, fontSize) {
  if (typeof value === "number") return value;
  let v = resolveVars(value, theme).replace(/_/g, " ");
  if (v === "auto" || v === "100%" || v === "0") return v === "0" ? 0 : v;
  if (/^(fit|max|min)-content$|^none$|^unset$|^inherit$|^initial$/.test(v)) return undefined;
  const simple = v.match(/^(-?[\d.]+)(px|rem|em|vh|dvh|svh|lvh|vw|%)?$/);
  if (simple) return simple[2] === "%" ? v : unitToPx(+simple[1], simple[2], fontSize);
  v = v.replace(/env\([^)]*\)/g, "0px");
  if (/^(calc|min|max|clamp)\(/.test(v)) {
    const usesPercent = /%/.test(v);
    const expr = v
      .replace(/calc/g, "")
      .replace(/(-?[\d.]+)(px|rem|em|vh|dvh|svh|lvh|vw)/g, (_, n, u) => unitToPx(+n, u, fontSize))
      .replace(/(-?[\d.]+)%/g, (_, n) => (n * screen().width) / 100);
    const n = evaluate(expr);
    return Number.isFinite(n) && !(usesPercent && n <= 0) ? n : undefined;
  }
  return undefined;
}

// Arithmetic for calc()/min()/max()/clamp(); plain recursive descent, no eval.
function evaluate(text) {
  const tokens = text.match(/min|max|clamp|[\d.]+|[-+*/(),]/g) || [];
  let i = 0;
  const list = () => {
    const args = [sum()];
    while (tokens[i] === ",") { i++; args.push(sum()); }
    i++;
    return args;
  };
  const atom = () => {
    const t = tokens[i++];
    if (t === "(") return list()[0];
    if (t === "-") return -atom();
    if (t === "min" || t === "max" || t === "clamp") {
      i++;
      const a = list();
      return t === "min" ? Math.min(...a) : t === "max" ? Math.max(...a) : Math.max(a[0], Math.min(a[1], a[2]));
    }
    return parseFloat(t);
  };
  const product = () => {
    let a = atom();
    while (tokens[i] === "*" || tokens[i] === "/") a = tokens[i++] === "*" ? a * atom() : a / atom();
    return a;
  };
  function sum() {
    let a = product();
    while (tokens[i] === "+" || tokens[i] === "-") a = tokens[i++] === "+" ? a + product() : a - product();
    return a;
  }
  return sum();
}

const TEXT_KEYS = new Set(["color", "fontSize", "fontWeight", "fontFamily", "fontStyle", "lineHeight", "letterSpacing", "textAlign", "textTransform", "textDecoration", "textDecorationLine"]);
const PASS = new Set(["opacity", "zIndex", "flexGrow", "flexShrink", "alignItems", "alignSelf", "justifyContent", "flexDirection", "flexWrap", "aspectRatio", "overflow", "borderStyle", "pointerEvents", "elevation", "shadowColor", "shadowOpacity", "shadowRadius", "shadowOffset", "resizeMode"]);
const COLORS = /color$/i;
const SIDES = ["Top", "Right", "Bottom", "Left"];

/** React inline style (CSS) -> { box, text, display, position } in RN terms. */
export function inlineStyle(style, theme) {
  setRem(theme);
  const box = {};
  const text = {};
  const flags = {};
  if (!style) return { box, text, flags };
  const len = (v) => cssLength(v, theme);
  for (const [k, raw] of Object.entries(style)) {
    if (raw === undefined || raw === null || raw === false || k.startsWith("--") || k.startsWith("Webkit")) continue;
    if (k === "fontSize") text.fontSize = len(raw);
    else if (k === "lineHeight") {
      if (typeof raw === "number" || /^[\d.]+$/.test(raw)) text.leading = +raw;
      else text.lineHeight = len(raw);
    } else if (k === "letterSpacing") text.letterSpacing = typeof raw === "string" && raw.endsWith("em") ? undefined : len(raw), typeof raw === "string" && raw.endsWith("em") && (text.tracking = parseFloat(raw));
    else if (k === "fontWeight") text.fontWeight = raw === "bold" ? 700 : raw === "normal" ? 400 : +raw || undefined;
    else if (k === "fontFamily") {
      const first = resolveVars(raw, theme).split(",")[0].replace(/["']/g, "").trim();
      text.fontFamily = first;
    } else if (k === "textDecoration") text.textDecorationLine = String(raw).includes("line-through") ? "line-through" : String(raw).includes("underline") ? "underline" : "none";
    else if (TEXT_KEYS.has(k)) text[k] = k === "color" ? cssColor(raw, theme) : raw;
    else if (k === "display") flags.display = raw;
    else if (k === "position") {
      if (raw === "absolute" || raw === "relative") box.position = raw;
      else flags.position = raw;
    } else if (k === "background" || k === "backgroundImage") {
      const v = resolveVars(raw, theme);
      if (/gradient\(/.test(v)) box.backgroundImage = v;
      else if (!/url\(/.test(v)) box.backgroundColor = cssColor(v, theme);
    } else if (k === "boxShadow") {
      const v = resolveVars(raw, theme);
      if (v !== "none") box.boxShadow = v;
    } else if (k === "border" || /^border(Top|Right|Bottom|Left)$/.test(k)) {
      const side = k.slice(6);
      if (raw === "none" || raw === 0) box[`border${side}Width`] = 0;
      else {
        const m = resolveVars(raw, theme).match(/^([\d.]+)px\s+(\w+)\s+(.+)$/);
        if (m) {
          box[`border${side}Width`] = +m[1];
          box[`border${side}Color`] = cssColor(m[3], theme);
          if (m[2] !== "solid") box.borderStyle = m[2];
        }
      }
    } else if ((k === "padding" || k === "margin") && typeof raw === "string" && /\s/.test(raw.trim())) {
      const p = raw.trim().split(/\s+/).map(len);
      const four = [p[0], p[1] ?? p[0], p[2] ?? p[0], p[3] ?? p[1] ?? p[0]];
      SIDES.forEach((s, i) => (box[k + s] = four[i]));
    } else if (k === "transform") {
      const list = typeof raw === "string" ? cssTransform(raw, theme) : raw;
      if (list) box.transform = list;
    } else if (k === "flex") {
      if (raw === "none") box.flexShrink = 0;
      else {
        const p = String(raw).split(/\s+/);
        box.flexGrow = +p[0] || 0;
        box.flexShrink = p[1] === undefined ? 1 : +p[1];
        const basis = p[2] === undefined ? 0 : len(p[2]);
        if (basis !== undefined) box.flexBasis = basis;
      }
    } else if (k === "overflowY" || k === "overflowX") flags[k] = raw;
    else if (k === "overflow") (raw === "auto" || raw === "scroll" ? (flags.overflowY = raw) : (box.overflow = raw));
    else if (k === "objectFit") flags.objectFit = raw;
    else if (k === "gridTemplateColumns") flags.columns = raw;
    else if (COLORS.test(k)) box[k] = cssColor(raw, theme);
    else if (PASS.has(k)) box[k] = raw;
    else if (/^(width|height|minWidth|minHeight|maxWidth|maxHeight|top|left|right|bottom|inset|margin|padding|gap|rowGap|columnGap|borderWidth|borderRadius|flexBasis|margin\w+|padding\w+|border\w+(Width|Radius))$/.test(k)) {
      if (k === "inset") for (const s of ["top", "left", "right", "bottom"]) box[s] = len(raw);
      else {
        const v = len(raw);
        if (v !== undefined) box[k.replace("marginInline", "marginHorizontal").replace("marginBlock", "marginVertical").replace("paddingInline", "paddingHorizontal").replace("paddingBlock", "paddingVertical")] = v;
      }
    }
  }
  return { box, text, flags };
}

export function cssTransform(value, theme) {
  const out = [];
  for (const m of String(value).matchAll(/(\w+)\(([^)]*)\)/g)) {
    const args = m[2].split(",").map((a) => a.trim());
    const l = (a) => cssLength(a, theme) ?? 0;
    if (m[1] === "translate") out.push({ translateX: l(args[0]) }, { translateY: l(args[1] ?? "0") });
    else if (m[1] === "translateX" || m[1] === "translateY") out.push({ [m[1]]: l(args[0]) });
    else if (m[1] === "scale" || m[1] === "scaleX" || m[1] === "scaleY") out.push({ [m[1]]: +args[0] });
    else if (m[1].startsWith("rotate")) out.push({ [m[1]]: args[0] });
  }
  return out.length ? out : undefined;
}
