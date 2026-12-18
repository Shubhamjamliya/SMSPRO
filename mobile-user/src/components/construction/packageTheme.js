// Presentation for admin-managed packages (web construction/shared/packageTheme.js): the server
// stores only a theme and an icon key per package.
import { Award, Building2, Crown, HardHat, House, Layers, ShieldCheck, Sparkles } from "lucide-react-native";
import { rupees } from "../kit";
import { S } from "./ui";

const ICONS = { shield: ShieldCheck, crown: Crown, sparkles: Sparkles, award: Award, building: Building2, hardhat: HardHat, layers: Layers, home: House };
const THEMES = {
  slate: { bg: S[100], fg: S[700], badge: S[700], line: S[200], check: S[500] },
  amber: { bg: "#fffbeb", fg: "#bb4d00", badge: "#973c00", line: "#fee685", check: "#e17100", card: "#ffd230" },
  cyan: { bg: "#ecfeff", fg: "#007595", badge: "#005f78", line: "#a2f4fd", check: "#0092b8" },
  purple: { bg: "#faf5ff", fg: "#8200db", badge: "#6e11b0", line: "#e9d4ff", check: "#9810fa" },
  blue: { bg: "#eff6ff", fg: "#1447e6", badge: "#193cb8", line: "#bedbff", check: "#155dfc" },
  emerald: { bg: "#ecfdf5", fg: "#007a55", badge: "#006045", line: "#a4f4cf", check: "#009966" },
};

export function toDisplayPackage(pkg) {
  return {
    id: pkg._id,
    segment: pkg.segment,
    name: pkg.name,
    tagline: pkg.tagline || "",
    price: rupees(pkg.price),
    rate: Number(pkg.price) || 0,
    unit: pkg.unit || "per sq.ft",
    visitingFee: Number(pkg.visitingFee) || 0,
    badge: pkg.badge || "",
    popular: Boolean(pkg.isPopular),
    features: pkg.features || [],
    description: pkg.description || "",
    Icon: ICONS[pkg.icon] || Building2,
    theme: THEMES[pkg.theme] || THEMES.slate,
  };
}
