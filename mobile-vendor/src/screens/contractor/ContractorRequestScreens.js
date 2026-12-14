// Web contractor PackageRequests + PackageRequestDetail (/contractor/package-requests[/:id]): open
// site-visit requests (first to accept gets it), then the visit itself — start journey, confirm
// arrival with the customer's OTP, file the site report (construction) or the room-wise
// measurements (AMC), and confirm or decline the contract the customer accepted.
import { useEffect, useRef, useState } from "react";
import { Alert, Linking, Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as Location from "expo-location";
import { ImagePlus, Plus, Trash2, X } from "lucide-react-native";
import {
  Card, Chips, Divider, EmptyState, Field, Img, KeyValue, ListRow, Loader, Page, PrimaryButton, Section, SLATE, StatusPill, Text, formatDate, rupees, toast, useAction, useLoad,
} from "../../components/kit";
import { pickAndUpload } from "../../lib/upload";
import c from "../../api/contractor";

const TABS = [
  { value: "open", label: "Open" },
  { value: "mine", label: "My visits" },
];
const STAGES = { assigned: "Assigned", on_the_way: "On the way", arrived: "At site", report_submitted: "Report sent" };
const ACCESS = [
  { value: "easy", label: "Easy" },
  { value: "moderate", label: "Moderate" },
  { value: "difficult", label: "Difficult" },
];

// A position is optional everywhere: a refusal or timeout just means "no location".
async function readLocation() {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== "granted") return null;
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    return { lat: pos.coords.latitude, lng: pos.coords.longitude };
  } catch {
    return null;
  }
}

export function ContractorRequestsScreen() {
  const [tab, setTab] = useState("open");
  const [busy, run] = useAction();
  const { data, loading, refreshing, refresh, reload } = useLoad(async () => {
    if (tab === "mine") return { visits: await c.listPackageVisits() };
    return { rows: (await c.listPackageRequests({ page: 1, limit: 50 })).rows };
  }, [tab]);

  const accept = (r) =>
    run(async () => {
      await c.acceptPackageRequest(r._id || r.id);
      router.push(`/contractor/package-requests/${r._id || r.id}`);
    }, { success: "Visit is yours." });
  const decline = (r) => run(async () => { await c.declinePackageRequest(r._id || r.id, {}); await reload(); }, { success: "Passed on this visit." });

  const list = tab === "mine" ? data?.visits || [] : data?.rows || [];
  return (
    <Page title="Site visits" refreshing={refreshing} onRefresh={refresh}>
      <Chips value={tab} onChange={setTab} options={TABS} />
      <View style={{ gap: 10, marginTop: 14 }}>
        {loading && !data ? (
          <Loader />
        ) : list.length === 0 ? (
          <EmptyState title={tab === "open" ? "No open requests near you" : "No site visits yet"} />
        ) : (
          list.map((r) => {
            const id = r._id || r.id || r.requestId;
            return (
              <Card key={id} onPress={() => router.push(`/contractor/package-requests/${id}`)}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                  <Text style={{ fontWeight: "800", flex: 1 }}>{r.package?.name || r.packageName || "Site visit"}</Text>
                  <StatusPill status={r.visit?.stage || r.stage || r.status} label={STAGES[r.visit?.stage || r.stage]} />
                </View>
                <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 4 }}>
                  {[r.reference, [r.site?.area, r.site?.city].filter(Boolean).join(", "), formatDate(r.createdAt)].filter(Boolean).join(" · ")}
                </Text>
                {r.estimatedCost ? <Text style={{ fontWeight: "700", marginTop: 6 }}>Est. {rupees(r.estimatedCost)}</Text> : null}
                {tab === "open" && r.canRespond ? (
                  <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                    <PrimaryButton title="Pass" variant="outline" style={{ flex: 1 }} disabled={busy} onPress={() => decline(r)} />
                    <PrimaryButton title={r.acceptanceFee > 0 ? `Take (${rupees(r.acceptanceFee)})` : "Take visit"} style={{ flex: 1 }} loading={busy} onPress={() => accept(r)} />
                  </View>
                ) : null}
              </Card>
            );
          })
        )}
      </View>
    </Page>
  );
}

