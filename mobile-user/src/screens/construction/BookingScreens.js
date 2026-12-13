// Web RequirementBuilder.jsx (/construction/end-to-end/select-package/:packageId?),
// BudgetServiceBooking.jsx (/construction/budget-friendly/book/:serviceId) and
// MaterialsCheckout.jsx (/construction/materials/checkout).
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { CheckCircle2 } from "lucide-react-native";
import { Text, toast } from "../../components/ui";
import {
  Card,
  Chips,
  EmptyState,
  Field,
  KeyValue,
  Loader,
  Page,
  PrimaryButton,
  SLATE,
  rupees,
  useLoad,
  useModuleTheme,
} from "../../components/kit";
import SiteForm, { EMPTY_SITE, siteBody, validateSite } from "../../components/kit/SiteForm";
import { payAndVerify } from "../../lib/razorpay";
import constructionApi from "../../api/construction";
import { clearMaterialCart, getMaterialCart } from "./materialCart";

const START_OPTIONS = [
  { value: "Immediately", label: "Immediately" },
  { value: "Next 30 Days", label: "Within 30 days" },
  { value: "Within 3 Months", label: "Within 3 months" },
];
const FLOOR_OPTIONS = [
  { value: 1, label: "G · 1 floor" },
  { value: 2, label: "G + 1 · 2 floors" },
  { value: 3, label: "G + 2 · 3 floors" },
  { value: 4, label: "G + 3 · 4 floors" },
];

/**
 * One site-visit booking: a package (kind "package") or a Budget Friendly service (kind "budget").
 * The server works out the price, estimate and visiting fee; this page shows a preview.
 */
