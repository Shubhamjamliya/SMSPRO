import { createContext, useContext } from "react";
import { Text as RNText, StyleSheet } from "react-native";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamilyByWeight, fontSize, manropeByWeight, outfitByWeight } from "../../theme/tokens";

// Heading family of the page: Manrope everywhere, Outfit inside Home Services ("outfit").
const FontScopeContext = createContext("inter");

export function FontScope({ family, children }) {
  return <FontScopeContext.Provider value={family}>{children}</FontScopeContext.Provider>;
}

// Font style for TextInputs and other non-Text elements.
export function useScopedFont(weight = "400") {
  return { fontFamily: fontFamilyByWeight[String(weight)] || fontFamilyByWeight["400"] };
}

// The web gives h1-h6 the heading font. Screens can say so with `heading` (true/false);
// otherwise large semibold+ text counts as a heading, except amounts, which are never <h*> on web.
const isAmount = (children) => {
  const first = Array.isArray(children) ? children.find((c) => c != null && c !== false && c !== "") : children;
  return typeof first === "number" || (typeof first === "string" && /^\s*[-+]?\s*[₹\d]/.test(first));
};

function isHeading(heading, flat, weight, children) {
  if (typeof heading === "boolean") return heading;
  return (flat.fontSize || fontSize.sm) >= 17 && Number(weight) >= 600 && !isAmount(children);
}

// App-wide Text: the page's font at the right weight (Android ignores fontWeight
// with custom fonts) and the theme's text color by default. Body is text-sm (14px).
export default function Text({ style, children, heading, ...props }) {
  const { colors } = useTheme();
  const scope = useContext(FontScopeContext);
  const flat = StyleSheet.flatten(style) || {};
  const weight = flat.fontWeight === "bold" ? "700" : flat.fontWeight === "normal" ? "400" : String(flat.fontWeight || "400");
  let fontFamily = flat.fontFamily;
  if (!fontFamily) {
    const headings = scope === "outfit" ? outfitByWeight : manropeByWeight;
    const table = isHeading(heading, flat, weight, children) ? headings : fontFamilyByWeight;
    fontFamily = table[weight] || table["400"];
  }
  return (
    <RNText {...props} style={[{ color: colors.text, fontSize: fontSize.sm }, flat, { fontFamily, fontWeight: fontFamily === "monospace" ? weight : undefined }]}>
      {children}
    </RNText>
  );
}
