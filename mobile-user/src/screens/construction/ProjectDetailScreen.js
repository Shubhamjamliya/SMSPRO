// Web ProjectDetail.jsx: a project opens on a menu of cards (Overview, Payments, Documents,
// Messages, Disputes), each with a count of what is waiting there. Serves AMC contracts too.
import { useLocalSearchParams } from "expo-router";
import { AlertCircle, Camera, CheckCircle2, ChevronRight, FileText, HardHat, MessageSquare, Wallet } from "lucide-react-native";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import constructionApi, { flavorByKey, fullMoney, PENDING_CASH, PROJECT_STATUS_LABEL } from "../../api/construction";
import DisputePanel from "../../components/construction/DisputePanel";
import DocumentVault from "../../components/construction/DocumentVault";
import { AmcVisitSchedule, openUrl } from "../../components/construction/follow";
import MessageThread from "../../components/construction/MessageThread";
import { CashRequests, MoneyBar, PaymentPlan, PaymentSummary, PayNowCard, StagePanel, StageTimeline } from "../../components/construction/PaymentTab";
import { ApproveDialog, HandoverCard, RejectDialog } from "../../components/construction/projectDialogs";
import { PhotoTiles, Title } from "../../components/construction/projectParts";
import WeeklySummaryCard from "../../components/construction/WeeklySummaryCard";
import { Badge, ConPage, plural, PROJECT_TONE, S, SHADOW, shortDate } from "../../components/construction/ui";
import { errorMessage, useLoad } from "../../components/kit";
import { Skeleton, Text, toast } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import useFocusReload from "../../hooks/useFocusReload";
import { payAndVerify } from "../../lib/razorpay";
import { goTo } from "../../navigation/back";

const TABS = ["overview", "payments", "documents", "messages", "disputes"];
const txt = (weight, size, lineHeight, color) => ({ fontSize: size, lineHeight, fontWeight: weight, color });

/** A notification may link to another tab or stage of the project that is already open: start afresh. */
export default function ProjectDetailScreen({ flavorKey }) {
  const params = useLocalSearchParams();
  return <Project key={`${params.id}|${params.tab || ""}|${params.stage || ""}`} flavorKey={flavorKey} params={params} />;
}

