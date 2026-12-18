// Web RequirementBuilder.jsx (/construction/end-to-end/select-package/:packageId?) and
// BudgetServiceBooking.jsx (/construction/budget-friendly/book/:serviceId): fill in the details,
// pay the visiting fee if there is one, and the request goes to contractors near the site.
// The server owns every figure; this page shows a preview.
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import constructionApi from "../../api/construction";
import SiteFields, { siteProblem } from "../../components/construction/SiteFields";
import { toDisplayPackage } from "../../components/construction/packageTheme";
import { ConPage, FormButton, G, Input, Label, num, Row, S, Select, SHADOW } from "../../components/construction/ui";
import { EMPTY_SITE, hasPin, useCustomerAutofill } from "../../components/construction/useCustomerAutofill";
import { errorMessage, rupees, useAction, useLoad } from "../../components/kit";
import { Text, toast } from "../../components/ui";
import { useCompanyName } from "../../context/AppSettingsContext";
import { payAndVerify } from "../../lib/razorpay";
import { goTo } from "../../navigation/back";
import { store } from "../../storage";

const FLOORS = [["G", "1 floor"], ["G + 1", "2 floors"], ["G + 2", "3 floors"], ["G + 3", "4 floors"]];
const FLOOR_OPTIONS = [["Ground (G)", 1], ["Ground + 1", 2], ["Ground + 2", 3], ["Ground + 3", 4]].map(([label, value]) => ({ label, value }));
const START = [["Immediately", "Immediately"], ["Within 30 days", "Next 30 Days"], ["Within 3 months", "Within 3 Months"]].map(([label, value]) => ({ label, value }));

const KINDS = {
  package: {
    backTo: "/construction/end-to-end",
    title: "Select Package",
    noun: "Package",
    pendingKey: "construction:pending-package",
    load: async () => (await constructionApi.getPackages()).map(toDisplayPackage),
    back: "Back to packages",
    estimateNote: "This is an estimate at the package rate. The final price is confirmed after the site visit.",
  },
  budget: {
    backTo: "/construction/budget-friendly",
    title: "Book a service",
    noun: "Service",
    pendingKey: "construction:pending-service",
    load: async () => (await constructionApi.getBudgetServices()).map((s) => ({ ...s, id: s._id, rate: s.price, visitingFee: Number(s.visitingFee) || 0 })),
    back: "Back to Budget Friendly",
    estimateNote: "This is an indication only. The final price is confirmed after the site visit.",
  },
};

const H1 = ({ children, small }) => <Text heading style={{ fontSize: small ? 16 : 18, lineHeight: small ? 24 : 28, fontWeight: "600", color: G[900] }}>{children}</Text>;
const P = ({ children, style }) => <Text style={[{ marginTop: 8, fontSize: 14, lineHeight: 20, color: G[600] }, style]}>{children}</Text>;
const Note = ({ children, style }) => <Text style={[{ marginTop: 8, fontSize: 12, lineHeight: 16, color: G[500] }, style]}>{children}</Text>;

function Sent({ sent, kind, info }) {
  const cfg = KINDS[kind];
  const city = sent.site?.city || info.city.trim();
  return (
    <ConPage key="sent" nav={false} title="Request sent" backTo={cfg.backTo} contentStyle={{ paddingTop: 20 }}>
      <H1>Request {sent.reference} received</H1>
      {sent.visitingFee > 0 ? <P>Payment of {rupees(sent.visitingFee)} received. Thank you.</P> : null}
      <P>
        {sent.noContractorsYet
          ? `We do not have a contractor listed in ${city} yet. Our team has been alerted and will contact you.`
          : sent.awaitingAssignment
            ? "Our team is assigning a contractor to your site visit. We will let you know as soon as one is confirmed."
            : sent.sentToContractors
              ? `Your request has been sent to contractors near ${city}. We will let you know when one accepts it.`
              : "Our team will contact you shortly."}
      </P>
      <View style={styles.summary}>
        <Row label={cfg.noun} value={sent.package?.name} />
        <Row label="Total built-up area" value={`${num(sent.site?.totalBuiltUpArea)} sq.ft`} style={{ marginTop: 4 }} />
        <Row strong label="Estimated cost" value={sent.estimatedCost != null ? rupees(sent.estimatedCost) : "Quoted after site visit"} style={styles.total} />
      </View>
      <Note>{cfg.estimateNote}</Note>
      {sent.id ? <FormButton title="Track my site visit" onPress={() => router.replace(`/construction/site-visits/${sent.id}`)} style={{ marginTop: 20 }} /> : null}
      <FormButton outline title={cfg.back} onPress={() => goTo(cfg.backTo)} style={{ marginTop: 12 }} />
    </ConPage>
  );
}

