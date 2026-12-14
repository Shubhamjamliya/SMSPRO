// Web service-provider Profile / ProfileDetails / AddressManagement, MyRatings, Notifications and
// the More menu. Once approved, the backend locks name and documents; only the service address
// (which also sets the provider's zone, i.e. where jobs come from) stays editable.
import { useState } from "react";
import { Alert, View } from "react-native";
import { router } from "expo-router";
import { Bell, ChevronRight, LogOut, MapPin, Star, User, Wallet } from "lucide-react-native";
import {
  Card, Divider, EmptyState, Field, Img, KeyValue, ListRow, Loader, Page, PrimaryButton, Section, SLATE, Text, formatDate, titleCase, toast, useAction, useLoad,
} from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import { currentPlace } from "../../lib/geo";
import { disconnectHsSocket } from "../../lib/hsSocket";
import sp from "../../api/serviceProvider";
import { idOf } from "./spShared";

const MENU = [
  { href: "/service-provider/profile", label: "Profile & service address", icon: User },
  { href: "/service-provider/wallet", label: "Wallet", icon: Wallet },
  { href: "/service-provider/ratings", label: "My ratings", icon: Star },
  { href: "/service-provider/notifications", label: "Notifications", icon: Bell },
];

export function SPMoreScreen() {
  const { user, signOut } = useAuth();
  const logout = () =>
    Alert.alert("Log out?", "", [
      { text: "Cancel", style: "cancel" },
      { text: "Log out", style: "destructive", onPress: async () => { await sp.logout(); disconnectHsSocket(); await signOut(); router.replace("/"); } },
    ]);
  return (
    <Page title="More" subtitle={user?.businessName || user?.name}>
      <View style={{ gap: 10 }}>
        {MENU.map((m) => (
          <ListRow key={m.href} icon={m.icon} title={m.label} onPress={() => router.push(m.href)} right={<ChevronRight size={18} color={SLATE[400]} />} />
        ))}
        <ListRow icon={LogOut} title="Log out" onPress={logout} right={<ChevronRight size={18} color={SLATE[400]} />} />
      </View>
      <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 18, lineHeight: 18 }}>
        Workers, training, subscription plans and support tickets are not available for service providers yet.
      </Text>
    </Page>
  );
}

const emptyAddress = { addressLine1: "", addressLine2: "", landmark: "", city: "", state: "", pincode: "", lat: null, lng: null };

export function SPProfileScreen() {
  const { setUser } = useAuth();
  const [addr, setAddr] = useState(null);
  const [busy, run] = useAction();
  const [locating, setLocating] = useState(false);
  const { data: v, loading, refreshing, refresh } = useLoad(async () => {
    const me = await sp.getProfile();
    if (me) setUser(me);
    setAddr({ ...emptyAddress, ...(me?.address || {}) });
    return me;
  });
  const set = (k) => (val) => setAddr((p) => ({ ...p, [k]: val }));

  const locate = async () => {
    setLocating(true);
    try {
      const p = await currentPlace();
      setAddr((a) => ({ ...a, lat: p.lat, lng: p.lng, city: a.city || p.city, addressLine1: a.addressLine1 || p.address }));
      toast.success("Location captured.");
    } catch (e) {
      toast.error(e?.message || "Could not get your location.");
    } finally {
      setLocating(false);
    }
  };

  const save = () => {
    if (!addr.addressLine1.trim() || !addr.city.trim()) return toast.error("Enter at least the address and city.");
    if (addr.pincode && !/^\d{6}$/.test(addr.pincode)) return toast.error("Pincode must be 6 digits.");
    run(async () => {
      const fullAddress = [addr.addressLine2, addr.addressLine1, addr.landmark, addr.city, addr.state, addr.pincode].filter(Boolean).join(", ");
      const me = await sp.updateProfile({ address: { ...addr, fullAddress } });
      if (me) setUser(me);
      await refresh();
    }, { success: "Address saved." });
  };

  if (loading && !v) return <Page title="Profile" backTo="/service-provider/more"><Loader /></Page>;
  return (
    <Page title="Profile" backTo="/service-provider/more" refreshing={refreshing} onRefresh={refresh}>
      <Card style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
        <Img src={v?.profilePhoto} style={{ width: 56, height: 56, borderRadius: 28 }} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: "800", fontSize: 16 }}>{v?.name}</Text>
          {v?.businessName ? <Text style={{ color: SLATE[600] }}>{v.businessName}</Text> : null}
          <Text style={{ color: SLATE[500], fontSize: 12 }}>+91 {v?.phone}</Text>
        </View>
      </Card>
      <Card style={{ marginTop: 12 }}>
        <KeyValue label="Status" value={titleCase(v?.approvalStatus)} />
        <KeyValue label="Level" value={v?.currentLevel || "-"} />
        <KeyValue label="Rating" value={v?.rating ? `★ ${v.rating}` : "-"} />
        <KeyValue label="Jobs done" value={String(v?.totalJobs ?? 0)} />
        <KeyValue label="Services" value={(v?.service || []).join(", ") || "-"} />
        {v?.email ? <KeyValue label="Email" value={v.email} /> : null}
        <Divider />
        <KeyValue label="Aadhaar" value={v?.aadhar?.number ? `XXXX XXXX ${String(v.aadhar.number).slice(-4)}` : "-"} />
        <KeyValue label="PAN" value={v?.pan?.number || "-"} />
        {v?.gstin ? <KeyValue label="GSTIN" value={v.gstin} /> : null}
        <KeyValue label="Police verification" value={titleCase(v?.policeVerification?.status) || "-"} />
      </Card>
      {v?.zoneStatus && v.zoneStatus.inZone === false ? (
        <Card style={{ marginTop: 12, backgroundColor: "#FFFBEB", borderColor: "#FDE68A" }}>
          <Text style={{ color: "#92400E", fontWeight: "700" }}>Your address is outside our service zones</Text>
          {v.zoneStatus.nearestZone ? <Text style={{ color: "#92400E", fontSize: 12, marginTop: 2 }}>Nearest: {v.zoneStatus.nearestZone.name} ({v.zoneStatus.nearestZone.distanceKm} km)</Text> : null}
        </Card>
      ) : null}
      {addr ? (
        <Section title="Service address">
          <Text style={{ fontSize: 12, color: SLATE[500], marginBottom: 10 }}>Jobs are matched to your zone from this address and its map location.</Text>
          <PrimaryButton title={addr.lat ? "Update map location" : "Use my current location"} variant="outline" loading={locating} left={<MapPin size={16} color={SLATE[700]} />} tone={SLATE[700]} onPress={locate} />
          {addr.lat ? <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 6 }}>Pinned at {Number(addr.lat).toFixed(5)}, {Number(addr.lng).toFixed(5)}</Text> : null}
          <Field style={{ marginTop: 12 }} label="House / flat / building" value={addr.addressLine2} onChangeText={set("addressLine2")} />
          <Field label="Street & area *" value={addr.addressLine1} onChangeText={set("addressLine1")} />
          <Field label="Landmark" value={addr.landmark} onChangeText={set("landmark")} />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field style={{ flex: 1 }} label="City *" value={addr.city} onChangeText={set("city")} />
            <Field style={{ flex: 1 }} label="Pincode" value={addr.pincode} onChangeText={(x) => set("pincode")(x.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" />
          </View>
          <Field label="State" value={addr.state} onChangeText={set("state")} />
          <PrimaryButton title="Save address" loading={busy} onPress={save} />
        </Section>
      ) : null}
    </Page>
  );
}

