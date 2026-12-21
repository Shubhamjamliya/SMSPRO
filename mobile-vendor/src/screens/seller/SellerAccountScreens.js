// Web seller Coupons, Notifications, Profile, Support, More and PendingApproval.
import { useState } from "react";
import { Alert, Switch, View } from "react-native";
import { router } from "expo-router";
import {
  BarChart3, Bell, ChevronRight, CircleHelp, IndianRupee, LogOut, Package, RotateCcw, Store, Tag, Truck, Warehouse,
} from "lucide-react-native";
import {
  Card, Chips, EmptyState, Field, KeyValue, ListRow, Loader, Page, PrimaryButton, Section, SLATE, StatusPill, Text, formatDate, rupees, toast, useAction, useLoad,
} from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../api/client";
import seller from "../../api/seller";

// ---------- Coupons ----------

const EMPTY_COUPON = { code: "", discountType: "percentage", discountValue: "", minOrderValue: "", maxDiscount: "", usageLimit: "", perUserLimit: "1", validFrom: "", validTill: "", description: "", isFirstOrderOnly: false };
const isoDay = (v) => (v ? new Date(v).toISOString().slice(0, 10) : "");

function CouponForm({ initial, onCancel, onSaved }) {
  const [f, setF] = useState(initial);
  const [busy, run] = useAction();
  const set = (k) => (v) => setF((c) => ({ ...c, [k]: v }));
  const num = (k) => (v) => set(k)(v.replace(/[^0-9.]/g, ""));
  const save = () =>
    run(async () => {
      const code = f.code.trim().toUpperCase();
      if (!code) throw new Error("Enter a coupon code.");
      if (!(Number(f.discountValue) > 0)) throw new Error("Enter the discount.");
      if (f.discountType === "percentage" && Number(f.discountValue) > 100) throw new Error("Percentage can't be over 100.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f.validFrom) || !/^\d{4}-\d{2}-\d{2}$/.test(f.validTill)) throw new Error("Enter dates as YYYY-MM-DD.");
      if (f.validTill < f.validFrom) throw new Error("End date is before the start date.");
      const body = {
        code,
        couponCode: code,
        discountType: f.discountType,
        discountValue: Number(f.discountValue),
        minOrderValue: Number(f.minOrderValue) || 0,
        minOrderAmount: Number(f.minOrderValue) || 0,
        maxDiscount: f.maxDiscount ? Number(f.maxDiscount) : undefined,
        usageLimit: f.usageLimit ? Number(f.usageLimit) : undefined,
        perUserLimit: Number(f.perUserLimit) || 1,
        validFrom: f.validFrom,
        validTill: f.validTill,
        expiryDate: f.validTill,
        description: f.description.trim(),
        isFirstOrderOnly: f.isFirstOrderOnly,
      };
      await (f._id ? seller.updateCoupon(f._id, body) : seller.createCoupon(body));
      await onSaved();
    }, { success: "Coupon sent for admin approval." });

  return (
    <Card>
      <Field label="Code" value={f.code} onChangeText={set("code")} autoCapitalize="characters" />
      <Chips value={f.discountType} onChange={set("discountType")} options={[{ value: "percentage", label: "% off" }, { value: "fixed", label: "₹ off" }]} />
      <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
        <Field label="Discount" value={f.discountValue} onChangeText={num("discountValue")} keyboardType="decimal-pad" style={{ flex: 1 }} />
        <Field label="Min order (₹)" value={f.minOrderValue} onChangeText={num("minOrderValue")} keyboardType="decimal-pad" style={{ flex: 1 }} />
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Field label="Max discount (₹)" value={f.maxDiscount} onChangeText={num("maxDiscount")} keyboardType="decimal-pad" style={{ flex: 1 }} />
        <Field label="Total uses" value={f.usageLimit} onChangeText={num("usageLimit")} keyboardType="number-pad" style={{ flex: 1 }} />
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Field label="Valid from" placeholder="YYYY-MM-DD" value={f.validFrom} onChangeText={set("validFrom")} style={{ flex: 1 }} />
        <Field label="Valid till" placeholder="YYYY-MM-DD" value={f.validTill} onChangeText={set("validTill")} style={{ flex: 1 }} />
      </View>
      <Field label="Uses per customer" value={f.perUserLimit} onChangeText={num("perUserLimit")} keyboardType="number-pad" />
      <Field label="Description" value={f.description} onChangeText={set("description")} />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <Text>First order only</Text>
        <Switch value={f.isFirstOrderOnly} onValueChange={set("isFirstOrderOnly")} />
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <PrimaryButton title="Cancel" variant="outline" style={{ flex: 1 }} onPress={onCancel} />
        <PrimaryButton title="Submit" style={{ flex: 1 }} loading={busy} onPress={save} />
      </View>
    </Card>
  );
}

export function SellerCouponsScreen() {
  const [editing, setEditing] = useState(null);
  const [busy, run] = useAction();
  const { data, loading, refreshing, refresh, reload } = useLoad(async () => {
    const list = await seller.getCoupons();
    return Array.isArray(list) ? list : [];
  });
  const remove = (c) =>
    Alert.alert("Delete coupon?", c.code, [
      { text: "Keep", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => run(async () => { await seller.deleteCoupon(c._id || c.id); await reload(); }, { success: "Coupon deleted." }) },
    ]);

  return (
    <Page title="Coupons" backTo="/seller/more" refreshing={refreshing} onRefresh={refresh}>
      {editing ? (
        <CouponForm initial={editing} onCancel={() => setEditing(null)} onSaved={async () => { setEditing(null); await reload(); }} />
      ) : (
        <PrimaryButton title="New coupon" onPress={() => setEditing(EMPTY_COUPON)} />
      )}
      <View style={{ gap: 10, marginTop: 14 }}>
        {loading && !data ? <Loader /> : (data || []).length === 0 ? <EmptyState title="No coupons yet" detail="Coupons go live after admin approval." /> : data.map((c) => (
          <Card key={c._id || c.id}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontWeight: "800", fontSize: 16 }}>{c.code}</Text>
              <StatusPill status={c.status || "Pending"} />
            </View>
            <Text style={{ color: SLATE[600], marginTop: 4 }}>
              {c.discountType === "percentage" ? `${c.discountValue}% off` : `${rupees(c.discountValue)} off`}
              {Number(c.minOrderValue || c.minOrderAmount) ? ` on ${rupees(c.minOrderValue || c.minOrderAmount)}+` : ""}
            </Text>
            <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 4 }}>
              {formatDate(c.validFrom)} – {formatDate(c.validTill || c.expiryDate)} · used {c.usedCount || 0}{c.usageLimit ? `/${c.usageLimit}` : ""}
            </Text>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
              <PrimaryButton
                title="Edit"
                variant="outline"
                style={{ flex: 1 }}
                onPress={() => setEditing({
                  ...EMPTY_COUPON,
                  _id: c._id || c.id,
                  code: c.code || "",
                  discountType: c.discountType || "percentage",
                  discountValue: String(c.discountValue ?? ""),
                  minOrderValue: String(c.minOrderValue ?? c.minOrderAmount ?? ""),
                  maxDiscount: c.maxDiscount ? String(c.maxDiscount) : "",
                  usageLimit: c.usageLimit ? String(c.usageLimit) : "",
                  perUserLimit: String(c.perUserLimit || 1),
                  validFrom: isoDay(c.validFrom),
                  validTill: isoDay(c.validTill || c.expiryDate),
                  description: c.description || "",
                  isFirstOrderOnly: Boolean(c.isFirstOrderOnly),
                })}
              />
              <PrimaryButton title="Delete" variant="outline" tone="#DC2626" style={{ flex: 1 }} disabled={busy} onPress={() => remove(c)} />
            </View>
          </Card>
        ))}
      </View>
    </Page>
  );
}

