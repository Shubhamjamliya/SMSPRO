// Web contractor Projects + ProjectWorkspace (/contractor/projects[/:id]): the project's money
// summary, its stages (only the first open one is workable — save progress, or submit with
// photographs for the customer's approval) and the message thread with the customer.
// Not ported: project documents vault and disputes (web sub-sections).
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { ImagePlus, Send, X } from "lucide-react-native";
import {
  Card, Chips, Divider, EmptyState, Field, Img, KeyValue, ListRow, Loader, Page, PrimaryButton, Section, SLATE, StatusPill, Text, formatDate, rupees, useAction, useLoad,
} from "../../components/kit";
import { pickAndUpload } from "../../lib/upload";
import c from "../../api/contractor";

const DONE = ["approved", "payment_released", "skipped"];

export function ContractorProjectsScreen() {
  const { data, loading, refreshing, refresh } = useLoad(() => c.listProjects({ page: 1, limit: 50 }));
  return (
    <Page title="Projects" refreshing={refreshing} onRefresh={refresh}>
      <View style={{ gap: 10 }}>
        {loading && !data ? (
          <Loader />
        ) : (data || []).length === 0 ? (
          <EmptyState title="No projects yet" detail="Projects appear here once a customer's contract is confirmed." />
        ) : (
          data.map((p) => (
            <ListRow
              key={p._id || p.id}
              title={p.title || p.projectNumber}
              subtitle={`${p.projectNumber || ""} · ${rupees(p.agreedValue)}${p.targetCompletionDate ? ` · due ${formatDate(p.targetCompletionDate)}` : ""}`}
              badges={<StatusPill status={p.status} />}
              onPress={() => router.push(`/contractor/projects/${p._id || p.id}`)}
            />
          ))
        )}
      </View>
    </Page>
  );
}

function StagePanel({ stage, project, workable, onDone }) {
  const [progress, setProgress] = useState(String(Number(stage.progressPercent) || 0));
  const [notes, setNotes] = useState(stage.notes || "");
  const [photos, setPhotos] = useState([]);
  const [busy, run] = useAction();
  const [uploading, runUpload] = useAction();
  const canSubmit = workable && ["pending", "in_progress", "rejected"].includes(stage.status);
  const retention = stage.isRetention ? 0 : Math.round(((Number(stage.amount) || 0) * (Number(project.retentionPercent) || 0)) / 100 * 100) / 100;

  const save = () =>
    run(async () => {
      const n = Math.max(0, Math.min(99, Number(progress) || 0));
      await c.updateStageProgress(stage._id, { progressPercent: n, notes });
      await onDone();
    }, { success: "Progress saved. The customer can see it." });
  const submit = () =>
    run(async () => {
      if (!photos.length) throw new Error("Add at least one photograph to submit this stage.");
      await c.submitStage(stage._id, { progressPercent: 100, notes: notes.trim(), photos });
      setPhotos([]);
      await onDone();
    }, { success: "Sent to the customer for approval." });

  return (
    <Card>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
        <Text style={{ fontWeight: "800", flex: 1 }}>{stage.name}</Text>
        <StatusPill status={stage.status} />
      </View>
      {stage.description ? <Text style={{ color: SLATE[600], marginTop: 4 }}>{stage.description}</Text> : null}
      <KeyValue label="Stage value" value={rupees(stage.amount)} />
      {retention ? <KeyValue label="Held as retention" value={rupees(retention)} /> : null}
      {stage.targetDate ? <KeyValue label="Target" value={formatDate(stage.targetDate)} /> : null}
      {stage.status === "rejected" && stage.rejectionReason ? <Text style={{ color: "#B91C1C", marginTop: 6 }}>Customer: {stage.rejectionReason}</Text> : null}
      {stage.status === "submitted_for_approval" ? <Text style={{ color: "#B45309", marginTop: 6 }}>Waiting for the customer to approve.</Text> : null}
      {stage.status === "payment_released" ? <Text style={{ color: "#15803D", marginTop: 6 }}>Paid {rupees(stage.payoutAmount ?? stage.releasedAmount)}{stage.payoutReference ? ` · ref ${stage.payoutReference}` : ""}</Text> : null}

      {canSubmit ? (
        <View style={{ marginTop: 10 }}>
          <Divider />
          <Field label="Progress %" value={progress} onChangeText={(v) => setProgress(v.replace(/\D/g, "").slice(0, 2))} keyboardType="number-pad" />
          <Field label="Notes for the customer" value={notes} onChangeText={setNotes} multiline />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
            {photos.map((src, i) => (
              <View key={src}>
                <Img src={src} style={{ width: 72, height: 72, borderRadius: 10 }} />
                <X size={16} color="#fff" style={{ position: "absolute", top: 4, right: 4, backgroundColor: "rgba(0,0,0,0.6)", borderRadius: 8 }} onPress={() => setPhotos((p) => p.filter((_, j) => j !== i))} />
              </View>
            ))}
            <Pressable
              disabled={uploading}
              onPress={() => runUpload(async () => setPhotos([...photos, ...(await pickAndUpload("construction/stages", { multiple: true, limit: 8 }))]))}
              style={{ width: 72, height: 72, borderRadius: 10, borderWidth: 1.5, borderStyle: "dashed", borderColor: SLATE[300], alignItems: "center", justifyContent: "center" }}
            >
              <ImagePlus size={22} color={SLATE[500]} />
            </Pressable>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <PrimaryButton title="Save progress" variant="outline" style={{ flex: 1 }} disabled={busy} onPress={save} />
            <PrimaryButton title="Submit stage" style={{ flex: 1 }} loading={busy} onPress={submit} />
          </View>
        </View>
      ) : null}
    </Card>
  );
}

