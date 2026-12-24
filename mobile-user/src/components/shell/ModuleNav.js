// Every service's bottom bar plus the floating service switcher, mounted once at the root and
// chosen by path, with the same page rules as the web layouts (UserLayout, CustomerLayout,
// ConstructionPageShell, SecurityShell, homeService routes). Food's tabs live here too.
import { router, useGlobalSearchParams, usePathname } from "expo-router";
import {
  Bell,
  Calendar,
  Car,
  ClipboardList,
  FileText,
  HardHat,
  Home,
  IdCard,
  LayoutGrid,
  LifeBuoy,
  Package,
  QrCode,
  ShoppingBag,
  ShoppingCart,
  Store,
  Tag,
  Truck,
  User,
  UtensilsCrossed,
} from "lucide-react-native";
import { useEffect, useSyncExternalStore } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../context/AuthContext";
import useKeyboardOpen from "../../hooks/useKeyboardOpen";
import { HUB } from "../../lib/modules";
import { useAppTheme } from "../../theme/appThemes";
import Text from "../ui/Text";
import ServiceSwitcher, { SWITCHER_PATHS } from "./ServiceSwitcher";
import { useSecurity } from "./securityStore";
import { useServicesCartCount } from "./servicesCartCount";

const within = (base) => (p) => p === base || p.startsWith(`${base}/`);
const only = (path) => (p) => p === path;

// First tab of every service's bar: back to the hub's service list.
const HUB_TAB = { label: "Services", Icon: LayoutGrid, to: "/", match: () => false, hub: true };

const projectTabs = (home, visits, quotes, projects, source, visitsLabel) => [
  HUB_TAB,
  { label: "Home", Icon: Home, to: home, match: only(home), fill: true },
  { label: visitsLabel, Icon: ClipboardList, to: visits, match: within(visits) },
  { label: "My Quotes", Icon: FileText, to: quotes, match: within(quotes) },
  { label: "Projects", Icon: HardHat, to: projects, match: within(projects) },
  { label: "Profile", Icon: User, to: `/profile?from=${source}`, match: only("/profile") },
];

const BARS = {
  food: {
    style: "pill",
    theme: "food",
    items: [
      HUB_TAB,
      { label: "Delivery", Icon: Truck, to: "/food", match: only("/food"), fill: true },
      { label: "Dining", Icon: UtensilsCrossed, to: "/food/dining", match: only("/food/dining") },
      { label: "Under 250", Icon: Tag, to: "/food/under-250", match: only("/food/under-250"), fill: true },
      { label: "Profile", Icon: User, to: "/profile?from=food", match: only("/profile"), fill: true },
    ],
  },
  quick: {
    style: "pill",
    theme: "quickCommerce",
    items: [
      HUB_TAB,
      { label: "Home", Icon: Home, to: "/quick", match: (p) => /^\/quick(?!\/(categories|orders|sellers|store))(\/|$)/.test(p), fill: true },
      { label: "Category", Icon: LayoutGrid, to: "/quick/categories", match: within("/quick/categories") },
      { label: "Sellers", Icon: Store, to: "/quick/sellers", match: (p) => within("/quick/sellers")(p) || p.startsWith("/quick/store/") },
      { label: "Orders", Icon: ShoppingBag, to: "/quick/orders", match: within("/quick/orders") },
      { label: "Profile", Icon: User, to: "/profile?from=quick", match: only("/profile"), fill: true },
    ],
  },
  porter: {
    style: "pill",
    theme: "porter",
    items: [
      HUB_TAB,
      { label: "Home", Icon: Home, to: "/porter", match: only("/porter"), fill: true },
      { label: "Shipments", Icon: Package, to: "/porter/shipments", match: within("/porter/shipments") },
      { label: "Account", Icon: User, to: "/profile?from=porter", match: only("/profile"), fill: true },
    ],
  },
  taxi: {
    style: "pill",
    theme: "taxi",
    items: [
      HUB_TAB,
      { label: "Home", Icon: Home, to: "/taxi", match: only("/taxi"), fill: true },
      { label: "Rides", Icon: Car, to: "/taxi/rides", match: within("/taxi/rides"), fill: true },
      { label: "Support", Icon: LifeBuoy, to: "/taxi/support", match: within("/taxi/support") },
      { label: "Profile", Icon: User, to: "/profile?from=taxi", match: within("/taxi/profile"), fill: true },
    ],
  },
  construction: {
    style: "pill",
    theme: "construction",
    items: projectTabs("/construction", "/construction/site-visits", "/construction/quotations", "/construction/projects", "construction", "Site Visits"),
  },
  amc: {
    style: "pill",
    items: projectTabs("/amc", "/amc/visits", "/amc/quotes", "/amc/projects", "amc", "My Plans"),
  },
  services: {
    style: "services",
    items: [
      HUB_TAB,
      { label: "Home", Icon: Home, to: "/services", match: (p) => p === "/services" || p === "/services/notifications" },
      { label: "Bookings", Icon: Calendar, to: "/services/bookings", match: only("/services/bookings") },
      { label: "My cart", Icon: ShoppingCart, to: "/services/cart", match: only("/services/cart"), cart: true },
      { label: "Profile", Icon: User, to: "/profile?from=services", match: only("/profile") },
    ],
  },
  security: {
    style: "card",
    items: [
      HUB_TAB,
      { label: "Home", Icon: Home, to: "/security", match: only("/security") },
      { label: "My tags", Icon: QrCode, to: "/security/tags", match: within("/security/tags") },
      { label: "Alerts", Icon: Bell, to: "/security/alerts", match: within("/security/alerts"), badge: true },
      { label: "Drivers", Icon: IdCard, to: "/security/drivers", match: within("/security/drivers") },
    ],
  },
  hub: {
    style: "card",
    items: [
      { label: "Services", Icon: LayoutGrid, to: "/", match: (p) => p === "/" || p === "/all-services" },
      { label: "Account", Icon: User, to: "/profile", match: only("/profile"), fill: true },
    ],
  },
};