// ---------- Notifications ----------

export function SellerNotificationsScreen() {
  const [, run] = useAction();
  const { data, setData, loading, refreshing, refresh } = useLoad(async () => {
    const r = await seller.getNotifications();
    return Array.isArray(r) ? r : r?.notifications || [];
  });
  const read = (n) => {
    if (n.isRead) return;
    setData((list) => list.map((x) => (x._id === n._id ? { ...x, isRead: true } : x)));
    seller.markNotificationRead(n._id).catch(() => {});
  };
  const readAll = () => run(async () => { await seller.markAllNotificationsRead(); setData((list) => (list || []).map((x) => ({ ...x, isRead: true }))); });

  return (
    <Page title="Notifications" backTo="/seller" refreshing={refreshing} onRefresh={refresh} right={<Text style={{ fontWeight: "700", color: SLATE[600] }} onPress={readAll}>Read all</Text>}>
      <View style={{ gap: 10 }}>
        {loading && !data ? <Loader /> : (data || []).length === 0 ? <EmptyState icon={Bell} title="No notifications" /> : data.map((n) => (
          <Card key={n._id} onPress={() => read(n)} style={!n.isRead ? { borderColor: "#86EFAC", backgroundColor: "#F0FDF4" } : null}>
            <Text style={{ fontWeight: "700" }}>{n.title}</Text>
            {n.message ? <Text style={{ color: SLATE[600], marginTop: 4 }}>{n.message}</Text> : null}
            <Text style={{ fontSize: 11, color: SLATE[400], marginTop: 6 }}>{formatDate(n.createdAt, true)}</Text>
          </Card>
        ))}
      </View>
    </Page>
  );
}

