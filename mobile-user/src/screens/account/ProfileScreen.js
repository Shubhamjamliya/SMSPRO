// Port of Frontend/src/modules/common/pages/GlobalProfile.jsx: the one customer profile. Every
// service opens it as /profile?from=<service>; that service's block comes first and back returns to it.
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  ArrowLeft, BadgePercent, Bell, BookOpen, Briefcase, Car, ChevronDown, ChevronRight, ClipboardList,
  FileText, Gift, HardHat, Heart, Info, Layers, LayoutGrid, Leaf, MapPin, Package, Phone, Power, ReceiptText,
  Scale, Settings, ShieldCheck, ShoppingBasket, Siren, Star, Ticket, TriangleAlert, Truck, Users,
  UtensilsCrossed, Wallet, Wrench, CircleQuestionMark as HelpCircle,
} from "lucide-react-native";
import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { deleteAccount } from "../../api";
import DeliveryPartnerRequest from "../../components/account/DeliveryPartnerRequest";
import UserAvatar from "../../components/account/UserAvatar";
import { NAV_CLEARANCE } from "../../components/shell/floating";
import { Dialog, Text, toast } from "../../components/ui";
import { useProfile } from "../../context/ProfileContext";
import { useEnabledModules } from "../../hooks/useEnabledModules";
import useSignOut from "../../hooks/useSignOut";
import { useAppBack } from "../../navigation/back";

const ACTIVITY_GROUPS = [
  {
    source: "food",
    moduleKey: "food",
    title: "Food",
    links: [
      { label: "Food orders", icon: UtensilsCrossed, to: "/food/orders" },
      { label: "Table bookings", icon: ClipboardList, to: "/food/bookings" },
      { label: "Food wishlist", icon: Heart, to: "/profile/favorites" },
    ],
    vegMode: true,
  },
  {
    source: "quick",
    moduleKey: "quickCommerce",
    title: "Groceries",
    links: [
      { label: "Grocery orders", icon: ShoppingBasket, to: "/quick/orders" },
      { label: "Grocery transactions", icon: ReceiptText, to: "/quick/transactions" },
      { label: "Grocery wishlist", icon: Heart, to: "/quick/wishlist" },
      { label: "Grocery wallet", icon: Wallet, to: "/quick/wallet" },
    ],
  },
  {
    // The web also lists Subscription and Ride security: sample pages with nothing behind them.
    source: "taxi",
    moduleKey: "taxi",
    title: "Taxi",
    links: [
      { label: "My rides", icon: Car, to: "/taxi/rides" },
      { label: "Taxi wallet", icon: Wallet, to: "/wallet?from=taxi" },
      { label: "Saved places", icon: MapPin, to: "/address-selector?from=/profile" },
      { label: "Refer & earn", icon: Gift, to: "/profile/refer-earn?from=taxi" },
      { label: "Notifications", icon: Bell, to: "/notifications?from=/profile" },
      { label: "Taxi FAQs", icon: BookOpen, to: "/taxi/support/faqs?backTo=/profile" },
      { label: "Taxi help center", icon: HelpCircle, to: "/taxi/support/help-center?backTo=/profile" },
      { label: "Contact taxi support", icon: Phone, to: "/taxi/support/contact?backTo=/profile" },
    ],
  },
  {
    source: "porter",
    moduleKey: "porter",
    title: "Porter",
    links: [
      { label: "My shipments", icon: Package, to: "/porter/shipments" },
      { label: "Delivery offers", icon: BadgePercent, to: "/porter/promo" },
      { label: "Safety & SOS", icon: Siren, to: "/porter/sos" },
      { label: "Emergency contacts", icon: Users, to: "/porter/emergency-contacts" },
    ],
  },
  {
    source: "services",
    moduleKey: "serviceProvider",
    title: "Home Services",
    links: [
      { label: "My bookings", icon: Wrench, to: "/services/bookings" },
      { label: "My ratings", icon: Star, to: "/services/my-rating" },
      { label: "Services wallet", icon: Wallet, to: "/wallet?from=services" },
      { label: "Rewards", icon: Gift, to: "/services/rewards" },
      { label: "Service addresses", icon: MapPin, to: "/services/manage-addresses" },
      { label: "Services settings", icon: Settings, to: "/services/settings" },
      { label: "Services help center", icon: HelpCircle, to: "/services/help-support" },
    ],
  },
  {
    // The web also links to the contractor portal here; that is the vendor app, not this one.
    source: "construction",
    moduleKey: "construction",
    title: "Construction",
    links: [
      { label: "Site visits", icon: ClipboardList, to: "/construction/site-visits" },
      { label: "Quotations", icon: FileText, to: "/construction/quotations" },
      { label: "Projects", icon: HardHat, to: "/construction/projects" },
      { label: "Material requests", icon: Layers, to: "/construction/material-requests" },
      { label: "Escrow wallet", icon: Wallet, to: "/wallet?from=construction" },
    ],
  },
  {
    source: "amc",
    moduleKey: "amc",
    title: "AMC",
    links: [
      { label: "My AMC plans", icon: Briefcase, to: "/amc/visits" },
      { label: "AMC quotations", icon: FileText, to: "/amc/quotes" },
      { label: "AMC projects", icon: HardHat, to: "/amc/projects" },
    ],
  },
  {
    source: "security",
    moduleKey: "security",
    title: "QR Security",
    links: [{ label: "My tags & alerts", icon: ShieldCheck, to: "/security" }],
  },
];

