// Web restaurant HubFinance + WithdrawalHistory, OutletTimings, coupons, Feedback (complaints),
// RestaurantSupport, profile (owner / bank / cuisines; sensitive changes go to admin review on
// the server), refer & earn, More and the pending / rejected screen.
import { useEffect, useState } from "react";
import { Alert, Share, Switch, View } from "react-native";
import { router } from "expo-router";
import {
  BadgeCheck, BarChart3, ChevronRight, Clock, CircleHelp, Gift, IndianRupee, ListOrdered, LogOut, MessageSquareWarning, Store, Tag,
} from "lucide-react-native";
import {
  Card, Chips, Divider, EmptyState, Field, KeyValue, ListRow, Loader, Page, PrimaryButton, Section, SLATE, Stat, StatusPill, Text, formatDate, rupees, useAction, useLoad,
} from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import r from "../../api/restaurant";

// ---------- Finance ----------

export function RestaurantFinanceScreen() {
  const [tab, setTab] = useState("summary");
  const [amount, setAmount] = useState("");
  const [busy, run] = useAction();
  const { data, loading, refreshing, refresh, reload } = useLoad(async () => {
    const [finance, withdrawals] = await Promise.all([r.getFinance(), r.getWithdrawals().catch(() => [])]);
    return { finance, withdrawals: Array.isArray(withdrawals) ? withdrawals : withdrawals?.withdrawals || [] };
  });
  const f = data?.finance || {};
  const e = f.earnings || {};
  const cycle = f.currentCycle || {};

  const withdraw = () =>
    run(async () => {
      const n = Number(amount);
      if (!(n > 0)) throw new Error("Enter an amount.");
      if (n > Number(e.availableBalance || 0)) throw new Error(`You can withdraw up to ${rupees(e.availableBalance)}.`);
      await r.requestWithdrawal(n);
      setAmount("");
      await reload();
    }, { success: "Withdrawal requested." });

  return (
    <Page title="Finance" refreshing={refreshing} onRefresh={refresh}>
      <Chips value={tab} onChange={setTab} options={[{ value: "summary", label: "Summary" }, { value: "orders", label: "This cycle" }, { value: "withdrawals", label: "Withdrawals" }]} />
      {loading && !data ? <Loader /> : tab === "summary" ? (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
            <Stat label="Available" value={rupees(e.availableBalance)} />
            <Stat label="Pending payout" value={rupees(e.pendingPayout)} />
            <Stat label="This cycle" value={rupees(cycle.totalEarnings)} />
            <Stat label="Orders this cycle" value={String(cycle.totalOrders || 0)} />
          </View>
          {e.referralEarnings ? <Card style={{ marginTop: 10 }}><KeyValue label="Referral earnings" value={rupees(e.referralEarnings)} /></Card> : null}
          <Section title="Withdraw">
            <Card>
              <Field label="Amount (₹)" value={amount} onChangeText={(v) => setAmount(v.replace(/[^0-9.]/g, ""))} keyboardType="decimal-pad" />
              <PrimaryButton title="Request withdrawal" loading={busy} onPress={withdraw} />
              <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 8 }}>Paid to the bank account in your profile.</Text>
            </Card>
          </Section>
        </>
      ) : tab === "orders" ? (
        <View style={{ gap: 10, marginTop: 14 }}>
          {(cycle.orders || []).length === 0 ? <EmptyState title="No orders in this cycle yet" /> : cycle.orders.map((o, i) => (
            <ListRow key={o.orderId || i} title={`#${o.orderId || o.id}`} subtitle={formatDate(o.createdAt || o.date, true)} right={<Text style={{ fontWeight: "800" }}>{rupees(o.payout ?? o.restaurantEarning ?? o.amount ?? o.total)}</Text>} />
          ))}
        </View>
      ) : (
        <View style={{ gap: 10, marginTop: 14 }}>
          {data.withdrawals.length === 0 ? <EmptyState title="No withdrawals yet" /> : data.withdrawals.map((w) => (
            <ListRow key={w._id} title={rupees(w.amount)} subtitle={`Requested ${formatDate(w.createdAt, true)}${w.processedAt ? ` · processed ${formatDate(w.processedAt)}` : ""}`} badges={<StatusPill status={w.status} />} />
          ))}
        </View>
      )}
    </Page>
  );
}