// Pages that show a bar. Everything else (details, checkouts, forms) has none, as on the web.
const PAGES = [
  ["hub", /^\/(all-services)?$/],
  ["food", /^\/food(\/(dining|under-250))?$/],
  ["quick", /^\/quick(?!\/(cart|checkout|search)$)(\/|$)/],
  ["porter", /^\/porter(\/shipments)?$/],
  ["taxi", /^\/taxi(\/(rides|support))?$/],
  ["services", /^\/services(\/(bookings|notifications))?$/],
  ["construction", /^\/construction(\/(end-to-end|budget-friendly|materials|site-visits|quotations|projects|material-requests))?$/],
  ["amc", /^\/amc(\/(visits|quotes|projects|c\/.+))?$/],
  ["security", /^\/security(\/(tags|alerts|drivers|family|school|office))?$/],
];

export function barForPath(pathname, from) {
  if (pathname === "/profile") return from === "amc" || from === "construction" ? from : "hub";
  return PAGES.find(([, re]) => re.test(pathname))?.[0] || null;
}

/** The service's own home: its first tab that isn't the hub one. */
const homeOf = (bar) => bar.items.find((i) => !i.hub).to;

function open(to, { pathname, home, isAuthenticated }) {
  if (to === "/" && home !== "/") {
    // Services sit next to each other above the hub, so this unwinds to it.
    router.dismissTo("/");
    return;
  }
  if (to.startsWith("/profile") && !isAuthenticated) {
    router.push({ pathname: "/login", params: { from: to } });
    return;
  }
  if (to === pathname) return;
  if (to.startsWith("/profile")) router.push(to);
  else if (home === "/food" && pathname !== "/profile") router.navigate(to); // real tabs
  else if (to === home) router.dismissTo(to);
  else if (pathname === home) router.push(to);
  else router.replace(to); // sibling page: keep the service's home underneath
}

