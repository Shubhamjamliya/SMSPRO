// Web contractor AmcVisits (/contractor/amc-visits) and AmcJobs (/contractor/amc-jobs).
// AMC visits: start with the customer's OTP, record progress with photos, complete at 100%.
// Membership jobs: accept / pass on offers, then per visit — BEFORE photo, OTP to start, AFTER
// photo, extra parts used (add-ons) or "needs something unlisted", complete. Also the cash a
// customer hands over (confirmed with their OTP) and a service-zone change request.
import { useEffect, useState } from "react";
import { Linking, View } from "react-native";
import {
  Card, Chips, Divider, EmptyState, Field, Img, KeyValue, Loader, Page, PrimaryButton, Section, SLATE, StatusPill, Text, formatDate, rupees, useAction, useLoad,
} from "../../components/kit";
import { pickAndUpload, pickImages } from "../../lib/upload";
import c from "../../api/contractor";

const PAY = {
  upcoming: "Paid on completion",
  waiting_all: "Paid after the last visit",
  waiting_funds: "Waiting for the customer's payment",
  paid: "Paid to your wallet",
  cancelled: "Cancelled",
};

function PhotoRow({ urls }) {
  return urls?.length ? (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
      {urls.map((u) => <Img key={u} src={u} style={{ width: 64, height: 64, borderRadius: 8 }} />)}
    </View>
  ) : null;
}

function AmcVisitCard({ visit, onChanged }) {
  const [otp, setOtp] = useState("");
  const [progress, setProgress] = useState(String(visit.progress || 0));
  const [note, setNote] = useState(visit.note || "");
  const [photos, setPhotos] = useState(visit.photos || []);
  const [busy, run] = useAction();
  const done = visit.status === "completed";
  const pct = Number(progress) || 0;

  const start = () => run(async () => { await c.startAmcVisit(visit.id, otp); await onChanged(); }, { success: "Visit started." });
  const save = () => run(async () => { await c.saveAmcVisitProgress(visit.id, { progress: Math.min(pct, 99), note, photos }); await onChanged(); }, { success: "Progress saved." });
  const complete = () =>
    run(async () => {
      if (pct < 100 || !photos.length) throw new Error("Set progress to 100% and add a photo to complete.");
      await c.completeAmcVisit(visit.id, { note, photos });
      await onChanged();
    }, { success: "Visit completed." });
  const addPhotos = () => run(async () => setPhotos([...photos, ...(await pickAndUpload("amc/visits", { multiple: true, limit: 6 }))]));

  return (
    <Card>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
        <Text style={{ fontWeight: "800", flex: 1 }}>{visit.planName}</Text>
        <StatusPill status={visit.overdue && !done ? "overdue" : visit.status} />
      </View>
      <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 4 }}>
        Visit {visit.sequence} of {visit.totalVisits} · {visit.dueDate ? `due ${formatDate(visit.dueDate)}` : "date pending"}{visit.rescheduled ? " · rescheduled" : ""}
      </Text>
      {visit.site ? <Text style={{ fontSize: 12, color: SLATE[600], marginTop: 4 }}>{[visit.site.address, visit.site.city].filter(Boolean).join(", ")}</Text> : null}
      <KeyValue label="Payout" value={`${rupees(visit.payout?.amount)} · ${PAY[visit.payout?.status] || PAY.upcoming}`} />

      {!done && !visit.started && visit.canStart !== false ? (
        <View style={{ marginTop: 8 }}>
          <Field placeholder="Customer's OTP" value={otp} onChangeText={(v) => setOtp(v.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" />
          <PrimaryButton title="Start visit" loading={busy} onPress={start} />
        </View>
      ) : null}
      {!done && !visit.started && visit.canStart === false && visit.startsFrom ? (
        <Text style={{ fontSize: 12, color: "#B45309", marginTop: 6 }}>Can be started from {formatDate(visit.startsFrom)}.</Text>
      ) : null}
      {!done && visit.started ? (
        <View style={{ marginTop: 8 }}>
          <Divider />
          <Field label="Progress %" value={progress} onChangeText={(v) => setProgress(v.replace(/\D/g, "").slice(0, 3))} keyboardType="number-pad" />
          <Field label="Note" value={note} onChangeText={setNote} multiline />
          <PhotoRow urls={photos} />
          <PrimaryButton title="Add photos" variant="outline" style={{ marginTop: 8 }} disabled={busy} onPress={addPhotos} />
          <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
            <PrimaryButton title="Save" variant="outline" style={{ flex: 1 }} disabled={busy} onPress={save} />
            <PrimaryButton title="Complete" style={{ flex: 1 }} loading={busy} onPress={complete} />
          </View>
        </View>
      ) : null}
      {done ? (
        <>
          <Text style={{ fontSize: 12, color: "#15803D", marginTop: 6 }}>Completed {formatDate(visit.completedAt, true)}</Text>
          <PhotoRow urls={visit.photos} />
        </>
      ) : null}
    </Card>
  );
}