function SiteVisitBooking({ kind }) {
  const { packageId, serviceId } = useLocalSearchParams();
  const theme = useModuleTheme();
  const backTo = kind === "package" ? "/construction/end-to-end" : "/construction/budget-friendly";
  const [chosenId, setChosenId] = useState(null);
  const [plotArea, setPlotArea] = useState("");
  const [floors, setFloors] = useState(0);
  const [info, setInfo] = useState(EMPTY_SITE);
  const [startWindow, setStartWindow] = useState("Next 30 Days");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(null);
  const [sent, setSent] = useState(null);

  const { data, loading } = useLoad(
    () => (kind === "package" ? constructionApi.getPackages() : constructionApi.getBudgetServices()),
    [kind],
  );

  const item = useMemo(() => {
    const rows = data || [];
    if (kind === "budget") return rows.find((s) => s._id === serviceId) || null;
    const id = chosenId || packageId;
    if (id) return rows.find((p) => p._id === id) || null;
    const residential = rows.filter((p) => p.segment === "residential");
    return residential.find((p) => p.isPopular) || residential[0] || null;
  }, [data, kind, serviceId, packageId, chosenId]);

  const segment = item?.segment || "residential";
  const tiers = kind === "package" ? (data || []).filter((p) => p.segment === segment) : [];
  const rate = Number(item?.price) || 0;
  const hasRate = item?.price != null;
  const areaPerFloor = Number(plotArea) || 0;
  const total = areaPerFloor > 0 && floors > 0 ? areaPerFloor * floors : 0;
  const estimate = total * rate;
  const visitingFee = Number(item?.visitingFee) || 0;

  const checkout = async (request, razorpay) => {
    setPending(request);
    const outcome = await payAndVerify({
      razorpay,
      prefill: { name: info.name, phone: info.phone },
      verify: (p) => constructionApi.verifyPackageRequestPayment(request.id, p),
    }).catch((err) => {
      toast.error(err?.message || "We could not confirm your payment yet. If money was deducted it will be confirmed shortly.");
      return null;
    });
    if (outcome?.status === "paid") {
      setPending(null);
      setSent(outcome.result || request);
    } else if (outcome) {
      toast(outcome.cancelled ? "Payment not completed. Your request is saved — you can pay whenever you are ready." : outcome.message);
    }
  };

  const submit = async () => {
    if (areaPerFloor < 100) {
      toast.error("Enter the built-up area per floor (at least 100 sq.ft).");
      return;
    }
    if (floors < 1) {
      toast.error("Choose the number of floors.");
      return;
    }
    const err = validateSite(info);
    if (err) {
      toast.error(err);
      return;
    }
    setBusy(true);
    try {
      const { contact, location, ...site } = siteBody(info);
      const { request, razorpay } = await constructionApi.createPackageRequest({
        ...(kind === "package" ? { packageId: item._id } : { serviceId: item._id }),
        contact,
        ...site,
        location,
        areaPerFloor,
        floors,
        startWindow,
        notes: notes.trim(),
      });
      if (razorpay) await checkout(request, razorpay);
      else setSent(request);
    } catch (e) {
      toast.error(e?.message || "Could not send your request. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const payPending = async () => {
    setBusy(true);
    try {
      const { request, razorpay } = await constructionApi.getPackageRequestPayment(pending.id);
      await checkout(request, razorpay);
    } catch (e) {
      toast.error(e?.message || "Could not open the payment. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Page title="Book site visit" backTo={backTo}><Loader /></Page>;

  if (sent) {
    const city = sent.site?.city || info.city.trim();
    return (
      <Page title="Request sent" backTo={backTo}>
        <Card style={{ alignItems: "center", padding: 20 }}>
          <CheckCircle2 size={40} color="#10B981" />
          <Text style={[styles.h1, { textAlign: "center" }]}>Request {sent.reference} received</Text>
        </Card>
        {sent.visitingFee > 0 ? <Text style={styles.p}>Payment of {rupees(sent.visitingFee)} received. Thank you.</Text> : null}
        <Text style={styles.p}>
          {sent.noContractorsYet
            ? `We do not have a contractor listed in ${city} yet. Our team has been alerted and will contact you.`
            : sent.awaitingAssignment
              ? "Our team is assigning a contractor to your site visit. We will let you know as soon as one is confirmed."
              : sent.sentToContractors
                ? `Your request has been sent to contractors near ${city}. We will let you know when one accepts it.`
                : "Our team will contact you shortly."}
        </Text>
        <Card style={{ marginTop: 14 }}>
          <KeyValue label={kind === "package" ? "Package" : "Service"} value={sent.package?.name || item?.name} />
          <KeyValue label="Total built-up area" value={`${Number(sent.site?.totalBuiltUpArea || 0).toLocaleString("en-IN")} sq.ft`} />
          <KeyValue strong label="Estimated cost" value={sent.estimatedCost != null ? rupees(sent.estimatedCost) : "Quoted after site visit"} />
        </Card>
        <Text style={styles.small}>This is an estimate. The final price is confirmed after the site visit.</Text>
        {sent.id ? <PrimaryButton style={{ marginTop: 16 }} title="Track my site visit" onPress={() => router.replace(`/construction/site-visits/${sent.id}`)} /> : null}
        <PrimaryButton variant="outline" style={{ marginTop: 10 }} title="Back" onPress={() => router.dismissTo(backTo)} />
      </Page>
    );
  }

  if (pending) {
    return (
      <Page title="Complete payment" backTo={backTo}>
        <Text style={styles.h1}>Pay the visiting fee</Text>
        <Text style={styles.p}>
          Your request {pending.reference} for {pending.package?.name || item?.name} is saved.{" "}
          {pending.package?.segment === "commercial"
            ? `Our team will assign a contractor as soon as the ${rupees(pending.visitingFee)} visiting fee is paid.`
            : `It will be sent to contractors near ${pending.site?.city} as soon as the ${rupees(pending.visitingFee)} visiting fee is paid.`}
        </Text>
        <PrimaryButton style={{ marginTop: 18 }} loading={busy} title={`Pay ${rupees(pending.visitingFee)}`} onPress={payPending} />
        <Text style={styles.small}>Paid already? It can take a moment to confirm. Your request is sent automatically once it does.</Text>
      </Page>
    );
  }

  if (!item) {
    return (
      <Page title="Book site visit" backTo={backTo}>
        <EmptyState
          title={kind === "package" ? "This package is no longer available" : "This service is no longer available"}
          detail="It may have been removed or replaced."
          action={<PrimaryButton title="See what is available" onPress={() => router.dismissTo(backTo)} />}
        />
      </Page>
    );
  }

  const segLabel = segment === "commercial" ? "Commercial" : "Residential";
  return (
    <Page
      title={kind === "package" ? `${segLabel} Requirement` : `Book ${item.name}`}
      backTo={backTo}
      footer={<PrimaryButton loading={busy} title={visitingFee > 0 ? `Pay ${rupees(visitingFee)} & send request` : "Send request"} onPress={submit} />}
    >
      {kind === "package" && tiers.length > 1 ? (
        <>
          <Text style={styles.label}>Package</Text>
          <View style={{ gap: 8 }}>
            {tiers.map((p) => {
              const active = p._id === item._id;
              return (
                <Pressable
                  key={p._id}
                  onPress={() => setChosenId(p._id)}
                  style={[styles.option, active && { borderColor: theme.primary, backgroundColor: `${theme.primary}12` }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: SLATE[900] }}>{p.name}</Text>
                    {p.tagline ? <Text style={styles.smallTight}>{p.tagline}</Text> : null}
                  </View>
                  <Text style={{ fontSize: 13, fontWeight: "800", color: SLATE[900] }}>
                    {rupees(p.price)}
                    <Text style={{ fontSize: 10.5, color: SLATE[500] }}> {p.unit || "per sq.ft"}</Text>
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : (
        <Card>
          <Text style={styles.h1}>{item.name}</Text>
          {item.tagline ? <Text style={styles.smallTight}>{item.tagline}</Text> : null}
          <Text style={[styles.smallTight, { marginTop: 4 }]}>
            {hasRate ? `${rupees(item.price)} ${item.unit || "per sq.ft"}` : "Quoted after site visit"}
          </Text>
        </Card>
      )}

      <Field
        label="Built-up area per floor (sq.ft) *"
        placeholder="e.g. 1000"
        keyboardType="number-pad"
        value={plotArea}
        onChangeText={(v) => setPlotArea(v.replace(/\D/g, ""))}
      />
      <Text style={styles.label}>Number of floors *</Text>
      <Chips options={FLOOR_OPTIONS} value={floors} onChange={setFloors} />

      <Card style={{ marginTop: 14 }}>
        {hasRate ? <KeyValue label="Rate" value={`${rupees(rate)} / sq.ft`} /> : null}
        {total ? (
          <>
            <KeyValue label={`${areaPerFloor.toLocaleString("en-IN")} sq.ft × ${floors} floor${floors === 1 ? "" : "s"}`} value={`${total.toLocaleString("en-IN")} sq.ft`} />
            {hasRate ? <KeyValue strong label="Estimated cost" value={rupees(estimate)} /> : null}
          </>
        ) : (
          <Text style={styles.smallTight}>Enter area per floor and choose floors to see your estimate.</Text>
        )}
        <View style={{ borderTopWidth: 1, borderTopColor: SLATE[100], marginTop: 8, paddingTop: 8 }}>
          <KeyValue strong label="Site visiting fee" value={visitingFee > 0 ? rupees(visitingFee) : "Free"} />
          <Text style={styles.smallTight}>
            {visitingFee > 0
              ? segment === "commercial"
                ? "Paid now. Once confirmed, our team assigns a contractor to your site visit."
                : "Paid now. Your request goes to nearby contractors once payment is confirmed."
              : segment === "commercial"
                ? "No charge for the site visit. Our team will assign a contractor shortly."
                : "No charge for the site visit. Sent to contractors near your site straight away."}
          </Text>
        </View>
      </Card>

      <SiteForm value={info} onChange={setInfo} disabled={busy} locationLabel="Site location" />
      <Text style={styles.label}>When do you want to start?</Text>
      <Chips options={START_OPTIONS} value={startWindow} onChange={setStartWindow} />
      <Field label="Notes" placeholder="Anything else we should know (optional)" value={notes} onChangeText={setNotes} multiline />
    </Page>
  );
}

export const PackageBookingScreen = () => <SiteVisitBooking kind="package" />;
export const BudgetBookingScreen = () => <SiteVisitBooking kind="budget" />;

export function MaterialsCheckoutScreen() {
  const [info, setInfo] = useState(EMPTY_SITE);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(null);
  const [cart, setCart] = useState(getMaterialCart);
  const { data: materials, loading, reload } = useLoad(() => constructionApi.getMaterials(), []);

  const lines = cart
    .map((l) => ({ material: (materials || []).find((m) => m._id === l.materialId), qty: l.quantity }))
    .filter((l) => l.material);
  const total = lines.reduce((sum, l) => sum + (Number(l.material.price) || 0) * l.qty, 0);

  const submit = async () => {
    if (!lines.length) {
      toast.error("Your request is empty. Add materials first.");
      return;
    }
    if (!info.name.trim() || !info.phone.trim()) {
      toast.error("Please enter your name and contact phone number.");
      return;
    }
    if (!info.city.trim()) {
      toast.error("Please enter the delivery city.");
      return;
    }
    if (!info.address.trim() && !Number.isFinite(info.lat)) {
      toast.error("Search the delivery address and pin the exact spot on the map.");
      return;
    }
    setBusy(true);
    try {
      const request = await constructionApi.createMaterialRequest({
        contact: { name: info.name.trim(), phone: info.phone.trim() },
        delivery: {
          city: info.city.trim(),
          address: info.address.trim(),
          landmark: info.landmark.trim(),
          state: info.state.trim(),
          pincode: info.pincode.trim(),
        },
        notes: notes.trim(),
        items: lines.map(({ material, qty }) => ({ materialId: material._id, quantity: qty })),
      });
      clearMaterialCart();
      setCart([]);
      setSent(request);
    } catch (e) {
      toast.error(e?.message || "Could not send your request. Please try again.");
      reload();
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <Page title="Request sent" backTo="/construction/materials">
        <Card style={{ alignItems: "center", padding: 20 }}>
          <CheckCircle2 size={40} color="#10B981" />
          <Text style={[styles.h1, { textAlign: "center" }]}>Request {sent.reference || ""} received</Text>
          <Text style={[styles.smallTight, { textAlign: "center" }]}>Our team will send you a quotation with delivery charges shortly.</Text>
        </Card>
        {sent._id || sent.id ? (
          <PrimaryButton style={{ marginTop: 16 }} title="Track my request" onPress={() => router.replace(`/construction/material-requests/${sent._id || sent.id}`)} />
        ) : null}
        <PrimaryButton variant="outline" style={{ marginTop: 10 }} title="Back to materials" onPress={() => router.dismissTo("/construction/materials")} />
      </Page>
    );
  }

  return (
    <Page
      title="Request materials"
      backTo="/construction/materials"
      footer={<PrimaryButton loading={busy} title="Send request" onPress={submit} disabled={!lines.length} />}
    >
      {loading ? (
        <Loader />
      ) : lines.length ? (
        <Card>
          {lines.map(({ material, qty }) => (
            <KeyValue key={material._id} label={`${material.name} × ${qty} ${material.unit || ""}`} value={rupees((Number(material.price) || 0) * qty)} />
          ))}
          <KeyValue strong label="Estimated total" value={rupees(total)} />
          <Text style={styles.smallTight}>List rates. Final prices and delivery charges come in the quotation.</Text>
        </Card>
      ) : (
        <EmptyState title="Your request is empty" detail="Add materials first." action={<PrimaryButton title="Browse materials" onPress={() => router.dismissTo("/construction/materials")} />} />
      )}
      <SiteForm value={info} onChange={setInfo} disabled={busy} locationLabel="Delivery address" />
      <Field label="Notes" placeholder="Delivery timing, unloading instructions (optional)" value={notes} onChangeText={setNotes} multiline />
    </Page>
  );
}

const styles = StyleSheet.create({
  h1: { fontSize: 18, fontWeight: "800", color: SLATE[900], marginTop: 6 },
  p: { fontSize: 13.5, color: SLATE[600], marginTop: 10, lineHeight: 20 },
  small: { fontSize: 12, color: SLATE[500], marginTop: 8 },
  smallTight: { fontSize: 12, color: SLATE[500], marginTop: 2 },
  label: { fontSize: 12.5, fontWeight: "700", color: SLATE[700], marginTop: 14, marginBottom: 6 },
  option: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: SLATE[200], backgroundColor: "#fff", borderRadius: 14, padding: 12 },
});
