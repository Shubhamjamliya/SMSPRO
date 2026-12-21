// The one theme file: every colour, font, radius, type size and shadow in the app.
// Sources: Frontend/src/shared/styles/{global,partner-theme,design-system}.css and
// Frontend/src/modules/homeService/styles/*.css. Class names in the screens ("bg-orange-500",
// "rounded-2xl") are resolved against these tables by src/dom/tw.js.
import { createContext, useContext } from "react";

const palette = {
  red: { 50: "#fef2f2", 100: "#ffe2e2", 200: "#ffc9c9", 300: "#ffa2a2", 400: "#ff6467", 500: "#fb2c36", 600: "#e7000b", 700: "#c10007", 800: "#9f0712", 900: "#82181a", 950: "#460809" },
  orange: { 50: "#FFF3EB", 100: "#FFE1CC", 200: "#ffd6a7", 300: "#ffb86a", 400: "#ff8904", 500: "#FF6A00", 600: "#E85D04", 700: "#C74D00", 800: "#9f2d00", 900: "#7e2a0c", 950: "#441306" },
  amber: { 50: "#fffbeb", 100: "#fef3c6", 200: "#fee685", 300: "#ffd230", 400: "#ffb900", 500: "#fe9a00", 600: "#e17100", 700: "#bb4d00", 800: "#973c00", 900: "#7b3306", 950: "#461901" },
  yellow: { 50: "#fefce8", 100: "#fef9c2", 200: "#fff085", 300: "#ffdf20", 400: "#fdc700", 500: "#f0b100", 600: "#d08700", 700: "#a65f00", 800: "#894b00", 900: "#733e0a", 950: "#432004" },
  lime: { 50: "#f7fee7", 100: "#ecfcca", 200: "#d8f999", 300: "#bbf451", 400: "#9ae600", 500: "#7ccf00", 600: "#5ea500", 700: "#497d00", 800: "#3c6300", 900: "#35530e", 950: "#192e03" },
  green: { 50: "#F0FDF4", 100: "#DCFCE7", 200: "#b9f8cf", 300: "#7bf1a8", 400: "#05df72", 500: "#22C55E", 600: "#16A34A", 700: "#008236", 800: "#016630", 900: "#0d542b", 950: "#032e15" },
  emerald: { 50: "#ecfdf5", 100: "#d0fae5", 200: "#a4f4cf", 300: "#5ee9b5", 400: "#00d492", 500: "#00bc7d", 600: "#009966", 700: "#007a55", 800: "#006045", 900: "#004f3b", 950: "#002c22" },
  teal: { 50: "#f0fdfa", 100: "#cbfbf1", 200: "#96f7e4", 300: "#46ecd5", 400: "#00d5be", 500: "#00bba7", 600: "#009689", 700: "#00786f", 800: "#005f5a", 900: "#0b4f4a", 950: "#022f2e" },
  cyan: { 50: "#ecfeff", 100: "#cefafe", 200: "#a2f4fd", 300: "#53eafd", 400: "#00d3f2", 500: "#00b8db", 600: "#0092b8", 700: "#007595", 800: "#005f78", 900: "#104e64", 950: "#053345" },
  sky: { 50: "#f0f9ff", 100: "#dff2fe", 200: "#b8e6fe", 300: "#74d4ff", 400: "#00bcff", 500: "#00a6f4", 600: "#0084d1", 700: "#0069a8", 800: "#00598a", 900: "#024a70", 950: "#052f4a" },
  blue: { 50: "#eff6ff", 100: "#dbeafe", 200: "#bedbff", 300: "#8ec5ff", 400: "#51a2ff", 500: "#2b7fff", 600: "#155dfc", 700: "#1447e6", 800: "#193cb8", 900: "#1c398e", 950: "#162456" },
  indigo: { 50: "#eef2ff", 100: "#e0e7ff", 200: "#c6d2ff", 300: "#a3b3ff", 400: "#7c86ff", 500: "#615fff", 600: "#4f39f6", 700: "#432dd7", 800: "#372aac", 900: "#312c85", 950: "#1e1a4d" },
  violet: { 50: "#f5f3ff", 100: "#ede9fe", 200: "#ddd6ff", 300: "#c4b4ff", 400: "#a684ff", 500: "#8e51ff", 600: "#7f22fe", 700: "#7008e7", 800: "#5d0ec0", 900: "#4d179a", 950: "#2f0d68" },
  purple: { 50: "#faf5ff", 100: "#f3e8ff", 200: "#e9d4ff", 300: "#dab2ff", 400: "#c27aff", 500: "#ad46ff", 600: "#9810fa", 700: "#8200db", 800: "#6e11b0", 900: "#59168b", 950: "#3c0366" },
  fuchsia: { 50: "#fdf4ff", 100: "#fae8ff", 200: "#f6cfff", 300: "#f4a8ff", 400: "#ed6aff", 500: "#e12afb", 600: "#c800de", 700: "#a800b7", 800: "#8a0194", 900: "#721378", 950: "#4b004f" },
  pink: { 50: "#fdf2f8", 100: "#fce7f3", 200: "#fccee8", 300: "#fda5d5", 400: "#fb64b6", 500: "#f6339a", 600: "#e60076", 700: "#c6005c", 800: "#a3004c", 900: "#861043", 950: "#510424" },
  rose: { 50: "#fff1f2", 100: "#ffe4e6", 200: "#ffccd3", 300: "#ffa1ad", 400: "#ff637e", 500: "#ff2056", 600: "#ec003f", 700: "#c70036", 800: "#a50036", 900: "#8b0836", 950: "#4d0218" },
  slate: { 50: "#f8fafc", 100: "#f1f5f9", 200: "#e2e8f0", 300: "#cad5e2", 400: "#90a1b9", 500: "#62748e", 600: "#45556c", 700: "#314158", 800: "#1d293d", 900: "#0f172b", 950: "#020618" },
  gray: { 50: "#f9fafb", 100: "#f3f4f6", 200: "#e5e7eb", 300: "#d1d5dc", 400: "#99a1af", 500: "#6a7282", 600: "#4a5565", 700: "#364153", 800: "#1e2939", 900: "#101828", 950: "#030712" },
  zinc: { 50: "#fafafa", 100: "#f4f4f5", 200: "#e4e4e7", 300: "#d4d4d8", 400: "#9f9fa9", 500: "#71717b", 600: "#52525c", 700: "#3f3f46", 800: "#27272a", 900: "#18181b", 950: "#09090b" },
  neutral: { 50: "#fafafa", 100: "#f5f5f5", 200: "#e5e5e5", 300: "#d4d4d4", 400: "#a1a1a1", 500: "#737373", 600: "#525252", 700: "#404040", 800: "#262626", 900: "#171717", 950: "#0a0a0a" },
  stone: { 50: "#fafaf9", 100: "#f5f5f4", 200: "#e7e5e4", 300: "#d6d3d1", 400: "#a6a09b", 500: "#79716b", 600: "#57534d", 700: "#44403b", 800: "#292524", 900: "#1c1917", 950: "#0c0a09" },
  brand: { 50: "#EAF4EA", 100: "#D0E5D0", 200: "#A2CBA2", 300: "#73B073", 400: "#2E7D32", 500: "#256428", 600: "#1D4F20", 700: "#153917", 800: "#0C240E", 900: "#040E05", 950: "#010401" },
};