export function ContractorAmcVisitsScreen() {
  const [tab, setTab] = useState("scheduled");
  const { data, loading, refreshing, refresh, reload } = useLoad(() => c.listAmcVisits({ status: tab }), [tab]);
  const s = data?.summary;
  return (
    <Page title="AMC visits" backTo="/contractor/more" refreshing={refreshing} onRefresh={refresh}>
      {s ? (
        <Card style={{ marginBottom: 12 }}>
          <KeyValue label="Contract value" value={rupees(s.contractNet)} />
          <KeyValue label="Paid" value={rupees(s.paidNet)} />
          <KeyValue label="Waiting" value={rupees(s.waitingNet)} />
        </Card>
      ) : null}
      <Chips value={tab} onChange={setTab} options={[{ value: "scheduled", label: "Upcoming" }, { value: "completed", label: "Done" }]} />
      <View style={{ gap: 10, marginTop: 14 }}>
        {loading && !data ? <Loader /> : (data?.visits || []).length === 0 ? (
          <EmptyState title={tab === "scheduled" ? "No upcoming maintenance visits" : "No completed visits yet"} />
        ) : data.visits.map((v) => <AmcVisitCard key={v.id} visit={v} onChanged={reload} />)}
      </View>
    </Page>
  );
}

const dueByToday = (d) => !d || new Date(d).setHours(0, 0, 0, 0) <= new Date().setHours(0, 0, 0, 0);