const HELP_LINKS = [
  { label: "Help & support", icon: HelpCircle, to: "/profile/support" },
  { label: "Report a safety emergency", icon: TriangleAlert, to: "/profile/report-safety-emergency" },
  { label: "About us", icon: Info, to: "/profile/about" },
];

const LEGAL_LINKS = [
  { label: "Terms & conditions", icon: Scale, to: "/profile/terms" },
  { label: "Privacy policy", icon: Scale, to: "/profile/privacy" },
  { label: "Refund policy", icon: Scale, to: "/profile/refund" },
  { label: "Cancellation policy", icon: Scale, to: "/profile/cancellation" },
  { label: "Shipping policy", icon: Scale, to: "/profile/shipping" },
];

function OptionRow({ icon: Icon, label, to, onPress, busy, danger, nested, first }) {
  const color = danger ? "#ec003f" : "#314158";
  const chip = nested ? 28 : 32;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress || (() => router.push(to))}
      style={({ pressed }) => [styles.row, nested && styles.rowNested, !first && styles.divider, pressed && { backgroundColor: "#f1f5f9" }]}
    >
      <View style={[styles.rowChip, { width: chip, height: chip }, danger && { backgroundColor: "#fff1f2" }]}>
        {busy ? <ActivityIndicator size="small" color={color} /> : <Icon size={nested ? 14 : 16} color={color} />}
      </View>
      <Text heading={false} numberOfLines={1} style={[styles.rowLabel, nested && { fontSize: 13 }, danger && { color }]}>
        {label}
      </Text>
      <ChevronRight size={16} color="#90a1b9" />
    </Pressable>
  );
}