function Project({ flavorKey, params }) {
  const flavor = flavorByKey(flavorKey);
  const { user } = useAuth();
  const id = params.id;
  // A ?stage= link means Payments, where the stage timeline lives.
  const [tab, setTab] = useState(TABS.includes(params.tab) ? params.tab : params.stage ? "payments" : null);
  const [activeStageId, setActiveStageId] = useState(params.stage || null);
  const [dialog, setDialog] = useState(null); // {kind: "approve" | "reject", stage}
  const [busy, setBusy] = useState("");
  const busyRef = useRef(false);
  const [flash, setFlash] = useState("");
  const [error, setError] = useState("");
  const scrollRef = useRef(null);

  const { data, loading, refreshing, refresh, reload, error: loadError } = useLoad(
    async () => {
      const [result, cash] = await Promise.all([constructionApi.getProject(id), constructionApi.listCustomerCashRequests().catch(() => [])]);
      return { ...result, cash: cash.filter((c) => String(c.projectId?._id || c.projectId) === String(id)) };
    },
    [id],
    { silent: true },
  );
  const project = data?.project;
  const stages = data?.stages || [];
  const cash = data?.cash || [];
  // While cash waits for the contractor's OTP, check back so the page turns to "paid" by itself.
  useFocusReload(reload, cash.some((c) => c.status === "pending_otp") ? 8000 : 0);

  // AMC: the visits with the OTP of the one that is due (the project itself never carries it).
  const requestId = project?.segment === "amc" ? project.packageRequestId : null;
  const amc = useLoad(async () => (requestId ? constructionApi.listAmcCustomerVisits(requestId) : null), [requestId], { silent: true });
  useFocusReload(amc.reload, requestId ? 20000 : 0);
  const visits = amc.data || project?.amcVisits;

  // Counts on the menu cards; each one fails on its own.
  const counts = useLoad(
    async () => {
      if (tab) return null;
      const [unread, missing, disputes] = await Promise.all([
        constructionApi.unreadMessages(id).catch(() => 0),
        constructionApi.listProjectDocuments(id).then((r) => r?.missingTypes?.length || 0).catch(() => 0),
        constructionApi.listDisputes(id).then((rows) => rows.filter((d) => ["open", "under_review"].includes(d.status)).length).catch(() => 0),
      ]);
      return { unread, missing, disputes };
    },
    [id, tab],
    { silent: true },
  );

  const openTab = (next) => {
    setTab(next);
    setFlash("");
    setError("");
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };
  const top = () => scrollRef.current?.scrollTo({ y: 0, animated: true });

  /** One action at a time; the outcome is told at the top of the page. */
  const act = async (name, fn) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(name);
    setError("");
    try {
      const message = await fn();
      if (message) setFlash(message);
      setDialog(null);
      await reload();
      if (message) top();
    } catch (err) {
      setError(errorMessage(err, "Action could not be completed"));
      if (!dialog) top();
    } finally {
      busyRef.current = false;
      setBusy("");
    }
  };

  const payOnline = (amount) =>
    act("fund", async () => {
      const { razorpay } = await constructionApi.createProjectFundOrder(id, amount);
      let outcome;
      try {
        outcome = await payAndVerify({
          razorpay,
          prefill: { name: user?.name, phone: user?.phone, email: user?.email },
          verify: (payment) => constructionApi.verifyProjectFundPayment(id, payment),
        });
      } catch (err) {
        toast.error(errorMessage(err, "We could not confirm your payment yet. If money was deducted it will be confirmed shortly."));
        return "";
      }
      if (outcome.status === "paid")
        return outcome.result?.alreadyProcessed ? "Payment was already recorded." : `${fullMoney(amount)} paid. It is held safely by the platform for this project.`;
      if (outcome.cancelled) toast("Payment not completed. You can try again anytime.");
      else toast.error(outcome.message || "Payment failed. You can try again.");
      return "";
    });

  if (!project)
    return (
      <ConPage title={loading ? "" : "Project Workspace"} backTo={flavor.projects} nav={false} refreshing={refreshing} onRefresh={refresh} contentStyle={{ gap: 16 }}>
        {loading ? (
          <>
            <Skeleton style={{ width: 160, height: 24, borderRadius: 6, backgroundColor: S[200] }} />
            <Skeleton style={{ height: 176, borderRadius: 14, backgroundColor: S[200] }} />
            <Skeleton style={{ height: 256, borderRadius: 14, backgroundColor: S[200] }} />
          </>
        ) : (
          <Banner tone="rose">{loadError ? errorMessage(loadError, "Could not load this project") : "Project not found"}</Banner>
        )}
      </ConPage>
    );

  const page = {
    title: project.title || project.serviceId?.name || "Construction Project",
    subtitle: `Ref: ${project.projectNumber || ""} · ${project.contractorId?.businessName || ""}`,
    onBack: () => (tab ? openTab(null) : goTo(flavor.projects)),
    nav: false,
  };
  if (tab === "messages") return <MessageThread projectId={id} peerName={project.contractorId?.businessName || "your contractor"} page={page} />;

  const isAmc = project.segment === "amc";
  const schedule = project.paymentSchedule || null;
  const activeStage = stages.find((s) => String(s._id) === String(activeStageId));
  // Cash already reported but not confirmed yet is spoken for.
  const pendingCash = cash.filter((c) => PENDING_CASH.includes(c.status)).reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
  const outstanding = Math.max(0, (Number(project.outstandingToFund) || 0) - pendingCash);

  return (
    <ConPage
      {...page}
      scrollRef={scrollRef}
      refreshing={refreshing}
      onRefresh={refresh}
      contentStyle={{ gap: 24 }}
      overlay={
        dialog?.kind === "approve" ? (
          <ApproveDialog
            stage={dialog.stage}
            project={project}
            busy={busy === "approve"}
            error={error}
            onClose={() => setDialog(null)}
            onConfirm={() =>
              act("approve", async () => {
                const r = await constructionApi.approveStage(dialog.stage._id);
                return r?.alreadyReleased ? "This stage was already paid." : "Approved! Our team will now pay the contractor from the money held for your project.";
              })
            }
          />
        ) : dialog ? (
          <RejectDialog
            busy={busy === "reject"}
            error={error}
            onClose={() => setDialog(null)}
            onConfirm={(reason) =>
              act("reject", async () => {
                await constructionApi.rejectStage(dialog.stage._id, reason);
                return "Stage sent back to contractor for corrections.";
              })
            }
          />
        ) : null
      }
    >
      {flash ? <Banner tone="emerald">{flash}</Banner> : null}
      {error && !dialog ? <Banner tone="rose">{error}</Banner> : null}

      {!tab && project.status === "active" && !isAmc ? <WeeklySummaryCard projectId={id} /> : null}
      {!tab ? <Menu project={project} stages={stages} cash={cash} counts={counts.data} onOpen={openTab} /> : null}
      {!tab && visits?.length ? <AmcVisitSchedule visits={visits} /> : null}

      {tab === "payments" ? (
        <>
          <PaymentSummary schedule={schedule} project={project} />
          {project.status !== "cancelled" ? (
            <PayNowCard
              key={schedule?.current ? `${schedule.current.index}-${schedule.current.remaining}` : "none"}
              project={project}
              schedule={schedule}
              busy={busy === "fund"}
              onPay={(amount, mode) =>
                mode === "cash"
                  ? act("fund", async () => (await constructionApi.requestCashPayment(id, { amount }))?.message || "Cash payment request raised. The office will confirm once the cash is received.")
                  : payOnline(amount)
              }
            />
          ) : null}
          <CashRequests
            requests={cash}
            busy={Boolean(busy)}
            onNewOtp={(requestIdToRenew) => act("cash-otp", async () => { await constructionApi.regenerateCashOtp(requestIdToRenew); return "New OTP generated."; })}
            onCancel={(requestIdToCancel) => act("cash-cancel", async () => { await constructionApi.cancelCashPayment(requestIdToCancel); return "Cash request cancelled."; })}
          />
          {visits?.length ? <AmcVisitSchedule visits={visits} /> : null}
          <PaymentPlan schedule={schedule} />
          <MoneyBar project={project} />
          {isAmc ? null : (
            <View style={{ gap: 12 }}>
              <Title>Work progress & stage approvals</Title>
              <StageTimeline stages={stages} activeId={activeStageId} onSelect={(s) => setActiveStageId((now) => (String(now) === String(s._id) ? null : String(s._id)))} />
            </View>
          )}
          {!isAmc && activeStage ? (
            <StagePanel
              stage={activeStage}
              busy={Boolean(busy)}
              onHold={project.status === "on_hold"}
              onApprove={() => { setError(""); setDialog({ kind: "approve", stage: activeStage }); }}
              onReject={() => { setError(""); setDialog({ kind: "reject", stage: activeStage }); }}
            />
          ) : null}
        </>
      ) : null}

      {tab === "documents" ? <DocumentVault projectId={id} /> : null}
      {tab === "disputes" ? <DisputePanel projectId={id} stages={stages} onChanged={reload} /> : null}

      {tab === "overview" ? (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <Badge tone={PROJECT_TONE[project.status]} ring style={{ paddingHorizontal: 14, paddingVertical: 4 }} textStyle={{ fontSize: 12, lineHeight: 16 }}>{PROJECT_STATUS_LABEL[project.status] || project.status}</Badge>
            {project.targetCompletionDate ? <Text style={[txt("700", 12, 16, S[500]), { flexShrink: 1, textAlign: "right" }]}>Target Completion: {shortDate(project.targetCompletionDate)}</Text> : null}
          </View>

          {project.status === "on_hold" ? (
            <View style={{ borderRadius: 14, borderWidth: 1, borderColor: "#ffd230", backgroundColor: "#fffbeb", padding: 16 }}>
              <Text style={txt("500", 12, 16, "#7b3306")}>
                <Text style={{ fontSize: 12, fontWeight: "800", color: "#461901" }}>Project On Hold:</Text> {project.holdReason || "This project is currently paused. Milestone releases are on hold."}
              </Text>
            </View>
          ) : null}

          <Pressable accessibilityRole="button" onPress={() => openTab("payments")} style={styles.paymentsLink}>
            <View style={{ flex: 1 }}>
              <Title plain>Payments</Title>
              <Text heading={false} style={[txt("800", 14, 20, S[900]), { marginTop: 4 }]}>{fullMoney(project.fundedAmount)} paid of {fullMoney(project.agreedValue)}</Text>
              {Number(project.releasedAmount) > 0 ? <Text style={[txt("600", 12, 16, "#007a55"), { marginTop: 2 }]}>{fullMoney(project.releasedAmount)} released to contractor</Text> : null}
              {outstanding > 0.005 ? <Text style={[txt("700", 12, 16, "#bb4d00"), { marginTop: 2 }]}>{fullMoney(outstanding)} still to pay</Text> : null}
            </View>
            <ChevronRight size={16} color={S[400]} />
          </Pressable>

          {project.status === "handover_pending" ? (
            <HandoverCard
              project={project}
              busy={busy === "handover"}
              onConfirm={(body) => act("handover", async () => { await constructionApi.confirmHandover(id, body); return "Handover confirmed! Project completed successfully."; })}
            />
          ) : null}

          {["completed", "closed"].includes(project.status) ? (
            <View style={styles.completed}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <CheckCircle2 size={20} strokeWidth={2.5} color="#009966" />
                <Text heading={false} style={[txt("800", 14, 20, "#004f3b"), { flex: 1 }]}>Project Completed & Handed Over</Text>
              </View>
              <Text style={txt("500", 12, 19.5, "#006045")}>
                {project.status === "closed"
                  ? "All milestone stages and retention amounts have been fully released."
                  : `Handover confirmed.${Number(project.retentionHeld) > 0.005 ? ` ${fullMoney(project.retentionHeld)} retention will automatically release ${project.retentionDueAt ? `on ${shortDate(project.retentionDueAt)}` : "after defect liability expiry"}.` : ""}`}
              </Text>
            </View>
          ) : null}

          {data.gallery?.length ? (
            <View style={{ gap: 12 }}>
              <Title icon={<Camera size={16} color={S[400]} />}>Site Progress Gallery ({data.gallery.length})</Title>
              <PhotoTiles photos={data.gallery} gap={10} onOpen={openUrl} />
            </View>
          ) : null}
        </>
      ) : null}
    </ConPage>
  );
}