const ramp = (text) => Object.fromEntries(text.split(" ").map((c, i) => [[50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950][i], c]));

// Restaurant + seller panels: white, gold and black (partner-theme.css).
const GOLD = ramp("#FBF7EC #F5EBCF #EBD69E #D9B85E #C49A35 #9E7620 #84621A #6A4E14 #523C10 #3B2B0B #241A07");
const GREY = ramp("#FAFAFA #F5F5F5 #E5E5E5 #D4D4D4 #A3A3A3 #737373 #525252 #404040 #262626 #171717 #0A0A0A");
const BLACK = ramp("#FAFAFA #F2F2F2 #E2E2E2 #C8C8C8 #8A8A8A #2B2B2B #171717 #111111 #0B0B0B #050505 #000000");
const partnerPalette = { ...palette };
for (const c of ["orange", "amber", "yellow", "purple", "pink", "fuchsia", "teal", "lime"]) partnerPalette[c] = GOLD;
for (const c of ["gray", "slate"]) partnerPalette[c] = GREY;
for (const c of ["blue", "sky", "indigo", "violet", "cyan"]) partnerPalette[c] = BLACK;

const semantic = {
  white: "#ffffff",
  black: "#000000",
  background: "#FFFFFF",
  foreground: "#0F172A",
  card: "#F8FAFC",
  "card-foreground": "#0F172A",
  popover: "#FFFFFF",
  "popover-foreground": "#0F172A",
  primary: "#FF6A00",
  "primary-hover": "#E85D04",
  "primary-dark": "#C74D00",
  "primary-foreground": "#FFFFFF",
  "primary-orange": "#FF6A00",
  secondary: "#0F172A",
  "secondary-light": "#1E293B",
  "secondary-foreground": "#FF6A00",
  muted: "#F8FAFC",
  "muted-foreground": "#64748B",
  accent: "#FF8C42",
  "accent-foreground": "#FFFFFF",
  "accent-green": "#22C55E",
  destructive: "#EF4444",
  border: "#E2E8F0",
  input: "#E2E8F0",
  ring: "#FF6A00",
  "page-bg": "#FFFFFF",
  "orange-tint": "#FFF3EB",
  "green-tint": "#F0FDF4",
  "text-dark": "#0F172A",
  "text-muted": "#64748B",
  "text-subtle": "#94A3B8",
  "hs-brand": "#FF6A00",
  "hs-brand-light": "#E85D04",
  "hs-brand-dark": "#E85D04",
  "hs-dark-text": "#1F2937",
  "hs-secondary-text": "#6B7280",
  "hs-muted-text": "#9CA3AF",
  "hs-light-bg": "#FFFFFF",
  "hs-surface": "#FFFFFF",
  "hs-card-bg": "#F8F9FA",
  "hs-border-color": "#E5E7EB",
  "hs-divider": "#F1F5F9",
  "hs-success": "#22C55E",
  "hs-warning": "#F59E0B",
  "hs-error": "#EF4444",
  "hs-info": "#3B82F6",
};

