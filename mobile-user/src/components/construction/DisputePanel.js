// Web construction/shared/DisputePanel.jsx. Naming a stage freezes its money until the office
// decides, so the form says how much before it is sent.
import { AlertTriangle, Scale, ShieldAlert } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import constructionApi, { DISPUTE_REASONS, fullMoney } from "../../api/construction";
import { errorMessage, useLoad } from "../kit";
import { Skeleton, Text } from "../ui";
import { PhotoPicker } from "./files";
import { ErrorNote, FieldLabel, PanelEmpty, PanelHead, PanelSheet, SheetActions, SmallButton, SmallInput } from "./panelParts";
import { Badge, dateTime, S, Select } from "./ui";

const STATUS = {
  open: ["Waiting for our team", "amber"],
  under_review: ["Being reviewed", "blue"],
  resolved: ["Resolved", "emerald"],
  withdrawn: ["Withdrawn", "slate"],
};
const OUTCOME = {
  released_to_contractor: "Paid to the contractor",
  refunded_to_customer: "Returned to the customer",
  split: "Split between both sides",
  dismissed: "Dismissed — work continues",
};
const tiny = { fontSize: 10.5, lineHeight: 17, color: S[600] };

export default function DisputePanel({ projectId, stages = [], onChanged }) {
  const { data, loading, error: loadError, reload } = useLoad(() => constructionApi.listDisputes(projectId), [projectId], { silent: true });
  const [error, setError] = useState("");
  const [raising, setRaising] = useState(false);
  const disputes = data || [];
  return (
    <View style={{ gap: 16 }}>
      <PanelHead
        title="Disputes"
        detail="If the two sides disagree, our team decides."
        action={<SmallButton title="Raise" icon={ShieldAlert} color="#fff1f2" fg="#c70036" line="#ffccd3" radius={14} onPress={() => setRaising(true)} style={{ paddingHorizontal: 12 }} />}
      />
      <ErrorNote>{error || (loadError ? errorMessage(loadError, "Could not load disputes") : "")}</ErrorNote>
      {loading ? (
        <Skeleton style={{ height: 80, borderRadius: 14, backgroundColor: S[200] }} />
      ) : disputes.length ? (
        <View style={{ gap: 10 }}>
          {disputes.map((d) => <DisputeCard key={d._id} dispute={d} onChanged={reload} onError={setError} />)}
        </View>
      ) : (
        <PanelEmpty icon={Scale} title="No disputes" detail="Try talking it through in the project messages first — most disagreements settle there." />
      )}
      {raising ? (
        <RaiseDispute
          // A stage that is already settled or already disputed cannot be disputed again.
          stages={stages.filter((s) => !["payment_released", "disputed"].includes(s.status))}
          onClose={() => setRaising(false)}
          onSubmit={async (body) => {
            await constructionApi.raiseDispute(projectId, body);
            setRaising(false);
            await reload();
            onChanged?.();
          }}
        />
      ) : null}
    </View>
  );
}

