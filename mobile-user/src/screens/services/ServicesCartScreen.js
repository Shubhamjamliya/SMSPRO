// Cart and checkout (web Checkout, "Your cart"): lines, address, time, GST, offers, wallet, points
// and the bill; then a professional is searched for. Online payment is taken on the booking page
// once somebody accepts, except an advance for "Pay at home", which is paid first.
import { router } from "expo-router";
import { Clock, FileText, Gift, House, Info, Minus, Package, Phone, Plus, ShoppingCart, Star, TicketCheck, Wallet } from "lucide-react-native";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import hs, { itemId } from "../../api/homeservice";
import { errorMessage, useAction, useLoad } from "../../components/kit";
import AddressSheet from "../../components/services/AddressSheet";
import { BreakdownSheet, money, OffersDialog, PaymentSheet, SlotDialog, Tick } from "../../components/services/CheckoutSheets";
import PartnerSearch from "../../components/services/PartnerSearch";
import { Bones, H, HsButton, HsHeader, idOf, LoadError, Media } from "../../components/services/ui";
import { Screen, Text, toast, useScopedFont } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { useAppLocation } from "../../context/LocationContext";
import { payAndVerify } from "../../lib/razorpay";
import { bookingRequest, breakdown, computeBill, promoRequest, settingsOf, unitPrice } from "./checkout";
import { dayText } from "./slots";
import useHsCart from "./useHsCart";

const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const goHome = () => router.dismissTo("/services");

const Box = ({ children, style }) => <View style={[styles.box, style]}>{children}</View>;
const Edit = ({ title, onPress }) => <Pressable hitSlop={12} onPress={onPress} style={{ alignSelf: "flex-start" }}><Text style={{ fontSize: 12, fontWeight: "700", color: H.brand }}>{title}</Text></Pressable>;

function Empty() {
  return (
    <View style={{ alignItems: "center", paddingVertical: 80, paddingHorizontal: 16 }}>
      <ShoppingCart size={64} color={H.muted} strokeWidth={1.5} />
      <Text heading style={{ marginTop: 16, fontSize: 16, fontWeight: "700", color: H.text }}>Your cart is empty</Text>
      <Text style={{ marginTop: 4, marginBottom: 20, fontWeight: "500", textAlign: "center", color: H.sub }}>{"Looks like you haven't added anything yet — let's find something for you."}</Text>
      <HsButton title="Browse services" onPress={goHome} style={{ borderRadius: 14, paddingHorizontal: 24 }} textStyle={{ fontSize: 14 }} />
    </View>
  );
}