// Android ignores fontWeight with bundled fonts, so weight picks the family name.
const family = (name, weights) => {
  const steps = Object.keys(weights).map(Number);
  const out = {};
  for (let w = 100; w <= 900; w += 100) {
    const nearest = steps.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a));
    out[w] = `${name}_${nearest}${weights[nearest]}`;
  }
  return out;
};
const FULL = { 400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold", 800: "ExtraBold", 900: "Black" };
const NO_BLACK = { 400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold", 800: "ExtraBold" };
export const FONTS = {
  Inter: family("Inter", FULL),
  Manrope: family("Manrope", { 500: "Medium", 600: "SemiBold", 700: "Bold", 800: "ExtraBold" }),
  Outfit: family("Outfit", FULL),
  Figtree: family("Figtree", NO_BLACK),
  "Bricolage Grotesque": family("BricolageGrotesque", { 500: "Medium", 600: "SemiBold", 700: "Bold", 800: "ExtraBold" }),
};

const hsVars = {
  "--hs-brand": "#FF6A00", "--hs-primary": "#FF6A00", "--hs-primary-hover": "#E85D04", "--hs-primary-dark": "#C74D00",
  "--hs-background": "#FFFFFF", "--hs-surface": "#FFFFFF", "--hs-card-bg": "#F8F9FA", "--hs-text-primary": "#1F2937",
  "--hs-text-secondary": "#6B7280", "--hs-text-muted": "#9CA3AF", "--hs-border": "#E5E7EB", "--hs-divider": "#F1F5F9",
  "--hs-success": "#22C55E", "--hs-warning": "#F59E0B", "--hs-error": "#EF4444", "--hs-info": "#3B82F6",
};

const base = {
  name: "base",
  colors: { ...palette, ...semantic },
  vars: { ...hsVars },
  fontBody: "Inter",
  fontHeading: "Manrope",
  headingWeight: { h1: 700, h2: 700, h3: 600, h4: 600, h5: 600, h6: 600 },
  buttonWeight: 600,
  labelWeight: 500,
};

const partner = {
  ...base,
  name: "partner",
  colors: { ...partnerPalette, ...semantic, primary: GOLD[500], "primary-hover": GOLD[600], ring: GOLD[500] },
  fontBody: "Figtree",
  fontHeading: "Bricolage Grotesque",
  headingWeight: { h1: 400, h2: 400, h3: 400, h4: 400, h5: 400, h6: 400 },
  headingFamilyTags: ["h1", "h2", "h3"],
  buttonWeight: 400,
  labelWeight: 400,
};

// Sign-in, sign-up and other pages sit outside the panel: partner colours and Figtree, but the app's own headings and buttons.
const outside = { fontHeading: base.fontHeading, headingFamilyTags: undefined, headingWeight: base.headingWeight, buttonWeight: 600, buttonFamily: "Inter", labelWeight: 500 };
const partnerAuth = { ...partner, ...outside, name: "partner-auth" };

// Inside the seller layout (.seller-theme-scope in global.css) the brand is orange again, the small
// text sizes are a step larger, and buttons are at least 44px high.
const SELLER_TINT = (c) => ({ ...c, 50: "#F8FAFC", 100: "#E2E8F0" });
const SELLER_ORANGE = { 50: "#FFF3EB", 100: "#FFE1CC", 200: "#FFC499", 300: "#FFA666", 400: "#FF8933", 500: "#FF6A00", 600: "#E85D04", 700: "#C74D00", 800: "#A33E00", 900: "#803000", 950: "#000000" };
const has = (className, name) => new RegExp(`(^|\\s)${name}(\\s|$)`).test(className);
const seller = {
  ...partner,
  name: "seller",
  colors: { ...partner.colors, primary: "#FF6A00", blue: SELLER_ORANGE, indigo: SELLER_ORANGE, slate: SELLER_TINT(GREY), gray: SELLER_TINT(GREY), neutral: SELLER_TINT(palette.neutral) },
  // font size, line height
  scopedType: { xs: [13, 18], sm: [15, 22], base: [17, 24] },
  /** The scope's element rules, as the utilities they amount to. */
  scoped(className, tag, style) {
    let extra = "";
    if (tag === "button" && style?.height === undefined && !/(^|\s)(min-h-0|h-(fit|auto|\d|1[012]))(\s|$)/.test(className)) extra += " min-h-11!";
    const dark = tag === "button" ? ["bg-slate-900", "bg-black", "bg-slate-800"] : tag === "a" ? ["bg-slate-900", "bg-black"] : tag === "span" || tag === "div" ? ["bg-slate-900"] : [];
    if (dark.some((c) => has(className, c))) extra += tag === "div" && /fixed|backdrop|absolute/.test(className) ? " bg-[rgba(15,23,42,0.4)]!" : " bg-[#FF6A00]! text-white!";
    return extra;
  },
};

// The provider panel is drawn on a 15px root font.
const provider = { ...base, name: "provider", rem: 15,
  // .hs-root h1-h6 in home-service.css is outside every cascade layer, so it beats the font classes.
  headingFixed: { fontWeight: 600, letterSpacing: "0.01em" }, fontHeading: "Outfit", headingWeight: { h1: 600, h2: 600, h3: 600, h4: 600, h5: 600, h6: 600 } };

export const THEMES = { base, partner, seller, "partner-auth": partnerAuth, "seller-auth": { ...seller, ...outside, name: "seller-auth" }, provider, contractor: { ...base, name: "contractor" } };

export const RADIUS = { none: 0, xs: 2, sm: 6, "": 4, md: 8, lg: 10, xl: 14, "2xl": 24, "3xl": 32, "4xl": 32, full: 9999 };

// [font size, line-height ratio]
export const TYPE = {
  xs: [12, 1 / 0.75], sm: [14, 1.25 / 0.875], base: [16, 1.5], lg: [18, 1.75 / 1.125], xl: [20, 1.4], "2xl": [24, 2 / 1.5],
  "3xl": [30, 1.2], "4xl": [36, 2.5 / 2.25], "5xl": [48, 1], "6xl": [60, 1], "7xl": [72, 1], "8xl": [96, 1],
};
export const TRACKING = { tighter: -0.05, tight: -0.025, normal: 0, wide: 0.025, wider: 0.05, widest: 0.1 };
export const LEADING = { none: 1, tight: 1.25, snug: 1.375, normal: 1.5, relaxed: 1.625, loose: 2 };
export const WEIGHT = { thin: 100, extralight: 200, light: 300, normal: 400, medium: 500, semibold: 600, bold: 700, extrabold: 800, black: 900 };
export const CONTAINER = { "3xs": 256, "2xs": 288, xs: 320, sm: 384, md: 448, lg: 512, xl: 576, "2xl": 672, "3xl": 768, "4xl": 896, "5xl": 1024, "6xl": 1152, "7xl": 1280 };
// [x, y, blur, spread, alpha]
export const SHADOW = {
  "2xs": [[0, 1, 0, 0, 0.05]],
  xs: [[0, 1, 2, 0, 0.05]],
  sm: [[0, 1, 3, 0, 0.1], [0, 1, 2, -1, 0.1]],
  "": [[0, 1, 3, 0, 0.1], [0, 1, 2, -1, 0.1]],
  md: [[0, 4, 6, -1, 0.1], [0, 2, 4, -2, 0.1]],
  lg: [[0, 10, 15, -3, 0.1], [0, 4, 6, -4, 0.1]],
  xl: [[0, 20, 25, -5, 0.1], [0, 8, 10, -6, 0.1]],
  "2xl": [[0, 25, 50, -12, 0.25]],
  premium: [[0, 10, 40, -10, 0.1]],
  soft: [[0, 4, 20, -2, 0.05]],
  none: [],
};

// Named component classes from the web stylesheets, written as utilities. (.partner-card and
// .glass-card are left out: a broken comment in partner-theme.css keeps the web from applying them.)
export const COMPONENT_CLASSES = {
  "ds-h1": "text-[20px] leading-[28px] font-bold text-gray-900 tracking-tight",
  "ds-h2": "text-[18px] leading-[28px] font-semibold text-gray-900 tracking-tight",
  "ds-h3": "text-base font-semibold text-gray-900",
  "ds-h4": "text-sm font-semibold text-gray-900",
  "ds-body": "text-xs text-gray-700",
  "ds-body-sm": "text-[11px] leading-[16px] text-gray-600",
  "ds-caption": "text-[10px] leading-[14px] text-gray-500 uppercase tracking-wider font-semibold",
  "ds-label": "text-xs font-medium text-gray-700",
  "ds-description": "text-xs text-gray-500",
  "ds-stat-large": "text-3xl font-bold text-gray-900 tracking-tight",
  "ds-stat-medium": "text-2xl font-bold text-gray-900 tracking-tight",
  "ds-stat-small": "text-xl font-bold text-gray-900 tracking-tight",
  "ds-card": "bg-white rounded-[8px] border border-gray-100 shadow-xs",
  "ds-stat-card": "bg-white rounded-[8px] border border-gray-100 shadow-xs p-4",
  "ds-grid-stats": "grid grid-cols-1 gap-4",
  "ds-grid-cards": "grid grid-cols-1 gap-5",
  "ds-section-spacing": "flex flex-col gap-6",
  "ds-content-spacing": "flex flex-col gap-4",
  "ds-tight-spacing": "flex flex-col gap-3",
  "ds-page-header": "flex flex-col gap-3 mb-6",
  "ds-page-title-group": "flex flex-col gap-1",
  "ds-page-actions": "flex items-center gap-2",
  "ds-table": "w-full text-xs",
  "ds-table-header": "bg-gray-50 border-b border-gray-200",
  "ds-table-header-cell": "py-2.5 px-4 text-left text-[10px] leading-[14px] font-semibold text-gray-600 uppercase tracking-wider",
  "ds-table-cell": "py-3 px-4 text-xs text-gray-700",
  "ds-table-row": "border-b border-gray-100",
  "ds-badge": "inline-flex items-center py-0.5 px-2 rounded-[6px] text-[10px] leading-[14px] font-semibold",
  "ds-stat-card-icon": "p-2 rounded-[8px] shadow-xs",
  "ds-stat-card-trend": "flex items-center text-[10px] leading-[14px] font-semibold py-0.5 px-2 rounded-full",
  "ds-icon-sm": "h-3.5 w-3.5",
  "ds-icon-md": "h-4 w-4",
  "ds-icon-lg": "h-5 w-5",
  "ds-icon-xl": "h-6 w-6",
  "ds-empty-state": "flex flex-col items-center justify-center py-12 text-center",
  "text-heading-xl": "font-heading text-[36px] font-extrabold leading-[1.2]",
  "text-heading-lg": "font-heading text-[28px] font-bold leading-[1.25]",
  "text-heading-md": "font-heading text-[20px] font-semibold leading-[1.3]",
  "text-subheading": "text-[15px] font-normal text-hs-secondary-text",
};

const ThemeContext = createContext(base);
export const useTheme = () => useContext(ThemeContext);
export function ThemeScope({ name, children }) {
  return <ThemeContext.Provider value={THEMES[name] || base}>{children}</ThemeContext.Provider>;
}