function DisputeCard({ dispute: d, onChanged, onError }) {
  const [expanded, setExpanded] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const live = ["open", "under_review"].includes(d.status);
  const [label, tone] = STATUS[d.status] || STATUS.open;
  const run = async (name, fn, fallback) => {
    setBusy(name);
    try {
      await fn();
      onError("");
      setNote("");
      await onChanged();
    } catch (err) {
      onError(errorMessage(err, fallback));
    } finally {
      setBusy("");
    }
  };
  return (
    <View style={styles.card}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flexShrink: 1 }}>
          <Text heading={false} style={{ fontSize: 12, lineHeight: 16, fontWeight: "900", color: S[900] }}>{d.disputeNumber}</Text>
          <Text style={{ marginTop: 2, fontSize: 10.5, lineHeight: 15.75, color: S[500] }}>Raised by {String(d.raisedByType || "").toLowerCase()} · {dateTime(d.createdAt)}</Text>
        </View>
        <Badge tone={tone} ring style={{ paddingVertical: 4 }} textStyle={{ fontSize: 10, lineHeight: 15, fontWeight: "700" }}>{label}</Badge>
      </View>
      <Text numberOfLines={3} style={{ marginTop: 8, fontSize: 11.5, lineHeight: 18.7, color: S[700] }}>{d.description}</Text>
      {Number(d.frozenAmount) > 0 && live ? (
        <View style={[styles.box, { backgroundColor: "#fffbeb" }]}>
          <Text style={[tiny, { lineHeight: 15.75, fontWeight: "600", color: "#973c00" }]}>{fullMoney(d.frozenAmount)} is held while this is reviewed. Nobody can release it until our team decides.</Text>
        </View>
      ) : null}
      {d.status === "resolved" ? (
        <View style={[styles.box, { backgroundColor: "#ecfdf5" }]}>
          <Text style={[tiny, { lineHeight: 15.75, fontWeight: "700", color: "#004f3b" }]}>{OUTCOME[d.outcome] || d.outcome}</Text>
          {d.outcome !== "dismissed" ? (
            <Text style={[tiny, { marginTop: 2, color: "#006045" }]}>{fullMoney(d.amountToContractor)} to the contractor · {fullMoney(d.amountToCustomer)} returned</Text>
          ) : null}
          {d.resolutionNote ? <Text style={[tiny, { marginTop: 4, color: "#006045" }]}>{d.resolutionNote}</Text> : null}
        </View>
      ) : null}
      <Text accessibilityRole="button" onPress={() => setExpanded((v) => !v)} style={{ marginTop: 4, paddingVertical: 4, alignSelf: "flex-start", fontSize: 10.5, lineHeight: 15.75, fontWeight: "700", color: S[500] }}>
        {expanded ? "Hide history" : `History (${d.timeline?.length || 0})`}
      </Text>
      {expanded ? (
        <>
          <View style={{ marginTop: 4, gap: 6, borderLeftWidth: 2, borderLeftColor: S[100], paddingLeft: 12 }}>
            {(d.timeline || []).map((t, i) => (
              <View key={`${t.at}-${i}`}>
                <Text style={[tiny, { lineHeight: 15.75, fontWeight: "700", color: S[700] }]}>
                  {String(t.action || "").replace(/_/g, " ")}
                  <Text style={{ fontSize: 10.5, color: S[400] }}>  {String(t.byType || "").toLowerCase()} · {dateTime(t.at)}</Text>
                </Text>
                {t.note ? <Text style={[tiny, { marginTop: 2 }]}>{t.note}</Text> : null}
              </View>
            ))}
          </View>
          {live ? (
            <View style={{ marginTop: 12, gap: 8, borderTopWidth: 1, borderTopColor: S[100], paddingTop: 12 }}>
              <SmallInput multiline size={11} value={note} onChangeText={setNote} placeholder="Add anything our team should know…" accessibilityLabel="Add anything our team should know" style={{ height: 52, paddingHorizontal: 10 }} />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                <SmallButton size={10.5} title="Add note" color={S[900]} busy={busy === "note"} disabled={note.trim().length < 3 || Boolean(busy)} onPress={() => run("note", () => constructionApi.commentOnDispute(d._id, note.trim()), "Could not add that")} />
                {d.raisedByType === "CUSTOMER" ? (
                  <SmallButton size={10.5} title="Withdraw dispute" fg={S[700]} line={S[300]} busy={busy === "withdraw"} disabled={Boolean(busy)} onPress={() => run("withdraw", () => constructionApi.withdrawDispute(d._id, note.trim() || "Withdrawn"), "Could not withdraw it")} />
                ) : null}
              </View>
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

function RaiseDispute({ stages, onClose, onSubmit }) {
  const [stageId, setStageId] = useState("");
  const [reason, setReason] = useState("work_quality");
  const [description, setDescription] = useState("");
  const [evidence, setEvidence] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const chosen = stages.find((s) => String(s._id) === stageId);
  const length = description.trim().length;
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await onSubmit({ stageId: stageId || undefined, reason, description: description.trim(), evidence });
    } catch (err) {
      setError(errorMessage(err, "Could not raise it"));
      setBusy(false);
    }
  };
  return (
    <PanelSheet title="Raise a dispute" onClose={onClose}>
      <View style={{ marginBottom: 12, borderRadius: 10, backgroundColor: S[50], paddingHorizontal: 12, paddingVertical: 10 }}>
        <Text style={{ fontSize: 11, lineHeight: 17.9, color: S[600] }}>
          Our team reads what you write here and decides from it, along with the photographs, messages and documents already on the project. Most disagreements are quicker to settle in the project messages first.
        </Text>
      </View>
      <FieldLabel>Which stage is this about?</FieldLabel>
      <Select
        value={stageId}
        onChange={setStageId}
        options={[{ value: "", label: "The project as a whole" }, ...stages.map((s) => ({ value: String(s._id), label: `${s.sequence}. ${s.name} — ${fullMoney(s.amount)}` }))]}
      />
      {chosen ? (
        <View style={[styles.box, { flexDirection: "row", gap: 6, backgroundColor: "#fffbeb" }]}>
          <AlertTriangle size={14} color="#7b3306" style={{ marginTop: 2 }} />
          <Text style={[tiny, { flex: 1, color: "#7b3306" }]}>
            <Text style={{ fontSize: 10.5, fontWeight: "700", color: "#7b3306" }}>{fullMoney(chosen.amount)} will be frozen.</Text> This stage cannot be approved or paid until our team decides.
          </Text>
        </View>
      ) : (
        <View style={[styles.box, { backgroundColor: S[50] }]}>
          <Text style={tiny}>A project-level dispute does not freeze any payment on its own. Pick a stage if a specific payment is in question.</Text>
        </View>
      )}
      <FieldLabel style={{ marginTop: 12 }}>What is the disagreement about?</FieldLabel>
      <Select value={reason} onChange={setReason} options={DISPUTE_REASONS.map(([value, label]) => ({ value, label }))} />
      <FieldLabel style={{ marginTop: 12 }}>What happened?</FieldLabel>
      <SmallInput multiline value={description} onChangeText={setDescription} placeholder="Be specific — dates, what was expected, what was found." accessibilityLabel="What happened?" style={{ height: 82 }} />
      <Text style={{ marginTop: 4, fontSize: 10, lineHeight: 15, color: length >= 20 ? S[400] : "#bb4d00" }}>{length}/20 characters minimum</Text>
      <FieldLabel style={{ marginTop: 12 }}>
        Photographs <Text style={{ fontSize: 11, color: S[500] }}>— optional but persuasive</Text>
      </FieldLabel>
      <PhotoPicker values={evidence} onChange={setEvidence} max={12} folder="construction/disputes" label="Add evidence" />
      <ErrorNote style={{ marginTop: 8 }}>{error}</ErrorNote>
      <SheetActions onClose={onClose} title="Raise dispute" color="#ec003f" busy={busy} disabled={length < 20} onPress={save} />
    </PanelSheet>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", padding: 14 },
  box: { marginTop: 8, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
});