function Banner({ tone, children }) {
  const [bg, fg] = tone === "emerald" ? ["#ecfdf5", "#006045"] : ["#fff1f2", "#c70036"];
  return (
    <View accessibilityRole="alert" style={{ borderRadius: 14, backgroundColor: bg, paddingHorizontal: 16, paddingVertical: 12 }}>
      <Text style={txt("700", 12, 16, fg)}>{children}</Text>
    </View>
  );
}

/** The red badge counts what is pending there: approvals, cash, papers, messages, open disputes. */
function Menu({ project, stages, cash, counts, onOpen }) {
  const { unread = 0, missing = 0, disputes = 0 } = counts || {};
  const approvals = stages.filter((s) => s.status === "submitted_for_approval").length;
  const funded = Number(project.fundedAmount) || 0;
  const released = Number(project.releasedAmount) || 0;
  const agreed = Number(project.agreedValue) || 0;
  const paymentCaption = approvals
    ? `${plural(approvals, "stage")} to approve`
    : funded > 0 && released === 0
      ? `${fullMoney(funded)} paid of ${fullMoney(agreed)}`
      : funded > released
        ? `${fullMoney(funded)} paid · ${fullMoney(released)} released`
        : `${fullMoney(released)} released of ${fullMoney(agreed)}`;
  const cards = [
    ["overview", "Overview", HardHat, S[100], S[600], PROJECT_STATUS_LABEL[project.status] || project.status, 0],
    ["payments", "Payments", Wallet, "#fef3c6", "#bb4d00", paymentCaption, approvals + cash.filter((c) => PENDING_CASH.includes(c.status)).length],
    ["documents", "Documents", FileText, "#dbeafe", "#155dfc", missing ? `${plural(missing, "document")} missing` : "Contracts and site files", missing],
    ["messages", "Messages", MessageSquare, "#cbfbf1", "#009689", unread ? `${unread} unread` : "Talk with your contractor", unread],
    ["disputes", "Disputes", AlertCircle, "#ffe4e6", "#ec003f", disputes ? `${disputes} open` : "Raise or track a dispute", disputes],
  ];
  return (
    <View style={styles.menu}>
      {cards.map(([key, label, Icon, bg, fg, caption, pending]) => (
        <View key={key} style={styles.menuCell}>
          <Pressable accessibilityRole="button" onPress={() => onOpen(key)} style={({ pressed }) => [styles.menuCard, pressed && { backgroundColor: S[50] }]}>
            <View style={{ width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: bg }}>
              <Icon size={20} color={fg} />
            </View>
            <View style={{ paddingRight: 20 }}>
              <Text heading={false} style={txt("800", 14, 20, S[900])}>{label}</Text>
              <Text style={[txt("500", 12, 16.5, S[500]), { marginTop: 2 }]}>{caption}</Text>
            </View>
            {pending > 0 ? (
              <View style={styles.count}>
                <Text style={txt("700", 11, 16, "#fff")}>{pending > 99 ? "99+" : pending}</Text>
              </View>
            ) : null}
            <ChevronRight size={16} color={S[300]} style={{ position: "absolute", right: 12, bottom: 12 }} />
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  paymentsLink: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 14, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", padding: 16, ...SHADOW["2xs"] },
  completed: { borderRadius: 32, borderWidth: 1, borderColor: "rgba(94,233,181,0.8)", backgroundColor: "#ecfdf5", padding: 20, gap: 8 },
  menu: { flexDirection: "row", flexWrap: "wrap", margin: -6 },
  menuCell: { width: "50%", padding: 6 },
  menuCard: { flex: 1, gap: 10, borderRadius: 24, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", padding: 16, ...SHADOW["2xs"] },
  count: { position: "absolute", right: 10, top: 10, minWidth: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "#fb2c36", paddingHorizontal: 4 },
});
