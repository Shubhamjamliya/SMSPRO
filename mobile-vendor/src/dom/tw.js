// Compiles the screens' class names into React Native styles, once per class string and theme.
// Phone width only: sm:/md:/lg: and hover: variants never apply here, as on the mobile web.
import { COMPONENT_CLASSES, CONTAINER, LEADING, RADIUS, SHADOW, TRACKING, TYPE, WEIGHT } from "../theme/theme";
import { cssColor, cssLength, withAlpha, setRem } from "./css";

const caches = new Map();
const unknown = new Set();
const STATES = new Set(["active", "disabled", "focus", "placeholder", "first", "last", "odd", "even", "checked", "peer-checked", "after", "before", "focus-within", "invalid", "peer-checked:after"]);

export function tw(className, theme) {
  if (!className) return EMPTY;
  let cache = caches.get(theme.name);
  if (!cache) caches.set(theme.name, (cache = new Map()));
  let out = cache.get(className);
  if (!out) cache.set(className, (out = compile(className, theme)));
  return out;
}

const newBag = () => ({ box: {}, text: {}, flags: {} });
export const EMPTY = { ...newBag(), states: {}, inside: [] };

// Root font size / 16 for the theme being compiled.
let k = 1;

function compile(className, theme) {
  k = setRem(theme);
  const root = { ...newBag(), states: {}, inside: [] };
  const phone = []; // max-sm: rules come after the plain ones
  const late = [];
  const tokens = cssOrder(String(className).split(/\s+/).filter(Boolean));
  for (const raw of tokens) {
    const { variants, name, important } = splitVariants(raw);
    let target = root;
    if (variants.length) {
      const list = variants.filter((v) => !/^max-(sm|md|lg|xl)$/.test(v));
      // [&_.ds-caption]:hidden styles the elements inside; they pick it up in useStyles.
      const inner = list.length === 1 && list[0].match(/^\[&[_>](?:\.([\w-]+)|(svg))\]$/);
      if (inner) { root.inside.push([inner[1] || inner[2], `${name}!`]); continue; }
      if (list.length) {
        const state = list.length === 2 && list.includes("after") && list.includes("peer-checked") ? "peer-checked:after" : list.length === 1 ? list[0] : null;
        if (!state || !STATES.has(state)) continue;
        target = root.states[state] ??= newBag();
      }
    }
    if (important) late.push([name, target]);
    else if (variants.length && target === root) phone.push(name);
    else apply(name, target, theme, theme.scopedType);
  }
  for (const name of phone) apply(name, root, theme, theme.scopedType);
  for (const [name, target] of late) apply(name, target, theme);
  finish(root, theme);
  for (const s of Object.values(root.states)) finish(s, theme);
  return root;
}

// When two classes set the same thing, the one later in Tailwind's stylesheet wins, not the one
// written last. Tailwind sorts by name, comparing digits as numbers (px-1.5 before px-2).
const DISPLAY = /^(block|contents|flex|grid|hidden|inline|inline-block|inline-flex|inline-grid|table)$/;
const groupOf = (t) => {
  if (DISPLAY.test(t)) return "display";
  if (/^(absolute|fixed|relative|static|sticky)$/.test(t)) return "position";
  return /[:!]/.test(t) ? null : t.match(/^-?((?:inset|min|max|gap)-[xywh]|[a-z]+)-/)?.[1];
};
const byName = (a, b) => {
  const x = a.match(/\d+|\D/g);
  const y = b.match(/\d+|\D/g);
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    if (x[i] === y[i]) continue;
    const n = +x[i] - +y[i];
    return Number.isNaN(n) ? (x[i] < y[i] ? -1 : 1) : n;
  }
  return x.length - y.length;
};
function cssOrder(tokens) {
  const groups = {};
  tokens.forEach((t, i) => { const g = groupOf(t); if (g) (groups[g] ??= []).push(i); });
  const out = [...tokens];
  for (const at of Object.values(groups)) {
    if (at.length < 2) continue;
    at.map((i) => tokens[i]).sort(byName).forEach((t, n) => { out[at[n]] = t; });
  }
  return out;
}

