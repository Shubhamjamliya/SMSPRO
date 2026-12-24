// Customer services, in on-screen order (web ALL_MODULE_DEFINITIONS in ModuleSelectionScreen.jsx):
// QR Security, Construction, Home Services, AMC, Food Delivery, Groceries, Taxi, Porter.
import { CarTaxiFront, ConciergeBell, Fan, HardHat, QrCode, ShoppingCart, Truck, Wrench } from "lucide-react-native";

const unsplash = (id, w = 600) => `https://images.unsplash.com/photo-${id}?w=${w}&q=70&auto=format&fit=crop`;

// Hub ("Home (all services)") theme from Frontend/src/shared/theme/appThemes.js.
export const HUB = {
  primary: "#C9A04A",
  primaryDeep: "#A97E2C",
  bg: "#FBF8F3",
  text: "#1C1A17",
  muted: "#6B635A",
  line: "#ECE5DA",
};

// `image` is the bundled fallback; the admin can replace it per module (settings.moduleImages).
export const MODULES = [
  { id: "security", moduleKey: "security", title: "QR Security", tagline: "Scan. Secure. Pay.", Icon: QrCode, path: "/security", image: require("../../assets/images/modules/qrsecurity.webp") },
  { id: "construction", moduleKey: "construction", title: "Construction", tagline: "Build Better Tomorrow", Icon: HardHat, path: "/construction", image: require("../../assets/images/modules/Contractors.webp") },
  { id: "services", moduleKey: "serviceProvider", title: "Home Services", tagline: "Fix. Maintain. Care.", Icon: Wrench, path: "/services", image: unsplash("1621905251189-08b45d6a269e") },
  { id: "amc", moduleKey: "amc", title: "AMC", tagline: "Annual Care. Always Cool.", Icon: Fan, path: "/amc", image: unsplash("1504328345606-18bbc8c9d7d1") },
  { id: "food", moduleKey: "food", title: "Food Delivery", tagline: "Fresh Food. Fast.", Icon: ConciergeBell, path: "/food", image: require("../../assets/images/modules/food.webp") },
  { id: "quick", moduleKey: "quickCommerce", title: "Groceries", tagline: "Daily Essentials.", Icon: ShoppingCart, path: "/quick", image: require("../../assets/images/modules/groceries.webp") },
  { id: "taxi", moduleKey: "taxi", title: "Taxi", tagline: "Ride Anytime.", Icon: CarTaxiFront, path: "/taxi", image: require("../../assets/images/modules/Taxi.webp") },
  { id: "porter", moduleKey: "porter", title: "Porter", tagline: "Send Anything.", Icon: Truck, path: "/porter", image: require("../../assets/images/modules/transport.webp") },
];

// `?from=` source on /profile -> that service's home (web GlobalProfile ACTIVITY_GROUPS).
export const PROFILE_SOURCE_HOME = {
  food: "/food",
  quick: "/quick",
  taxi: "/taxi",
  porter: "/porter",
  services: "/services",
  construction: "/construction",
  amc: "/amc",
  security: "/security",
};