// ---------- Outlet timings ----------

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`).concat("23:59");
const label12 = (t) => {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
};
const defaultDays = () => Object.fromEntries(DAYS.map((d) => [d, { isOpen: true, openingTime: "09:00", closingTime: "22:00" }]));

export function RestaurantTimingsScreen() {
  const [days, setDays] = useState(null);
  const [open, setOpen] = useState("Monday");
  const [busy, run] = useAction();
  const { data, loading } = useLoad(() => r.getOutletTimings());
  useEffect(() => {
    if (!loading) setDays({ ...defaultDays(), ...(data || {}) });
  }, [data, loading]);

  const setDay = (d, patch) => setDays((x) => ({ ...x, [d]: { ...x[d], ...patch } }));
  const save = () =>
    run(async () => {
      for (const d of DAYS) {
        const v = days[d];
        if (v.isOpen && v.closingTime <= v.openingTime) throw new Error(`${d}: closing time must be after opening time.`);
      }
      await r.saveOutletTimings(days);
    }, { success: "Timings saved." });

  return (
    <Page title="Outlet timings" backTo="/restaurant/more" footer={<PrimaryButton title="Save timings" loading={busy} onPress={save} />}>
      {!days ? <Loader /> : (
        <View style={{ gap: 10 }}>
          {DAYS.map((d) => (
            <Card key={d} onPress={() => setOpen(open === d ? null : d)}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <View>
                  <Text style={{ fontWeight: "800" }}>{d}</Text>
                  <Text style={{ fontSize: 12, color: SLATE[500] }}>{days[d].isOpen ? `${label12(days[d].openingTime)} – ${label12(days[d].closingTime)}` : "Closed"}</Text>
                </View>
                <Switch value={days[d].isOpen} onValueChange={(v) => setDay(d, { isOpen: v })} />
              </View>
              {open === d && days[d].isOpen ? (
                <View style={{ marginTop: 10 }}>
                  <Text style={{ fontSize: 12, color: SLATE[600], marginBottom: 6 }}>Opens</Text>
                  <Chips value={days[d].openingTime} onChange={(v) => setDay(d, { openingTime: v })} options={TIMES.map((t) => ({ value: t, label: label12(t) }))} />
                  <Text style={{ fontSize: 12, color: SLATE[600], marginVertical: 6 }}>Closes</Text>
                  <Chips value={days[d].closingTime} onChange={(v) => setDay(d, { closingTime: v })} options={TIMES.map((t) => ({ value: t, label: label12(t) }))} />
                </View>
              ) : null}
            </Card>
          ))}
        </View>
      )}
    </Page>
  );
}

// ---------- Coupons ----------

const EMPTY_COUPON = { title: "", couponCode: "", discountType: "%", discount: "", maxDiscount: "", minPurchase: "", startDate: "", endDate: "", limitForSameUser: "" };

export function RestaurantCouponsScreen() {
  const [editing, setEditing] = useState(null);
  const [busy, run] = useAction();
  const { data, loading, refreshing, refresh, reload } = useLoad(async () => {
    const list = await r.getCoupons();
    return Array.isArray(list) ? list : list?.coupons || [];
  });
  const set = (k) => (v) => setEditing((e) => ({ ...e, [k]: v }));
  const save = () =>
    run(async () => {
      const f = editing;
      if (!f.title || !f.couponCode || !f.discount || !f.startDate || !f.endDate) throw new Error("Fill title, code, discount and dates.");
      if (![f.startDate, f.endDate].every((x) => /^\d{4}-\d{2}-\d{2}$/.test(x))) throw new Error("Dates must be YYYY-MM-DD.");
      const body = {
        couponName: f.title,
        couponCode: f.couponCode.toUpperCase(),
        discountType: f.discountType === "%" ? "percentage" : "fixed",
        discountValue: Number(f.discount),
        maxDiscount: Number(f.maxDiscount) || 0,
        minOrderAmount: Number(f.minPurchase) || 0,
        startDate: f.startDate,
        endDate: f.endDate,
        usageLimit: Number(f.limitForSameUser) || null,
        description: "",
      };
      await (f.id ? r.updateCoupon(f.id, body) : r.createCoupon(body));
      setEditing(null);
      await reload();
    }, { success: "Coupon sent for admin approval." });
  const remove = (c) =>
    Alert.alert("Delete coupon?", c.couponCode, [
      { text: "Keep", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => run(async () => { await r.deleteCoupon(c._id || c.id); await reload(); }, { success: "Coupon deleted." }) },
    ]);
  const day = (v) => (v ? new Date(v).toISOString().slice(0, 10) : "");

  return (
    <Page title="Coupons" backTo="/restaurant/more" refreshing={refreshing} onRefresh={refresh}>
      {editing ? (
        <Card>
          <Field label="Title" value={editing.title} onChangeText={set("title")} />
          <Field label="Code" value={editing.couponCode} onChangeText={set("couponCode")} autoCapitalize="characters" />
          <Chips value={editing.discountType} onChange={set("discountType")} options={[{ value: "%", label: "% off" }, { value: "₹", label: "₹ off" }]} />
          <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
            <Field label="Discount" value={editing.discount} onChangeText={(v) => set("discount")(v.replace(/[^0-9.]/g, ""))} keyboardType="decimal-pad" style={{ flex: 1 }} />
            <Field label="Max discount" value={editing.maxDiscount} onChangeText={(v) => set("maxDiscount")(v.replace(/[^0-9.]/g, ""))} keyboardType="decimal-pad" style={{ flex: 1 }} />
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field label="Min order (₹)" value={editing.minPurchase} onChangeText={(v) => set("minPurchase")(v.replace(/[^0-9.]/g, ""))} keyboardType="decimal-pad" style={{ flex: 1 }} />
            <Field label="Uses per customer" value={editing.limitForSameUser} onChangeText={(v) => set("limitForSameUser")(v.replace(/\D/g, ""))} keyboardType="number-pad" style={{ flex: 1 }} />
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field label="Start" placeholder="YYYY-MM-DD" value={editing.startDate} onChangeText={set("startDate")} style={{ flex: 1 }} />
            <Field label="End" placeholder="YYYY-MM-DD" value={editing.endDate} onChangeText={set("endDate")} style={{ flex: 1 }} />
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <PrimaryButton title="Cancel" variant="outline" style={{ flex: 1 }} onPress={() => setEditing(null)} />
            <PrimaryButton title="Submit" style={{ flex: 1 }} loading={busy} onPress={save} />
          </View>
        </Card>
      ) : <PrimaryButton title="New coupon" onPress={() => setEditing(EMPTY_COUPON)} />}
      <View style={{ gap: 10, marginTop: 14 }}>
        {loading && !data ? <Loader /> : (data || []).length === 0 ? <EmptyState title="No coupons" /> : data.map((c) => (
          <Card key={c._id || c.id}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={{ fontWeight: "800" }}>{c.couponCode}</Text>
              <StatusPill status={c.approvalStatus || "pending"} />
            </View>
            <Text style={{ color: SLATE[600], marginTop: 4 }}>{c.couponName} · {c.discountType === "percentage" ? `${c.discountValue}%` : rupees(c.discountValue)} off{c.minOrderAmount ? ` above ${rupees(c.minOrderAmount)}` : ""}</Text>
            <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 2 }}>{formatDate(c.startDate)} – {formatDate(c.endDate || c.expiryDate)}</Text>
            {c.rejectionReason ? <Text style={{ fontSize: 12, color: "#B91C1C", marginTop: 4 }}>Rejected: {c.rejectionReason}</Text> : null}
            <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
              <PrimaryButton
                title="Edit"
                variant="outline"
                style={{ flex: 1 }}
                onPress={() => setEditing({ id: c._id || c.id, title: c.couponName || "", couponCode: c.couponCode || "", discountType: c.discountType === "percentage" ? "%" : "₹", discount: String(c.discountValue ?? ""), maxDiscount: c.maxDiscount ? String(c.maxDiscount) : "", minPurchase: c.minOrderAmount ? String(c.minOrderAmount) : "", startDate: day(c.startDate), endDate: day(c.endDate || c.expiryDate), limitForSameUser: c.usageLimit ? String(c.usageLimit) : "" })}
              />
              <PrimaryButton title="Delete" variant="outline" tone="#DC2626" style={{ flex: 1 }} disabled={busy} onPress={() => remove(c)} />
            </View>
          </Card>
        ))}
      </View>
    </Page>
  );
}

// ---------- Feedback / complaints ----------

export function RestaurantFeedbackScreen() {
  const { data, loading, refreshing, refresh } = useLoad(async () => (await r.getComplaints({ limit: 100 }))?.complaints || []);
  return (
    <Page title="Customer complaints" backTo="/restaurant/more" refreshing={refreshing} onRefresh={refresh}>
      <View style={{ gap: 10 }}>
        {loading && !data ? <Loader /> : (data || []).length === 0 ? <EmptyState title="No complaints" /> : data.map((c) => (
          <Card key={c._id}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={{ fontWeight: "800", flex: 1 }}>{c.issueType || "Complaint"}</Text>
              <StatusPill status={c.status} />
            </View>
            <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 2 }}>{c.userId?.name || "Customer"} · #{c.orderId?.orderId || c.orderId} · {formatDate(c.createdAt, true)}</Text>
            {c.description ? <Text style={{ color: SLATE[700], marginTop: 6 }}>{c.description}</Text> : null}
            {c.adminResponse ? <Text style={{ color: "#15803D", marginTop: 6 }}>Admin: {c.adminResponse}</Text> : null}
          </Card>
        ))}
      </View>
    </Page>
  );
}

// ---------- Support ----------

const CATEGORIES = [["orders", "Orders"], ["payments", "Payments"], ["menu", "Menu"], ["restaurant", "Restaurant profile"], ["technical", "Technical"], ["other", "Other"]];

export function RestaurantSupportScreen() {
  const [form, setForm] = useState(null);
  const [busy, run] = useAction();
  const { data, loading, refreshing, refresh, reload } = useLoad(() => r.getTickets());
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const submit = () =>
    run(async () => {
      if (!form.subject.trim() || !form.description.trim()) throw new Error("Add a subject and describe the issue.");
      await r.createTicket({ category: form.category, issueType: form.issueType.trim(), subject: form.subject.trim(), orderRef: form.orderRef.trim(), priority: form.priority, description: form.description.trim() });
      setForm(null);
      await reload();
    }, { success: "Support ticket submitted." });

  return (
    <Page title="Help & support" backTo="/restaurant/more" refreshing={refreshing} onRefresh={refresh}>
      {form ? (
        <Card>
          <Chips value={form.category} onChange={set("category")} options={CATEGORIES.map(([value, label]) => ({ value, label }))} style={{ marginBottom: 12 }} />
          <Field label="Issue type" value={form.issueType} onChangeText={set("issueType")} />
          <Field label="Subject *" value={form.subject} onChangeText={set("subject")} />
          <Field label="Order id (if any)" value={form.orderRef} onChangeText={set("orderRef")} />
          <Chips value={form.priority} onChange={set("priority")} options={[{ value: "low", label: "Low" }, { value: "medium", label: "Medium" }, { value: "high", label: "High" }]} style={{ marginBottom: 12 }} />
          <Field label="Describe the issue *" value={form.description} onChangeText={set("description")} multiline />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <PrimaryButton title="Cancel" variant="outline" style={{ flex: 1 }} onPress={() => setForm(null)} />
            <PrimaryButton title="Submit" style={{ flex: 1 }} loading={busy} onPress={submit} />
          </View>
        </Card>
      ) : <PrimaryButton title="Raise a ticket" onPress={() => setForm({ category: "orders", issueType: "", subject: "", orderRef: "", priority: "medium", description: "" })} />}
      <View style={{ gap: 10, marginTop: 14 }}>
        {loading && !data ? <Loader /> : (data || []).length === 0 ? <EmptyState icon={CircleHelp} title="No tickets yet" /> : data.map((t) => (
          <Card key={t._id}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={{ fontWeight: "800", flex: 1 }}>{t.subject}</Text>
              <StatusPill status={t.status} />
            </View>
            <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 2 }}>{[t.issueType, t.orderRef, formatDate(t.createdAt, true)].filter(Boolean).join(" · ")}</Text>
            <Text style={{ color: SLATE[700], marginTop: 6 }}>{t.description}</Text>
            {t.adminResponse ? <Text style={{ color: "#15803D", marginTop: 6 }}>Support: {t.adminResponse}</Text> : null}
          </Card>
        ))}
      </View>
    </Page>
  );
}

// ---------- Profile ----------

const CUISINES = ["Burger", "Chinese", "Momos", "North Indian", "Pizza", "Rolls", "Sandwich", "Shawarma", "South Indian", "Biryani", "Desserts", "Ice Cream", "Fast Food", "Cafe", "Italian", "Mexican", "Thai", "Seafood", "Salad", "Healthy Food", "Juices", "Beverages", "Punjabi", "Gujarati", "Rajasthani", "Mughlai", "Street Food", "Bakery"];

export function RestaurantProfileScreen() {
  const { setUser } = useAuth();
  const [f, setF] = useState(null);
  const [busy, run] = useAction();
  const { data: me, loading, reload } = useLoad(async () => {
    const x = await r.getCurrent();
    if (x) setUser(x);
    return x;
  });
  useEffect(() => {
    if (!me) return;
    setF({
      ownerName: me.ownerName || "",
      ownerEmail: me.ownerEmail || "",
      cuisines: me.cuisines || [],
      accountHolderName: me.accountHolderName || "",
      accountNumber: me.accountNumber || "",
      ifscCode: me.ifscCode || "",
      upiId: me.upiId || "",
    });
  }, [me]);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const save = () =>
    run(async () => {
      if (f.ifscCode && !/^[A-Z0-9]{11}$/.test(f.ifscCode.toUpperCase())) throw new Error("Enter a valid IFSC code.");
      if (f.accountNumber && !/^\d{9,18}$/.test(f.accountNumber)) throw new Error("Account number must be 9–18 digits.");
      await r.updateProfile({ ...f, ifscCode: f.ifscCode.toUpperCase() });
      await reload();
    }, { success: "Saved. Bank changes are reviewed by the admin." });

  return (
    <Page title="Restaurant profile" backTo="/restaurant/more">
      {loading || !f ? <Loader /> : (
        <>
          <Card>
            <Text style={{ fontWeight: "800", fontSize: 16 }}>{me.restaurantName || me.name}</Text>
            <Text style={{ color: SLATE[500] }}>{me.primaryContactNumber || me.ownerPhone}</Text>
            {me.location?.formattedAddress || me.location?.addressLine1 ? <Text style={{ fontSize: 12, color: SLATE[600], marginTop: 6 }}>{me.location.formattedAddress || me.location.addressLine1}</Text> : null}
            {me.fssaiNumber ? <KeyValue label="FSSAI" value={`${me.fssaiNumber}${me.fssaiExpiry ? ` · till ${formatDate(me.fssaiExpiry)}` : ""}`} /> : null}
            {me.pendingUpdateStatus === "pending" ? <Text style={{ color: "#B45309", fontSize: 12, marginTop: 6 }}>Some changes are waiting for admin review.</Text> : null}
          </Card>
          <Section title="Owner">
            <Card>
              <Field label="Owner name" value={f.ownerName} onChangeText={set("ownerName")} />
              <Field label="Owner email" value={f.ownerEmail} onChangeText={set("ownerEmail")} keyboardType="email-address" autoCapitalize="none" />
            </Card>
          </Section>
          <Section title="Cuisines">
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {CUISINES.map((c) => {
                const on = f.cuisines.includes(c);
                return (
                  <Text key={c} onPress={() => set("cuisines")(on ? f.cuisines.filter((x) => x !== c) : [...f.cuisines, c])} style={{ borderWidth: 1, borderColor: on ? "#FF6A00" : SLATE[300], backgroundColor: on ? "#FFF1E6" : "#fff", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, overflow: "hidden" }}>
                    {c}
                  </Text>
                );
              })}
            </View>
          </Section>
          <Section title="Bank & payouts">
            <Card>
              <Field label="Account holder" value={f.accountHolderName} onChangeText={set("accountHolderName")} />
              <Field label="Account number" value={f.accountNumber} onChangeText={(v) => set("accountNumber")(v.replace(/\D/g, ""))} keyboardType="number-pad" />
              <Field label="IFSC" value={f.ifscCode} onChangeText={(v) => set("ifscCode")(v.toUpperCase())} autoCapitalize="characters" />
              <Field label="UPI ID" value={f.upiId} onChangeText={set("upiId")} autoCapitalize="none" />
            </Card>
          </Section>
          <PrimaryButton title="Save" loading={busy} onPress={save} style={{ marginTop: 16 }} />
        </>
      )}
    </Page>
  );
}

export function RestaurantReferScreen() {
  const { user } = useAuth();
  const { data, loading } = useLoad(() => r.getReferralDetails());
  // Web RestaurantReferEarn: the code is the restaurant's referralCode (or its id).
  const code = user?.referralCode || user?._id || "";
  const s = data?.stats || {};
  const referred = data?.referredRestaurants || [];
  return (
    <Page title="Refer & earn" backTo="/restaurant/more">
      {loading && !data ? <Loader /> : (
        <>
          <Card>
            <Text style={{ fontSize: 12, color: SLATE[500] }}>Your referral code</Text>
            <Text selectable style={{ fontSize: 22, fontWeight: "800", letterSpacing: 2, marginTop: 4 }}>{code || "-"}</Text>
            {code ? <PrimaryButton title="Share" style={{ marginTop: 12 }} onPress={() => Share.share({ message: `Join SMSPRO as a restaurant partner with my referral code ${code}` })} /> : null}
          </Card>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 12 }}>
            <Stat label="Referred" value={String(s.referralCount || 0)} />
            <Stat label="Earned" value={rupees(s.totalReferralEarnings)} />
            <Stat label="Reward per restaurant" value={rupees(s.rewardAmount)} />
            <Stat label="Pending" value={String(s.pendingCount || 0)} />
          </View>
          {referred.length ? (
            <Section title="Restaurants you referred">
              <View style={{ gap: 8 }}>
                {referred.map((x, i) => <ListRow key={x._id || i} title={x.restaurantName || x.name || "Restaurant"} badges={<StatusPill status={x.status || x.rewardStatus} />} />)}
              </View>
            </Section>
          ) : null}
        </>
      )}
    </Page>
  );
}

// ---------- More & pending ----------

const MENU = [
  { href: "/restaurant/orders/all", label: "All orders", icon: ListOrdered },
  { href: "/restaurant/timings", label: "Outlet timings", icon: Clock },
  { href: "/restaurant/coupons", label: "Coupons", icon: Tag },
  { href: "/restaurant/feedback", label: "Customer complaints", icon: MessageSquareWarning },
  { href: "/restaurant/profile", label: "Restaurant profile", icon: Store },
  { href: "/restaurant/refer", label: "Refer & earn", icon: Gift },
  { href: "/restaurant/finance", label: "Finance", icon: IndianRupee },
  { href: "/restaurant/plan", label: "Business plan", icon: BadgeCheck },
  { href: "/restaurant/categories", label: "Menu categories", icon: BarChart3 },
  { href: "/restaurant/support", label: "Help & support", icon: CircleHelp },
];

export function RestaurantMoreScreen() {
  const { user, signOut } = useAuth();
  const logout = () =>
    Alert.alert("Log out?", "", [
      { text: "Cancel", style: "cancel" },
      { text: "Log out", style: "destructive", onPress: async () => { await signOut(); router.replace("/"); } },
    ]);
  const del = () =>
    Alert.alert("Delete your restaurant account?", "This cannot be undone.", [
      { text: "Keep", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => { await r.deleteAccount(); await signOut(); router.replace("/"); } },
    ]);
  return (
    <Page title="More" subtitle={user?.restaurantName}>
      <View style={{ gap: 10 }}>
        {MENU.map((m) => <ListRow key={m.href} icon={m.icon} title={m.label} onPress={() => router.push(m.href)} right={<ChevronRight size={18} color={SLATE[400]} />} />)}
        <ListRow icon={LogOut} title="Log out" onPress={logout} right={<ChevronRight size={18} color={SLATE[400]} />} />
      </View>
      <Divider />
      <PrimaryButton title="Delete account" variant="outline" tone="#DC2626" style={{ marginTop: 8 }} onPress={del} />
    </Page>
  );
}