export function SPRatingsScreen() {
  const { data, loading, refreshing, refresh } = useLoad(() => sp.getRatings({ limit: 50 }));
  const s = data?.stats || {};
  return (
    <Page title="My ratings" backTo="/service-provider/more" refreshing={refreshing} onRefresh={refresh}>
      {loading && !data ? <Loader /> : (
        <>
          <Card style={{ alignItems: "center" }}>
            <Text style={{ fontSize: 32, fontWeight: "800" }}>★ {Number(s.averageRating || 0).toFixed(1)}</Text>
            <Text style={{ color: SLATE[500] }}>{s.totalReviews || 0} reviews</Text>
            <View style={{ alignSelf: "stretch", marginTop: 10 }}>
              {[5, 4, 3, 2, 1].map((n) => <KeyValue key={n} label={`${n} star`} value={String(s[`star${n}`] || 0)} />)}
            </View>
          </Card>
          <View style={{ gap: 10, marginTop: 14 }}>
            {data.rows.length === 0 ? <EmptyState icon={Star} title="No reviews yet" /> : data.rows.map((b) => (
              <Card key={idOf(b)}>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text style={{ fontWeight: "700" }}>{b.userId?.name || "Customer"}</Text>
                  <Text style={{ fontWeight: "800" }}>★ {b.rating}</Text>
                </View>
                {b.review ? <Text style={{ color: SLATE[700], marginTop: 4 }}>{b.review}</Text> : null}
                <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 4 }}>{[b.serviceId?.title || b.serviceName, formatDate(b.reviewedAt || b.updatedAt)].filter(Boolean).join(" · ")}</Text>
              </Card>
            ))}
          </View>
        </>
      )}
    </Page>
  );
}

export function SPNotificationsScreen() {
  const [busy, run] = useAction();
  const { data, loading, refreshing, refresh, setData } = useLoad(() => sp.listNotifications());
  const rows = data || [];
  const open = (n) => {
    if (!n.isRead) {
      sp.markNotificationRead(idOf(n)).catch(() => {});
      setData((list) => list.map((x) => (idOf(x) === idOf(n) ? { ...x, isRead: true } : x)));
    }
    const bookingId = n.data?.bookingId || (String(n.relatedType || "").toLowerCase() === "booking" ? n.relatedId : null);
    if (bookingId) router.push(`/service-provider/bookings/${bookingId}`);
  };
  return (
    <Page
      title="Notifications"
      backTo="/service-provider"
      refreshing={refreshing}
      onRefresh={refresh}
      right={rows.some((n) => !n.isRead) ? <Text style={{ fontWeight: "700", color: SLATE[600] }} onPress={busy ? undefined : () => run(async () => { await sp.markAllNotificationsRead(); await refresh(); })}>Read all</Text> : null}
    >
      {loading && !data ? <Loader /> : rows.length === 0 ? <EmptyState icon={Bell} title="No notifications" /> : (
        <View style={{ gap: 10 }}>
          {rows.map((n) => (
            <Card key={idOf(n)} onPress={() => open(n)} style={!n.isRead ? { borderColor: "#FDBA74", backgroundColor: "#FFF7ED" } : null}>
              <Text style={{ fontWeight: "700" }}>{n.title || titleCase(n.type)}</Text>
              {n.message ? <Text style={{ color: SLATE[600], marginTop: 2 }}>{n.message}</Text> : null}
              <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 4 }}>{formatDate(n.createdAt, true)}</Text>
            </Card>
          ))}
        </View>
      )}
    </Page>
  );
}