// ---------- Profile ----------

const PROFILE_FIELDS = [
  ["Shop", [["shopName", "Shop name"], ["name", "Owner name"], ["email", "Email", "email-address"], ["alternatePhone", "Alternate phone", "phone-pad"], ["supportEmail", "Support email", "email-address"], ["openingHours", "Opening hours (e.g. 09:00 AM - 09:00 PM)"]]],
  ["Payout", [["bankName", "Bank name"], ["accountHolderName", "Account holder"], ["accountNumber", "Account number", "number-pad"], ["ifscCode", "IFSC"], ["upiId", "UPI ID"]]],
  ["Documents", [["panNumber", "PAN"], ["gstNumber", "GST number"], ["fssaiNumber", "FSSAI number"]]],
];

const toForm = (p = {}) => ({
  name: p.name || "",
  shopName: p.shopName || "",
  email: p.email || "",
  alternatePhone: p.shopInfo?.alternatePhone || "",
  supportEmail: p.shopInfo?.supportEmail || "",
  openingHours: p.shopInfo?.openingHours || "",
  zoneId: p.shopInfo?.zoneId ? String(p.shopInfo.zoneId) : "",
  bankName: p.bankInfo?.bankName || "",
  accountHolderName: p.bankInfo?.accountHolderName || "",
  accountNumber: p.bankInfo?.accountNumber || "",
  ifscCode: p.bankInfo?.ifscCode || "",
  upiId: p.bankInfo?.upiId || "",
  panNumber: p.documents?.panNumber || "",
  gstNumber: p.documents?.gstNumber || "",
  fssaiNumber: p.documents?.fssaiNumber || "",
});

function ProfileForm({ profile, onSaved }) {
  const [f, setF] = useState(() => toForm(profile));
  const [busy, run] = useAction();
  const save = () =>
    run(async () => {
      if (f.ifscCode && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(f.ifscCode.toUpperCase())) throw new Error("Enter a valid IFSC code.");
      await seller.updateProfile({ ...f, ifscCode: f.ifscCode.toUpperCase() });
      await onSaved();
    }, { success: "Profile changes submitted for admin review." });
  return (
    <>
      {PROFILE_FIELDS.map(([title, fields]) => (
        <Section key={title} title={title}>
          <Card>
            {fields.map(([key, label, keyboardType]) => (
              <Field key={key} label={label} value={f[key]} onChangeText={(v) => setF((c) => ({ ...c, [key]: v }))} keyboardType={keyboardType} autoCapitalize={keyboardType ? "none" : "sentences"} />
            ))}
          </Card>
        </Section>
      ))}
      <View style={{ marginTop: 16 }}>
        <PrimaryButton title="Save profile" loading={busy} onPress={save} />
      </View>
    </>
  );
}

export function SellerProfileScreen() {
  const { setUser, signOut } = useAuth();
  const { data, loading, refreshing, refresh, reload } = useLoad(async () => {
    const p = await seller.getProfile();
    if (p) setUser(p);
    return p;
  });
  const del = () =>
    Alert.alert("Delete your seller account?", "This cannot be undone.", [
      { text: "Keep", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => { try { await seller.deleteAccount(); await signOut(); router.replace("/"); } catch (e) { toast.error(e.message); } } },
    ]);

  return (
    <Page title="Profile" backTo="/seller/more" refreshing={refreshing} onRefresh={refresh}>
      {loading && !data ? (
        <Loader />
      ) : !data ? (
        <EmptyState title="Could not load your profile" />
      ) : (
        <>
          <Card>
            <Text style={{ fontWeight: "800", fontSize: 16 }}>{data.shopName}</Text>
            <Text style={{ color: SLATE[500], marginTop: 2 }}>{data.phone}</Text>
            {data.address ? <Text style={{ color: SLATE[600], marginTop: 6, fontSize: 12 }}>{data.address}</Text> : null}
            <KeyValue label="Rating" value={`${Number(data.rating || 0).toFixed(1)} (${data.totalRatings || 0})`} />
            {data.hasPendingProfileUpdate ? <Text style={{ color: "#B45309", fontSize: 12, marginTop: 6 }}>Your last changes are waiting for admin review.</Text> : null}
          </Card>
          <ProfileForm key={data.updatedAt || "p"} profile={data} onSaved={reload} />
          <View style={{ marginTop: 16 }}>
            <PrimaryButton title="Delete account" variant="outline" tone="#DC2626" onPress={del} />
          </View>
        </>
      )}
    </Page>
  );
}

