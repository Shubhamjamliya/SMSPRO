// Delivery partner palette. Two looks, as on the web:
// - login: the shared copper BrandLogin (Frontend/src/modules/common/components/auth/BrandLogin.jsx)
// - in-app: DeliveryV2's primary-orange on slate (shared/styles/global.css --color-primary-orange)
export const copper = {
  bg: "#140b07",
  accent: "#E8732C",
  deep: "#D2611F",
  light: "#F3A06A",
  gradient: ["#F08A3E", "#E06A26", "#B9471A"],
  bar: ["#F08A3E", "#B9471A"],
  ink: "#1C1A17",
  inkSoft: "#6B635A",
};

export const SLATE = {
  50: "#F8FAFC", 100: "#F1F5F9", 200: "#E2E8F0", 300: "#CBD5E1", 400: "#94A3B8",
  500: "#64748B", 600: "#475569", 700: "#334155", 800: "#1E293B", 900: "#0F172A",
};

export const colors = {
  primary: "#FF6A00",
  primarySoft: "#FFF7ED",
  bg: SLATE[50],
  card: "#FFFFFF",
  text: SLATE[900],
  muted: SLATE[500],
  line: SLATE[200],
  danger: "#EF4444",
  success: "#10B981",
  info: "#2F6BFF",
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 };
