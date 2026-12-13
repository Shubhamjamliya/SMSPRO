// Web MyProjects.jsx (/construction/projects, /amc/projects) and ProjectDetail.jsx with its tabs:
// payments (summary, pay now online/cash, cash requests + OTP, plan, stages approve/reject, AMC visits),
// documents, messages, disputes, overview (handover + rating, gallery).
import { useEffect, useMemo, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  FileText,
  FolderKanban,
  KeyRound,
  MessageSquare,
  Send,
  ShieldCheck,
  Star,
  Wallet,
} from "lucide-react-native";
import { Text, toast } from "../../components/ui";
import AppImage from "../../components/ui/AppImage";
import {
  Card,
  Chips,
  EmptyState,
  Field,
  KeyValue,
  Loader,
  Page,
  Pill,
  PrimaryButton,
  Section,
  SLATE,
  StatusPill,
  formatDate,
  titleCase,
  useLoad,
  useModuleTheme,
} from "../../components/kit";
import { payAndVerify } from "../../lib/razorpay";
import constructionApi, { DISPUTE_REASONS, PENDING_CASH, PROJECT_STATUS_LABEL, flavorByKey, fullMoney } from "../../api/construction";
import { useAuth } from "../../context/AuthContext";

function ProgressBar({ percent, color = "#10B981" }) {
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${Math.max(0, Math.min(100, percent))}%`, backgroundColor: color }]} />
    </View>
  );
}

export function MyProjectsScreen({ flavorKey = "construction" }) {
  const flavor = flavorByKey(flavorKey);
  const isAmc = flavorKey === "amc";
  const { data, loading, refreshing, refresh } = useLoad(async () => {
    const [list, approvals, visits] = await Promise.all([
      constructionApi.listProjects({ limit: 50, ...flavor.projectsQuery }),
      constructionApi.listPendingApprovals().catch(() => []),
      flavor.api.listMySiteVisits().catch(() => []),
    ]);
    return {
      rows: list.rows || [],
      approvals: approvals || [],
      waiting: (visits || []).filter(
        (v) => v.contract?.status === "accepted" && (!v.contract.contractorConfirmation || v.contract.contractorConfirmation.status === "pending"),
      ),
    };
  }, [flavorKey]);
  const rows = data?.rows || [];

  return (
    <Page title={isAmc ? "My AMC contracts" : "My projects"} backTo={flavor.home} refreshing={refreshing} onRefresh={refresh}>
      {loading ? (
        <Loader />
      ) : (
        <>
          {data?.approvals?.length ? (
            <Section title="Waiting for your approval" style={{ marginTop: 0 }}>
              {data.approvals.map((stage) => (
                <Card
                  key={stage._id}
                  onPress={() =>
                    router.push({ pathname: flavor.projectPath(stage.projectId?._id || stage.projectId), params: { tab: "payments", stage: stage._id } })
                  }
                  style={{ marginBottom: 8, borderColor: "#FCD34D" }}
                >
                  <Text style={styles.title}>{stage.name}</Text>
                  <Text style={styles.small}>{stage.projectId?.title || stage.projectId?.projectNumber || "Project"} · {fullMoney(stage.amount)}</Text>
                </Card>
              ))}
            </Section>
          ) : null}
          {data?.waiting?.length ? (
            <Section title="Waiting for the contractor to confirm" style={{ marginTop: data?.approvals?.length ? 18 : 0 }}>
              {data.waiting.map((v) => (
                <Card key={v.id} onPress={() => router.push(flavor.visitPath(v.id))} style={{ marginBottom: 8 }}>
                  <Text style={styles.title}>{v.package?.name}</Text>
                  <Text style={styles.small}>{v.contract?.number} · {fullMoney(v.contract?.price)}</Text>
                </Card>
              ))}
            </Section>
          ) : null}
          <Section title={isAmc ? "Contracts" : "Projects"} style={{ marginTop: data?.approvals?.length || data?.waiting?.length ? 18 : 0 }}>
            {rows.length ? (
              rows.map((p) => {
                const pct = Math.round(Number(p.progressPercentage ?? p.progressPercent) || 0);
                const pendingStage = (p.stages || []).find((s) => s.status === "submitted_for_approval");
                return (
                  <Card key={p._id} onPress={() => router.push(flavor.projectPath(p._id))} style={{ marginBottom: 10 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.title} numberOfLines={1}>{p.title || p.serviceId?.name || "Construction Work"}</Text>
                        <Text style={styles.small} numberOfLines={1}>
                          {p.projectNumber} · {p.contractorId?.businessName || ""}
                        </Text>
                      </View>
                      <StatusPill status={p.status} label={PROJECT_STATUS_LABEL[p.status]} />
                    </View>
                    {isAmc && p.amcVisits ? (
                      <Text style={[styles.small, { marginTop: 8 }]}>
                        {p.amcVisits.done || 0} of {p.amcVisits.total || 0} visits done
                        {p.amcVisits.nextDue ? ` · next ${formatDate(p.amcVisits.nextDue)}` : ""}
                      </Text>
                    ) : (
                      <>
                        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 10 }}>
                          <Text style={styles.small}>Progress</Text>
                          <Text style={{ fontSize: 12, fontWeight: "800", color: SLATE[800] }}>{pct}%</Text>
                        </View>
                        <ProgressBar percent={pct} />
                      </>
                    )}
                    <View style={{ flexDirection: "row", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
                      <Pill>{`Agreed ${fullMoney(p.agreedValue)}`}</Pill>
                      <Pill tone="green">{`Released ${fullMoney(p.releasedAmount)}`}</Pill>
                      {pendingStage ? <Pill tone="amber">Approval needed</Pill> : null}
                    </View>
                  </Card>
                );
              })
            ) : (
              <EmptyState
                icon={FolderKanban}
                title={isAmc ? "No AMC contracts yet" : "No projects yet"}
                detail="A project starts once you accept a quotation and the contractor confirms."
              />
            )}
          </Section>
        </>
      )}
    </Page>
  );
}

// ---------- Project detail ----------

const INSTALLMENT_LABEL = { paid: ["Paid", "green"], confirming: ["Cash awaiting confirmation", "amber"], due: ["Pay now", "blue"], upcoming: ["Upcoming", "slate"] };

function PayNowCard({ project, schedule, busy, onPay }) {
  const current = schedule?.current || null;
  const [mode, setMode] = useState("online");
  const [amount, setAmount] = useState(current ? String(current.remaining) : "");
  const otpMode = project?.cashMode === "contractor_otp";
  const cashAllowed = project?.cashAllowed ?? (Number(project?.agreedValue) || 0) >= 100000;

  if (!current) {
    const confirming = (schedule?.installments || []).some((i) => i.status === "confirming");
    return (
      <View style={[styles.notice, { backgroundColor: "#ECFDF5", borderColor: "#A7F3D0" }]}>
        <Text style={{ fontSize: 13.5, fontWeight: "600", color: "#064E3B" }}>
          {confirming ? "Your cash payment is waiting for the office to confirm. Nothing else is due right now." : "All payments are complete. Thank you!"}
        </Text>
      </View>
    );
  }
  if (schedule?.lockedReason) {
    return (
      <View style={[styles.notice, { backgroundColor: "#FFFBEB", borderColor: "#FDE68A" }]}>
        <Text style={styles.eyebrow}>NEXT PAYMENT · {fullMoney(current.remaining)}</Text>
        <Text style={{ fontSize: 13.5, fontWeight: "600", color: "#78350F", marginTop: 4 }}>{schedule.lockedReason}</Text>
        <Text style={{ fontSize: 11.5, color: "#92400E", marginTop: 4 }}>
          You will be notified as soon as the last visit is completed, and the payment opens here.
        </Text>
      </View>
    );
  }
  const value = Number(amount) || 0;
  const valid = value > 0 && value <= current.remaining + 0.005;
  return (
    <Card style={{ marginTop: 14, borderWidth: 2, borderColor: "#93C5FD" }}>
      <View style={[styles.inline, { justifyContent: "space-between" }]}>
        <View style={styles.inline}>
          <ShieldCheck size={17} color="#2563EB" />
          <Text style={{ fontSize: 12, fontWeight: "800", color: SLATE[900] }}>
            {current.isAdvance ? "STEP 1 · PAY YOUR ADVANCE" : `NEXT PAYMENT · ${String(current.label || "").toUpperCase()}`}
          </Text>
        </View>
        {!cashAllowed ? <Pill>{otpMode ? "Online only" : "Online only (under ₹1,00,000)"}</Pill> : null}
      </View>
      <Text style={{ fontSize: 24, fontWeight: "800", color: SLATE[900], marginTop: 10 }}>{fullMoney(current.remaining)}</Text>
      {current.paidAmount > 0.005 ? (
        <Text style={styles.small}>
          {fullMoney(current.paidAmount)} of {fullMoney(current.amount)} already paid
        </Text>
      ) : null}
      <Text style={styles.small}>
        {current.isAdvance ? "Work on your project starts once the advance is paid." : "The remaining installments open after this one."}
      </Text>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
        <PrimaryButton variant={mode === "online" ? "dark" : "outline"} style={{ flex: 1, height: 42 }} title="Pay Online" onPress={() => setMode("online")} />
        <PrimaryButton
          variant={mode === "cash" ? "solid" : "outline"}
          tone="#F59E0B"
          style={{ flex: 1, height: 42 }}
          disabled={!cashAllowed}
          title="Pay Cash"
          onPress={() => setMode("cash")}
        />
      </View>
      <Text style={[styles.small, { marginTop: 10 }]}>
        {mode === "cash"
          ? otpMode
            ? "Raise the request and you get a 6-digit OTP. Hand the cash to your contractor and tell them the OTP — they enter it in their app, and the payment is confirmed on the spot."
            : "Hand the cash to our office team (never to the contractor), then raise the request. An admin confirms once it is received, and only then does it count."
          : "Pay by UPI, card or netbanking. The amount is held by the platform for this project and released to the contractor only as work is approved."}
      </Text>
      <Field label="Amount to pay (₹)" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} error={!valid && amount !== "" ? `Enter an amount between ₹1 and ${fullMoney(current.remaining)}.` : ""} />
      <PrimaryButton
        style={{ marginTop: 12 }}
        variant={mode === "cash" ? "solid" : "dark"}
        tone="#F59E0B"
        loading={busy}
        disabled={!valid}
        title={mode === "cash" ? "Raise Cash Request" : `Pay ${fullMoney(value)} Online`}
        onPress={() => onPay(value, mode)}
      />
    </Card>
  );
}

function CashRequests({ requests, busy, onCancel, onRegenerate }) {
  if (!requests?.length) return null;
  return (
    <Section title="Cash payment requests">
      {requests.map((req) => {
        const pending = PENDING_CASH.includes(req.status);
        const awaitingOtp = req.status === "pending_otp";
        const approved = req.status === "approved";
        return (
          <Card key={req._id} style={{ marginBottom: 10, borderColor: pending ? "#FCD34D" : approved ? "#A7F3D0" : "#FECDD3" }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <Text style={[styles.title, { flex: 1 }]}>
                {awaitingOtp
                  ? "Give the OTP to your contractor"
                  : pending
                    ? "Awaiting office confirmation"
                    : approved
                      ? req.collectedBy === "contractor"
                        ? "Cash paid to your contractor"
                        : "Cash received & added to your project"
                      : "Cash payment request declined"}
              </Text>
              <StatusPill status={req.status} label={awaitingOtp ? "Waiting for contractor" : pending ? "Waiting" : approved ? "Received" : titleCase(req.status)} />
            </View>
            <KeyValue label="Amount" value={fullMoney(req.amount)} />
            <Text style={styles.small}>Raised {formatDate(req.createdAt, true)}</Text>
            {awaitingOtp && req.otp?.code ? (
              <View style={styles.otpBox}>
                <Text style={styles.eyebrow}>YOUR CASH OTP</Text>
                <Text style={styles.otp}>{req.otp.code}</Text>
                <Text style={[styles.small, { textAlign: "center" }]}>
                  Give this OTP to your contractor only when you hand over the {fullMoney(req.amount)} cash.
                  {req.otp.expiresAt ? ` Valid until ${formatDate(req.otp.expiresAt, true)}.` : ""}
                </Text>
                <Pressable disabled={busy} onPress={() => onRegenerate(req._id)}>
                  <Text style={{ marginTop: 6, fontSize: 12, fontWeight: "700", color: "#B45309", textDecorationLine: "underline" }}>Generate a new OTP</Text>
                </Pressable>
              </View>
            ) : null}
            {req.rejectionReason ? <Text style={styles.small}>Reason: {req.rejectionReason}</Text> : null}
            {pending ? (
              <Pressable disabled={busy} onPress={() => onCancel(req._id)}>
                <Text style={{ marginTop: 8, fontSize: 12, fontWeight: "700", color: "#BE123C", textDecorationLine: "underline" }}>Cancel request</Text>
              </Pressable>
            ) : null}
          </Card>
        );
      })}
    </Section>
  );
}

function AmcVisitSchedule({ visits }) {
  if (!visits?.length) return null;
  return (
    <Section title="Maintenance visits">
      {visits.map((v, i) => (
        <Card key={v._id || v.id || i} style={{ marginBottom: 8 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            <Text style={styles.title}>{v.serviceName || `Visit ${v.sequence || i + 1}`}</Text>
            <StatusPill status={v.status} />
          </View>
          {v.date || v.scheduledFor ? <Text style={styles.small}>{formatDate(v.date || v.scheduledFor)}</Text> : null}
          {v.otp ? (
            <View style={[styles.inline, { marginTop: 8 }]}>
              <KeyRound size={14} color="#B45309" />
              <Text style={{ fontSize: 13, fontWeight: "700", color: SLATE[700] }}>Visit OTP</Text>
              <Text style={{ fontSize: 18, fontWeight: "800", letterSpacing: 5, color: SLATE[900] }}>{v.otp}</Text>
            </View>
          ) : null}
        </Card>
      ))}
    </Section>
  );
}

function StagePanel({ stage, project, busy, onApprove, onReject }) {
  const [reason, setReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const submission = stage.submissions?.[0];
  const awaiting = stage.status === "submitted_for_approval";
  return (
    <Card style={{ marginTop: 8, marginBottom: 6, backgroundColor: SLATE[50] }}>
      {stage.description ? <Text style={styles.body}>{stage.description}</Text> : null}
      {submission ? (
        <View style={{ marginTop: 8 }}>
          <Text style={styles.small}>
            Submitted {formatDate(submission.createdAt, true)}
            {submission.attempt > 1 ? ` · Attempt ${submission.attempt}` : ""}
          </Text>
          {submission.notes ? <Text style={[styles.body, { marginTop: 4 }]}>“{submission.notes}”</Text> : null}
          {submission.photos?.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
              {submission.photos.map((p, i) => (
                <AppImage key={`${p.url}-${i}`} src={p.url} style={{ width: 84, height: 84, borderRadius: 10 }} placeholderType="none" />
              ))}
            </View>
          ) : null}
        </View>
      ) : (
        <Text style={[styles.small, { fontStyle: "italic" }]}>No work evidence submitted for this stage yet.</Text>
      )}
      {awaiting ? (
        project.status === "on_hold" ? (
          <Text style={[styles.small, { color: "#92400E", marginTop: 8 }]}>Project is on hold — approvals are temporarily paused.</Text>
        ) : rejecting ? (
          <>
            <Field label="What needs fixing? (at least 5 characters)" value={reason} onChangeText={setReason} multiline />
            <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
              <PrimaryButton variant="outline" style={{ flex: 1 }} title="Back" onPress={() => setRejecting(false)} />
              <PrimaryButton
                variant="dark"
                style={{ flex: 1.4 }}
                disabled={reason.trim().length < 5}
                loading={busy}
                title="Send back to contractor"
                onPress={() => onReject(reason.trim())}
              />
            </View>
          </>
        ) : (
          <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
            <PrimaryButton tone="#10B981" style={{ flex: 1 }} loading={busy} title="Approve stage" onPress={onApprove} />
            <PrimaryButton variant="outline" style={{ flex: 1 }} disabled={busy} title="Request correction" onPress={() => setRejecting(true)} />
          </View>
        )
      ) : null}
    </Card>
  );
}

function Messages({ projectId, peerName }) {
  const theme = useModuleTheme();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const scroller = useRef(null);
  const { data, reload, loading } = useLoad(async () => {
    const r = await constructionApi.listMessages(projectId, { limit: 100 });
    constructionApi.markMessagesRead(projectId).catch(() => {});
    return r?.messages || [];
  }, [projectId]);
  useEffect(() => {
    const t = setInterval(reload, 15000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);
  const send = async () => {
    const body = draft.trim();
    if (!body) return;
    setSending(true);
    try {
      await constructionApi.sendMessage(projectId, { body, attachments: [] });
      setDraft("");
      reload();
    } catch (e) {
      toast.error(e?.message || "Could not send the message");
    } finally {
      setSending(false);
    }
  };
  const messages = data || [];
  return (
    <View>
      <Text style={styles.small}>Messages with {peerName}. Our support team can see this conversation.</Text>
      <ScrollView
        ref={scroller}
        style={styles.thread}
        contentContainerStyle={{ padding: 10, gap: 8 }}
        onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}
      >
        {loading ? (
          <Loader />
        ) : messages.length ? (
          messages.map((m) => {
            if (m.senderType === "SYSTEM") {
              return (
                <Text key={m._id} style={[styles.small, { textAlign: "center" }]}>
                  {m.body}
                </Text>
              );
            }
            const mine = m.senderType === "CUSTOMER";
            return (
              <View key={m._id} style={[styles.bubble, mine ? { alignSelf: "flex-end", backgroundColor: theme.primary } : { alignSelf: "flex-start", backgroundColor: "#fff" }]}>
                {!mine ? (
                  <Text style={{ fontSize: 10.5, fontWeight: "700", color: SLATE[500] }}>{m.senderType === "ADMIN" ? "SMS Pro Support" : m.senderName}</Text>
                ) : null}
                {m.isRetracted ? (
                  <Text style={{ fontStyle: "italic", color: mine ? "#fff" : SLATE[500] }}>Message withdrawn</Text>
                ) : m.body ? (
                  <Text style={{ fontSize: 13.5, color: mine ? "#fff" : SLATE[900] }}>{m.body}</Text>
                ) : null}
                {(m.attachments || []).map((a, i) => (
                  <AppImage key={i} src={a.url} style={{ width: 160, height: 120, borderRadius: 8, marginTop: 4 }} placeholderType="none" />
                ))}
                <Text style={{ fontSize: 10, color: mine ? "rgba(255,255,255,0.8)" : SLATE[400], marginTop: 2 }}>{formatDate(m.createdAt, true)}</Text>
              </View>
            );
          })
        ) : (
          <Text style={[styles.small, { textAlign: "center", marginTop: 20 }]}>No messages yet. Say hello!</Text>
        )}
      </ScrollView>
      <View style={styles.composer}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Write a message…"
          placeholderTextColor={SLATE[400]}
          multiline
          style={{ flex: 1, maxHeight: 100, fontSize: 14, color: SLATE[900], fontFamily: "Inter_400Regular" }}
        />
        <Pressable disabled={sending || !draft.trim()} onPress={send} style={[styles.sendBtn, { backgroundColor: theme.primary, opacity: sending || !draft.trim() ? 0.5 : 1 }]}>
          <Send size={16} color="#fff" />
        </Pressable>
      </View>
    </View>
  );
}

function Documents({ projectId }) {
  const { data, loading } = useLoad(() => constructionApi.listProjectDocuments(projectId), [projectId]);
  const groups = data?.groups || [];
  const missing = data?.missingTypes || [];
  if (loading) return <Loader />;
  return (
    <View>
      {missing.length ? (
        <View style={[styles.notice, { backgroundColor: "#FFFBEB", borderColor: "#FDE68A", marginTop: 0 }]}>
          <Text style={{ fontSize: 13, fontWeight: "700", color: "#78350F" }}>Still to come: {missing.map(titleCase).join(", ")}</Text>
        </View>
      ) : null}
      {groups.length ? (
        groups.map((g) => (
          <Section key={g.documentType} title={titleCase(g.documentType)}>
            {g.items.map((doc) => (
              <Card key={doc._id} onPress={doc.isRevoked ? undefined : () => Linking.openURL(doc.fileUrl)} style={{ marginBottom: 8, opacity: doc.isRevoked ? 0.6 : 1 }}>
                <View style={styles.inline}>
                  <FileText size={16} color={SLATE[500]} />
                  <Text style={[styles.title, { flex: 1 }, doc.isRevoked && { textDecorationLine: "line-through" }]}>{doc.title}</Text>
                </View>
                <Text style={styles.small}>
                  {formatDate(doc.createdAt)} · by {String(doc.uploadedByType || "").toLowerCase()}
                  {doc.version > 1 ? ` · version ${doc.version}` : ""}
                </Text>
                {doc.isRevoked ? <Text style={[styles.small, { color: "#BE123C" }]}>Withdrawn: {doc.revokedReason}</Text> : null}
              </Card>
            ))}
          </Section>
        ))
      ) : (
        <EmptyState icon={FileText} title="No documents yet" detail="Agreements, drawings and receipts appear here." />
      )}
    </View>
  );
}

function Disputes({ projectId, stages }) {
  const [raising, setRaising] = useState(false);
  const [stageId, setStageId] = useState("");
  const [reason, setReason] = useState("work_quality");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [comment, setComment] = useState({});
  const { data, loading, reload } = useLoad(() => constructionApi.listDisputes(projectId), [projectId]);
  const raise = async () => {
    if (description.trim().length < 10) {
      toast.error("Describe the problem in a few words (at least 10 characters).");
      return;
    }
    setBusy(true);
    try {
      await constructionApi.raiseDispute(projectId, { stageId: stageId || undefined, reason, description: description.trim(), evidence: [] });
      toast.success("Raised. Our team will review it.");
      setRaising(false);
      setDescription("");
      reload();
    } catch (e) {
      toast.error(e?.message || "Could not raise it");
    } finally {
      setBusy(false);
    }
  };
  const act = async (fn, msg) => {
    setBusy(true);
    try {
      await fn();
      toast.success(msg);
      reload();
    } catch (e) {
      toast.error(e?.message || "That did not work");
    } finally {
      setBusy(false);
    }
  };
  const rows = data || [];
  const chosen = stages.find((s) => String(s._id) === stageId);
  return (
    <View>
      {raising ? (
        <Card>
          <Text style={styles.title}>Raise a problem</Text>
          <Text style={styles.label}>Which stage? (optional)</Text>
          <Chips
            value={stageId}
            onChange={setStageId}
            options={[{ value: "", label: "Whole project" }, ...stages.map((s) => ({ value: String(s._id), label: `${s.sequence}. ${s.name}` }))]}
          />
          {chosen ? <Text style={styles.small}>{fullMoney(chosen.amount)} will be frozen while this is reviewed.</Text> : null}
          <Text style={styles.label}>What is it about?</Text>
          <Chips value={reason} onChange={setReason} options={DISPUTE_REASONS.map(([value, label]) => ({ value, label }))} />
          <Field label="Describe the problem" value={description} onChangeText={setDescription} multiline />
          <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
            <PrimaryButton variant="outline" style={{ flex: 1 }} title="Cancel" onPress={() => setRaising(false)} />
            <PrimaryButton variant="dark" style={{ flex: 1.4 }} loading={busy} title="Raise it" onPress={raise} />
          </View>
        </Card>
      ) : (
        <PrimaryButton variant="outline" left={<AlertTriangle size={15} color={SLATE[700]} />} title="Raise a problem" onPress={() => setRaising(true)} />
      )}
      {loading ? (
        <Loader />
      ) : rows.length ? (
        rows.map((d) => (
          <Card key={d._id} style={{ marginTop: 12 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <Text style={styles.title}>{d.disputeNumber}</Text>
              <StatusPill status={d.status === "open" ? "pending" : d.status} label={titleCase(d.status)} />
            </View>
            <Text style={[styles.body, { marginTop: 4 }]}>{d.description}</Text>
            <Text style={styles.small}>Raised {formatDate(d.createdAt, true)} by {String(d.raisedByType || "").toLowerCase()}</Text>
            {d.frozenAmount ? <Text style={styles.small}>{fullMoney(d.frozenAmount)} is held while this is reviewed.</Text> : null}
            {d.resolutionNote ? <Text style={[styles.body, { marginTop: 6 }]}>Outcome: {d.resolutionNote}</Text> : null}
            {(d.timeline || []).slice(-4).map((t, i) => (
              <Text key={i} style={styles.small}>
                • {t.note || titleCase(t.action || t.type)} — {formatDate(t.at || t.createdAt, true)}
              </Text>
            ))}
            {["open", "under_review"].includes(d.status) ? (
              <>
                <Field placeholder="Add a comment" value={comment[d._id] || ""} onChangeText={(v) => setComment((c) => ({ ...c, [d._id]: v }))} />
                <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
                  <PrimaryButton
                    variant="outline"
                    style={{ flex: 1, height: 40 }}
                    disabled={busy}
                    title="Withdraw"
                    onPress={() => act(() => constructionApi.withdrawDispute(d._id, comment[d._id]?.trim() || "Withdrawn"), "Withdrawn")}
                  />
                  <PrimaryButton
                    variant="dark"
                    style={{ flex: 1, height: 40 }}
                    disabled={busy || !comment[d._id]?.trim()}
                    title="Comment"
                    onPress={() =>
                      act(async () => {
                        await constructionApi.commentOnDispute(d._id, comment[d._id].trim());
                        setComment((c) => ({ ...c, [d._id]: "" }));
                      }, "Comment added")
                    }
                  />
                </View>
              </>
            ) : null}
          </Card>
        ))
      ) : (
        <Text style={[styles.small, { textAlign: "center", marginTop: 16 }]}>No problems raised on this project.</Text>
      )}
    </View>
  );
}

function HandoverCard({ project, busy, onConfirm }) {
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState("");
  return (
    <View style={[styles.notice, { backgroundColor: "#FFFBEB", borderColor: "#FCD34D" }]}>
      <Text style={{ fontSize: 14, fontWeight: "800", color: SLATE[900] }}>Confirm Work Handover & Rating</Text>
      <Text style={{ fontSize: 12.5, color: "#78350F", marginTop: 4 }}>
        All stages complete. Confirming handover marks the project finished.
        {Number(project.retentionHeld) > 0.005 ? ` ${fullMoney(project.retentionHeld)} retention stays held until the defect period ends.` : ""}
      </Text>
      <Text style={[styles.label, { marginTop: 12 }]}>Rate contractor performance</Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} onPress={() => setRating(n)} style={[styles.star, n <= rating && { backgroundColor: "#F59E0B", borderColor: "#F59E0B" }]}>
            <Star size={18} color={n <= rating ? "#fff" : SLATE[300]} fill={n <= rating ? "#fff" : "transparent"} />
          </Pressable>
        ))}
      </View>
      <Field placeholder="Share your experience working with this contractor..." value={review} onChangeText={setReview} multiline />
      <PrimaryButton
        style={{ marginTop: 12 }}
        tone="#F59E0B"
        loading={busy}
        disabled={rating === 0}
        title="Confirm Handover & Submit Rating"
        onPress={() => onConfirm({ rating, review: review.trim() })}
      />
    </View>
  );
}

const TABS = [
  { value: "overview", label: "Overview", Icon: FolderKanban },
  { value: "payments", label: "Payments", Icon: Wallet },
  { value: "documents", label: "Documents", Icon: FileText },
  { value: "messages", label: "Messages", Icon: MessageSquare },
  { value: "disputes", label: "Problems", Icon: AlertTriangle },
];

export function ProjectDetailScreen({ flavorKey = "construction" }) {
  const { id, tab: tabParam, stage: stageParam } = useLocalSearchParams();
  const flavor = flavorByKey(flavorKey);
  const theme = useModuleTheme();
  const { user } = useAuth();
  const [tab, setTab] = useState(tabParam || (stageParam ? "payments" : "overview"));
  const [activeStageId, setActiveStageId] = useState(stageParam || null);
  const [busy, setBusy] = useState("");
  const [amcVisits, setAmcVisits] = useState(null);

  const { data, loading, reload, refreshing, refresh } = useLoad(async () => {
    const [result, cash, unread] = await Promise.all([
      constructionApi.getProject(id),
      constructionApi.listCustomerCashRequests().catch(() => []),
      constructionApi.unreadMessages(id).catch(() => 0),
    ]);
    return { ...result, cash: (cash || []).filter((c) => String(c.projectId?._id || c.projectId) === String(id)), unread };
  }, [id]);
  const project = data?.project;
  const stages = useMemo(() => data?.stages || [], [data]);
  const cashRequests = data?.cash || [];

  useEffect(() => {
    const requestId = project?.packageRequestId;
    if (project?.segment !== "amc" || !requestId) return undefined;
    let alive = true;
    const pull = () => constructionApi.listAmcCustomerVisits(requestId).then((v) => alive && setAmcVisits(v)).catch(() => {});
    pull();
    const t = setInterval(pull, 20000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [project?.packageRequestId, project?.segment]);

  const waitingForOtp = cashRequests.some((c) => c.status === "pending_otp");
  useEffect(() => {
    if (!waitingForOtp) return undefined;
    const t = setInterval(reload, 8000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waitingForOtp]);

  const act = async (label, fn) => {
    setBusy(label);
    try {
      const message = await fn();
      toast.success(message || "Done");
      await reload();
    } catch (e) {
      toast.error(e?.message || "Action could not be completed");
    } finally {
      setBusy("");
    }
  };

  const payOnline = async (amount) => {
    setBusy("fund");
    try {
      const { razorpay } = await constructionApi.createProjectFundOrder(id, amount);
      const outcome = await payAndVerify({
        razorpay,
        prefill: { name: user?.name, phone: user?.phone, email: user?.email },
        verify: (p) => constructionApi.verifyProjectFundPayment(id, p),
      });
      if (outcome.status === "paid") {
        toast.success(
          outcome.result?.alreadyProcessed ? "Payment was already recorded." : `${fullMoney(amount)} paid. It is held safely by the platform for this project.`,
        );
        await reload();
      } else {
        toast(outcome.cancelled ? "Payment not completed. You can try again anytime." : outcome.message);
      }
    } catch (e) {
      toast.error(e?.message || "We could not confirm your payment yet. If money was deducted it will be confirmed shortly.");
    } finally {
      setBusy("");
    }
  };

  if (loading) return <Page title="Project" backTo={flavor.projects}><Loader /></Page>;
  if (!project) return <Page title="Project" backTo={flavor.projects}><EmptyState title="Project not found" /></Page>;

  const schedule = project.paymentSchedule || null;
  const pendingCash = cashRequests.filter((c) => PENDING_CASH.includes(c.status)).reduce((s, c) => s + (Number(c.amount) || 0), 0);
  const outstanding = Math.max(0, (Number(project.outstandingToFund) || 0) - pendingCash);
  const agreed = Number(project.agreedValue) || 0;
  const paid = Number(project.fundedAmount) || 0;
  const visits = amcVisits || project.amcVisits;

  return (
    <Page
      title={project.title || project.serviceId?.name || "Construction Project"}
      subtitle={`Ref: ${project.projectNumber || ""} · ${project.contractorId?.businessName || ""}`}
      backTo={flavor.projects}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {TABS.map(({ value, label, Icon }) => {
          const active = tab === value;
          const badge = value === "messages" ? data?.unread : 0;
          return (
            <Pressable key={value} onPress={() => setTab(value)} style={[styles.tabChip, active && { backgroundColor: SLATE[900], borderColor: SLATE[900] }]}>
              <Icon size={14} color={active ? "#fff" : SLATE[600]} />
              <Text style={{ fontSize: 12.5, fontWeight: "700", color: active ? "#fff" : SLATE[700] }}>{label}</Text>
              {badge ? <View style={styles.badge}><Text style={{ color: "#fff", fontSize: 10, fontWeight: "800" }}>{badge}</Text></View> : null}
            </Pressable>
          );
        })}
      </ScrollView>

      {tab === "overview" ? (
        <View style={{ marginTop: 14 }}>
          <View style={[styles.inline, { justifyContent: "space-between" }]}>
            <StatusPill status={project.status} label={PROJECT_STATUS_LABEL[project.status]} />
            {project.targetCompletionDate ? <Text style={styles.small}>Target: {formatDate(project.targetCompletionDate)}</Text> : null}
          </View>
          {project.status === "on_hold" ? (
            <View style={[styles.notice, { backgroundColor: "#FFFBEB", borderColor: "#FCD34D" }]}>
              <Text style={{ fontSize: 12.5, color: "#78350F" }}>
                <Text style={{ fontWeight: "800" }}>Project On Hold: </Text>
                {project.holdReason || "This project is currently paused. Milestone releases are on hold."}
              </Text>
            </View>
          ) : null}
          <Card onPress={() => setTab("payments")} style={{ marginTop: 14 }}>
            <View style={[styles.inline, { justifyContent: "space-between" }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.eyebrow}>PAYMENTS</Text>
                <Text style={[styles.title, { marginTop: 4 }]}>
                  {fullMoney(project.releasedAmount)} released of {fullMoney(project.agreedValue)}
                </Text>
                {outstanding > 0.005 ? <Text style={{ fontSize: 12, fontWeight: "700", color: "#B45309", marginTop: 2 }}>{fullMoney(outstanding)} still to pay</Text> : null}
              </View>
              <ChevronRight size={16} color={SLATE[400]} />
            </View>
          </Card>
          {project.segment !== "amc" ? (
            <Card style={{ marginTop: 10 }}>
              <View style={[styles.inline, { justifyContent: "space-between" }]}>
                <Text style={styles.eyebrow}>PROGRESS</Text>
                <Text style={{ fontWeight: "800", color: SLATE[800] }}>{Math.round(Number(project.progressPercentage ?? project.progressPercent) || 0)}%</Text>
              </View>
              <ProgressBar percent={Number(project.progressPercentage ?? project.progressPercent) || 0} color={theme.primary} />
              <Text style={styles.small}>
                {stages.filter((s) => ["approved", "released", "paid"].includes(s.status)).length} of {stages.length} stages done
              </Text>
            </Card>
          ) : null}
          <AmcVisitSchedule visits={visits} />
          {project.status === "handover_pending" ? (
            <HandoverCard
              project={project}
              busy={busy === "handover"}
              onConfirm={(body) =>
                act("handover", async () => {
                  await constructionApi.confirmHandover(id, body);
                  return "Handover confirmed! Project completed successfully.";
                })
              }
            />
          ) : null}
          {project.status === "completed" || project.status === "closed" ? (
            <View style={[styles.notice, { backgroundColor: "#ECFDF5", borderColor: "#A7F3D0" }]}>
              <View style={styles.inline}>
                <CheckCircle2 size={17} color="#059669" />
                <Text style={{ fontSize: 14, fontWeight: "800", color: "#064E3B" }}>Project Completed & Handed Over</Text>
              </View>
              <Text style={{ fontSize: 12.5, color: "#065F46", marginTop: 4 }}>
                {project.status === "closed"
                  ? "All milestone stages and retention amounts have been fully released."
                  : `Handover confirmed. ${
                      Number(project.retentionHeld) > 0.005
                        ? `${fullMoney(project.retentionHeld)} retention will automatically release ${project.retentionDueAt ? `on ${formatDate(project.retentionDueAt)}` : "after defect liability expiry"}.`
                        : ""
                    }`}
              </Text>
            </View>
          ) : null}
          {data?.gallery?.length ? (
            <Section title={`Site progress gallery (${data.gallery.length})`}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {data.gallery.map((p, i) => (
                  <Pressable key={`${p.url}-${i}`} onPress={() => Linking.openURL(p.url)}>
                    <AppImage src={p.url} style={{ width: 104, height: 104, borderRadius: 14 }} placeholderType="none" />
                  </Pressable>
                ))}
              </View>
            </Section>
          ) : null}
        </View>
      ) : null}

      {tab === "payments" ? (
        <View style={{ marginTop: 14 }}>
          <Card>
            <View style={{ flexDirection: "row" }}>
              {[
                ["Project cost", fullMoney(agreed), SLATE[900]],
                ["You have paid", fullMoney(paid), "#047857"],
                ["Still to pay", fullMoney(Math.max(0, agreed - paid)), "#B45309"],
              ].map(([label, value, color]) => (
                <View key={label} style={{ flex: 1, alignItems: "center" }}>
                  <Text style={[styles.eyebrow, { fontSize: 9.5 }]}>{label.toUpperCase()}</Text>
                  <Text style={{ fontSize: 13.5, fontWeight: "800", color, marginTop: 2 }}>{value}</Text>
                </View>
              ))}
            </View>
            <ProgressBar percent={agreed > 0 ? (paid / agreed) * 100 : 0} />
            {schedule ? (
              <Text style={styles.small}>
                {schedule.installments.filter((i) => i.status === "paid").length} of {schedule.installments.length} payments completed
              </Text>
            ) : null}
          </Card>
          {project.status !== "cancelled" ? (
            <PayNowCard
              key={schedule?.current ? `${schedule.current.index}-${schedule.current.remaining}` : "none"}
              project={project}
              schedule={schedule}
              busy={busy === "fund"}
              onPay={(amount, mode) =>
                mode === "cash"
                  ? act("fund", async () => {
                      const r = await constructionApi.requestCashPayment(id, { amount });
                      return r?.message || "Cash payment request raised. The office will confirm once the cash is received.";
                    })
                  : payOnline(amount)
              }
            />
          ) : null}
          <CashRequests
            requests={cashRequests}
            busy={Boolean(busy)}
            onRegenerate={(rid) =>
              act("cash-otp", async () => {
                await constructionApi.regenerateCashOtp(rid);
                return "New OTP generated.";
              })
            }
            onCancel={(rid) =>
              act("cash-cancel", async () => {
                await constructionApi.cancelCashPayment(rid);
                return "Cash request cancelled.";
              })
            }
          />
          <AmcVisitSchedule visits={visits} />
          {schedule?.installments?.length ? (
            <Section title="Your payment plan">
              <Card>
                {schedule.installments.map((i) => {
                  const [label, tone] = INSTALLMENT_LABEL[i.status] || INSTALLMENT_LABEL.upcoming;
                  return (
                    <View key={i.index} style={styles.planRow}>
                      <View style={[styles.planDot, i.status === "paid" && { backgroundColor: "#10B981" }]}>
                        <Text style={{ fontSize: 11, fontWeight: "800", color: i.status === "paid" ? "#fff" : SLATE[600] }}>{i.status === "paid" ? "✓" : i.index}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13.5, fontWeight: "800", color: SLATE[900] }}>
                          {i.isAdvance ? "Advance" : `Installment ${i.index}`}
                          <Text style={{ fontWeight: "500", color: SLATE[500] }}> · {i.label}</Text>
                        </Text>
                        {i.status === "due" && i.paidAmount > 0.005 ? (
                          <Text style={styles.small}>
                            {fullMoney(i.paidAmount)} paid, {fullMoney(i.remaining)} left
                          </Text>
                        ) : null}
                      </View>
                      <View style={{ alignItems: "flex-end", gap: 3 }}>
                        <Text style={{ fontSize: 13.5, fontWeight: "800", color: SLATE[900] }}>{fullMoney(i.amount)}</Text>
                        <Pill tone={tone}>{label}</Pill>
                      </View>
                    </View>
                  );
                })}
              </Card>
              <Text style={styles.small}>Installments are set by our team for your project. Each one opens after the one before it is paid.</Text>
            </Section>
          ) : null}
          <Section title="Money held for this project">
            <Card>
              <KeyValue label="Agreed value" value={fullMoney(project.agreedValue)} />
              <KeyValue label="Paid in" value={fullMoney(project.fundedAmount)} />
              <KeyValue label="Released to contractor" value={fullMoney(project.releasedAmount)} />
              {project.refundedAmount ? <KeyValue label="Refunded" value={fullMoney(project.refundedAmount)} /> : null}
              {project.retentionHeld ? (
                <KeyValue
                  label={`Retention held${project.retentionDueAt ? ` (till ${formatDate(project.retentionDueAt)})` : ""}`}
                  value={fullMoney(project.retentionHeld)}
                />
              ) : null}
            </Card>
          </Section>
          {project.segment !== "amc" && stages.length ? (
            <Section title="Work progress & stage approvals">
              {stages.map((s) => {
                const open = String(s._id) === String(activeStageId);
                return (
                  <View key={s._id}>
                    <Card onPress={() => setActiveStageId(open ? null : String(s._id))} style={{ marginBottom: open ? 0 : 8 }}>
                      <View style={[styles.inline, { justifyContent: "space-between" }]}>
                        <Text style={[styles.title, { flex: 1 }]}>
                          {s.sequence}. {s.name}
                        </Text>
                        <Text style={{ fontSize: 13, fontWeight: "800", color: SLATE[900] }}>{fullMoney(s.amount)}</Text>
                      </View>
                      <View style={{ marginTop: 6 }}>
                        <StatusPill status={s.status} label={s.status === "submitted_for_approval" ? "Needs your approval" : titleCase(s.status)} />
                      </View>
                    </Card>
                    {open ? (
                      <StagePanel
                        stage={s}
                        project={project}
                        busy={busy === "approve" || busy === "reject"}
                        onApprove={() =>
                          act("approve", async () => {
                            const r = await constructionApi.approveStage(s._id);
                            return r?.alreadyReleased ? "This stage was already paid." : "Approved! Our team will now pay the contractor from the money held for your project.";
                          })
                        }
                        onReject={(reason) =>
                          act("reject", async () => {
                            await constructionApi.rejectStage(s._id, reason);
                            return "Stage sent back to contractor for corrections.";
                          })
                        }
                      />
                    ) : null}
                  </View>
                );
              })}
            </Section>
          ) : null}
        </View>
      ) : null}

      {tab === "documents" ? (
        <View style={{ marginTop: 14 }}>
          <Documents projectId={id} />
        </View>
      ) : null}
      {tab === "messages" ? (
        <View style={{ marginTop: 14 }}>
          <Messages projectId={id} peerName={project.contractorId?.businessName || "your contractor"} />
        </View>
      ) : null}
      {tab === "disputes" ? (
        <View style={{ marginTop: 14 }}>
          <Disputes projectId={id} stages={stages} />
        </View>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 14.5, fontWeight: "800", color: SLATE[900] },
  small: { fontSize: 12, color: SLATE[500], marginTop: 3 },
  body: { fontSize: 13, color: SLATE[700], lineHeight: 19 },
  label: { fontSize: 12.5, fontWeight: "700", color: SLATE[700], marginTop: 12, marginBottom: 6 },
  eyebrow: { fontSize: 10.5, fontWeight: "800", letterSpacing: 0.8, color: SLATE[400] },
  inline: { flexDirection: "row", alignItems: "center", gap: 6 },
  track: { height: 8, borderRadius: 4, backgroundColor: SLATE[100], overflow: "hidden", marginTop: 8 },
  fill: { height: "100%", borderRadius: 4 },
  notice: { borderWidth: 1, borderRadius: 14, padding: 14, marginTop: 14 },
  otpBox: { borderWidth: 2, borderStyle: "dashed", borderColor: "#FBBF24", borderRadius: 12, padding: 14, marginTop: 10, alignItems: "center", backgroundColor: "#fff" },
  otp: { fontSize: 32, fontWeight: "800", letterSpacing: 10, color: SLATE[900], marginTop: 4 },
  tabChip: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: SLATE[200], backgroundColor: "#fff", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  badge: { minWidth: 18, height: 18, borderRadius: 9, backgroundColor: "#EF4444", alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  planRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: SLATE[100] },
  planDot: { width: 28, height: 28, borderRadius: 14, backgroundColor: SLATE[100], alignItems: "center", justifyContent: "center" },
  thread: { height: 380, marginTop: 10, borderRadius: 14, borderWidth: 1, borderColor: SLATE[200], backgroundColor: SLATE[100] },
  bubble: { maxWidth: "82%", borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 8, marginTop: 10, borderWidth: 1, borderColor: SLATE[200], borderRadius: 14, backgroundColor: "#fff", paddingHorizontal: 12, paddingVertical: 8 },
  sendBtn: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  star: { width: 44, height: 44, borderRadius: 14, borderWidth: 1, borderColor: SLATE[200], backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
});
