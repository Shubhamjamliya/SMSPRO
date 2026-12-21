// Shared look of the checkout sections (Cart.jsx cards and small text sizes).
import { StyleSheet } from "react-native";

export const C = {
  orange: "#FF6A00",
  tint: "#fff3eb",
  ink: "#030712",
  g900: "#101828",
  g800: "#1e2939",
  g700: "#364153",
  g600: "#4a5565",
  g500: "#6a7282",
  g400: "#99a1af",
  g300: "#d1d5dc",
  g200: "#e5e7eb",
  g100: "#f3f4f6",
  g50: "#f9fafb",
  green: "#00a63e",
  greenDark: "#008236",
};

export const money = (value, digits = 0) => `₹${Number(value || 0).toFixed(digits)}`;

export const cs = StyleSheet.create({
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.05)",
    boxShadow: "0px 1px 3px rgba(0,0,0,0.1)",
    overflow: "hidden",
  },
  pad: { paddingHorizontal: 14, paddingVertical: 12 },
  row: { flexDirection: "row", alignItems: "center" },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  flex: { flex: 1, minWidth: 0 },
  t9: { fontSize: 9, lineHeight: 12 },
  t10: { fontSize: 10, lineHeight: 14 },
  t11: { fontSize: 11, lineHeight: 15 },
  t12: { fontSize: 12, lineHeight: 16 },
  t13: { fontSize: 13, lineHeight: 20 },
  t14: { fontSize: 14, lineHeight: 20 },
  bold: { fontWeight: "700" },
  black: { fontWeight: "900" },
  eyebrow: { fontSize: 10, lineHeight: 15, fontWeight: "900", letterSpacing: 1.6, color: C.g400, textTransform: "uppercase" },
  orange: { color: C.orange },
  pill: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, backgroundColor: C.tint, paddingHorizontal: 10, paddingVertical: 4 },
  strike: { textDecorationLine: "line-through", color: C.g400 },
  input: {
    borderWidth: 1,
    borderColor: C.g200,
    borderRadius: 12,
    backgroundColor: "#fff",
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: C.g900,
  },
});