function SiteVisitBooking({ kind }) {
  const cfg = KINDS[kind];
  const { packageId, serviceId } = useLocalSearchParams();
  const wantedId = kind === "package" ? packageId : serviceId;
  const company = useCompanyName();
  const { data, loading } = useLoad(cfg.load, [kind]);
  const [chosenId, setChosenId] = useState(null);
  const [plotArea, setPlotArea] = useState("");
  const [floors, setFloors] = useState(0);
  const [info, setInfo] = useState(EMPTY_SITE);
  const [startWindow, setStartWindow] = useState("Next 30 Days");
  const [notes, setNotes] = useState("");
  // Saved but not paid yet: kept on the phone so a closed app reopens the same booking.
  const [pending, setPending] = useState(null);
  const [sent, setSent] = useState(null);
  const [busy, run] = useAction();
  const scroll = useRef(null);
  const areaRef = useRef(null);
  const tops = useRef({});
  const show = (key) => scroll.current?.scrollTo({ y: Math.max(0, (tops.current[key] || 0) - 12), animated: true });
  useCustomerAutofill(setInfo);

  const { pendingKey } = cfg;
  useEffect(() => {
    let alive = true;
    store.get(pendingKey).then((id) => {
      if (!id) return;
      constructionApi.getPackageRequestPayment(id)
        .then(({ request }) => alive && setPending(request))
        .catch((err) => { if (!err?.isNetworkError) store.remove(pendingKey); });
    });
    return () => { alive = false; };
  }, [pendingKey]);

  const rows = data || [];
  const residential = rows.filter((p) => p.segment === "residential");
  const id = chosenId || wantedId;
  // A package named in the address must exist; with none named, start on the popular residential one.
  const item = id ? rows.find((r) => r.id === id) : kind === "package" ? residential.find((p) => p.popular) || residential[0] : null;

  const pay = async (request, razorpay) => {
    setPending(request);
    store.set(pendingKey, request.id);
    const outcome = await payAndVerify({
      razorpay,
      description: razorpay.description,
      prefill: { name: info.name.trim(), phone: info.phone.trim() },
      verify: (p) => constructionApi.verifyPackageRequestPayment(request.id, p),
    }).catch((err) => {
      toast.error(errorMessage(err, "We could not confirm your payment yet. If money was deducted it will be confirmed shortly."));
      return null;
    });
    if (outcome?.status === "paid") {
      store.remove(pendingKey);
      setPending(null);
      setSent(outcome.result || request);
    } else if (outcome?.cancelled) toast("Payment not completed. Your request is saved — you can pay whenever you are ready.");
    else if (outcome) toast.error(outcome.message || "Payment failed. You can try again.");
  };

  if (loading) {
    return <ConPage nav={false} title={cfg.title} backTo={cfg.backTo} contentStyle={{ paddingTop: 20 }}><Text style={{ color: G[500] }}>Loading…</Text></ConPage>;
  }
  if (sent) return <Sent sent={sent} kind={kind} info={info} />;
  if (pending) {
    const fee = rupees(pending.visitingFee);
    return (
      <ConPage key="pending" nav={false} title="Complete payment" backTo={cfg.backTo} contentStyle={{ paddingTop: 20 }}>
        <H1>Pay the visiting fee</H1>
        <P>
          Your request {pending.reference} for {kind === "package" ? "the " : ""}{pending.package?.name} is saved.{" "}
          {pending.package?.segment === "commercial"
            ? `Our team will assign a contractor as soon as the ${fee} visiting fee is paid.`
            : `It will be sent to contractors near ${pending.site?.city} as soon as the ${fee} visiting fee is paid.`}
        </P>
        <FormButton
          busy={busy}
          title={busy ? "Please wait…" : `Pay ${fee}`}
          style={{ marginTop: 20 }}
          onPress={() => run(async () => {
            const { request, razorpay } = await constructionApi.getPackageRequestPayment(pending.id);
            await pay(request, razorpay);
          }, { errorFallback: "Could not open the payment. Please try again." })}
        />
        <Note style={{ marginTop: 12 }}>Paid already? It can take a moment to confirm. Your request is sent automatically once it does.</Note>
      </ConPage>
    );
  }
  if (!item) {
    const isPackage = kind === "package";
    return (
      <ConPage nav={false} title={cfg.title} backTo={cfg.backTo} contentStyle={{ paddingTop: 20 }}>
        <H1 small>{isPackage && !id ? "Packages are not available right now" : `This ${cfg.noun.toLowerCase()} is no longer available`}</H1>
        <P style={{ marginTop: 4, color: G[500] }}>
          {isPackage ? (id ? "It may have been removed or replaced. You can pick from the current packages." : "Please try again shortly.") : "It may have been removed or replaced. You can pick from the current Budget Friendly services."}
        </P>
        <FormButton title={isPackage ? "View packages" : "View Budget Friendly services"} onPress={() => goTo(cfg.backTo)} style={{ marginTop: 16, alignSelf: "flex-start" }} />
      </ConPage>
    );
  }

  const isPackage = kind === "package";
  const commercial = item.segment === "commercial";
  const segment = commercial ? "Commercial" : "Residential";
  const tiers = rows.filter((p) => p.segment === item.segment);
  const hasRate = item.rate != null;
  const area = Number(plotArea) || 0;
  const total = area > 0 && floors > 0 ? area * floors : 0;
  const estimate = total * (item.rate || 0);
  const fee = item.visitingFee;

  const submit = () => {
    if (area < 100) {
      toast.error("Enter the built-up area per floor (at least 100 sq.ft).");
      areaRef.current?.focus();
      return;
    }
    if (floors < 1) {
      toast.error("Choose the number of floors.");
      show("floors");
      return;
    }
    if (!info.name.trim() || !info.phone.trim()) {
      toast.error("Please enter your name and contact phone number.");
      show("fields");
      return;
    }
    const problem = siteProblem(info, "site") || (info.city.trim() ? "" : "Please enter the site city.");
    if (problem) {
      toast.error(problem);
      show("fields");
      return;
    }
    run(async () => {
      const { request, razorpay } = await constructionApi.createPackageRequest({
        ...(isPackage ? { packageId: item.id } : { serviceId: item.id }),
        contact: { name: info.name.trim(), phone: info.phone.trim() },
        city: info.city.trim(),
        area: info.area.trim(),
        address: info.address.trim(),
        landmark: info.landmark.trim(),
        state: info.state.trim(),
        pincode: info.pincode.trim(),
        location: hasPin(info) ? { lat: Number(info.lat), lng: Number(info.lng) } : null,
        areaPerFloor: area,
        floors,
        startWindow,
        notes: notes.trim(),
      });
      if (razorpay) await pay(request, razorpay);
      else setSent(request);
    }, { errorFallback: "Could not send your request. Please try again." });
  };

  const whatsapp = () => {
    const text = `*${company} ${segment} Construction Requirement*
----------------------------------------
*Package:* ${item.name} (${rupees(item.rate)}/sq.ft)
*Built-up Area:* ${total ? `${total} sq.ft (${area} sq.ft × ${floors} floor${floors > 1 ? "s" : ""})` : "Not entered yet"}
*Estimated Total:* ${rupees(estimate)}
*Customer Name:* ${info.name || "Customer"}
*Phone:* ${info.phone || "N/A"}
*Location:* ${info.address || info.city || "N/A"}${hasPin(info) ? `\n*Map pin:* https://www.google.com/maps?q=${info.lat},${info.lng}` : ""}
*Start Date:* ${startWindow}
${notes ? `*Notes:* ${notes}` : ""}`;
    Linking.openURL(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`).catch(() => toast.error("Could not open WhatsApp."));
  };

  const feeNote = fee > 0
    ? commercial ? "Paid now. Once confirmed, our team assigns a contractor to your site visit." : "Paid now. Your request goes to nearby contractors once payment is confirmed."
    : commercial ? "No charge for the site visit. Our team will assign a contractor shortly." : "No charge for the site visit. Sent to contractors near your site straight away.";
  const budgetFeeNote = fee > 0
    ? "Paid now. Your request is sent to contractors near your site once the payment is confirmed."
    : "There is no charge for the site visit. Your request is sent to contractors near your site straight away.";

  return (
    <ConPage nav={false} title={cfg.title} backTo={cfg.backTo} scrollRef={scroll} contentStyle={{ paddingTop: isPackage ? 16 : 20, gap: 16 }}>
      <View>
        {isPackage ? <Text heading style={{ fontSize: 18, lineHeight: 28, fontWeight: "700", color: G[900] }}>{segment} Requirement</Text> : <H1>{item.name}</H1>}
        <Note style={{ marginTop: 2, ...(isPackage ? {} : { fontSize: 14, lineHeight: 20 }) }}>
          {isPackage && !wantedId ? "Choose a package, then enter your built-up area and floors to see an estimate." : "Enter your built-up area and floors to see an estimate."}
        </Note>
      </View>

      {!isPackage ? (
        <View>
          <Label>Service</Label>
          <Text style={{ lineHeight: 20, color: G[900] }}>{item.name}{hasRate ? ` — ${rupees(item.rate)} ${item.unit || "per sq.ft"}` : " — quoted after site visit"}</Text>
        </View>
      ) : wantedId ? (
        <View style={styles.fixed}>
          <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "600", letterSpacing: 0.3, color: S[400] }}>PACKAGE</Text>
          <Text style={{ marginTop: 2, fontSize: 14, lineHeight: 20, fontWeight: "600", color: S[900] }}>{item.name} · {item.price} / sq.ft</Text>
        </View>
      ) : (
        <View>
          <Label>Package</Label>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {tiers.map((p) => {
              const on = p.id === item.id;
              return (
                <Pressable key={`${p.id}-${on}`} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setChosenId(p.id)} style={[styles.tier, on && { borderWidth: 2, paddingHorizontal: 11, paddingVertical: 9, borderColor: S[900], backgroundColor: S[50] }]}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                    <Text style={{ flex: 1, fontSize: 13, lineHeight: 16.25, fontWeight: "600", color: G[900] }}>{p.name}</Text>
                    <View style={[styles.radio, on && { borderColor: S[900] }]}>{on ? <View style={styles.radioDot} /> : null}</View>
                  </View>
                  <Text style={{ marginTop: 6, fontSize: 12, lineHeight: 16, fontWeight: "700", color: S[600] }}>{p.price} <Text style={{ fontSize: 12, fontWeight: "500", color: S[400] }}>/ sq.ft</Text></Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      <Input ref={areaRef} label="Built-up area per floor (sq.ft)" placeholder="e.g. 1000" keyboardType="number-pad" maxLength={6} value={plotArea} onChangeText={(v) => setPlotArea(v.replace(/\D/g, ""))} />
      <View onLayout={(e) => { tops.current.floors = e.nativeEvent.layout.y; }}>
        {isPackage ? (
          <>
            <Label>Number of floors</Label>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {FLOORS.map(([label, sub], i) => {
                const on = floors === i + 1;
                return (
                  <Pressable key={`${label}-${on}`} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setFloors(i + 1)} style={[styles.floor, on && { borderColor: S[900], backgroundColor: S[900] }]}>
                    <Text style={{ fontSize: 12, lineHeight: 15, fontWeight: "700", color: on ? "#fff" : S[800] }}>{label}</Text>
                    <Text style={{ fontSize: 10, lineHeight: 15, color: on ? S[300] : S[400] }}>{sub}</Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : (
          <Select label="Number of floors" placeholder="Select number of floors" value={floors || null} options={FLOOR_OPTIONS} onChange={setFloors} />
        )}
      </View>

      <View style={isPackage ? styles.estimate : [styles.summary, { marginTop: 0 }]}>
        {hasRate ? (
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ lineHeight: 20, color: G[600] }}>Rate</Text>
            <Text style={{ lineHeight: 20, fontWeight: isPackage ? "600" : "400", color: isPackage ? G[900] : G[600] }}>{rupees(item.rate)} / sq.ft</Text>
          </View>
        ) : null}
        {total ? (
          <>
            <Row small={isPackage} label={`${num(area)} sq.ft × ${floors} floor${floors === 1 ? "" : "s"}`} value={`${num(total)} sq.ft`} style={{ marginTop: 4 }} />
            <Row strong label="Estimated cost" value={hasRate ? rupees(estimate) : "Quoted after site visit"} style={[styles.total, isPackage && { marginTop: 10, paddingTop: 10, borderTopColor: G[100] }]} />
          </>
        ) : isPackage ? (
          <Note style={{ marginTop: 6 }}>Enter area per floor and choose floors to see your estimate.</Note>
        ) : (
          <Text style={[{ lineHeight: 20, color: G[500] }, hasRate && { marginTop: 8, borderTopWidth: 1, borderTopColor: G[200], paddingTop: 12 }]}>
            {hasRate ? "Enter the built-up area per floor and choose the number of floors to see your estimate." : "The final price is confirmed after the site visit."}
          </Text>
        )}
        {isPackage ? <Fee fee={fee} note={feeNote} style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: G[100] }} bold /> : null}
      </View>
      {isPackage ? null : <Fee fee={fee} note={budgetFeeNote} style={{ borderRadius: 8, borderWidth: 1, borderColor: G[200], padding: 16 }} />}

      <View onLayout={(e) => { tops.current.fields = e.nativeEvent.layout.y; }} style={{ gap: 16 }}>
        <SiteFields info={info} setInfo={setInfo} disabled={busy} />
      </View>
      <Select label="When do you want to start?" value={startWindow} options={START} onChange={setStartWindow} />
      <Input label="Notes" multiline placeholder="Anything else we should know (optional)" value={notes} onChangeText={setNotes} />
      <View style={{ gap: 8 }}>
        {isPackage ? <FormButton outline title="Send via WhatsApp" onPress={whatsapp} /> : null}
        <FormButton busy={busy} title={busy ? "Please wait…" : fee > 0 ? `Pay ${rupees(fee)} & send request` : "Send request"} onPress={submit} />
      </View>
    </ConPage>
  );
}

const Fee = ({ fee, note, style, bold }) => (
  <View style={style}>
    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
      <Text style={{ lineHeight: 20, fontWeight: "500", color: G[900] }}>Site visiting fee</Text>
      <Text style={{ lineHeight: 20, fontWeight: bold ? "700" : "500", color: G[900] }}>{fee > 0 ? rupees(fee) : "Free"}</Text>
    </View>
    <Note style={{ marginTop: 2 }}>{note}</Note>
  </View>
);

export const PackageBookingScreen = () => <SiteVisitBooking kind="package" />;
export const BudgetBookingScreen = () => <SiteVisitBooking kind="budget" />;

const styles = StyleSheet.create({
  summary: { marginTop: 16, borderRadius: 8, borderWidth: 1, borderColor: G[200], backgroundColor: G[50], padding: 16 },
  total: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: G[200] },
  fixed: { borderRadius: 14, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", paddingHorizontal: 14, paddingVertical: 10 },
  tier: { flexBasis: "45%", flexGrow: 1, justifyContent: "space-between", borderRadius: 14, borderWidth: 1, borderColor: G[200], backgroundColor: "#fff", paddingHorizontal: 12, paddingVertical: 10 },
  radio: { width: 13, height: 13, marginTop: 2, borderRadius: 7, borderWidth: 1, borderColor: "#767676", alignItems: "center", justifyContent: "center", backgroundColor: "#fff" },
  radioDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: S[900] },
  floor: { flex: 1, alignItems: "center", borderRadius: 14, borderWidth: 1, borderColor: G[200], backgroundColor: "#fff", paddingHorizontal: 8, paddingVertical: 8 },
  estimate: { borderRadius: 14, borderWidth: 1, borderColor: G[200], backgroundColor: "#fff", padding: 14, ...SHADOW["2xs"] },
});
