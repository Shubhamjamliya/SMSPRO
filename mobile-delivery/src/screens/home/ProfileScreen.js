// Port of Frontend/src/modules/DeliveryV2/pages/ProfileV2.jsx: compact profile card, service
// status, quick links, account menu, Share & Earn, policies, log out and delete account.
import { Image } from "expo-image";
import { router } from "expo-router";
import { AlertTriangle, Bell, Bike, ChevronRight, CreditCard, FileText, IdCard, Landmark, LogOut, Share2, Ticket, Trash2, Truck, User } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Share, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { deleteAccount, getProfile, getReferralStats } from "../../api/delivery";
import ServiceChips from "../../components/ServiceChips";
import { ConfirmDialog, SLATE, Text, errorMessage, toast, useLoad } from "../../components/kit";
import { ASSET_ORIGIN } from "../../config";
import { useAuth } from "../../context/AuthContext";
import { useDriverState } from "../../context/DriverContext";
import assetUrl from "../../lib/assetUrl";
import { flattenDriverEnrollments, getAuthorizedServicesFromUser, getModuleDisplayName } from "../../lib/driverModules";
import { KEYS, store } from "../../storage";
import { colors } from "../../theme/tokens";

const MENU = [
  { href: "/profile/details", label: "Profile details", icon: FileText },
  { href: "/profile/documents", label: "Documents", icon: FileText },
  { href: "/profile/bank", label: "Bank details", icon: Landmark },
  { href: "/pocket", label: "Pocket & payouts", icon: CreditCard },
  { href: "/help/tickets", label: "Support tickets", icon: Ticket },
  { href: "/help/id-card", label: "Show ID card", icon: IdCard },
  { href: "/notifications", label: "Notifications", icon: Bell },
];

const POLICIES = [
  { href: "/terms", label: "Terms & Conditions" },
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/refund", label: "Refund Policy" },
  { href: "/shipping", label: "Shipping Policy" },
  { href: "/cancellation", label: "Cancellation Policy" },
];

const VERIFY_TONES = {
  approved: { bg: "#ECFDF5", fg: "#047857", border: "#A7F3D0" },
  rejected: { bg: "#FEF2F2", fg: "#B91C1C", border: "#FECACA" },
  pending: { bg: "#FFFBEB", fg: "#92400E", border: "#FDE68A" },
};

function MenuRow({ icon: Icon, label, onPress, danger, last }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, !last && styles.rowLine, pressed && { backgroundColor: danger ? "#FEF2F2" : SLATE[50] }]}>
      <Icon size={16} color={danger ? "#DC2626" : SLATE[500]} />
      <Text style={[styles.rowText, danger && { color: "#DC2626" }]}>{label}</Text>
      <ChevronRight size={16} color={danger ? "#FECACA" : SLATE[300]} />
    </Pressable>
  );
}