function Photos({ photos, onChange, locked, folder }) {
  const [busy, run] = useAction();
  const add = () => run(async () => onChange([...photos, ...(await pickAndUpload(folder, { multiple: true, limit: 6 }))]));
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {photos.map((src, i) => (
        <View key={src + i}>
          <Img src={src} style={{ width: 76, height: 76, borderRadius: 10 }} />
          {!locked ? <X size={16} color="#fff" style={{ position: "absolute", top: 4, right: 4, backgroundColor: "rgba(0,0,0,0.6)", borderRadius: 8 }} onPress={() => onChange(photos.filter((_, j) => j !== i))} /> : null}
        </View>
      ))}
      {!locked ? (
        <Pressable onPress={add} disabled={busy} style={{ width: 76, height: 76, borderRadius: 10, borderWidth: 1.5, borderStyle: "dashed", borderColor: SLATE[300], alignItems: "center", justifyContent: "center" }}>
          <ImagePlus size={22} color={SLATE[500]} />
        </Pressable>
      ) : null}
    </View>
  );
}

const EMPTY_REPORT = {
  plotAreaSqft: "", builtUpAreaSqft: "", floorsPlanned: "", measurements: "", siteCondition: "", access: "",
  waterAvailable: null, electricityAvailable: null, recommendedScope: "", estimatedDurationDays: "", observations: "", notesForOffice: "", photos: [],
};
const toForm = (r) => {
  const next = { ...EMPTY_REPORT };
  if (!r) return next;
  Object.keys(EMPTY_REPORT).forEach((k) => {
    if (r[k] === null || r[k] === undefined) return;
    next[k] = typeof r[k] === "number" ? String(r[k]) : r[k];
  });
  return next;
};

function YesNo({ label, value, onChange, disabled }) {
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={{ fontSize: 13, fontWeight: "600", color: SLATE[700], marginBottom: 6 }}>{label}</Text>
      <Chips value={value} onChange={(v) => !disabled && onChange(value === v ? null : v)} options={[{ value: true, label: "Yes" }, { value: false, label: "No" }]} />
    </View>
  );
}

function SiteReport({ request, onSaved }) {
  const locked = request.visit?.stage === "report_submitted";
  const [f, setF] = useState(() => toForm(request.visit?.report));
  const [busy, run] = useAction();
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const num = (k) => (v) => set(k)(v.replace(/[^0-9.]/g, ""));
  const save = (submit) =>
    run(async () => {
      if (submit) {
        if (!f.measurements.trim()) throw new Error("Add the measurements you took.");
        if (!f.siteCondition.trim()) throw new Error("Describe the site condition.");
        if (!f.access) throw new Error("Choose how easy the site is to access.");
      }
      await c.saveVisitReport(request._id || request.id, f, submit);
      await onSaved();
    }, { success: submit ? "Report sent to the office." : "Draft saved." });
  const confirmSend = () => Alert.alert("Send the report?", "You cannot change it afterwards.", [{ text: "Not yet", style: "cancel" }, { text: "Send", onPress: () => save(true) }]);

  return (
    <Section title={locked ? "Your site report" : "Site report"}>
      <Card>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Field label="Plot area (sq.ft)" value={f.plotAreaSqft} onChangeText={num("plotAreaSqft")} keyboardType="decimal-pad" editable={!locked} style={{ flex: 1 }} />
          <Field label="Built-up (sq.ft)" value={f.builtUpAreaSqft} onChangeText={num("builtUpAreaSqft")} keyboardType="decimal-pad" editable={!locked} style={{ flex: 1 }} />
        </View>
        <Field label="Floors planned" value={f.floorsPlanned} onChangeText={num("floorsPlanned")} keyboardType="number-pad" editable={!locked} />
        <Field label="Measurements *" value={f.measurements} onChangeText={set("measurements")} multiline editable={!locked} />
        <Field label="Site condition *" value={f.siteCondition} onChangeText={set("siteCondition")} multiline editable={!locked} />
        <Text style={{ fontSize: 13, fontWeight: "600", color: SLATE[700], marginBottom: 6 }}>Access *</Text>
        <Chips value={f.access} onChange={(v) => !locked && set("access")(v)} options={ACCESS} style={{ marginBottom: 12 }} />
        <YesNo label="Water available" value={f.waterAvailable} onChange={set("waterAvailable")} disabled={locked} />
        <YesNo label="Electricity available" value={f.electricityAvailable} onChange={set("electricityAvailable")} disabled={locked} />
        <Field label="Recommended scope" value={f.recommendedScope} onChangeText={set("recommendedScope")} multiline editable={!locked} />
        <Field label="Estimated duration (days)" value={f.estimatedDurationDays} onChangeText={num("estimatedDurationDays")} keyboardType="number-pad" editable={!locked} />
        <Field label="Observations" value={f.observations} onChangeText={set("observations")} multiline editable={!locked} />
        <Field label="Notes for the office" value={f.notesForOffice} onChangeText={set("notesForOffice")} multiline editable={!locked} />
        <Text style={{ fontSize: 13, fontWeight: "600", color: SLATE[700], marginBottom: 6 }}>Site photos</Text>
        <Photos photos={f.photos} onChange={set("photos")} locked={locked} folder="construction/site-visits" />
        {!locked ? (
          <View style={{ flexDirection: "row", gap: 8, marginTop: 14 }}>
            <PrimaryButton title="Save draft" variant="outline" style={{ flex: 1 }} disabled={busy} onPress={() => save(false)} />
            <PrimaryButton title="Send report" style={{ flex: 1 }} loading={busy} onPress={confirmSend} />
          </View>
        ) : null}
      </Card>
    </Section>
  );
}