function Messages({ projectId }) {
  const [text, setText] = useState("");
  const [busy, run] = useAction();
  const { data, loading, reload } = useLoad(async () => {
    const r = await c.listMessages(projectId, { limit: 100 });
    c.markMessagesRead(projectId).catch(() => {});
    return r?.messages || [];
  }, [projectId]);
  const send = () =>
    run(async () => {
      if (!text.trim()) return;
      await c.sendMessage(projectId, { body: text.trim(), attachments: [] });
      setText("");
      await reload();
    });
  return (
    <>
      <View style={{ gap: 8 }}>
        {loading && !data ? <Loader /> : (data || []).length === 0 ? <EmptyState title="No messages yet" /> : data.map((m) => {
          const mine = m.senderType === "contractor";
          return (
            <View key={m._id} style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "85%", backgroundColor: mine ? "#FEF3C7" : "#fff", borderRadius: 12, borderWidth: 1, borderColor: SLATE[200], padding: 10 }}>
              {!mine ? <Text style={{ fontSize: 11, color: SLATE[500], fontWeight: "700" }}>{m.senderName}</Text> : null}
              <Text style={{ color: m.isRetracted ? SLATE[400] : SLATE[900] }}>{m.isRetracted ? "Message removed" : m.body}</Text>
              {(m.attachments || []).map((a) => <Img key={a.url} src={a.url} style={{ width: 160, height: 120, borderRadius: 8, marginTop: 6 }} />)}
              <Text style={{ fontSize: 10, color: SLATE[400], marginTop: 4 }}>{formatDate(m.createdAt, true)}</Text>
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end", marginTop: 12 }}>
        <Field placeholder="Message the customer" value={text} onChangeText={setText} multiline style={{ flex: 1, marginBottom: 0 }} />
        <PrimaryButton title="" left={<Send size={18} color="#fff" />} loading={busy} onPress={send} />
      </View>
    </>
  );
}

export function ContractorProjectScreen() {
  const { id } = useLocalSearchParams();
  const [tab, setTab] = useState("stages");
  const { data, loading, refreshing, refresh, reload } = useLoad(() => c.getProject(id), [id]);
  const project = data?.project;
  const stages = useMemo(() => [...(data?.stages || [])].sort((a, b) => (a.sequence || 0) - (b.sequence || 0)), [data?.stages]);
  const current = stages.find((s) => !DONE.includes(s.status))?.sequence ?? null;

  if (loading && !data) return <Page title="Project" backTo="/contractor/projects"><Loader /></Page>;
  if (!project) return <Page title="Project" backTo="/contractor/projects"><EmptyState title="Project not found" /></Page>;

  return (
    <Page title={project.title || "Project"} subtitle={project.projectNumber} backTo="/contractor/projects" refreshing={refreshing} onRefresh={refresh}>
      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <StatusPill status={project.status} />
        </View>
        <KeyValue label="Agreed value" value={rupees(project.agreedValue)} strong />
        <KeyValue label="Funded by customer" value={rupees(project.fundedAmount)} />
        <KeyValue label="Paid to you" value={rupees(project.contractorPaidAmount ?? project.releasedAmount)} />
        {project.retentionHeld ? <KeyValue label="Retention held" value={`${rupees(project.retentionHeld)}${project.retentionDueAt ? ` (due ${formatDate(project.retentionDueAt)})` : ""}`} /> : null}
        {project.holdReason ? <Text style={{ color: "#B91C1C", marginTop: 6 }}>On hold: {project.holdReason}</Text> : null}
      </Card>
      <Chips style={{ marginTop: 14 }} value={tab} onChange={setTab} options={[{ value: "stages", label: "Stages" }, { value: "messages", label: "Messages" }]} />
      {tab === "stages" ? (
        <Section style={{ marginTop: 12 }}>
          <View style={{ gap: 10 }}>
            {stages.map((s) => (
              <StagePanel key={s._id} stage={s} project={project} workable={project.status === "active" && s.sequence === current} onDone={reload} />
            ))}
          </View>
        </Section>
      ) : (
        <Section style={{ marginTop: 12 }}>
          <Messages projectId={id} />
        </Section>
      )}
    </Page>
  );
}

