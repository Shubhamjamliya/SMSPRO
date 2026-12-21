// Web restaurant Onboarding (/food/restaurant/onboarding): four steps after the phone OTP —
// 1 restaurant & address (zone, device location), 2 cuisines, timings and photos, 3 PAN / GST /
// FSSAI and bank, 4 delivery time, featured dish and offer — saved step by step to the
// onboarding draft (multipart, files as on web), then registered (paying the onboarding fee
// first when one is active). A resumed draft keeps its uploaded photos ("finalizeOnboarding").
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Switch, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { ImagePlus, LocateFixed } from "lucide-react-native";
import { Card, Chips, Field, Img, KeyValue, Loader, Page, PrimaryButton, Section, SLATE, Text, rupees, toast, useAction, useLoad } from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../api/client";
import { currentPlace, isPointInZone } from "../../lib/geo";
import { openRazorpay } from "../../lib/razorpay";
import { pickImages } from "../../lib/upload";
import r from "../../api/restaurant";

const CUISINES = ["Burger", "Chinese", "Momos", "North Indian", "Pizza", "Rolls", "Sandwich", "Shawarma", "South Indian", "Biryani", "Desserts", "Ice Cream", "Fast Food", "Cafe", "Italian", "Mexican", "Thai", "Seafood", "Salad", "Healthy Food", "Juices", "Beverages", "Punjabi", "Gujarati", "Rajasthani", "Mughlai", "Street Food", "Bakery"];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`).concat("23:59");
const NAME = /^[A-Za-z ]+$/;
const EMAIL = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const isUrl = (v) => typeof v === "string" && v.length > 0;
const isFile = (v) => v && typeof v === "object" && v.uri;
const filePart = (a, name) => ({ uri: a.uri, name: a.fileName || `${name}.jpg`, type: a.mimeType || "image/jpeg" });
const day = (v) => (v ? new Date(v).toISOString().slice(0, 10) : "");

const fromDraft = (x = {}, phone) => ({
  restaurantName: x.restaurantName || "",
  pureVegRestaurant: x.pureVegRestaurant === true ? true : x.pureVegRestaurant === false ? false : null,
  ownerName: x.ownerName || "",
  ownerEmail: x.ownerEmail || "",
  ownerPhone: String(x.ownerPhone || phone || "").replace(/\D/g, "").slice(-10),
  primaryContactNumber: String(x.primaryContactNumber || phone || "").replace(/\D/g, "").slice(-10),
  zoneId: x.zoneId ? String(x.zoneId._id || x.zoneId) : "",
  addressLine1: x.location?.addressLine1 || x.location?.address || "",
  addressLine2: x.location?.addressLine2 || "",
  area: x.location?.area || "",
  city: x.location?.city || "",
  state: x.location?.state || "",
  pincode: x.location?.pincode || "",
  landmark: x.location?.landmark || "",
  latitude: x.location?.latitude ?? null,
  longitude: x.location?.longitude ?? null,
  cuisines: x.cuisines || [],
  dayTimings: x.dayTimings?.length ? x.dayTimings : DAYS.map((d) => ({ day: d, openingTime: "09:00", closingTime: "23:59", isOpen: true })),
  profileImage: x.profileImage?.url || x.profileImage || null,
  menuImages: (x.menuImages || []).map((m) => m?.url || m).filter(Boolean),
  panNumber: x.panNumber || "",
  nameOnPan: x.nameOnPan || "",
  panImage: x.panImage?.url || x.panImage || null,
  gstRegistered: x.gstRegistered === true,
  gstNumber: x.gstNumber || "",
  gstLegalName: x.gstLegalName || "",
  gstAddress: x.gstAddress || "",
  gstImage: x.gstImage?.url || x.gstImage || null,
  fssaiNumber: x.fssaiNumber || "",
  fssaiExpiry: day(x.fssaiExpiry),
  fssaiImage: x.fssaiImage?.url || x.fssaiImage || null,
  accountNumber: x.accountNumber || "",
  ifscCode: x.ifscCode || "",
  accountHolderName: x.accountHolderName || "",
  accountType: x.accountType || "savings",
  estimatedDeliveryTime: x.estimatedDeliveryTime || "",
  featuredDish: x.featuredDish || "",
  offer: x.offer || "",
});

function Photo({ label, value, onPick }) {
  const src = isFile(value) ? value.uri : value;
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={styles.label}>{label}</Text>
      <Pressable onPress={onPick} style={styles.photo}>
        {src ? <Img src={src} style={StyleSheet.absoluteFill} /> : (
          <>
            <ImagePlus size={22} color={SLATE[500]} />
            <Text style={{ color: SLATE[500], fontSize: 12 }}>Tap to choose</Text>
          </>
        )}
      </Pressable>
    </View>
  );
}

export default function RestaurantOnboardingScreen() {
  const params = useLocalSearchParams();
  const phone = String(params.phone || "").replace(/\D/g, "").slice(-10);
  const { signIn } = useAuth();
  const [step, setStep] = useState(Math.min(Math.max(Number(params.step) || 1, 1), 4));
  const [f, setF] = useState(null);
  const [busy, run] = useAction();
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));

  const { data, loading } = useLoad(async () => {
    const [draft, zones, fees] = await Promise.all([
      phone ? r.getOnboardingDraft(phone).catch(() => null) : null,
      r.getZones().catch(() => null),
      api.get("/common/onboarding-fees/public").catch(() => null),
    ]);
    return { draft: draft?.restaurant || null, zones: zones?.zones || [], fee: (fees?.data || fees)?.RESTAURANT || null };
  }, [phone]);

  useEffect(() => {
    if (data) setF(fromDraft(data.draft || {}, phone));
  }, [data, phone]);

  if (loading || !f) return <Page title="Restaurant registration"><Loader /></Page>;
  const zone = data.zones.find((z) => String(z._id || z.id) === f.zoneId);
  const rejected = data.draft?.status === "rejected";
  const feeDue = data.fee?.isActive && Number(data.fee.price) > 0 && !rejected;

  const pick = async (key, multiple = false) => {
    try {
      const assets = await pickImages({ multiple, limit: multiple ? 5 : 1 });
      if (!assets.length) return;
      setF((x) => ({ ...x, [key]: multiple ? [...x[key], ...assets] : assets[0] }));
    } catch (e) {
      toast.error(e.message);
    }
  };

  const validate = () => {
    if (step === 1) {
      if (!f.restaurantName.trim() || f.restaurantName.trim().length < 2) return "Restaurant name is required.";
      if (f.pureVegRestaurant === null) return "Tell us whether the restaurant is pure veg.";
      if (!NAME.test(f.ownerName.trim()) || f.ownerName.trim().length < 2) return "Enter the owner's name (letters only).";
      if (!EMAIL.test(f.ownerEmail.trim())) return "Enter a valid owner email.";
      if (!/^\d{10}$/.test(f.ownerPhone)) return "Owner phone must be 10 digits.";
      if (!/^\d{10}$/.test(f.primaryContactNumber)) return "Primary contact must be 10 digits.";
      if (!f.zoneId) return "Choose your service zone.";
      if (!f.addressLine1.trim() || !f.area.trim() || !f.city.trim() || !f.state.trim()) return "Fill the address, area, city and state.";
      if (!/^\d{6}$/.test(f.pincode)) return "Pincode must be 6 digits.";
      if (f.latitude == null || f.longitude == null) return "Pin the restaurant location.";
      if (zone?.coordinates?.length >= 3 && !isPointInZone(f.latitude, f.longitude, zone.coordinates)) return "The pinned location is outside the selected zone.";
    }
    if (step === 2) {
      if (!f.cuisines.length) return "Choose at least one cuisine.";
      if (!f.menuImages.length) return "Add at least one menu photo.";
      if (!f.profileImage) return "Add a restaurant photo.";
      if (!f.dayTimings.some((t) => t.isOpen)) return "Open at least one day.";
      const bad = f.dayTimings.find((t) => t.isOpen && t.closingTime <= t.openingTime);
      if (bad) return `${bad.day}: closing time must be after opening time.`;
    }
    if (step === 3) {
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(f.panNumber)) return "Enter a valid PAN (ABCDE1234F).";
      if (!f.nameOnPan.trim()) return "Name on PAN is required.";
      if (!f.panImage) return "Add the PAN photo.";
      if (f.gstRegistered) {
        if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(f.gstNumber)) return "Enter a valid GST number.";
        if (!f.gstLegalName.trim() || !f.gstAddress.trim()) return "GST legal name and address are required.";
        if (!f.gstImage) return "Add the GST certificate.";
      }
      if (!/^\d{14}$/.test(f.fssaiNumber)) return "FSSAI number must be 14 digits.";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f.fssaiExpiry) || f.fssaiExpiry < new Date().toISOString().slice(0, 10)) return "Enter a valid future FSSAI expiry (YYYY-MM-DD).";
      if (!f.fssaiImage) return "Add the FSSAI licence photo.";
      if (!/^\d{9,18}$/.test(f.accountNumber)) return "Account number must be 9–18 digits.";
      if (!/^[A-Z0-9]{11}$/.test(f.ifscCode)) return "Enter a valid IFSC code.";
      if (!NAME.test(f.accountHolderName.trim())) return "Account holder name is required (letters only).";
    }
    if (step === 4) {
      if (!f.estimatedDeliveryTime.trim()) return "Estimated delivery time is required.";
      if (!NAME.test(f.featuredDish.trim()) || f.featuredDish.trim().length > 30) return "Featured dish: letters only, up to 30 characters.";
      if (f.offer && (f.offer.length > 50 || !/^[A-Za-z0-9 %$₹]+$/.test(f.offer))) return "Offer: up to 50 letters, numbers, %, $ or ₹.";
    }
    return "";
  };

  const appendStep = (form, n) => {
    form.append("primaryContactNumber", f.primaryContactNumber);
    form.append("ownerPhone", f.ownerPhone || f.primaryContactNumber);
    if (n === 1 || n === "all") {
      form.append("restaurantName", f.restaurantName.trim());
      form.append("pureVegRestaurant", f.pureVegRestaurant ? "true" : "false");
      form.append("ownerName", f.ownerName.trim());
      form.append("ownerEmail", f.ownerEmail.trim());
      form.append("zoneId", f.zoneId);
      ["addressLine1", "addressLine2", "area", "city", "state", "pincode", "landmark"].forEach((k) => form.append(k, f[k] || ""));
      form.append("formattedAddress", [f.addressLine1, f.addressLine2, f.area, f.city, f.state, f.pincode].filter(Boolean).join(", "));
      form.append("latitude", String(f.latitude ?? ""));
      form.append("longitude", String(f.longitude ?? ""));
      form.append("ref", "");
    }
    if (n === 2 || n === "all") {
      const open = f.dayTimings.filter((t) => t.isOpen);
      form.append("cuisines", f.cuisines.join(","));
      form.append("openingTime", open[0]?.openingTime || "09:00");
      form.append("closingTime", open[0]?.closingTime || "23:59");
      form.append("openDays", open.map((t) => t.day).join(","));
      form.append("dayTimings", JSON.stringify(f.dayTimings));
      form.append("showRestaurantToUsersWithoutItems", "false");
      f.menuImages.filter(isFile).forEach((a, i) => form.append("menuImages", filePart(a, `menu_${i}`)));
      if (isFile(f.profileImage)) form.append("profileImage", filePart(f.profileImage, "profile"));
    }
    if (n === 3 || n === "all") {
      form.append("panNumber", f.panNumber);
      form.append("nameOnPan", f.nameOnPan.trim());
      if (isFile(f.panImage)) form.append("panImage", filePart(f.panImage, "pan"));
      form.append("gstRegistered", f.gstRegistered ? "true" : "false");
      if (f.gstRegistered) {
        form.append("gstNumber", f.gstNumber);
        form.append("gstLegalName", f.gstLegalName.trim());
        form.append("gstAddress", f.gstAddress.trim());
        if (isFile(f.gstImage)) form.append("gstImage", filePart(f.gstImage, "gst"));
      }
      form.append("fssaiNumber", f.fssaiNumber);
      form.append("fssaiExpiry", f.fssaiExpiry);
      if (isFile(f.fssaiImage)) form.append("fssaiImage", filePart(f.fssaiImage, "fssai"));
      form.append("accountNumber", f.accountNumber);
      form.append("ifscCode", f.ifscCode.toUpperCase());
      form.append("accountHolderName", f.accountHolderName.trim());
      form.append("accountType", f.accountType);
    }
    return form;
  };

  const next = () =>
    run(async () => {
      const err = validate();
      if (err) throw new Error(err);
      if (step < 4) {
        const res = await r.saveOnboardingStep(step, appendStep(new FormData(), step));
        // The server now holds the uploaded files; keep their URLs instead of re-sending.
        if (res?.restaurant) {
          const saved = fromDraft(res.restaurant, phone);
          setF((x) => ({ ...x, profileImage: saved.profileImage || x.profileImage, menuImages: saved.menuImages.length ? saved.menuImages : x.menuImages, panImage: saved.panImage || x.panImage, gstImage: saved.gstImage || x.gstImage, fssaiImage: saved.fssaiImage || x.fssaiImage }));
        }
        setStep(step + 1);
        return;
      }
      const form = appendStep(new FormData(), "all");
      const usesExisting = [f.profileImage, f.panImage, f.fssaiImage, f.gstRegistered ? f.gstImage : null].some(isUrl) || f.menuImages.some(isUrl);
      if (usesExisting || data.draft?.status === "onboarding") form.append("finalizeOnboarding", "true");
      form.append("estimatedDeliveryTime", f.estimatedDeliveryTime.trim());
      form.append("featuredDish", f.featuredDish.trim());
      form.append("offer", f.offer.trim());

      if (feeDue) {
        const res = await api.post("/common/onboarding-fees/public/create-order", { role: "RESTAURANT", name: f.ownerName || f.restaurantName, phone: f.primaryContactNumber, email: f.ownerEmail });
        const order = res?.data || res;
        if (!order?.orderId) throw new Error("Could not start the onboarding fee payment.");
        let paid;
        if (order.isMock || String(order.orderId).startsWith("mock_ord_")) {
          paid = { razorpay_order_id: order.orderId, razorpay_payment_id: `mock_pay_${Date.now()}`, razorpay_signature: `mock_sig_${Date.now()}` };
        } else {
          try {
            paid = await openRazorpay({ key: order.keyId, orderId: order.orderId, amount: Math.round(Number(order.amount) * 100), currency: order.currency, name: "Onboarding fee", description: `Onboarding fee for ${f.restaurantName}`, prefill: { name: f.ownerName, email: f.ownerEmail, contact: f.primaryContactNumber } });
          } catch (e) {
            throw new Error(e.cancelled ? "Payment is required to complete registration." : e.message);
          }
        }
        form.append("razorpayOrderId", paid.razorpay_order_id);
        form.append("razorpayPaymentId", paid.razorpay_payment_id);
        form.append("razorpaySignature", paid.razorpay_signature);
      }

      const res = await r.register(form);
      const rest = res?.restaurant || res?.user;
      if (res?.accessToken && rest) await signIn("restaurant", { accessToken: res.accessToken, refreshToken: res.refreshToken, user: rest });
      router.replace({ pathname: "/restaurant/pending", params: { phone: f.primaryContactNumber } });
    }, { success: step < 4 ? undefined : "Registration submitted for verification." });

  return (
    <Page
      title="Restaurant registration"
      subtitle={`Step ${step} of 4`}
      backTo="/restaurant/login"
      footer={
        <View style={{ flexDirection: "row", gap: 10 }}>
          {step > 1 ? <PrimaryButton title="Back" variant="outline" style={{ flex: 1 }} onPress={() => setStep(step - 1)} /> : null}
          <PrimaryButton title={step < 4 ? "Save & continue" : feeDue ? `Pay ${rupees(data.fee.price)} & submit` : "Submit"} style={{ flex: 2 }} loading={busy} onPress={next} />
        </View>
      }
    >
      {rejected && data.draft?.rejectionReason ? <Card style={{ marginBottom: 12 }}><Text style={{ color: "#B91C1C" }}>Not approved: {data.draft.rejectionReason}</Text></Card> : null}

      {step === 1 ? (
        <>
          <Field label="Restaurant name *" value={f.restaurantName} onChangeText={set("restaurantName")} />
          <Text style={styles.label}>Pure veg restaurant? *</Text>
          <Chips value={f.pureVegRestaurant} onChange={set("pureVegRestaurant")} options={[{ value: true, label: "Yes, pure veg" }, { value: false, label: "No" }]} style={{ marginBottom: 12 }} />
          <Field label="Owner name *" value={f.ownerName} onChangeText={set("ownerName")} />
          <Field label="Owner email *" value={f.ownerEmail} onChangeText={set("ownerEmail")} keyboardType="email-address" autoCapitalize="none" />
          <Field label="Owner phone *" value={f.ownerPhone} onChangeText={(v) => set("ownerPhone")(v.replace(/\D/g, "").slice(0, 10))} keyboardType="phone-pad" />
          <Field label="Primary contact (login number) *" value={f.primaryContactNumber} editable={false} />
          <Text style={styles.label}>Service zone *</Text>
          <Chips value={f.zoneId} onChange={set("zoneId")} options={data.zones.map((z) => ({ value: String(z._id || z.id), label: z.name || z.zoneName || "Zone" }))} style={{ marginBottom: 12 }} />
          <Section title="Address" style={{ marginTop: 0 }}>
            <Card>
              <PrimaryButton
                title={f.latitude != null ? "Re-pin to my current location" : "Use my current location"}
                variant="outline"
                left={<LocateFixed size={16} color={SLATE[700]} />}
                loading={busy}
                onPress={() => run(async () => {
                  const p = await currentPlace();
                  setF((x) => ({ ...x, latitude: p.lat, longitude: p.lng, addressLine1: x.addressLine1 || p.address, city: x.city || p.city }));
                })}
              />
              {f.latitude != null ? <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 6 }}>Pinned at {f.latitude}, {f.longitude}</Text> : null}
              <Field label="Address line 1 *" value={f.addressLine1} onChangeText={set("addressLine1")} style={{ marginTop: 12 }} />
              <Field label="Address line 2" value={f.addressLine2} onChangeText={set("addressLine2")} />
              <Field label="Area / locality *" value={f.area} onChangeText={set("area")} />
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Field label="City *" value={f.city} onChangeText={set("city")} style={{ flex: 1 }} />
                <Field label="State *" value={f.state} onChangeText={set("state")} style={{ flex: 1 }} />
              </View>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Field label="Pincode *" value={f.pincode} onChangeText={(v) => set("pincode")(v.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" style={{ flex: 1 }} />
                <Field label="Landmark" value={f.landmark} onChangeText={set("landmark")} style={{ flex: 1 }} />
              </View>
            </Card>
          </Section>
        </>
      ) : null}

      {step === 2 ? (
        <>
          <Text style={styles.label}>Cuisines *</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
            {CUISINES.map((c) => {
              const on = f.cuisines.includes(c);
              return (
                <Pressable key={c} onPress={() => set("cuisines")(on ? f.cuisines.filter((x) => x !== c) : [...f.cuisines, c])} style={{ borderWidth: 1, borderColor: on ? "#FF6A00" : SLATE[300], backgroundColor: on ? "#FFF1E6" : "#fff", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
                  <Text style={{ color: on ? "#C2410C" : SLATE[700], fontWeight: "600" }}>{c}</Text>
                </Pressable>
              );
            })}
          </View>
          <Section title="Opening hours *" style={{ marginTop: 0 }}>
            <View style={{ gap: 8 }}>
              {f.dayTimings.map((t, i) => (
                <Card key={t.day}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Text style={{ fontWeight: "700" }}>{t.day}</Text>
                    <Switch value={t.isOpen} onValueChange={(v) => set("dayTimings")(f.dayTimings.map((x, j) => (j === i ? { ...x, isOpen: v } : x)))} />
                  </View>
                  {t.isOpen ? (
                    <>
                      <Chips value={t.openingTime} onChange={(v) => set("dayTimings")(f.dayTimings.map((x, j) => (j === i ? { ...x, openingTime: v } : x)))} options={TIMES.map((x) => ({ value: x, label: `Open ${x}` }))} style={{ marginTop: 8 }} />
                      <Chips value={t.closingTime} onChange={(v) => set("dayTimings")(f.dayTimings.map((x, j) => (j === i ? { ...x, closingTime: v } : x)))} options={TIMES.map((x) => ({ value: x, label: `Close ${x}` }))} style={{ marginTop: 6 }} />
                    </>
                  ) : null}
                </Card>
              ))}
              <PrimaryButton title="Copy Monday to all days" variant="outline" onPress={() => set("dayTimings")(f.dayTimings.map((x) => ({ ...f.dayTimings[0], day: x.day })))} />
            </View>
          </Section>
          <Section title="Photos">
            <Photo label="Restaurant photo *" value={f.profileImage} onPick={() => pick("profileImage")} />
            <Text style={styles.label}>Menu photos *</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {f.menuImages.map((m, i) => <Img key={i} src={isFile(m) ? m.uri : m} style={{ width: 72, height: 72, borderRadius: 10 }} />)}
              <Pressable onPress={() => pick("menuImages", true)} style={[styles.photo, { width: 72, height: 72 }]}><ImagePlus size={20} color={SLATE[500]} /></Pressable>
            </View>
            {f.menuImages.length ? <Text style={{ color: "#B91C1C", marginTop: 6 }} onPress={() => set("menuImages")([])}>Clear menu photos</Text> : null}
          </Section>
        </>
      ) : null}

      {step === 3 ? (
        <>
          <Field label="PAN *" value={f.panNumber} onChangeText={(v) => set("panNumber")(v.toUpperCase())} autoCapitalize="characters" />
          <Field label="Name on PAN *" value={f.nameOnPan} onChangeText={set("nameOnPan")} />
          <Photo label="PAN photo *" value={f.panImage} onPick={() => pick("panImage")} />
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <Text>GST registered</Text>
            <Switch value={f.gstRegistered} onValueChange={set("gstRegistered")} />
          </View>
          {f.gstRegistered ? (
            <>
              <Field label="GST number *" value={f.gstNumber} onChangeText={(v) => set("gstNumber")(v.toUpperCase())} autoCapitalize="characters" />
              <Field label="GST legal name *" value={f.gstLegalName} onChangeText={set("gstLegalName")} />
              <Field label="GST address *" value={f.gstAddress} onChangeText={set("gstAddress")} multiline />
              <Photo label="GST certificate *" value={f.gstImage} onPick={() => pick("gstImage")} />
            </>
          ) : null}
          <Field label="FSSAI number *" value={f.fssaiNumber} onChangeText={(v) => set("fssaiNumber")(v.replace(/\D/g, "").slice(0, 14))} keyboardType="number-pad" />
          <Field label="FSSAI expiry *" placeholder="YYYY-MM-DD" value={f.fssaiExpiry} onChangeText={set("fssaiExpiry")} />
          <Photo label="FSSAI licence *" value={f.fssaiImage} onPick={() => pick("fssaiImage")} />
          <Section title="Bank account">
            <Card>
              <Field label="Account number *" value={f.accountNumber} onChangeText={(v) => set("accountNumber")(v.replace(/\D/g, ""))} keyboardType="number-pad" />
              <Field label="IFSC *" value={f.ifscCode} onChangeText={(v) => set("ifscCode")(v.toUpperCase())} autoCapitalize="characters" />
              <Field label="Account holder *" value={f.accountHolderName} onChangeText={set("accountHolderName")} />
              <Chips value={f.accountType} onChange={set("accountType")} options={[{ value: "savings", label: "Savings" }, { value: "current", label: "Current" }]} />
            </Card>
          </Section>
        </>
      ) : null}

      {step === 4 ? (
        <>
          <Field label="Estimated delivery time *" placeholder="e.g. 30-35 mins" value={f.estimatedDeliveryTime} onChangeText={set("estimatedDeliveryTime")} />
          <Field label="Featured dish *" value={f.featuredDish} onChangeText={set("featuredDish")} />
          <Field label="Special offer" placeholder="e.g. 20% off" value={f.offer} onChangeText={set("offer")} />
          {feeDue ? <Card><KeyValue label="One-time onboarding fee" value={rupees(data.fee.price)} strong /></Card> : null}
        </>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: "600", color: SLATE[700], marginBottom: 6 },
  photo: { height: 120, borderRadius: 12, borderWidth: 1.5, borderStyle: "dashed", borderColor: SLATE[300], alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: "#fff" },
});