function AccordionRow({ icon: Icon, label, badge, open, onToggle, first, children }) {
  return (
    <View style={[!first && styles.divider, open && { backgroundColor: "rgba(255,251,235,0.45)" }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={[styles.row, open && { backgroundColor: "rgba(255,251,235,0.8)" }]}
      >
        <View style={[styles.rowChip, open && { backgroundColor: "#fef3c6" }]}>
          <Icon size={16} color={open ? "#bb4d00" : "#314158"} />
        </View>
        <View style={styles.accordionLabel}>
          <Text numberOfLines={1} style={[styles.accordionText, open && { fontWeight: "700", color: "#020618" }]}>
            {label}
          </Text>
          <View style={[styles.badge, open && { backgroundColor: "#fef3c6" }]}>
            <Text style={[styles.badgeText, open && { color: "#973c00" }]}>{badge}</Text>
          </View>
        </View>
        <ChevronDown size={16} color={open ? "#bb4d00" : "#90a1b9"} style={open && { transform: [{ rotate: "180deg" }] }} />
      </Pressable>
      {open ? (
        <View style={styles.accordionBody}>
          <View style={styles.accordionCard}>{children}</View>
        </View>
      ) : null}
    </View>
  );
}

function Group({ title, children }) {
  return (
    <View style={{ marginBottom: 14 }}>
      {title ? <Text style={styles.groupTitle}>{title}</Text> : null}
      <View style={styles.group}>{children}</View>
    </View>
  );
}

function ConfirmDialog({ visible, onClose, title, text, cancel, confirm, color, onConfirm }) {
  return (
    <Dialog visible={visible} onClose={onClose} style={styles.dialog}>
      <Text style={styles.dialogTitle}>{title}</Text>
      <Text style={styles.dialogText}>{text}</Text>
      <View style={styles.dialogActions}>
        <Pressable onPress={onClose} style={[styles.dialogBtn, styles.dialogCancel]}>
          <Text style={[styles.dialogBtnText, { color: "#0a0a0a" }]}>{cancel}</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            onClose();
            onConfirm();
          }}
          style={[styles.dialogBtn, { backgroundColor: color }]}
        >
          <Text style={[styles.dialogBtnText, { color: "#fff" }]}>{confirm}</Text>
        </Pressable>
      </View>
    </Dialog>
  );
}

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { from } = useLocalSearchParams();

  const { userProfile, vegMode, setVegMode } = useProfile();
  const { modules } = useEnabledModules();
  const onBack = useAppBack();
  const deliveryRef = useRef(null);
  const [openSections, setOpenSections] = useState({});
  const [dialog, setDialog] = useState(null); // "logout" | "delete"
  const [busy, setBusy] = useState(null); // "logout" | "delete"

  const groups = ACTIVITY_GROUPS.filter((g) => modules?.[g.moduleKey] !== false);
  const source = ACTIVITY_GROUPS.find((g) => g.source === from)?.source;
  const activeGroup = groups.find((g) => g.source === source) || null;
  const otherGroups = groups.filter((g) => g !== activeGroup);
  const fromQuery = source ? `?from=${source}` : "";
  const withFrom = (to) => (to.startsWith("/profile/") ? `${to}${fromQuery}` : to);
  const toggle = (key) => setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));

  const displayName = userProfile?.name || userProfile?.phone || "User";
  const initial = userProfile?.name?.charAt(0)?.toUpperCase() || userProfile?.phone?.charAt(1)?.toUpperCase() || "U";
  const email = userProfile?.email?.includes("@") ? userProfile.email : null;
  const avatar = typeof userProfile?.profileImage === "string" ? userProfile.profileImage : userProfile?.profileImage?.url;

  const endSession = useSignOut();

  const handleLogout = async () => {
    if (busy) return;
    setBusy("logout");
    await endSession();
    toast.success("Logged out successfully");
  };

  const handleDelete = async () => {
    if (busy) return;
    setBusy("delete");
    try {
      await deleteAccount();
    } catch (err) {
      setBusy(null);
      toast.error(err?.message || "Failed to delete account. Please try again.");
      return;
    }
    await endSession();
    toast.success("Account deleted successfully");
  };

  const vegRow = (nested) => (
    <OptionRow key="veg" icon={Leaf} label={`Veg mode: ${vegMode ? "ON" : "OFF"}`} onPress={() => setVegMode(!vegMode)} nested={nested} />
  );
  const linkRows = (group, nested) => [
    ...group.links.map((item, i) => <OptionRow key={item.label} {...item} to={withFrom(item.to)} nested={nested} first={i === 0} />),
    group.vegMode ? vegRow(nested) : null,
  ];
  const otherServices = otherGroups.map((group, i) => (
    <AccordionRow
      key={group.moduleKey}
      first={Boolean(activeGroup) && i === 0}
      icon={group.links[0].icon}
      label={group.title}
      badge={group.links.length + (group.vegMode ? 1 : 0)}
      open={Boolean(openSections[group.moduleKey])}
      onToggle={() => toggle(group.moduleKey)}
    >
      {linkRows(group, true)}
    </AccordionRow>
  ));
  const referRow = <OptionRow first icon={Gift} label="Refer & earn" to={`/profile/refer-earn${fromQuery}`} />;

  const tiles = [
    { label: "Wallet", Icon: Wallet, to: `/wallet${fromQuery}` },
    { label: "Coupons", Icon: Ticket, to: `/profile/coupons${fromQuery}` },
    { label: "Favourites", Icon: Heart, to: `/profile/favorites${fromQuery}` },
    { label: "Addresses", Icon: MapPin, to: { pathname: "/address-selector", params: { from: `/profile${fromQuery}` } } },
  ];

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <Pressable onPress={onBack} hitSlop={10} style={styles.back} accessibilityLabel="Back">
          <ArrowLeft size={20} color="#000" />
        </Pressable>
        <Text heading style={styles.headerTitle}>Account</Text>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: NAV_CLEARANCE + insets.bottom }}>
        <View style={[styles.group, styles.info]}>
          <UserAvatar size={48} image={avatar} initial={initial} fontSize={18} fontWeight="700" />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text heading numberOfLines={1} style={styles.name}>{displayName}</Text>
            {email ? <Text numberOfLines={1} style={styles.email}>{email}</Text> : null}
            {userProfile?.phone ? <Text style={styles.phone}>{userProfile.phone}</Text> : null}
            {!email && !userProfile?.phone ? <Text style={styles.phone}>Not available</Text> : null}
          </View>
          <Pressable onPress={() => router.push(`/profile/edit${fromQuery}`)} style={styles.edit} hitSlop={6}>
            <Text style={styles.editText}>Edit</Text>
          </Pressable>
        </View>

        <View style={styles.tiles}>
          {tiles.map(({ label, Icon, to }) => (
            <Pressable key={label} onPress={() => router.push(to)} style={({ pressed }) => [styles.tile, pressed && { backgroundColor: "#f8fafc" }]}>
              <View style={styles.rowChip}>
                <Icon size={16} color="#314158" />
              </View>
              <Text numberOfLines={1} style={styles.tileText}>{label}</Text>
            </Pressable>
          ))}
        </View>

        {activeGroup ? <Group title={activeGroup.title}>{linkRows(activeGroup, false)}</Group> : null}

        {otherGroups.length > 0 ? (
          <Group title={activeGroup ? "More" : "Services"}>
            {referRow}
            {activeGroup ? (
              <AccordionRow
                icon={LayoutGrid}
                label="Other services"
                badge={otherGroups.length}
                open={Boolean(openSections.otherServices)}
                onToggle={() => toggle("otherServices")}
              >
                {otherServices}
              </AccordionRow>
            ) : (
              otherServices
            )}
          </Group>
        ) : (
          <Group>{referRow}</Group>
        )}

        <Group title="Help & legal">
          {HELP_LINKS.map((item, i) => (
            <OptionRow key={item.label} {...item} to={withFrom(item.to)} first={i === 0} />
          ))}
          <AccordionRow
            icon={Scale}
            label="Legal & policies"
            badge={LEGAL_LINKS.length}
            open={Boolean(openSections.legal)}
            onToggle={() => toggle("legal")}
          >
            {LEGAL_LINKS.map((item, i) => (
              <OptionRow key={item.label} {...item} to={withFrom(item.to)} nested first={i === 0} />
            ))}
          </AccordionRow>
          <OptionRow icon={Truck} label="Become as a Delivery Boy" onPress={() => deliveryRef.current?.start()} />
        </Group>

        <Group>
          <OptionRow
            first
            icon={Power}
            label={busy === "logout" ? "Logging out..." : "Log out"}
            busy={busy === "logout"}
            onPress={() => !busy && setDialog("logout")}
          />
          {userProfile?.role !== "ADMIN" ? (
            <OptionRow
              icon={TriangleAlert}
              danger
              label={busy === "delete" ? "Deleting account..." : "Delete Account"}
              busy={busy === "delete"}
              onPress={() => !busy && setDialog("delete")}
            />
          ) : null}
        </Group>
      </ScrollView>

      <DeliveryPartnerRequest ref={deliveryRef} userProfile={userProfile} />
      <ConfirmDialog
        visible={dialog === "delete"}
        onClose={() => setDialog(null)}
        title="Delete Account?"
        text="Are you sure you want to delete your account? This action is irreversible. All your profile settings, transactions, and balance will be disabled."
        cancel="No, Keep it"
        confirm="Yes, Delete"
        color="#ec003f"
        onConfirm={handleDelete}
      />
      <ConfirmDialog
        visible={dialog === "logout"}
        onClose={() => setDialog(null)}
        title="Log out?"
        text="You will need to sign in again to use any of the services."
        cancel="Cancel"
        confirm="Log out"
        color="#e7000b"
        onConfirm={handleLogout}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#f5f5f5" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 10,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(226,232,240,0.8)",
  },
  back: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 16, lineHeight: 24, fontWeight: "700", color: "#0f172b" },
  group: {
    overflow: "hidden",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(226,232,240,0.8)",
    backgroundColor: "#fff",
    boxShadow: "0px 1px 2px rgba(0,0,0,0.05)",
  },
  groupTitle: { marginBottom: 6, paddingHorizontal: 4, fontSize: 11, fontWeight: "700", letterSpacing: 0.55, textTransform: "uppercase", color: "#62748e" },
  info: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14, marginBottom: 12 },
  name: { fontSize: 16, lineHeight: 20, fontWeight: "700", color: "#0f172b" },
  email: { marginTop: 2, fontSize: 12, lineHeight: 16, color: "#45556c" },
  phone: { marginTop: 2, fontSize: 12, lineHeight: 16, fontWeight: "500", color: "#62748e" },
  edit: { borderRadius: 12, borderWidth: 1, borderColor: "#e2e8f0", backgroundColor: "#f8fafc", paddingHorizontal: 12, paddingVertical: 6 },
  editText: { fontSize: 12, lineHeight: 16, fontWeight: "700", color: "#314158" },
  tiles: { flexDirection: "row", gap: 8, marginBottom: 14 },
  tile: {
    flex: 1,
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 4,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(226,232,240,0.8)",
    backgroundColor: "#fff",
    boxShadow: "0px 1px 2px rgba(0,0,0,0.05)",
  },
  tileText: { fontSize: 11, lineHeight: 16, fontWeight: "600", color: "#1d293d" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  rowNested: { paddingHorizontal: 12, paddingVertical: 8 },
  divider: { borderTopWidth: 1, borderTopColor: "#f1f5f9" },
  rowChip: { width: 32, height: 32, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#f1f5f9" },
  rowLabel: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: "500", color: "#0f172b" },
  accordionLabel: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12 },
  accordionText: { flexShrink: 1, fontSize: 14, lineHeight: 20, fontWeight: "500", color: "#0f172b" },
  badge: { borderRadius: 999, backgroundColor: "#f1f5f9", paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontSize: 10, lineHeight: 15, fontWeight: "700", color: "#62748e" },
  accordionBody: { paddingHorizontal: 10, paddingTop: 4, paddingBottom: 10 },
  accordionCard: { overflow: "hidden", borderRadius: 12, borderWidth: 1, borderColor: "rgba(254,230,133,0.8)", backgroundColor: "#fff" },
  dialog: { maxWidth: 384, padding: 24, borderRadius: 12 },
  dialogTitle: { fontSize: 18, lineHeight: 22, fontWeight: "600", color: "#0a0a0a", textAlign: "center" },
  dialogText: { marginTop: 8, fontSize: 14, lineHeight: 20, color: "#737373", textAlign: "center" },
  dialogActions: { flexDirection: "row", gap: 8, marginTop: 24 },
  dialogBtn: { flex: 1, height: 36, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  dialogCancel: { borderWidth: 1, borderColor: "#e5e5e5", backgroundColor: "#fff" },
  dialogBtnText: { fontSize: 14, fontWeight: "600" },
});