function splitVariants(token) {
  const parts = [];
  let depth = 0;
  let cur = "";
  for (const ch of token) {
    if (ch === "[" || ch === "(") depth++;
    if (ch === "]" || ch === ")") depth--;
    if (ch === ":" && depth === 0) {
      parts.push(cur);
      cur = "";
    } else cur += ch;
  }
  let important = false;
  if (cur.startsWith("!")) { important = true; cur = cur.slice(1); }
  if (cur.endsWith("!")) { important = true; cur = cur.slice(0, -1); }
  return { variants: parts, name: cur, important };
}

const num = (v) => (/^-?\d*\.?\d+$/.test(v) ? +v : undefined);

function size(v, theme) {
  if (v === "px") return 1;
  if (v === "full") return "100%";
  if (v === "auto") return "auto";
  if (v === "screen" || v === "dvh" || v === "svh") return cssLength("100vh", theme);
  if (v === "fit" || v === "min" || v === "max") return "fit";
  const n = num(v);
  if (n !== undefined) return n * 4 * k;
  const frac = v.match(/^(\d+)\/(\d+)$/);
  if (frac) return `${(frac[1] / frac[2]) * 100}%`;
  const arb = v.match(/^\[(.+)\]$/) || v.match(/^\((.+)\)$/);
  if (arb) return cssLength(arb[1].startsWith("--") ? `var(${arb[1]})` : arb[1], theme);
  return undefined;
}