// ---------- More / Support / Pending ----------

const MENU = [
  { href: "/seller/inventory", label: "Inventory", icon: Warehouse },
  { href: "/seller/returns", label: "Returns", icon: RotateCcw },
  { href: "/seller/tracking", label: "Delivery tracking", icon: Truck },
  { href: "/seller/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/seller/earnings", label: "Earnings & withdrawals", icon: IndianRupee },
  { href: "/seller/coupons", label: "Coupons", icon: Tag },
  { href: "/seller/notifications", label: "Notifications", icon: Bell },
  { href: "/seller/profile", label: "Shop profile", icon: Store },
  { href: "/seller/products", label: "Products", icon: Package },
  { href: "/seller/support", label: "Help & support", icon: CircleHelp },
];

export function SellerMoreScreen() {
  const { user, signOut } = useAuth();
  const logout = () =>
    Alert.alert("Log out?", "", [
      { text: "Cancel", style: "cancel" },
      { text: "Log out", style: "destructive", onPress: async () => { await signOut(); router.replace("/"); } },
    ]);
  return (
    <Page title="More" subtitle={user?.shopName}>
      <View style={{ gap: 10 }}>
        {MENU.map((m) => (
          <ListRow key={m.href} icon={m.icon} title={m.label} onPress={() => router.push(m.href)} right={<ChevronRight size={18} color={SLATE[400]} />} />
        ))}
        <ListRow icon={LogOut} title="Log out" onPress={logout} right={<ChevronRight size={18} color={SLATE[400]} />} />
      </View>
    </Page>
  );
}

// Web SellerSupportPage: seller FAQs from /quick-commerce/public/faqs, by category, searchable.
export function SellerSupportScreen() {
  const [cat, setCat] = useState("All");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(null);
  const { data, loading } = useLoad(async () => {
    const res = await api.get("/quick-commerce/public/faqs", { params: { audience: "seller" } });
    const d = res?.result ?? res;
    return Array.isArray(d?.items) ? d.items : Array.isArray(d?.results) ? d.results : [];
  });
  const cats = ["All", ...new Set((data || []).map((f) => f.category).filter(Boolean))];
  const term = q.trim().toLowerCase();
  const list = (data || []).filter(
    (f) => (cat === "All" || f.category === cat) && (!term || `${f.question} ${f.answer}`.toLowerCase().includes(term)),
  );
  return (
    <Page title="Help & support" backTo="/seller/more">
      <Field placeholder="Search help" value={q} onChangeText={setQ} />
      <Chips value={cat} onChange={setCat} options={cats.map((c) => ({ value: c, label: c }))} />
      <View style={{ gap: 10, marginTop: 14 }}>
        {loading && !data ? <Loader /> : list.length === 0 ? <EmptyState icon={CircleHelp} title="No answers found" /> : list.map((f, i) => {
          const key = f._id || f.id || i;
          return (
            <Card key={key} onPress={() => setOpen(open === key ? null : key)}>
              <Text style={{ fontWeight: "700" }}>{f.question}</Text>
              {open === key ? <Text style={{ color: SLATE[600], marginTop: 8, lineHeight: 20 }}>{f.answer}</Text> : null}
            </Card>
          );
        })}
      </View>
    </Page>
  );
}

export function SellerPendingScreen() {
  const { user, signOut, setUser } = useAuth();
  const [busy, run] = useAction();
  const rejected = user?.approvalStatus === "rejected";
  const check = () =>
    run(async () => {
      const p = await seller.getProfile();
      if (p) setUser(p);
      if (p?.approved !== false && (!p?.approvalStatus || p.approvalStatus === "approved")) router.replace("/seller");
      else toast("Still under review.");
    });
  return (
    <Page title="Account review">
      <Card>
        <Text style={{ fontWeight: "800", fontSize: 18 }}>{rejected ? "Application not approved" : "Your shop is under review"}</Text>
        <Text style={{ color: SLATE[600], marginTop: 8 }}>
          {rejected
            ? user?.lastRejectionReason || user?.approvalNotes || "Please update your details and submit again."
            : "The SMSPRO team is checking your documents. You can start selling once your shop is approved."}
        </Text>
        <PrimaryButton title="Check status" loading={busy} onPress={check} style={{ marginTop: 14 }} />
        {rejected ? <PrimaryButton title="Update details" variant="outline" style={{ marginTop: 10 }} onPress={() => router.push("/seller/onboarding")} /> : null}
        <PrimaryButton title="Log out" variant="outline" style={{ marginTop: 10 }} onPress={async () => { await signOut(); router.replace("/"); }} />
      </Card>
    </Page>
  );
}