export default function ProfileScreen() {
  const { user, setUser, signOut, updateOnboarding } = useAuth();
  const { isOnline } = useDriverState();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reward, setReward] = useState(0);

  const { data, refreshing, refresh } = useLoad(async () => {
    const profile = await getProfile();
    if (profile && typeof profile === "object") {
      setUser(profile);
      await store.set(KEYS.user("delivery"), profile);
    }
    return profile;
  }, []);

  useEffect(() => {
    getReferralStats()
      .then((res) => setReward(Number(res?.stats?.rewardAmount) || 0))
      .catch(() => {});
  }, []);

  const profile = data || user || {};
  const enrollments = flattenDriverEnrollments(profile);
  const authorized = getAuthorizedServicesFromUser(profile);
  const status = String(profile.status || "").toLowerCase();
  const tone = authorized.length > 0 || ["approved", "active"].includes(status) ? "approved" : status === "rejected" ? "rejected" : "pending";
  const verificationLabel = authorized.length
    ? `Verified · ${authorized.map(getModuleDisplayName).join(", ")}`
    : profile.status ? String(profile.status).replace(/_/g, " ") : "Pending";
  const photo = assetUrl(profile.profileImage?.url || profile.profilePhoto || profile.documents?.photo);  const city = profile.location?.city || profile.city;
  const vt = VERIFY_TONES[tone];
  const refId = profile._id || profile.id || profile.referralCode || "";

  const share = async () => {
    if (!refId) return;
    const link = `${ASSET_ORIGIN}/food/delivery/signup?ref=${encodeURIComponent(String(refId))}`;
    const text = `Join as a delivery partner and earn ${reward > 0 ? `₹${reward}` : "rewards"}.`;
    try {
      await Share.share({ title: "Delivery referral", message: `${text} ${link}` });
    } catch {
      // Share sheet dismissed.
    }
  };

  // A rejected module restarts signup for that module (web ProfileV2 handleResubmit).
  const resubmit = async (item) => {
    await updateOnboarding({
      phone: String(profile.phone || "").replace(/\D/g, "").slice(-10),
      enrollments,
      resubmitModules: item?.module ? [item.module] : [],
      resubmitReason: item?.rejectionReason || "",
      resubmitDocuments: item?.documentsRequested || [],
      isRejected: true,
    });
    router.replace("/signup");
  };

  const logout = async () => {
    if (busy) return;
    setBusy(true);
    setConfirmLogout(false);
    await signOut();
    toast.success("Logged out successfully");
    router.replace("/login");
    setBusy(false);
  };

  const removeAccount = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await deleteAccount();
      await signOut();
      toast.success("Account deleted successfully");
      router.replace("/login");
    } catch (err) {
      toast.error(errorMessage(err, "Failed to delete account. Please try again."));
    } finally {
      setBusy(false);
      setConfirmDelete(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <View style={styles.header}>
        <View style={styles.headerIcon}>
          <User size={16} color={colors.primary} />
        </View>
        <View>
          <Text style={{ fontSize: 14, fontWeight: "700" }}>My Profile</Text>
          <Text style={styles.headerSub}>ACCOUNT & SETTINGS</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.primary]} />}
      >
        <Pressable onPress={() => router.push("/profile/details")} style={({ pressed }) => [styles.card, pressed && { backgroundColor: SLATE[50] }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={styles.photo}>
              {photo ? <Image source={{ uri: photo }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <User size={24} color={SLATE[400]} />}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: 16, fontWeight: "700" }} numberOfLines={1}>{profile.name || "Driver"}</Text>
                  <Text style={styles.meta} numberOfLines={1}>
                    {profile.deliveryId || "ID pending"}
                    {city ? ` · ${city}` : ""}
                  </Text>
                  {profile.phone ? <Text style={[styles.meta, { fontWeight: "600", color: SLATE[600] }]}>{profile.phone}</Text> : null}
                </View>
                <View style={[styles.online, { backgroundColor: isOnline ? "#ECFDF5" : SLATE[100] }]}>
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: isOnline ? "#10B981" : SLATE[400] }} />
                  <Text style={{ fontSize: 10, fontWeight: "700", color: isOnline ? "#047857" : SLATE[500] }}>{isOnline ? "ONLINE" : "OFFLINE"}</Text>
                </View>
              </View>
              <View style={[styles.verify, { backgroundColor: vt.bg, borderColor: vt.border }]}>
                <Text style={{ fontSize: 10, fontWeight: "700", letterSpacing: 0.5, color: vt.fg, textTransform: "uppercase" }} numberOfLines={1}>
                  {verificationLabel}
                </Text>
              </View>
            </View>
          </View>
        </Pressable>

        {enrollments.length ? (
          <View style={[styles.group, { padding: 12 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
              <Text style={styles.caption}>SERVICE STATUS</Text>
            </View>
            <ServiceChips enrollments={enrollments} onResubmit={resubmit} />
          </View>
        ) : null}

        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable onPress={() => router.push("/history")} style={styles.quick}>
            <View style={[styles.quickIcon, { backgroundColor: "#F0F9FF" }]}>
              <Bike size={16} color="#0284C7" />
            </View>
            <Text style={{ fontSize: 12, fontWeight: "700" }}>Trips</Text>
          </Pressable>
          <Pressable onPress={() => router.push("/profile/details")} style={styles.quick}>
            <View style={[styles.quickIcon, { backgroundColor: "#ECFDF5" }]}>
              <Truck size={16} color="#059669" />
            </View>
            <Text style={{ fontSize: 12, fontWeight: "700" }}>Vehicles</Text>
          </Pressable>
        </View>

        <View style={styles.group}>
          {MENU.map((m, i) => (
            <MenuRow key={m.href} icon={m.icon} label={m.label} onPress={() => router.push(m.href)} last={i === MENU.length - 1} />
          ))}
        </View>

        <View style={[styles.group, { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 10 }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, fontWeight: "700" }}>Share & Earn{reward > 0 ? ` ₹${reward}` : ""}</Text>
            <Text style={{ fontSize: 11, color: SLATE[500], marginTop: 2 }}>Invite partners to join the fleet.</Text>
          </View>
          <Pressable onPress={share} style={styles.shareBtn}>
            <Share2 size={14} color="#fff" />
            <Text style={{ fontSize: 11, fontWeight: "700", color: "#fff", letterSpacing: 0.5 }}>SHARE</Text>
          </Pressable>
        </View>

        <View style={styles.group}>
          {POLICIES.map((p, i) => (
            <MenuRow key={p.href} icon={FileText} label={p.label} onPress={() => router.push(p.href)} last={i === POLICIES.length - 1} />
          ))}
        </View>

        <View style={{ gap: 8 }}>
          <View style={[styles.group, { borderColor: "#FEE2E2" }]}>
            <MenuRow icon={LogOut} label="Log out" danger last onPress={() => setConfirmLogout(true)} />
          </View>
          <View style={[styles.group, { borderColor: "#FEE2E2" }]}>
            <MenuRow icon={Trash2} label="Delete account" danger last onPress={() => setConfirmDelete(true)} />
          </View>
        </View>
      </ScrollView>

      <ConfirmDialog
        visible={confirmLogout}
        title="Log out?"
        message="You will be signed out from your delivery account."
        busy={busy}
        onConfirm={logout}
        onCancel={() => setConfirmLogout(false)}
      />
      <ConfirmDialog
        visible={confirmDelete}
        icon={AlertTriangle}
        title="Delete account?"
        message="This marks your partner account inactive. Transaction history stays archived."
        confirmText={busy ? "Deleting…" : "Delete"}
        cancelText="Cancel"
        busy={busy}
        onConfirm={removeAccount}
        onCancel={() => setConfirmDelete(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: SLATE[200] },
  headerIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: "#FFEDD5", alignItems: "center", justifyContent: "center" },
  headerSub: { fontSize: 10, fontWeight: "500", color: SLATE[400], letterSpacing: 0.5 },
  card: { borderRadius: 16, borderWidth: 1, borderColor: SLATE[200], backgroundColor: "#fff", padding: 12, boxShadow: "0px 1px 2px rgba(15,23,42,0.05)" },
  photo: { width: 56, height: 56, borderRadius: 16, overflow: "hidden", borderWidth: 1, borderColor: SLATE[200], backgroundColor: SLATE[100], alignItems: "center", justifyContent: "center" },
  meta: { fontSize: 11, fontWeight: "500", color: SLATE[500], marginTop: 2 },
  online: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  verify: { marginTop: 8, alignSelf: "flex-start", borderRadius: 999, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 2, maxWidth: "100%" },
  caption: { fontSize: 10, fontWeight: "700", color: SLATE[400], letterSpacing: 0.6 },
  quick: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 12, borderWidth: 1, borderColor: SLATE[200], backgroundColor: "#fff", paddingHorizontal: 12, paddingVertical: 10 },
  quickIcon: { width: 32, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  group: { borderRadius: 12, borderWidth: 1, borderColor: SLATE[200], backgroundColor: "#fff", overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 12 },
  rowLine: { borderBottomWidth: 1, borderBottomColor: SLATE[100] },
  rowText: { flex: 1, fontSize: 14, fontWeight: "600" },
  shareBtn: { flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 8, backgroundColor: colors.primary },
});