function PillBar({ items, theme, pathname, onOpen, bottom }) {
  const { primary, soft, surface, customized } = useAppTheme(theme);
  // As on the web, these bars stay orange until the admin picks a colour (construction's own is amber).
  const color = theme === "construction" && !customized ? "#FF6A00" : primary;
  const many = items.length > 4;
  return (
    <View pointerEvents="box-none" style={[styles.pillWrap, { paddingBottom: bottom + 16 }]}>
      <View style={[styles.pill, { backgroundColor: theme === "porter" ? surface : "#F6F3EE" }]}>
        {items.map(({ label, Icon, to, match, fill }) => {
          const active = match(pathname);
          return (
            <Pressable
              key={label}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => onOpen(to)}
              style={styles.pillItem}
            >
              <View
                key={active} // Android drops the corner radius when a background is added later
                style={[
                  styles.capsule,
                  many ? { width: "100%", paddingHorizontal: 4 } : { minWidth: 72, paddingHorizontal: 14 },
                  active && { backgroundColor: soft },
                ]}
              >
                <Icon size={20} color={active ? color : "#7A7A7A"} fill={active && fill ? color : "none"} strokeWidth={active ? 2.4 : 1.75} />
                <Text
                  numberOfLines={1}
                  style={{ fontSize: many ? 10 : 11, lineHeight: 13, fontWeight: active ? "600" : "500", color: active ? color : "#7A7A7A" }}
                >
                  {label}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function CardBar({ items, pathname, onOpen, bottom }) {
  const { unread } = useSecurity();
  return (
    <View pointerEvents="box-none" style={[styles.cardWrap, { paddingBottom: bottom + 12 }]}>
      <View style={styles.card}>
        {items.map(({ label, Icon, to, match, fill, badge }) => {
          const active = match(pathname);
          return (
            <Pressable
              key={label}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => onOpen(to)}
              style={styles.cardItem}
            >
              <View>
                <Icon
                  size={22}
                  color={active ? HUB.primaryDeep : HUB.text}
                  fill={active && fill ? HUB.primary : "none"}
                  strokeWidth={active ? (fill ? 1.8 : 2.2) : 1.65}
                />
                {badge && unread > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{unread > 99 ? "99+" : unread}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={{ fontSize: 11, color: active ? HUB.primaryDeep : HUB.muted, fontWeight: active ? "600" : "400" }}>{label}</Text>
              <View key={active} style={[styles.cardMark, active && { backgroundColor: HUB.primary }]} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// A filled outline calendar is just a white box; this is the web's solid one (Heroicons).
const CalendarSolid = () => (
  <Svg width={20} height={20} viewBox="0 0 20 20">
    <Path fill="#fff" fillRule="evenodd" clipRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" />
  </Svg>
);

function ServicesBar({ items, pathname, onOpen, bottom }) {
  const count = useServicesCartCount();
  return (
    <View style={[styles.services, { paddingBottom: Math.max(bottom, 8) }]}>
      {items.map(({ label, Icon, to, match, cart }) => {
        const active = match(pathname);
        return (
          <Pressable
            key={label}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: active }}
            onPress={() => onOpen(to)}
            style={[styles.servicesItem, active && styles.servicesActive]}
          >
            <View>
              {active && Icon === Calendar ? <CalendarSolid /> : <Icon size={20} color={active ? "#fff" : "#FF6A00"} fill={active ? "#fff" : "none"} strokeWidth={2} />}
              {cart && count > 0 ? (
                <View style={[styles.badge, styles.cartBadge]}>
                  <Text style={[styles.badgeText, { fontSize: 9 }]}>{count > 9 ? "9+" : count}</Text>
                </View>
              ) : null}
            </View>
            {active ? <Text style={styles.servicesText}>{label}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const RENDERERS = { pill: PillBar, card: CardBar, services: ServicesBar };

/** Space a scrolling page must leave at the bottom so the bar never covers its last row. */
export function useNavInset() {
  const pathname = usePathname();
  const { from } = useGlobalSearchParams();
  return barForPath(pathname, from) ? 96 : 0;
}

// A screen can hide the bar while a full-page panel of its own is open ("bar": taxi booking, place
// search), or only the floating service button when it shows something in that spot ("switcher").
const hiders = { bar: 0, switcher: 0 };
const hideListeners = new Set();
const subscribeHiders = (fn) => {
  hideListeners.add(fn);
  return () => hideListeners.delete(fn);
};

export function useHideModuleNav(hidden, part = "bar") {
  useEffect(() => {
    if (!hidden) return undefined;
    const change = (by) => {
      hiders[part] += by;
      hideListeners.forEach((fn) => fn());
    };
    change(1);
    return () => change(-1);
  }, [hidden, part]);
}

export default function ModuleNav() {
  const pathname = usePathname();
  const { from } = useGlobalSearchParams();
  const { isAuthenticated } = useAuth();
  const insets = useSafeAreaInsets();
  const keyboardOpen = useKeyboardOpen();
  const hidden = useSyncExternalStore(subscribeHiders, () => hiders.bar > 0);
  const noSwitcher = useSyncExternalStore(subscribeHiders, () => hiders.switcher > 0);
  const bar = BARS[barForPath(pathname, from)];
  if (keyboardOpen || !bar || (hidden && pathname === homeOf(bar))) return null;
  const Bar = RENDERERS[bar.style];
  return (
    <>
      <Bar items={bar.items} theme={bar.theme} pathname={pathname} bottom={insets.bottom} onOpen={(to) => open(to, { pathname, home: homeOf(bar), isAuthenticated })} />
      {SWITCHER_PATHS.has(pathname) && !noSwitcher ? <ServiceSwitcher bottom={insets.bottom + 80} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  pillWrap: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 12, alignItems: "center" },
  pill: {
    width: "100%",
    maxWidth: 420,
    height: 62,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 999,
    padding: 5,
    boxShadow: "0px 10px 28px rgba(28,25,23,0.14)",
  },
  pillItem: { flex: 1, height: "100%", alignItems: "center", justifyContent: "center" },
  capsule: { height: "100%", alignItems: "center", justifyContent: "center", gap: 3, borderRadius: 999 },
  cardWrap: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 12 },
  card: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-around",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: HUB.line,
    backgroundColor: "#fff",
    padding: 8,
    boxShadow: "0px -4px 24px rgba(0,0,0,0.08)",
  },
  cardItem: { minWidth: 56, alignItems: "center", gap: 4, paddingTop: 4 },
  cardMark: { height: 3, width: 32, borderRadius: 2 },
  badge: {
    position: "absolute",
    right: -10,
    top: -6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#e7000b",
    borderWidth: 1.5,
    borderColor: "#fff",
  },
  badgeText: { fontSize: 10, lineHeight: 13, fontWeight: "700", color: "#fff" },
  cartBadge: { top: -9, right: -12, minWidth: 16, height: 16, backgroundColor: "#fb2c36" },
  services: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 8,
    paddingHorizontal: 24,
    backgroundColor: "#fff",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    borderColor: "#E5E7EB",
    boxShadow: "0px -4px 30px rgba(0,0,0,0.15)",
  },
  servicesItem: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,106,0,0.12)" },
  servicesActive: { width: 135, height: 36, flexDirection: "row", gap: 6, backgroundColor: "#FF6A00" },
  servicesText: { fontSize: 12, fontWeight: "600", color: "#fff" },
});