const newLine = () => ({ key: `n-${Math.random().toString(36).slice(2)}`, spaceType: "", label: "", lengthFt: "", widthFt: "", quantity: "1" });

// Web AmcQuoteForm: the AMC visit only measures (space, length × width, count); the office's
// rate card prices it.
function AmcMeasurements({ request, onSaved }) {
  const id = request._id || request.id;
  const locked = request.visit?.stage === "report_submitted";
  const [lines, setLines] = useState(null);
  const [note, setNote] = useState("");
  const [access, setAccess] = useState(request.visit?.report?.access || "");
  const [photos, setPhotos] = useState(request.visit?.report?.photos || []);
  const [busy, run] = useAction();
  const { data: form, loading } = useLoad(() => c.getAmcQuote(id), [id, locked]);
  const seeded = useRef(false);

  useEffect(() => {
    if (!form || seeded.current) return;
    seeded.current = true;
    const d = form.draft;
    setLines(d?.lines?.length ? d.lines.map((l) => ({ key: l._id, spaceType: l.spaceType, label: l.label || "", lengthFt: l.lengthFt != null ? String(l.lengthFt) : "", widthFt: l.widthFt != null ? String(l.widthFt) : "", quantity: String(l.quantity || 1) })) : [newLine()]);
    setNote(d?.contractorNote || "");
  }, [form]);

  if (loading || !lines) return <Loader />;
  const types = form?.spaceTypes || [];
  const byItem = form?.plan?.pricingMode === "unit";
  const setLine = (key, patch) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const area = (l) => (Number(l.lengthFt) > 0 && Number(l.widthFt) > 0 ? Math.round(Number(l.lengthFt) * Number(l.widthFt) * 100) / 100 : 0);
  const total = lines.reduce((s, l) => s + area(l) * (Number(l.quantity) || 1), 0);

  const save = (submit) =>
    run(async () => {
      if (submit && lines.some((l) => !l.spaceType)) throw new Error("Choose the kind of space for every line.");
      await c.saveAmcQuote(id, {
        submit,
        lines: lines
          .filter((l) => submit || l.spaceType || l.lengthFt || l.widthFt)
          .map((l) => ({ ...(String(l.key).startsWith("n-") ? {} : { _id: l.key }), spaceType: l.spaceType, label: l.label, lengthFt: l.lengthFt === "" ? null : Number(l.lengthFt), widthFt: l.widthFt === "" ? null : Number(l.widthFt), quantity: Number(l.quantity) || 1 })),
        contractorNote: note,
        access,
        photos,
      });
      await onSaved();
    }, { success: submit ? "Sent to the office." : "Draft saved." });

  return (
    <Section title={byItem ? "List the work items" : "Measure the property"}>
      <Card>
        <Text style={{ fontSize: 12, color: "#C2410C", fontWeight: "700", marginBottom: 10 }}>{[form?.plan?.serviceType, form?.plan?.tier].filter(Boolean).join(" · ")}</Text>
        {lines.map((l, i) => (
          <View key={l.key} style={{ marginBottom: 12 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <Text style={{ fontWeight: "700" }}>Line {i + 1}</Text>
              {!locked && lines.length > 1 ? <Trash2 size={18} color="#DC2626" onPress={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} /> : null}
            </View>
            <Chips value={l.spaceType} onChange={(v) => !locked && setLine(l.key, { spaceType: v })} options={types.map((t) => ({ value: t.spaceType, label: t.spaceType }))} />
            <Field placeholder="Label (e.g. Master bedroom)" value={l.label} onChangeText={(v) => setLine(l.key, { label: v })} editable={!locked} style={{ marginTop: 8 }} />
            <View style={{ flexDirection: "row", gap: 8 }}>
              {!byItem ? (
                <>
                  <Field placeholder="Length ft" value={l.lengthFt} onChangeText={(v) => setLine(l.key, { lengthFt: v.replace(/[^0-9.]/g, "") })} keyboardType="decimal-pad" editable={!locked} style={{ flex: 1 }} />
                  <Field placeholder="Width ft" value={l.widthFt} onChangeText={(v) => setLine(l.key, { widthFt: v.replace(/[^0-9.]/g, "") })} keyboardType="decimal-pad" editable={!locked} style={{ flex: 1 }} />
                </>
              ) : null}
              <Field placeholder="Count" value={l.quantity} onChangeText={(v) => setLine(l.key, { quantity: v.replace(/\D/g, "") })} keyboardType="number-pad" editable={!locked} style={{ flex: 1 }} />
            </View>
            <Divider />
          </View>
        ))}
        {!locked ? <PrimaryButton title="Add line" variant="outline" left={<Plus size={16} color={SLATE[700]} />} onPress={() => setLines((ls) => [...ls, newLine()])} /> : null}
        {!byItem ? <KeyValue label="Total area" value={`${total} sq.ft`} strong /> : null}
        <Text style={{ fontSize: 13, fontWeight: "600", color: SLATE[700], marginVertical: 6 }}>Access *</Text>
        <Chips value={access} onChange={(v) => !locked && setAccess(v)} options={ACCESS} />
        <Field label="Note for the office" value={note} onChangeText={setNote} multiline editable={!locked} style={{ marginTop: 12 }} />
        <Photos photos={photos} onChange={setPhotos} locked={locked} folder="amc/site-visits" />
        {!locked ? (
          <View style={{ flexDirection: "row", gap: 8, marginTop: 14 }}>
            <PrimaryButton title="Save draft" variant="outline" style={{ flex: 1 }} disabled={busy} onPress={() => save(false)} />
            <PrimaryButton
              title="Send"
              style={{ flex: 1 }}
              loading={busy}
              onPress={() => Alert.alert("Send these measurements?", "You cannot change them afterwards.", [{ text: "Not yet", style: "cancel" }, { text: "Send", onPress: () => save(true) }])}
            />
          </View>
        ) : null}
      </Card>
    </Section>
  );
}

export function ContractorRequestDetailScreen() {
  const { id } = useLocalSearchParams();
  const [otp, setOtp] = useState("");
  const [declineNote, setDeclineNote] = useState("");
  const [busy, run] = useAction();
  const { data: r, loading, refreshing, refresh, reload } = useLoad(() => c.getPackageRequest(id), [id]);

  if (loading && !r) return <Page title="Site visit" backTo="/contractor/package-requests"><Loader /></Page>;
  if (!r) return <Page title="Site visit" backTo="/contractor/package-requests"><EmptyState title="Request not found" /></Page>;

  const stage = r.visit?.stage || "assigned";
  const mine = r.assignedToMe;
  const isAmc = r.package?.segment === "amc";
  const exact = r.siteExact;
  const address = exact?.address || [r.site?.area, r.site?.city].filter(Boolean).join(", ");
  const mapsUrl = Number.isFinite(exact?.lat) && Number.isFinite(exact?.lng)
    ? `https://www.google.com/maps/dir/?api=1&destination=${exact.lat},${exact.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
  const contract = r.contract;
  const awaitingMe = contract && contract.status && !contract.contractorConfirmation?.status;

  const accept = () => run(async () => { await c.acceptPackageRequest(id); await reload(); }, { success: "Visit is yours." });
  const pass = () => run(async () => { await c.declinePackageRequest(id, {}); router.back(); }, { success: "Passed on this visit." });
  const startJourney = () => run(async () => { await c.startJourney(id, await readLocation()); await reload(); }, { success: "Customer told you're on the way." });
  const arrive = () =>
    run(async () => {
      if (!/^\d{4,6}$/.test(otp)) throw new Error("Enter the OTP the customer reads out.");
      await c.confirmArrival(id, otp, await readLocation());
      setOtp("");
      await reload();
    }, { success: "Arrival confirmed." });
  const confirmContract = () => run(async () => { await c.confirmPackageContract(id); await reload(); }, { success: "Contract confirmed." });
  const declineContract = () => run(async () => { await c.declinePackageContract(id, declineNote.trim()); await reload(); }, { success: "Contract declined." });

  return (
    <Page title="Site visit" subtitle={r.reference} backTo="/contractor/package-requests" refreshing={refreshing} onRefresh={refresh}>
      <Card>
        <Text style={{ fontWeight: "800", fontSize: 16 }}>{r.package?.name}</Text>
        <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 2, textTransform: "capitalize" }}>{[r.site?.propertyType, r.site?.floors ? `${r.site.floors} floors` : "", r.site?.totalBuiltUpArea ? `${r.site.totalBuiltUpArea} sq.ft` : ""].filter(Boolean).join(" · ")}</Text>
        {address ? <Text style={{ fontSize: 12, color: SLATE[600], marginTop: 6 }}>{address}</Text> : null}
        {r.estimatedCost ? <KeyValue label="Estimated cost" value={rupees(r.estimatedCost)} /> : null}
        {r.startWindow ? <KeyValue label="Start window" value={String(r.startWindow)} /> : null}
        {r.notes ? <Text style={{ color: SLATE[600], marginTop: 6 }}>{r.notes}</Text> : null}
        {mine ? <StatusPill status={stage} label={STAGES[stage]} /> : null}
      </Card>

      {r.cancelled ? (
        <Card style={{ marginTop: 12 }}><Text style={{ color: "#B91C1C", fontWeight: "700" }}>The customer cancelled this request.</Text></Card>
      ) : !mine ? (
        <Card style={{ marginTop: 12 }}>
          {r.canRespond ? (
            <>
              <Text style={{ color: SLATE[600] }}>The customer has paid the visiting fee. The first contractor to accept gets the visit.</Text>
              {r.acceptanceFee > 0 ? <Text style={{ color: "#B45309", marginTop: 6 }}>Accepting charges {rupees(r.acceptanceFee)} from your wallet.</Text> : null}
              <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                <PrimaryButton title="Pass" variant="outline" style={{ flex: 1 }} disabled={busy} onPress={pass} />
                <PrimaryButton title="Take this visit" style={{ flex: 1 }} loading={busy} onPress={accept} />
              </View>
            </>
          ) : (
            <Text style={{ color: SLATE[600] }}>{r.takenByOther ? "Another contractor took this visit." : "This request is no longer open to you."}</Text>
          )}
        </Card>
      ) : (
        <>
          <Section title="Customer">
            <Card>
              <Text style={{ fontWeight: "700" }}>{r.customer?.name || "Customer"}</Text>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                {r.customer?.phone ? <PrimaryButton title="Call" variant="outline" style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${r.customer.phone}`)} /> : null}
                <PrimaryButton title="Directions" variant="outline" style={{ flex: 1 }} onPress={() => Linking.openURL(mapsUrl)} />
              </View>
            </Card>
          </Section>

          {stage === "assigned" ? (
            <View style={{ marginTop: 14 }}><PrimaryButton title="Start journey" loading={busy} onPress={startJourney} /></View>
          ) : null}
          {stage === "on_the_way" ? (
            <Section title="At the site?">
              <Card>
                <Text style={{ color: SLATE[600], marginBottom: 10 }}>Ask the customer for their OTP.{r.visit?.otpAttemptsLeft != null ? ` ${r.visit.otpAttemptsLeft} tries left.` : ""}</Text>
                <Field placeholder="OTP" value={otp} onChangeText={(v) => setOtp(v.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" />
                <PrimaryButton title="Confirm arrival" loading={busy} onPress={arrive} />
              </Card>
            </Section>
          ) : null}
          {stage === "arrived" || stage === "report_submitted" ? (
            isAmc ? <AmcMeasurements request={r} onSaved={reload} /> : <SiteReport key={r.visit?.report?.updatedAt || "rep"} request={r} onSaved={reload} />
          ) : null}

          {contract ? (
            <Section title="Contract">
              <Card>
                {contract.number ? <KeyValue label="Contract" value={contract.number} /> : null}
                {contract.price ? <KeyValue label="Price" value={rupees(contract.price)} strong /> : null}
                <KeyValue label="Status" value={contract.contractorConfirmation?.status || contract.status || "-"} />
                {awaitingMe ? (
                  <>
                    <Text style={{ color: SLATE[600], marginVertical: 8 }}>
                      The customer accepted this contract. Confirm to start work{r.acceptanceFee > 0 && !r.acceptanceFeeRefunded ? " — your visit acceptance fee is refunded." : "."}
                    </Text>
                    <PrimaryButton title="Confirm & start" loading={busy} onPress={confirmContract} />
                    <Field placeholder="Reason, if declining" value={declineNote} onChangeText={setDeclineNote} style={{ marginTop: 10 }} />
                    <PrimaryButton title="Decline contract" variant="outline" tone="#DC2626" disabled={busy} onPress={declineContract} />
                  </>
                ) : null}
              </Card>
            </Section>
          ) : null}
        </>
      )}
    </Page>
  );
}