function Addons({ visitId, value, onChange }) {
  const { data } = useLoad(() => c.getVisitAddons(visitId), [visitId]);
  const items = [...(data?.mine || []), ...(data?.others || [])];
  if (!items.length) return null;
  return (
    <View style={{ marginTop: 8 }}>
      <Text style={{ fontWeight: "700", marginBottom: 6 }}>Parts or extra work used</Text>
      {items.map((it) => {
        const q = value[it.id] || 0;
        const setQ = (n) => {
          const next = { ...value };
          if (n > 0) next[it.id] = n;
          else delete next[it.id];
          onChange(next);
        };
        return (
          <View key={it.id} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 4 }}>
            <Text style={{ flex: 1 }}>{it.name} · {rupees(it.contractorPrice)}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Text style={{ fontSize: 18, fontWeight: "800", paddingHorizontal: 6 }} onPress={() => setQ(q - 1)}>−</Text>
              <Text style={{ fontWeight: "800", minWidth: 16, textAlign: "center" }}>{q}</Text>
              <Text style={{ fontSize: 18, fontWeight: "800", paddingHorizontal: 6 }} onPress={() => setQ(q + 1)}>+</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function MembershipVisit({ visit, onChanged }) {
  const [otp, setOtp] = useState("");
  const [note, setNote] = useState("");
  const [picked, setPicked] = useState({});
  const [unlisted, setUnlisted] = useState(false);
  const [busy, run] = useAction();
  const done = visit.status === "completed";
  const inProgress = visit.status === "in_progress";
  const ready = visit.status === "scheduled" && dueByToday(visit.date);

  const photo = (kind) =>
    run(async () => {
      const [a] = await pickImages();
      if (!a) return;
      await c.addMembershipVisitPhoto(visit.id, kind, a);
      await onChanged();
    }, { success: "Photo added." });
  const start = () => run(async () => { await c.startMembershipVisit(visit.id, otp); await onChanged(); }, { success: "Visit started." });
  const complete = () =>
    run(async () => {
      if (!visit.afterPhotos?.length) throw new Error("Take the AFTER photo first.");
      if (unlisted && !note.trim()) throw new Error("Describe what is needed.");
      await c.completeMembershipVisit(visit.id, note.trim(), Object.entries(picked).map(([addonId, qty]) => ({ addonId, qty })), unlisted);
      await onChanged();
    }, { success: unlisted ? "Done. The office will price it for the customer." : "Visit completed." });

  return (
    <Card>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: "800" }}>{visit.serviceName}</Text>
          <Text style={{ fontSize: 12, color: SLATE[500] }}>Visit {visit.sequence} of {visit.totalForService} · {visit.planName}</Text>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={{ fontWeight: "700" }}>{visit.date ? formatDate(visit.date) : "Date pending"}</Text>
          <Text style={{ color: "#15803D", fontWeight: "700" }}>{rupees(visit.amount)}</Text>
        </View>
      </View>
      <Text style={{ fontWeight: "700", marginTop: 8 }}>{visit.customer?.name}</Text>
      <Text style={{ fontSize: 12, color: SLATE[600] }}>{visit.address || "-"}</Text>
      {!done ? (
        <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
          {visit.customer?.phone ? <PrimaryButton title="Call" variant="outline" style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${visit.customer.phone}`)} /> : null}
          {visit.location?.lat ? <PrimaryButton title="Directions" variant="outline" style={{ flex: 1 }} onPress={() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${visit.location.lat},${visit.location.lng}`)} /> : null}
        </View>
      ) : null}
      {visit.toFit?.length ? <Text style={{ fontSize: 12, color: SLATE[600], marginTop: 8 }}>To fit: {visit.toFit.map((a) => `${a.name} × ${a.qty}`).join(", ")}</Text> : null}
      {done && visit.reported?.length ? <Text style={{ fontSize: 12, color: SLATE[600], marginTop: 8 }}>Reported: {visit.reported.map((a) => `${a.name} × ${a.qty}`).join(", ")}</Text> : null}

      {ready ? (
        <View style={{ marginTop: 10 }}>
          <Divider />
          <Text style={{ fontWeight: "700" }}>1. BEFORE photo</Text>
          <PhotoRow urls={visit.beforePhotos} />
          <PrimaryButton title="Take before photo" variant="outline" style={{ marginTop: 6 }} disabled={busy} onPress={() => photo("before")} />
          <Text style={{ fontWeight: "700", marginTop: 10 }}>{"2. Customer's OTP"}</Text>
          {visit.paymentPending ? <Text style={{ color: "#B45309", fontSize: 12 }}>{"Waiting for the customer's payment."}</Text> : null}
          {visit.otpLocked ? <Text style={{ color: "#B91C1C", fontSize: 12 }}>Too many wrong tries. Ask the office to reset.</Text> : null}
          <Field placeholder="6-digit OTP" value={otp} onChangeText={(v) => setOtp(v.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" />
          <PrimaryButton title="Start visit" loading={busy} disabled={otp.length !== 6 || !visit.beforePhotos?.length || visit.paymentPending} onPress={start} />
        </View>
      ) : null}
      {inProgress ? (
        <View style={{ marginTop: 10 }}>
          <Divider />
          <Text style={{ fontWeight: "700" }}>3. AFTER photo</Text>
          <PhotoRow urls={visit.afterPhotos} />
          <PrimaryButton title="Take after photo" variant="outline" style={{ marginTop: 6 }} disabled={busy} onPress={() => photo("after")} />
          {!visit.isInspection ? <Addons visitId={visit.id} value={picked} onChange={setPicked} /> : null}
          <Chips style={{ marginTop: 10 }} value={unlisted} onChange={setUnlisted} options={[{ value: false, label: "All done" }, { value: true, label: "Needs something not listed" }]} />
          <Field placeholder={unlisted ? "What is needed? (required)" : "What was done (optional)"} value={note} onChangeText={setNote} multiline style={{ marginTop: 10 }} />
          <PrimaryButton title="Complete visit" loading={busy} disabled={!visit.afterPhotos?.length} onPress={complete} />
        </View>
      ) : null}
    </Card>
  );
}

function CashToCollect() {
  const [otp, setOtp] = useState({});
  const [busy, run] = useAction();
  const { data: all, reload } = useLoad(() => c.listCashRequests());
  const data = (all || []).filter((r) => !r.confirmedAt);
  if (!data.length) return null;
  return (
    <Section title="Cash to collect">
      <View style={{ gap: 10 }}>
        {data.map((r) => {
          const id = r.id || r._id;
          return (
            <Card key={id}>
              <KeyValue label={r.customerName || r.customer?.name || "Customer"} value={rupees(r.amount)} strong />
              <Field placeholder="Customer's OTP" value={otp[id] || ""} onChangeText={(v) => setOtp((o) => ({ ...o, [id]: v.replace(/\D/g, "").slice(0, 6) }))} keyboardType="number-pad" />
              <PrimaryButton title="Confirm cash received" loading={busy} onPress={() => run(async () => { await c.confirmCash(id, otp[id]); await reload(); }, { success: "Cash recorded." })} />
            </Card>
          );
        })}
      </View>
    </Section>
  );
}

export function ContractorAmcJobsScreen() {
  const [busy, run] = useAction();
  const [zoneId, setZoneId] = useState("");
  const [reason, setReason] = useState("");
  const { data, loading, refreshing, refresh, reload } = useLoad(() => c.getMembershipJobs());
  // Offers expire in minutes: refresh while the screen is open, like the web.
  useEffect(() => {
    const t = setInterval(reload, 15000);
    return () => clearInterval(t);
  }, [reload]);

  const zone = data?.zone || { myZones: [], zones: [] };
  const otherZones = (zone.zones || []).filter((z) => !(zone.myZones || []).some((m) => String(m.id || m._id) === String(z.id || z._id)));

  return (
    <Page title="AMC jobs" backTo="/contractor/more" refreshing={refreshing} onRefresh={refresh}>
      {loading && !data ? <Loader /> : (
        <>
          <CashToCollect />
          <Section title="New offers" style={{ marginTop: 0 }}>
            {(data?.offers || []).length === 0 ? <EmptyState title="No offers right now" /> : (
              <View style={{ gap: 10 }}>
                {data.offers.map((o) => (
                  <Card key={o.offerId}>
                    <Text style={{ fontWeight: "800" }}>{o.planName}</Text>
                    <Text style={{ fontSize: 12, color: SLATE[600], marginTop: 4 }}>
                      {o.wholePlan ? "Whole plan" : (o.services || []).map((s) => s.name || s).join(", ")}{o.area ? ` · ${o.area}` : ""}
                    </Text>
                    {o.expiresAt ? <Text style={{ fontSize: 11, color: "#B45309", marginTop: 4 }}>Expires {formatDate(o.expiresAt, true)}</Text> : null}
                    <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                      <PrimaryButton title="Pass" variant="outline" style={{ flex: 1 }} disabled={busy} onPress={() => run(async () => { await c.rejectMembershipOffer(o.subscriptionId, o.offerId); await reload(); })} />
                      <PrimaryButton title="Accept" style={{ flex: 1 }} loading={busy} onPress={() => run(async () => { await c.acceptMembershipOffer(o.subscriptionId, o.offerId); await reload(); }, { success: "Job accepted." })} />
                    </View>
                  </Card>
                ))}
              </View>
            )}
          </Section>
          <Section title="Your visits">
            {(data?.visits || []).length === 0 ? <EmptyState title="No visits yet" /> : (
              <View style={{ gap: 10 }}>{data.visits.map((v) => <MembershipVisit key={v.id} visit={v} onChanged={reload} />)}</View>
            )}
          </Section>
          <Section title="Service zone">
            <Card>
              <Text style={{ color: SLATE[600] }}>Your zones: {(zone.myZones || []).map((z) => z.name).join(", ") || "none"}</Text>
              {zone.request ? <Text style={{ color: "#B45309", marginTop: 6 }}>Change request pending with the office.</Text> : otherZones.length ? (
                <>
                  <Chips style={{ marginTop: 10 }} value={zoneId} onChange={setZoneId} options={otherZones.map((z) => ({ value: String(z.id || z._id), label: z.name }))} />
                  <Field placeholder="Why do you want this zone?" value={reason} onChangeText={setReason} style={{ marginTop: 10 }} />
                  <PrimaryButton title="Request zone change" variant="outline" disabled={!zoneId || !reason.trim() || busy} onPress={() => run(async () => { await c.requestZoneChange(zoneId, reason.trim()); await reload(); }, { success: "Request sent to the office." })} />
                </>
              ) : null}
            </Card>
          </Section>
        </>
      )}
    </Page>
  );
}