export function color(v, theme) {
  let name = v;
  let alpha = 1;
  const slash = v.match(/^(.*?)\/(\[[\d.]+\]|[\d.]+)$/);
  if (slash && !/^\[.*\/.*\]$/.test(v)) {
    name = slash[1];
    alpha = slash[2].startsWith("[") ? +slash[2].slice(1, -1) : slash[2] / 100;
  }
  if (name === "transparent") return "transparent";
  if (name === "current") return "current";
  const arb = name.match(/^\[(?:color:)?(.+)\]$/);
  if (arb) {
    const c = arb[1].replace(/_/g, " ");
    return /^(#|rgb|hsl|var\(|color-mix|[a-z]+$)/.test(c) ? withAlpha(cssColor(c, theme), alpha) : undefined;
  }
  const direct = theme.colors[name];
  if (typeof direct === "string") return withAlpha(direct, alpha);
  const shade = name.match(/^([a-z]+)-(\d+)$/);
  const value = shade && theme.colors[shade[1]]?.[shade[2]];
  return value ? withAlpha(value, alpha) : undefined;
}

const PAD = { p: ["padding"], px: ["paddingHorizontal"], py: ["paddingVertical"], pt: ["paddingTop"], pb: ["paddingBottom"], pl: ["paddingLeft"], pr: ["paddingRight"], ps: ["paddingLeft"], pe: ["paddingRight"], m: ["margin"], mx: ["marginHorizontal"], my: ["marginVertical"], mt: ["marginTop"], mb: ["marginBottom"], ml: ["marginLeft"], mr: ["marginRight"], ms: ["marginLeft"], me: ["marginRight"], top: ["top"], bottom: ["bottom"], left: ["left"], right: ["right"], inset: ["top", "right", "bottom", "left"], "inset-x": ["left", "right"], "inset-y": ["top", "bottom"], w: ["width"], h: ["height"], size: ["width", "height"], "min-w": ["minWidth"], "min-h": ["minHeight"], "max-w": ["maxWidth"], "max-h": ["maxHeight"], gap: ["gap"], "gap-x": ["columnGap"], "gap-y": ["rowGap"], basis: ["flexBasis"] };
const ALIGN = { start: "flex-start", end: "flex-end", center: "center", stretch: "stretch", baseline: "baseline", between: "space-between", around: "space-around", evenly: "space-evenly", auto: "auto", normal: "flex-start" };
const CORNERS = { t: ["TopLeft", "TopRight"], b: ["BottomLeft", "BottomRight"], l: ["TopLeft", "BottomLeft"], r: ["TopRight", "BottomRight"], tl: ["TopLeft"], tr: ["TopRight"], bl: ["BottomLeft"], br: ["BottomRight"] };
const EDGES = { t: ["Top"], b: ["Bottom"], l: ["Left"], r: ["Right"], x: ["Left", "Right"], y: ["Top", "Bottom"] };
const GRADIENT_DIR = { t: "to top", b: "to bottom", l: "to left", r: "to right", tl: "to top left", tr: "to top right", bl: "to bottom left", br: "to bottom right" };
const IGNORED = /^(transition|duration|delay|ease|cursor|select|will-change|touch|overscroll|snap|scroll|backdrop|group|peer|antialiased|subpixel|appearance|outline|resize|caret|accent|no-scrollbar|scrollbar|custom-scrollbar|list|isolate|isolation|content|mix-blend|bg-blend|bg-clip|bg-cover|bg-center|bg-no-repeat|bg-repeat|align|fade-in|zoom-in|slide-in|fade-out|zoom-out|slide-out|animate-out|decoration|underline-offset|hyphens|perspective|transform|prose|box|clear|float|table-auto|table-fixed|border-collapse|border-separate|border-spacing|origin|dark|light|text-balance|text-pretty|ds-|hs-|partner-|glass-|category-|safe-area|invisible-|bg-fixed|seller-|leaflet|order-|shrink-on|font-synthesis|ring-offset|stagger|auto-rows|row-|columns-|break-inside|form-|place-|filter|grayscale|brightness|saturate|contrast|text-shadow|not-sr-only|fill-mode|repeat-|running|paused|sr$|lucide|self-|tap-|contents$|clip|inert|field-sizing|stroke-|justify-items|justify-self|content-auto|vertical)/;

function apply(name, bag, theme, scopedType) {
  const { box, text, flags } = bag;
  if (name.startsWith("backdrop-blur")) flags.frosted = true;
  if (COMPONENT_CLASSES[name]) {
    for (const t of COMPONENT_CLASSES[name].split(" ")) apply(t, bag, theme);
    return;
  }
  switch (name) {
    case "flex": case "grid": case "block": case "inline": case "inline-flex": case "inline-block": case "inline-grid": case "table": flags.display = name; return;
    case "hidden": flags.display = "none"; return;
    case "sr-only": flags.srOnly = true; return;
    case "contents": flags.display = "contents"; return;
    case "absolute": case "relative": box.position = name; flags.position = undefined; return;
    case "static": box.position = "relative"; return;
    case "fixed": case "sticky": flags.position = name; return;
    case "flex-col": box.flexDirection = "column"; return;
    case "flex-col-reverse": box.flexDirection = "column-reverse"; return;
    case "flex-row": box.flexDirection = "row"; return;
    case "flex-row-reverse": box.flexDirection = "row-reverse"; return;
    case "flex-wrap": box.flexWrap = "wrap"; return;
    case "flex-nowrap": box.flexWrap = "nowrap"; return;
    case "flex-1": flags.flex = 1; return;
    case "flex-auto": box.flexGrow = 1; box.flexShrink = 1; return;
    case "flex-none": box.flexGrow = 0; box.flexShrink = 0; return;
    case "grow": case "flex-grow": box.flexGrow = 1; return;
    case "shrink": case "flex-shrink": box.flexShrink = 1; return;
    case "overflow-hidden": box.overflow = "hidden"; flags.overflowX = flags.overflowY = undefined; return;
    case "overflow-visible": box.overflow = "visible"; return;
    case "overflow-auto": case "overflow-y-auto": case "overflow-y-scroll": case "overflow-scroll": flags.overflowY = "auto"; return;
    case "overflow-x-auto": case "overflow-x-scroll": flags.overflowX = "auto"; return;
    case "overflow-x-hidden": case "overflow-y-hidden": case "overflow-clip": case "overflow-x-clip": return;
    case "truncate": flags.lines = 1; return;
    case "whitespace-nowrap": flags.nowrap = true; return;
    case "whitespace-normal": flags.nowrap = false; return;
    case "whitespace-pre-wrap": case "whitespace-pre-line": case "whitespace-pre": flags.pre = true; return;
    case "break-words": case "break-all": case "break-normal": case "wrap-break-word": return;
    case "uppercase": case "lowercase": case "capitalize": text.textTransform = name; return;
    case "normal-case": text.textTransform = "none"; return;
    case "italic": text.fontStyle = "italic"; return;
    case "not-italic": text.fontStyle = "normal"; return;
    case "underline": case "line-through": text.textDecorationLine = name; return;
    case "no-underline": text.textDecorationLine = "none"; return;
    case "tabular-nums": case "lining-nums": text.fontVariant = ["tabular-nums"]; return;
    case "pointer-events-none": flags.pointerEvents = "none"; return;
    case "pointer-events-auto": flags.pointerEvents = "auto"; return;
    case "invisible": box.opacity = 0; flags.pointerEvents = "none"; return;
    case "visible": box.opacity = 1; return;
    case "object-cover": case "object-contain": case "object-fill": case "object-none": case "object-scale-down": flags.objectFit = name.slice(7); return;
    case "border-dashed": case "border-dotted": case "border-solid": box.borderStyle = name.slice(7); return;
    case "border-none": box.borderWidth = 0; return;
    case "divide-y": flags.divideY = 1; return;
    case "divide-x": flags.divideX = 1; return;
    case "divide-none": flags.divideY = flags.divideX = undefined; return;
    case "ring": flags.ring = 1; return;
    case "ring-inset": flags.ringInset = true; return;
    case "shadow-inner": flags.shadowRaw = "inset 0px 2px 4px rgba(0,0,0,0.05)"; return;
    case "font-mono": text.fontFamily = "monospace"; return;
    case "font-sans": case "font-poppins": case "font-outfit": case "font-body": case "font-inter": text.fontFamily = theme.fontBody; return;
    case "font-heading": case "font-display": text.fontFamily = theme.fontHeading; return;
    case "aspect-square": box.aspectRatio = 1; return;
    case "aspect-video": box.aspectRatio = 16 / 9; return;
    case "mesh-gradient-light": box.backgroundColor = "#fdfdfd"; return;
    case "object-top": case "object-center": case "object-bottom": flags.objectPosition = name.slice(7); return;
    case "animate-in": flags.animate ??= "fade"; return;
  }
  if (name.startsWith("animate-")) { flags.animate = name.slice(8); return; }
  if (name.startsWith("slide-in-from-bottom")) { flags.animate = "slide-up"; return; }
  if (name.startsWith("slide-in-from-right")) { flags.animate = "slide-left"; return; }
  if (name.startsWith("zoom-in")) { flags.animate = "zoom"; return; }

  const neg = name.startsWith("-");
  const body = neg ? name.slice(1) : name;
  const m = body.match(/^((?:inset|min|max|gap)-[xywh]|[a-z]+)-(.+)$/);
  if (!m) {
    if (body === "border") { box.borderWidth = 1; return; }
    if (body === "rounded") { box.borderRadius = RADIUS[""] * k; return; }
    if (body === "shadow") { flags.shadow = SHADOW[""]; return; }
    if (!IGNORED.test(name)) miss(name);
    return;
  }
  const [, key, val] = m;

  if (PAD[key]) {
    if ((key === "max-w" || key === "w" || key === "min-w" || key === "basis") && CONTAINER[val]) { for (const p of PAD[key]) box[p] = CONTAINER[val] * k; return; }
    if (val === "none") { for (const k of PAD[key]) delete box[k]; return; }
    let v = size(val, theme);
    if (v === "fit") { flags.fit = true; return; }
    if (v === undefined) { if (val === "prose") { box.maxWidth = 640; } else if (!/^\[/.test(val) && !IGNORED.test(name)) miss(name); return; }
    if (val === "screen" && key.endsWith("w")) v = cssLength("100vw", theme);
    if ((key === "min-h" || key === "h") && val === "screen") flags.fullHeight = true;
    if (/^(min-h|h)$/.test(key) && /^\[100d?vh\]$/.test(val)) flags.fullHeight = true;
    if (neg) v = typeof v === "string" ? `-${v}` : -v;
    if (key === "mx" && v === "auto") { flags.centerX = true; return; }
    for (const k of PAD[key]) box[k] = v;
    return;
  }

  switch (key) {
    case "bg": {
      const dir = val.match(/^(?:gradient|linear)-to-([a-z]+)$/);
      if (dir) { flags.gradient = GRADIENT_DIR[dir[1]]; return; }
      if (val === "none") { flags.gradient = undefined; return; }
      const arb = val.match(/^\[(.+)\]$/);
      if (arb && /gradient\(/.test(arb[1])) { box.backgroundImage = arb[1].replace(/_/g, " "); return; }
      const c = color(val, theme);
      if (c) { box.backgroundColor = c; return; }
      break;
    }
    case "from": case "via": case "to": {
      if (/^[\d.]+%$/.test(val)) return;
      const c = color(val, theme);
      if (c) { flags[key] = c; return; }
      break;
    }
    case "text": {
      if (ALIGN[val] && val !== "baseline") { text.textAlign = val === "start" ? "left" : val === "end" ? "right" : val; return; }
      if (val === "left" || val === "right" || val === "justify") { text.textAlign = val; return; }
      const t = val.match(/^([a-z0-9]+)(?:\/(.+))?$/);
      if (t && TYPE[t[1]]) {
        if (scopedType?.[t[1]]) { [text.fontSize, text.lineHeight] = scopedType[t[1]]; text.leading = undefined; flags.leadingSet = flags.typeSet = true; return; }
        text.fontSize = TYPE[t[1]][0] * k;
        if (flags.typeSet) { flags.leadingSet = false; }
        if (!flags.leadingSet) { text.leading = TYPE[t[1]][1]; text.lineHeight = undefined; }
        if (t[2]) setLeading(t[2], text, flags, theme);
        return;
      }
      const arb = val.match(/^\[(?:length:)?([\d.]+(?:px|rem|em|vw)|clamp\(.+\)|calc\(.+\))\](?:\/(.+))?$/);
      if (arb && scopedType && flags.typeSet) return;
      if (arb) { text.fontSize = cssLength(arb[1], theme); if (arb[2]) setLeading(arb[2], text, flags, theme); return; }
      const c = color(val, theme);
      if (c) { if (c !== "current") text.color = c; return; }
      break;
    }
    case "font": {
      if (WEIGHT[val]) { text.fontWeight = WEIGHT[val]; return; }
      const arb = val.match(/^\[(\d+)\]$/);
      if (arb) { text.fontWeight = +arb[1]; return; }
      const fam = val.match(/^\['?([\w ]+?)'?(?:,.*)?\]$/);
      if (fam) { text.fontFamily = fam[1].replace(/_/g, " "); return; }
      break;
    }
    case "leading": if (!flags.typeSet || !scopedType) setLeading(val, text, flags, theme); return;
    case "tracking": {
      if (TRACKING[val] !== undefined) { text.tracking = neg ? -TRACKING[val] : TRACKING[val]; return; }
      const arb = val.match(/^\[(-?[\d.]+)(em|px|rem)\]$/);
      if (arb) { if (arb[2] === "em") text.tracking = +arb[1]; else text.letterSpacing = +arb[1] * (arb[2] === "rem" ? 16 * k : 1); return; }
      break;
    }
    case "rounded": {
      const c = val.match(/^(tl|tr|bl|br|t|b|l|r)(?:-(.+))?$/);
      const rv = c ? c[2] ?? "" : val;
      const r = RADIUS[rv] === undefined ? size(rv, theme) : rv === "full" ? RADIUS.full : RADIUS[rv] * k;
      if (r === undefined) break;
      if (c) for (const corner of CORNERS[c[1]]) box[`border${corner}Radius`] = r;
      else box.borderRadius = r;
      return;
    }
    case "border": {
      const e = val.match(/^([tblrxy])(?:-(.+))?$/);
      const edges = e ? EDGES[e[1]] : [""];
      const ev = e ? e[2] ?? "1" : val;
      const w = num(ev) ?? (/^\[[\d.]+px\]$/.test(ev) ? parseFloat(ev.slice(1)) : undefined);
      if (w !== undefined) { for (const s of edges) box[`border${s}Width`] = w; return; }
      const c = color(ev, theme);
      if (c) { for (const s of edges) box[`border${s}Color`] = c === "current" ? undefined : c; return; }
      break;
    }
    case "divide": {
      const w = val.match(/^([xy])-(\d+)$/);
      if (w) { flags[w[1] === "y" ? "divideY" : "divideX"] = +w[2]; return; }
      if (val === "dashed" || val === "solid") { flags.divideStyle = val; return; }
      const c = color(val, theme);
      if (c) { flags.divideColor = c; return; }
      break;
    }
    case "ring": {
      const w = num(val);
      if (w !== undefined) { flags.ring = w; return; }
      if (/^\[[\d.]+px\]$/.test(val)) { flags.ring = parseFloat(val.slice(1)); return; }
      if (val.startsWith("offset")) return;
      const c = color(val, theme);
      if (c) { flags.ringColor = c; return; }
      break;
    }
    case "shadow": {
      if (SHADOW[val]) { flags.shadow = SHADOW[val]; return; }
      const arb = val.match(/^\[(.+)\]$/);
      if (arb && /\d/.test(arb[1]) && !/^(#|rgb)/.test(arb[1])) { flags.shadowRaw = arb[1].replace(/_/g, " ").replace(/rgba?\([^)]*\)|var\([^)]*\)/g, (c) => cssColor(c, theme) || c); return; }
      const c = color(val, theme);
      if (c) { flags.shadowColor = c; return; }
      break;
    }
    case "opacity": box.opacity = val.startsWith("[") ? +val.slice(1, -1) : val / 100; return;
    case "z": { const z = num(val) ?? num(val.slice(1, -1)); if (z !== undefined) box.zIndex = neg ? -z : z; return; }
    case "items": box.alignItems = ALIGN[val]; return;
    case "justify": if (ALIGN[val]) box.justifyContent = ALIGN[val]; return;
    case "content": if (ALIGN[val]) box.alignContent = ALIGN[val]; return;
    case "self": box.alignSelf = ALIGN[val]; return;
    case "place": if (val === "items-center" || val === "content-center") { box.alignItems = "center"; box.justifyContent = "center"; } return;
    case "grow": box.flexGrow = num(val) ?? 1; return;
    case "shrink": box.flexShrink = num(val) ?? 1; return;
    case "flex": {
      const g = val.match(/^(grow|shrink)-(\d+)$/);
      if (g) { box[g[1] === "grow" ? "flexGrow" : "flexShrink"] = +g[2]; return; }
      const n = num(val) ?? num(val.match(/^\[([\d.]+)\]$/)?.[1] ?? "");
      if (n !== undefined) { flags.flex = n; return; }
      const arb = val.match(/^\[([\d.]+)_([\d.]+)_(.+)\]$/);
      if (arb) { box.flexGrow = +arb[1]; box.flexShrink = +arb[2]; const b = cssLength(arb[3], theme); if (b !== undefined) box.flexBasis = b; return; }
      break;
    }
    case "space": {
      const s = val.match(/^([xy])-(.+)$/);
      const v = s && size(s[2], theme);
      if (typeof v === "number") { flags[s[1] === "y" ? "spaceY" : "spaceX"] = neg ? -v : v; return; }
      if (s && s[2] === "reverse") return;
      break;
    }
    case "grid": {
      const c = val.match(/^cols-(.+)$/);
      if (c) { flags.columns = num(c[1]) ?? (c[1] === "none" ? 1 : c[1].replace(/^\[|\]$/g, "").replace(/_/g, " ")); return; }
      return;
    }
    case "col": { const s = val.match(/^span-(.+)$/); if (s) flags.colSpan = s[1] === "full" ? 99 : +s[1]; return; }
    case "line": { const c = val.match(/^clamp-(\d+|none)$/); if (c) { flags.lines = c[1] === "none" ? undefined : +c[1]; return; } break; }
    case "translate": {
      const t = val.match(/^([xy])-(.+)$/);
      const v = t && size(t[2], theme);
      if (v !== undefined && v !== null) { (flags.transform ??= {})[t[1] === "x" ? "translateX" : "translateY"] = neg ? (typeof v === "string" ? `-${v}` : -v) : v; return; }
      break;
    }
    case "rotate": { const d = num(val) ?? parseFloat(val.replace("[", "")); (flags.transform ??= {}).rotate = `${neg ? -d : d}deg`; return; }
    case "scale": {
      const s = val.match(/^(?:([xy])-)?(.+)$/);
      const v = s[2].startsWith("[") ? +s[2].slice(1, -1) : s[2] / 100;
      (flags.transform ??= {})[s[1] ? `scale${s[1].toUpperCase()}` : "scale"] = v;
      return;
    }
    case "aspect": { const a = val.replace(/[[\]]/g, "").split("/"); const r = a.length === 2 ? a[0] / a[1] : +a[0]; if (r) { box.aspectRatio = r; return; } break; }
    case "fill": { const c = val === "none" ? "none" : color(val, theme); if (c) { flags.fill = c; return; } break; }
    case "stroke": { const n = num(val) ?? num(val.slice(1, -1)); if (n !== undefined) { flags.strokeWidth = n; return; } const c = color(val, theme); if (c) { text.color = c === "current" ? text.color : c; } return; }
    case "blur": { const b = val.startsWith("[") ? cssLength(val.slice(1, -1), theme) : { none: 0, xs: 4, sm: 8, "": 8, md: 12, lg: 16, xl: 24, "2xl": 40, "3xl": 64 }[val]; if (b) box.filter = [{ blur: b }]; return; }
    case "drop": return;
    case "placeholder": { const c = color(val, theme); if (c) { flags.placeholderColor = c; return; } break; }
    case "order": return;
  }
  if (!IGNORED.test(name)) miss(name);
}

function setLeading(val, text, flags, theme) {
  flags.leadingSet = true;
  if (LEADING[val] !== undefined) { text.leading = LEADING[val]; text.lineHeight = undefined; return; }
  const n = num(val);
  if (n !== undefined) { text.lineHeight = n * 4 * k; text.leading = undefined; return; }
  const arb = val.match(/^\[(.+)\]$/)?.[1];
  if (arb && num(arb) !== undefined) { text.leading = +arb; text.lineHeight = undefined; }
  else if (arb) { text.lineHeight = cssLength(arb, theme); text.leading = undefined; }
}

function finish(bag, theme) {
  const { box, flags } = bag;
  if (flags.gradient && (flags.from || flags.to)) {
    const clear = (c) => (c ? withAlpha(c, 0.001) : "transparent");
    const stops = [flags.from || clear(flags.via || flags.to), flags.via, flags.to || clear(flags.via || flags.from)].filter(Boolean);
    box.backgroundImage = `linear-gradient(${flags.gradient}, ${stops.join(", ")})`;
  }
  // Frosted bars: without a blur the page would show through, so an almost solid bar is solid.
  if (flags.frosted && (flags.position === "sticky" || flags.position === "fixed")) {
    const m = String(box.backgroundColor || "").match(/^rgba\((\d+), ?(\d+), ?(\d+), ?([\d.]+)\)$/);
    if (m && +m[4] >= 0.75 && +m[1] > 128) box.backgroundColor = `rgb(${m[1]}, ${m[2]}, ${m[3]})`;
  }
  const shadows = [];
  if (flags.ring) shadows.push(`${flags.ringInset ? "inset " : ""}0px 0px 0px ${flags.ring}px ${flags.ringColor || theme.colors.ring}`);
  if (flags.shadow) for (const [x, y, b, s, a] of flags.shadow) shadows.push(`${x}px ${y}px ${b}px ${s}px ${flags.shadowColor || `rgba(0,0,0,${a})`}`);
  if (flags.shadowRaw) shadows.push(flags.shadowRaw);
  if (shadows.length) box.boxShadow = shadows.join(", ");
  else if (flags.shadow) box.boxShadow = undefined;
  if (flags.transform) box.transform = Object.entries(flags.transform).map(([k, v]) => ({ [k]: v }));
  for (const k of ["borderWidth", "borderTopWidth", "borderBottomWidth", "borderLeftWidth", "borderRightWidth"]) {
    if (box[k] && !box.borderColor) { box.borderColor = theme.colors.border; break; }
  }
  for (const k in box) if (box[k] === undefined) delete box[k];
  for (const k in bag.text) if (bag.text[k] === undefined) delete bag.text[k];
}

function miss(name) {
  if (__DEV__ && /[-[]/.test(name) && !unknown.has(name)) {
    unknown.add(name);
    console.log(`[tw] no native style for "${name}"`);
  }
}