function Lines({ group, cart }) {
  const count = group.items.reduce((n, l) => n + (l.serviceCount || 1), 0);
  return (
    <View style={[styles.box, { padding: 0, marginBottom: 16 }]}>
      <View style={styles.groupHead}>
        <Package size={14} color={H.brand} />
        <Text style={{ flex: 1, fontSize: 9, lineHeight: 14, fontWeight: "700", letterSpacing: 0.9, textTransform: "uppercase", color: H.text }}>{group.title}</Text>
        <Text style={{ fontSize: 9, fontWeight: "600", color: H.muted }}>{count} {count === 1 ? "service" : "services"}</Text>
      </View>
      {group.items.map((l, i) => {
        const [name, ...rest] = String(l.card?.title || l.title || "Service").split(" - ");
        const n = l.serviceCount || 1;
        const busy = cart.busyId === itemId(l);
        return (
          <View key={itemId(l)} style={[styles.line, i > 0 && { borderTopWidth: 1, borderTopColor: H.border }]}>
            <Media src={l.icon || l.card?.imageUrl} width={48} style={styles.lineImage} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text heading style={{ fontSize: 12, lineHeight: 15, fontWeight: "700", color: H.text }}>{name}</Text>
              <Text style={{ marginTop: 4, fontSize: 10, lineHeight: 13, fontWeight: "600", color: H.sub }}><Text style={{ fontSize: 10, color: "#fb2c36" }}>• </Text>{rest.join(" - ") || "Standard Option"}</Text>
            </View>
            <View style={{ alignItems: "flex-end", gap: 6 }}>
              <View style={[styles.stepper, busy && { opacity: 0.5 }]}>
                <Pressable accessibilityLabel="Remove one" hitSlop={{ top: 10, bottom: 10, left: 12, right: 2 }} disabled={Boolean(cart.busyId)} onPress={() => cart.setCount(l, n - 1)} style={styles.step}><Minus size={10} color={H.brand} strokeWidth={3} /></Pressable>
                <Text style={{ minWidth: 16, fontSize: 10, fontWeight: "700", textAlign: "center", color: H.text }}>{n}</Text>
                <Pressable accessibilityLabel="Add one more" hitSlop={{ top: 10, bottom: 10, left: 2, right: 12 }} disabled={Boolean(cart.busyId)} onPress={() => cart.setCount(l, n + 1)} style={styles.step}><Plus size={10} color={H.brand} strokeWidth={3} /></Pressable>
              </View>
              {l.isPriceDisclosed === false ? <Text style={styles.hidden}>Not Disclosed</Text> : <Text style={{ fontSize: 12, fontWeight: "700", color: H.text }}>{money(unitPrice(l) * n)}</Text>}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const Row = ({ label, value, color = H.text, note }) => (
  <View>
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
      <Text style={{ flexShrink: 1, fontWeight: "500", color }}>{label}</Text>
      <Text style={{ fontWeight: "700", color }}>{value}</Text>
    </View>
    {note ? <Text style={{ marginTop: 4, fontSize: 11, lineHeight: 15, color: H.muted }}>{note}</Text> : null}
  </View>
);

export default function ServicesCartScreen() {
  const insets = useSafeAreaInsets();
  const font = useScopedFont("500");
  const { user } = useAuth();
  const { location } = useAppLocation();
  const cart = useHsCart();
  const [picked, setPicked] = useState(null);
  const [when, setWhen] = useState({ instant: false, date: null, slot: null });
  const [sheet, setSheet] = useState(null);
  const [details, setDetails] = useState(null);
  const [gst, setGst] = useState({ on: false, value: "" });
  const [promo, setPromo] = useState(null);
  const [promoError, setPromoError] = useState("");
  const [applying, setApplying] = useState(false);
  const [usePoints, setUsePoints] = useState(false);
  const [wallet, setWallet] = useState({ on: false, value: "" });
  const [atHome, setAtHome] = useState(false);
  const [search, setSearch] = useState(null);
  const [saving, runSave] = useAction();

  const { data, error, refreshing, refresh, setData } = useLoad(async () => {
    const [checkout, zoneId, config] = await Promise.all([hs.getCheckoutData(), hs.getZoneId(location), hs.getConfig().catch(() => null)]);
    return { cfg: settingsOf(checkout, zoneId), policy: config?.settings?.cancellationPageConfig || {} };
  }, [location?.latitude, location?.longitude], { silent: true });

  if (!cart.items.length && !search) {
    return (
      <Screen background="#fff" statusBarStyle="dark" edges={[]}>
        <HsHeader title="Your cart" size={18} box={36} onBack={() => (router.canGoBack() ? router.back() : goHome())} />
        {cart.loading ? <Bones shapes={[["100%", 110, 8], ["100%", 60, 8], ["100%", 70, 8], ["100%", 60, 8], ["100%", 180, 8]]} /> : <Empty />}
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen background="#fff" statusBarStyle="dark" edges={[]}>
        <HsHeader title="Your cart" size={18} box={36} />
        {error ? <LoadError text="Failed to load checkout data." onRetry={refresh} /> : <Bones shapes={[["100%", 110, 8], ["100%", 60, 8], ["100%", 70, 8], ["100%", 60, 8], ["100%", 180, 8]]} />}
      </Screen>
    );
  }

  const { cfg, policy } = data;
  // The address chosen here, else where the app is set to, else the saved default.
  const here = location?.latitude && (location.formattedAddress || location.address)
    ? { type: "home", addressLine1: location.formattedAddress || location.address, city: location.city, state: location.state, pincode: location.pincode || location.postalCode || location.zipCode || "", lat: Number(location.latitude), lng: Number(location.longitude) }
    : null;
  const address = picked || here || cfg.addresses.find((a) => a.isDefault) || cfg.addresses[0] || null;
  // An offer belongs to the cart it was applied to.
  const signature = cart.items.map((l) => `${itemId(l)}x${l.serviceCount}`).join();
  const offer = promo?.signature === signature ? promo : null;
  const payAtHome = atHome;
  const bill = computeBill(cart.items, { cfg, instant: when.instant, promo: offer, usePoints, wallet: wallet.on ? wallet.value : 0, payAtHome });
  const first = cart.items[0];
  const ask = { serviceId: idOf(first?.serviceId), lat: address?.lat ?? undefined, lng: address?.lng ?? undefined, brandName: first?.sectionTitle || undefined, isConsultation: first?.isConsultation };
  const ready = when.instant || Boolean(when.slot);
  const gstin = gst.on ? gst.value.trim() : "";

  const saveAddress = async (next, wasSaved) => {
    setPicked(next);
    setPromo(null);
    setWhen((w) => ({ ...w, slot: null }));
    setSheet(null);
    if (!wasSaved) {
      const known = cfg.addresses.some((a) => a.addressLine1?.toLowerCase() === next.addressLine1.toLowerCase() && (a.addressLine2 || "").toLowerCase() === (next.addressLine2 || "").toLowerCase());
      if (!known) {
        await runSave(async () => {
          const list = [...cfg.addresses.map((a) => ({ ...a, isDefault: false })), { ...next, type: next.type || "home", isDefault: true }];
          const res = await hs.updateProfile({ addresses: list });
          setData((d) => ({ ...d, cfg: { ...d.cfg, addresses: res?.user?.addresses || list } }));
        }, { success: "New address saved to profile!", errorFallback: "The address is used for this booking but could not be saved." });
      }
    }
    setSheet("slot");
  };

  const applyOffer = async (raw) => {
    const code = raw.trim().toUpperCase();
    if (!code || applying) return;
    setApplying(true);
    setPromoError("");
    const finish = (value, message) => {
      setPromo({ ...value, signature });
      setSheet(null);
      toast.success(message);
    };
    try {
      const body = promoRequest(code, cart.items, bill, address);
      const res = await hs.applyPromo(body).catch((err) => {
        // An unknown promo may be a gift voucher.
        if (/invalid or inactive/i.test(err.message || "")) return null;
        throw err;
      });
      if (res?.success) {
        finish({ ...res.data, code: res.data?.code || code, source: "promo" }, res.message || "Promo code applied!");
        return;
      }
      const gift = await hs.redeemVoucher({ code, serviceId: body.serviceId, basePrice: body.basePrice, quantity: body.quantity });
      if (!gift?.success) throw new Error(gift?.message || "Invalid promo or gift voucher code");
      if (gift.data?.type === "wallet") {
        setSheet(null);
        toast.success(gift.message || `₹${gift.data.value} added to your wallet balance!`);
        refresh();
      } else finish({ ...gift.data, source: "voucher" }, gift.message || "Gift voucher applied!");
    } catch (err) {
      setPromoError(errorMessage(err, "Invalid promo or gift voucher code"));
    } finally {
      setApplying(false);
    }
  };

  const openBooking = (id, message) => {
    setSearch(null);
    if (message) toast.success(message);
    router.replace(`/services/booking/${id}`);
  };

  const payAdvance = async (booking, groupId) => {
    const id = idOf(booking);
    const razorpay = await hs.createPaymentOrder(id, groupId, "pay_at_home");
    const outcome = await payAndVerify({ razorpay, description: `Advance Payment for ${booking.serviceName || "service"}`, prefill: { name: cfg.name || user?.name, phone: cfg.phone || user?.phone }, verify: hs.verifyPayment });
    if (outcome.status !== "paid") {
      toast.error(outcome.cancelled ? "The advance was not paid, so this booking is not confirmed yet." : outcome.message);
      openBooking(id);
      return false;
    }
    toast.success("Advance Payment successful!");
    return true;
  };

  const book = async () => {
    if (search) return;
    setSheet(null);
    const advance = payAtHome && bill.codNow > 0;
    setSearch({});
    let made = null;
    try {
      const body = bookingRequest({ items: cart.items, bill, cfg, address, instant: when.instant, date: when.date, slot: when.slot, payAtHome, usePoints, promo: offer, gstin });
      const res = await (bill.groups.length > 1 ? hs.createBookingGroup(body) : hs.createBooking(body));
      const bookings = res?.bookings?.length ? res.bookings : [{ ...res?.data, noVendorsFound: res?.noVendorsFound }];
      made = bookings[0];
      if (!idOf(made)) throw new Error(res?.message || "Failed to search for partners. Please try again.");
      if (advance) {
        setSearch(null);
        if (!(await payAdvance(made, res.bookingGroupId || null))) return;
      }
      await hs.clearCart().catch(() => {});
      if (made.noVendorsFound) openBooking(idOf(made), "No immediate professionals found. Request sent to Admin for manual assignment!");
      else setSearch({ booking: made, others: bookings.slice(1) });
    } catch (err) {
      if (made) {
        toast.error(errorMessage(err, "Failed to process payment"));
        openBooking(idOf(made));
      } else if (err.status === 409 && err.data?.code === "SLOT_UNAVAILABLE") {
        setSearch(null);
        toast.error(err.message || "That time slot is fully booked. Please choose another.");
        setWhen((w) => ({ ...w, slot: null }));
        setSheet("slot");
      } else setSearch({ error: err });
    }
  };

  const main = () => {
    if (!address) setSheet("address");
    else if (!ready) setSheet("slot");
    else if (gstin && !GSTIN.test(gstin)) toast.error("Please enter a valid 15-character GSTIN");
    else setSheet("pay");
  };
  const typeWallet = (text) => {
    const value = text.replace(/[^0-9.]/g, "");
    if (Number(value) > bill.walletMax) {
      toast.error(`Maximum allowable wallet usage is ₹${bill.walletMax}`);
      setWallet({ on: true, value: String(bill.walletMax) });
    } else setWallet({ on: true, value });
  };
  const low = bill.groups.filter((g) => g.minCharge > 0);
  const shown = details && bill.groups.find((g) => g.key === details);

  return (
    <Screen background="#fff" statusBarStyle="dark" edges={[]}>
      <HsHeader title="Your cart" size={18} box={36} onBack={() => (router.canGoBack() ? router.back() : goHome())} />
      <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { refresh(); cart.reload(); }} colors={[H.brand]} />} contentContainerStyle={{ padding: 16, paddingBottom: 24 }}>
        {bill.savings > 0 ? (
          <View style={styles.saving}>
            <View style={styles.savingIcon}><Star size={22} color="#fff" fill="#fff" /></View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 12, letterSpacing: 0.6, textTransform: "uppercase", color: "#00a63e" }}>Smart Choice!</Text>
              <Text style={{ color: "#0f172b" }}>{`You're saving ${money(bill.savings)}`}</Text>
            </View>
            <Text style={styles.best}>BEST PRICE</Text>
          </View>
        ) : null}
        {bill.groups.map((g) => <Lines key={g.key} group={g} cart={cart} />)}

        <Box style={styles.row}>
          <Phone size={20} color="#6a7282" />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "500", color: H.text }}>{cfg.name || user?.name || "Verified Customer"}</Text>
            <Text style={{ fontSize: 12, color: H.sub }}>{cfg.phone || user?.phone || ""}</Text>
          </View>
        </Box>

        <Box>
          {address ? (
            <View style={styles.row}>
              <House size={20} color="#6a7282" />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 12, color: H.muted }}>Delivery Address</Text>
                <Text style={{ lineHeight: 20, fontWeight: "500", color: H.text }}>{address.addressLine2 ? `${address.addressLine2}, ` : ""}{address.addressLine1}</Text>
              </View>
              <Edit title="Edit" onPress={() => setSheet("address")} />
            </View>
          ) : (
            <HsButton title="+ Add Delivery Address" icon={House} outline color="#e7000b" onPress={() => setSheet("address")} style={{ height: 38, borderRadius: 8, borderColor: "#ffc9c9" }} textStyle={{ fontSize: 12, fontWeight: "600" }} />
          )}
        </Box>

        <Box style={styles.row}>
          <Clock size={20} color="#6a7282" />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 12, color: H.muted }}>Scheduled Time Slot</Text>
            {when.instant ? <Text style={{ fontWeight: "600", color: "#d08700" }}>⚡ Instant (Priority)</Text> : (
              <Text style={{ lineHeight: 20, fontWeight: "500", color: when.slot ? H.text : "#99a1af" }}>{when.slot ? `${dayText(when.date)} • ${when.slot.label}` : "Select Date & Time Slot"}</Text>
            )}
          </View>
          <Edit title={ready ? "Edit" : "Select"} onPress={() => setSheet("slot")} />
        </Box>

        <Box>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: gst.on }} onPress={() => setGst({ on: !gst.on, value: "" })} style={styles.row}>
            <Tick on={gst.on} />
            <FileText size={16} color="#6a7282" />
            <Text style={{ flex: 1, fontWeight: "500", color: H.text }}>I have a GST Number <Text style={{ fontSize: 12, color: H.sub }}>(for GST invoice)</Text></Text>
          </Pressable>
          {gst.on ? (
            <View style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: H.border }}>
              <TextInput autoFocus value={gst.value} onChangeText={(t) => setGst({ on: true, value: t.toUpperCase() })} maxLength={15} autoCapitalize="characters" autoCorrect={false} placeholder="Enter GSTIN (e.g. 22AAAAA0000A1Z5)" placeholderTextColor={H.muted} style={[styles.input, font]} />
              {gst.value && !GSTIN.test(gst.value) ? <Text style={{ marginTop: 4, fontSize: 12, color: "#f59e0b" }}>Please enter a valid 15-character GSTIN</Text> : null}
            </View>
          ) : null}
        </Box>

        <Box style={{ padding: 16 }}>
          <Pressable onPress={() => { setPromoError(""); setSheet("offers"); }} style={[styles.row, { gap: 8, marginBottom: 12 }]}>
            <View style={{ padding: 6, borderRadius: 10, backgroundColor: "#eef2ff" }}><TicketCheck size={16} color="#4f39f6" /></View>
            <Text heading style={{ flex: 1, fontWeight: "500", color: H.text }}>Coupons and offers</Text>
            <Text style={{ fontSize: 12, fontWeight: "700", color: H.brand }}>View all ›</Text>
          </Pressable>
          {offer ? (
            <View style={styles.offer}>
              <View style={styles.offerIcon}><Text style={{ color: "#fff" }}>%</Text></View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={{ letterSpacing: 0.35, textTransform: "uppercase", color: H.text }}>{offer.code}</Text>
                  <Text style={styles.appliedTag}>APPLIED</Text>
                </View>
                <Text style={{ marginTop: 2, fontSize: 12, color: H.sub }}>Saved ₹{offer.discountAmount} extra!</Text>
              </View>
              <Pressable hitSlop={10} onPress={() => setPromo(null)}><Text style={{ fontSize: 12, color: "#e7000b" }}>Remove</Text></Pressable>
            </View>
          ) : <Text style={{ fontSize: 12, color: H.sub }}>{'Tap "View all" to pick an offer and apply it.'}</Text>}
        </Box>

        {cfg.wallet > 0 ? (
          <Box>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: wallet.on }} onPress={() => setWallet({ on: !wallet.on, value: "" })} style={styles.row}>
              <View style={[styles.chip, { backgroundColor: "#ecfdf5" }]}><Wallet size={16} color="#00bc7d" /></View>
              <View style={{ flex: 1 }}>
                <Text heading style={{ fontWeight: "600", color: H.text }}>User Wallet Balance</Text>
                <Text style={{ fontSize: 12, color: H.sub }}>Available: ₹{cfg.wallet}</Text>
              </View>
              <Tick on={wallet.on} />
            </Pressable>
            {wallet.on ? (
              <View style={{ gap: 8, marginTop: 12 }}>
                <View style={[styles.input, { flexDirection: "row", alignItems: "center", gap: 6 }]}>
                  <Text style={{ fontWeight: "700", color: "#90a1b9" }}>₹</Text>
                  <TextInput value={wallet.value} onChangeText={typeWallet} keyboardType="decimal-pad" placeholder="Enter amount to redeem" placeholderTextColor={H.muted} style={[{ flex: 1, height: 42, paddingVertical: 0, color: H.text }, font]} />
                  <Pressable hitSlop={8} onPress={() => setWallet({ on: true, value: String(bill.walletMax) })}><Text style={styles.max}>MAX</Text></Pressable>
                </View>
                {bill.walletOff > 0 ? <Text style={{ fontSize: 12, fontWeight: "700", color: "#00a63e" }}>✓ Deducted from wallet: -₹{bill.walletOff}</Text> : null}
                <Text style={{ fontSize: 10, color: "#90a1b9" }}>(Max {cfg.walletPercent}% usage per booking: ₹{bill.walletCap} max)</Text>
              </View>
            ) : null}
          </Box>
        ) : null}

        {cfg.points > 0 ? (
          <Box>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: usePoints }} onPress={() => setUsePoints(!usePoints)} style={styles.row}>
              <View style={[styles.chip, { backgroundColor: "#fffbeb" }]}><Gift size={16} color="#fe9a00" /></View>
              <View style={{ flex: 1 }}>
                <Text heading style={{ fontWeight: "600", color: H.text }}>Loyalty Points</Text>
                <Text style={{ fontSize: 12, color: H.sub }}>Balance: {cfg.points} points (1 Point = ₹{cfg.pointValue})</Text>
              </View>
              <Tick on={usePoints} />
            </Pressable>
            {bill.points > 0 ? <View style={{ marginTop: 10 }}><Row label="Points to redeem:" value={`-${bill.points} points (Saved ₹${bill.pointsOff})`} color="#00a63e" /></View> : null}
          </Box>
        ) : null}

        <Box style={{ borderWidth: 2, paddingTop: 14, overflow: "hidden" }}>
          <View style={styles.topLine} />
          <View style={[styles.row, { gap: 8, marginBottom: 16 }]}>
            <ShoppingCart size={16} color={H.brand} />
            <Text heading style={{ fontWeight: "500", fontSize: 16, lineHeight: 24, color: H.text }}>Payment Summary</Text>
          </View>
          <View style={{ gap: 12 }}>
            {bill.groups.map((g) => (
              <View key={g.key}>
                <Pressable hitSlop={6} onPress={() => setDetails(g.key)} style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <View style={styles.dotted}><Text style={{ color: H.sub }}>{g.title}</Text></View>
                  <Text style={{ fontWeight: "500", color: H.text }}>{money(g.listed)}</Text>
                </Pressable>
                {offer?.categoryTitle === g.title ? <View style={{ marginTop: 4, paddingLeft: 12 }}><Row label={`${offer.code} applied on this category`} value={`-${money(bill.promoOff)}`} color="#4f39f6" /></View> : null}
              </View>
            ))}
            {bill.savings > 0 ? <Row label="Plan/Item Discount" value={`-${money(bill.savings)}`} color="#00a63e" /> : null}
            {offer && !offer.categoryTitle ? <Row label={`${offer.code}  Promo Discount`} value={`-${money(bill.promoOff)}`} color="#4f39f6" /> : null}
            {cfg.penalty > 0 ? <Row label="Previous Penalty" value={`+${money(cfg.penalty)}`} color="#e7000b" /> : null}
            {bill.pointsOff > 0 ? <Row label="Loyalty Discount" value={`-${money(bill.pointsOff)}`} color="#00a63e" /> : null}
            {bill.walletOff > 0 ? <Row label="Wallet Discount" value={`-${money(bill.walletOff)}`} color="#00a63e" /> : null}
            {bill.instantFee > 0 ? <Row label="⚡ Instant Booking Fee" value={`+${money(bill.instantFee)}`} color="#d08700" note={bill.groups.length > 1 ? `₹${cfg.instantFee} × ${bill.groups.length} categories — each professional gets their own instant fee` : null} /> : null}
            {low.length ? <Row label="Minimum Cart Charge" value={`+${money(bill.minCharge)}`} note={low.length > 1 ? `${low.map((g) => `${g.title} needs ${money(g.min)}`).join(", ")}. Add more items to skip these charges.` : `This category needs a minimum cart of ${money(low[0].min)}. Add more items to skip this charge.`} /> : null}
            <View style={{ marginTop: 8, paddingTop: 16, borderTopWidth: 1, borderTopColor: H.border }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ color: H.text }}>Total Payable</Text>
                <View style={{ alignItems: "flex-end" }}>
                  {bill.total === 0 && bill.listTotal > 0 ? <Text style={{ fontSize: 12, textDecorationLine: "line-through", color: "#99a1af" }}>{money(bill.listTotal)}</Text> : null}
                  <Text style={{ fontSize: 18, lineHeight: 28, color: bill.total === 0 ? "#00a63e" : H.text }}>{bill.total === 0 ? "FREE" : money(bill.total)}</Text>
                </View>
              </View>
              {payAtHome && bill.codNow > 0 ? (
                <View style={styles.split}>
                  <Row label="Pay Online (Advance):" value={money(bill.codNow)} />
                  <Row label="Pay at Home (COD):" value={money(bill.codLater)} color="#e7000b" />
                </View>
              ) : null}
            </View>
          </View>
        </Box>

        <View style={styles.note}>
          <View style={styles.noteIcon}><Info size={20} color="#f54900" /></View>
          <View style={{ flex: 1 }}>
            <Text heading style={{ fontWeight: "500", marginBottom: 4, color: "#f54900" }}>{policy.checkoutNoteTitle || "Note"}</Text>
            <Text style={{ lineHeight: 22.75, fontWeight: "500", color: H.sub }}>{policy.checkoutNoteDesc || "This is a base booking cost. Additional service cost is decided by the partner after service bill preparation."}</Text>
          </View>
        </View>

        {policy.showCheckoutPolicy && policy.checkoutPolicyText?.trim() ? (
          <Box>
            <Text heading style={{ fontWeight: "500", marginBottom: 6, color: H.text }}>{policy.checkoutPolicyTitle || "Cancellation policy"}</Text>
            <Text numberOfLines={4} style={{ fontSize: 12, lineHeight: 19.5, color: H.sub }}>{policy.checkoutPolicyText}</Text>
            {policy.checkoutPolicyShowLink !== false ? <Pressable hitSlop={8} onPress={() => router.push("/services/cancellation-policy")}><Text style={{ marginTop: 4, fontWeight: "500", color: H.brand }}>Read cancellation policy</Text></Pressable> : null}
          </Box>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 10 }]}>
        <HsButton
          title={!address ? "Add address to proceed" : when.instant ? "⚡ Book Instantly Now" : ready ? "Select Payment Method" : "Select Date & Time Slot"}
          busy={saving}
          onPress={main}
          style={{ height: 40, borderRadius: 8 }}
          textStyle={{ fontSize: 12, fontWeight: "600" }}
        />
      </View>

      <AddressSheet visible={sheet === "address"} onClose={() => setSheet(null)} initial={address} saved={cfg.addresses} onSave={saveAddress} />
      <SlotDialog visible={sheet === "slot"} onClose={() => setSheet(null)} cfg={cfg} ask={ask} value={when} onSave={(next) => { setWhen(next); setSheet(null); }} />
      <OffersDialog visible={sheet === "offers"} onClose={() => setSheet(null)} address={address} applied={offer?.code} busy={applying} error={promoError} onApply={applyOffer} />
      <BreakdownSheet bill={shown ? breakdown(shown, cfg, { instantFee: bill.groups.length ? bill.instantFee / bill.groups.length : 0, promo: offer }) : null} title={shown?.title} onClose={() => setDetails(null)} />
      <PaymentSheet visible={sheet === "pay"} onClose={() => setSheet(null)} bill={computeBill(cart.items, { cfg, instant: when.instant, promo: offer, usePoints, wallet: wallet.on ? wallet.value : 0, payAtHome })} atHome={payAtHome && bill.codAllowed} onChange={setAtHome} onConfirm={book} />
      <PartnerSearch search={search} minutes={cfg.searchMinutes} onDone={openBooking} onBack={() => { setSearch(null); cart.reload(); }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  box: { marginBottom: 10, padding: 12, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: H.card, boxShadow: "0px 1px 2px rgba(0,0,0,0.05)" },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  saving: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 24, padding: 16, borderRadius: 24, borderWidth: 1, borderColor: "#dcfce7", backgroundColor: "#f0fdf4" },
  savingIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "#00c950" },
  best: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, borderWidth: 1, borderColor: "#dcfce7", overflow: "hidden", backgroundColor: "#fff", fontSize: 10, color: "#00a63e" },
  groupHead: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: H.border },
  line: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8, paddingVertical: 12 },
  lineImage: { width: 48, height: 48, borderRadius: 10, borderWidth: 1, borderColor: H.border },
  stepper: { flexDirection: "row", alignItems: "center", height: 20, borderRadius: 8, borderWidth: 1, borderColor: H.brand },
  step: { width: 20, height: 18, alignItems: "center", justifyContent: "center" },
  hidden: { paddingHorizontal: 4, borderRadius: 4, borderWidth: 1, borderColor: H.border, fontSize: 9, textTransform: "uppercase", color: H.muted },
  input: { height: 44, paddingVertical: 0, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff", fontSize: 14, color: H.text },
  chip: { padding: 8, borderRadius: 8 },
  max: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, overflow: "hidden", backgroundColor: "#ecfdf5", fontSize: 10, fontWeight: "700", color: "#009966" },
  offer: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: 8, borderWidth: 1, borderColor: "#dcfce7", backgroundColor: "#f0fdf4" },
  offerIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "#00c950" },
  appliedTag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: "hidden", backgroundColor: "#dcfce7", fontSize: 10, color: "#008236" },
  topLine: { position: "absolute", top: 0, left: 0, right: 0, height: 4, backgroundColor: H.brand },
  dotted: { borderBottomWidth: 1, borderStyle: "dotted", borderColor: H.sub },
  split: { gap: 6, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: H.border },
  note: { flexDirection: "row", gap: 12, marginBottom: 10, padding: 12, borderRadius: 8, borderWidth: 1, borderColor: "#FFF4E9", backgroundColor: "#FFFEFC" },
  noteIcon: { alignSelf: "flex-start", marginTop: 2, padding: 8, borderRadius: 20, backgroundColor: "#FFF6EE" },
  footer: { paddingTop: 10, paddingHorizontal: 10, borderTopWidth: 1, borderTopColor: H.border, backgroundColor: "#fff" },
});
