// Web MyProjects.jsx and AmcProjectCard.jsx (/construction/projects, /amc/projects).
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { AlertCircle, AlertTriangle, Building2, CalendarCheck, CheckCircle2, ChevronRight, HardHat, Lock, Wallet, Wrench } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import constructionApi, { flavorByKey, fullMoney, PROJECT_STATUS_LABEL } from "../../api/construction";
import { ErrorNote } from "../../components/construction/panelParts";
import { Badge, Bones, ConPage, DarkButton, EmptyState, plural, PROJECT_TONE, S, SHADOW, shortDate } from "../../components/construction/ui";
import { errorMessage, useLoad } from "../../components/kit";
import { Text } from "../../components/ui";
import useFocusReload from "../../hooks/useFocusReload";
import { goTo } from "../../navigation/back";

const n = (v) => Number(v) || 0;
const txt = (weight, size, lineHeight, color) => ({ fontSize: size, lineHeight, fontWeight: weight, color });
const caps = { ...txt("800", 10, 15, S[400]), letterSpacing: 0.5, textTransform: "uppercase" };

export default function MyProjectsScreen({ flavorKey }) {
  const flavor = flavorByKey(flavorKey);
  const isAmc = flavor.key === "amc";
  const { data, loading, refreshing, refresh, reload, error } = useLoad(
    async () => {
      const [list, approvals, visits] = await Promise.all([
        constructionApi.listProjects({ limit: 50, ...flavor.projectsQuery }),
        isAmc ? [] : constructionApi.listPendingApprovals().catch(() => []),
        // Accepted, but not yet a project: the contractor still has to confirm.
        flavor.api.listMySiteVisits().catch(() => []),
      ]);
      return {
        rows: list.rows,
        approvals,
        waiting: visits.filter((v) => v.contract?.status === "accepted" && (v.contract.contractorConfirmation?.status || "pending") === "pending"),
      };
    },
    [flavorKey],
    { silent: true },
  );
  useFocusReload(reload);
  const { rows = [], approvals = [], waiting = [] } = data || {};
  const subtitle = loading ? "Loading…" : isAmc ? plural(rows.length, "maintenance plan") : plural(rows.length, "active project workspace");

  return (
    <ConPage title={isAmc ? "My AMC Plans" : "My Projects"} subtitle={subtitle} backTo={flavor.home} refreshing={refreshing} onRefresh={refresh} contentStyle={{ gap: 24 }}>
      <ErrorNote>{error ? errorMessage(error, "Could not load your projects") : ""}</ErrorNote>
      {isAmc && rows.length ? <AmcSummary rows={rows} /> : null}

      {approvals.length ? (
        <Notice
          colors={["#ffd230", "rgba(255,251,235,0.6)", "#fee685"]}
          icon={<AlertCircle size={20} strokeWidth={2.5} color="#020618" />}
          iconBg="#fe9a00"
          title={approvals.length === 1 ? "1 Stage Approval Requested" : `${approvals.length} Stage Approvals Requested`}
          detail="Contractor has submitted milestone verification for your physical approval & payment release."
          items={approvals.map((s) => ({
            key: s._id,
            title: s.name,
            detail: s.projectId?.title || s.projectId?.projectNumber || "Project",
            onPress: () => router.push(`${flavor.projectPath(s.projectId?._id || s.projectId)}?stage=${s._id}`),
            right: (
              <View style={{ alignItems: "flex-end" }}>
                <Text heading={false} style={txt("900", 12, 16, "#007a55")}>{fullMoney(s.amount)}</Text>
                <Text style={txt("700", 10, 15, "#bb4d00")}>Approve →</Text>
              </View>
            ),
          }))}
        />
      ) : null}

      {waiting.length ? (
        <Notice
          colors={["#bedbff", "rgba(239,246,255,0.6)", "#bedbff"]}
          icon={<HardHat size={20} strokeWidth={2.5} color="#fff" />}
          iconBg="#2b7fff"
          title={waiting.length === 1 ? "Waiting for the contractor to confirm" : `${waiting.length} quotations waiting for the contractor to confirm`}
          detail="You accepted the price — the project opens here as soon as they do."
          items={waiting.map((v) => ({
            key: v.id,
            title: v.package?.name || "Quotation",
            detail: v.contractor?.name,
            onPress: () => router.push(flavor.quotePath(v.id)),
            right: <Text heading={false} style={txt("900", 12, 16, "#1447e6")}>{fullMoney(v.contract?.price)}</Text>,
          }))}
        />
      ) : null}

      {loading ? (
        <Bones height={144} />
      ) : rows.length ? (
        <View style={{ gap: 14 }}>
          {rows.map((p) => {
            const open = () => router.push(flavor.projectPath(p._id));
            return isAmc ? <AmcCard key={p._id} project={p} onPress={open} /> : <ProjectCard key={p._id} project={p} onPress={open} />;
          })}
        </View>
      ) : (
        <EmptyState
          icon={Building2}
          title={isAmc ? "No AMC Plans Yet" : "No Active Projects Yet"}
          detail={isAmc ? "Your maintenance plans appear here once a contractor confirms a quotation you've accepted." : "Your active construction projects appear here once a contractor confirms a quotation you've accepted."}
          action={<DarkButton title={isAmc ? "Browse AMC plans" : "Browse services"} onPress={() => goTo(flavor.home)} />}
        />
      )}
    </ConPage>
  );
}

function Notice({ colors: [line, bg, rowLine], icon, iconBg, title, detail, items }) {
  return (
    <View style={{ borderRadius: 14, borderWidth: 1, borderColor: line, backgroundColor: bg, padding: 16, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: iconBg }}>{icon}</View>
        <View style={{ flex: 1 }}>
          <Text heading={false} style={txt("900", 12, 16, S[900])}>{title}</Text>
          <Text style={txt("500", 11, 16.5, S[600])}>{detail}</Text>
        </View>
      </View>
      <View style={{ gap: 8 }}>
        {items.map((item) => (
          <Pressable key={item.key} accessibilityRole="button" onPress={item.onPress} style={[styles.noticeRow, { borderColor: rowLine }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={txt("800", 12, 16, S[900])}>{item.title}</Text>
              {item.detail ? <Text numberOfLines={1} style={txt("500", 11, 16.5, S[500])}>{item.detail}</Text> : null}
            </View>
            {item.right}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function ProjectCard({ project: p, onPress }) {
  const toApprove = (p.stages || []).find((s) => s.status === "submitted_for_approval");
  const progress = Math.round(n(p.progressPercent ?? p.progressPercentage));
  const released = p.releasedAmount ?? p.financials?.totalReleased ?? 0;
  const held = p.heldAmount ?? p.financials?.totalHeld ?? Math.max(0, n(p.fundedAmount) - n(released) - n(p.refundedAmount));
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.project, pressed && { backgroundColor: S[50] }]}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text heading={false} style={txt("900", 16, 22, S[900])}>{p.title || p.serviceId?.name || "Construction Work"}</Text>
          <Text style={[txt("700", 11, 16.5, S[400]), { marginTop: 2, fontFamily: "monospace" }]}>{[p.projectNumber, p.contractorId?.businessName].filter(Boolean).join(" · ")}</Text>
        </View>
        <Badge tone={PROJECT_TONE[p.status]} ring style={{ paddingHorizontal: 12, paddingVertical: 4 }} textStyle={{ fontSize: 12, lineHeight: 16 }}>{PROJECT_STATUS_LABEL[p.status] || p.status}</Badge>
      </View>
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={txt("700", 12, 16, S[700])}>Project Progress</Text>
          <Text style={txt("800", 12, 16, "#bb4d00")}>{progress}%</Text>
        </View>
        <View style={{ height: 8, borderRadius: 999, overflow: "hidden", backgroundColor: S[100] }}>
          <LinearGradient colors={["#fe9a00", "#e17100"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: "100%", borderRadius: 999, width: `${Math.min(100, progress)}%` }} />
        </View>
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8, borderTopWidth: 1, borderTopColor: S[100], paddingTop: 14 }}>
        {[["Agreed Value", p.agreedValue ?? p.agreedTotal, S[900]], ["Released", released, "#009966"], ["In Escrow", held, "#bb4d00"]].map(([label, value, color]) => (
          <View key={label}>
            <Text style={caps}>{label}</Text>
            <Text style={txt("800", 12, 16, color)}>{fullMoney(value)}</Text>
          </View>
        ))}
      </View>
      {toApprove ? (
        <View style={styles.approve}>
          <Text style={[txt("700", 12, 16, "#7b3306"), { flex: 1 }]}>Stage Approval Needed: {toApprove.name}</Text>
          <Text style={txt("800", 12, 16, "#bb4d00")}>Inspect & Approve</Text>
          <ChevronRight size={16} strokeWidth={2.5} color="#bb4d00" />
        </View>
      ) : null}
    </Pressable>
  );
}

// ---------- AMC ----------

/** A glance across all contracts: how many, how many visits are done, what is coming up. */
function AmcSummary({ rows }) {
  const total = rows.reduce((sum, r) => sum + n(r.amcVisits?.total), 0);
  const done = rows.reduce((sum, r) => sum + n(r.amcVisits?.done), 0);
  const due = rows.map((r) => r.amcVisits?.nextDue).filter(Boolean).map((d) => new Date(d).getTime());
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      {[["Plans", rows.length], ["Visits done", total ? `${done}/${total}` : "—"], ["Next visit", due.length ? shortDate(Math.min(...due)) : "—"]].map(([label, value]) => (
        <View key={label} style={styles.stat}>
          <Text heading={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={txt("900", 17, 25.5, S[900])}>{value}</Text>
          <Text style={[caps, { marginTop: 2, textAlign: "center" }]}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

const AMC_STATUS = {
  awaiting_funding: ["Advance pending", "amber"],
  active: ["Active", "emerald"],
  on_hold: ["On hold", "orange"],
  completed: ["Completed", "slate"],
  closed: ["Closed", "slate"],
  cancelled: ["Cancelled", "rose"],
};
const initials = (name = "") => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "C";

/** One AMC contract: who does it, how far the visits have got, what is paid, what needs attention. */
function AmcCard({ project: p, onPress }) {
  const [status, tone] = AMC_STATUS[p.status] || AMC_STATUS.active;
  const v = p.amcVisits || { total: 0, done: 0, open: 0, nextDue: null, overdue: 0 };
  const agreed = n(p.agreedValue);
  const paid = n(p.fundedAmount);
  const balance = Math.max(0, Math.round((agreed - paid) * 100) / 100);
  const advanceLeft = Math.max(0, Math.round((n(p.amcAdvanceAmount) - paid) * 100) / 100);
  const advanceDue = p.status !== "cancelled" && advanceLeft > 0;
  const pays = { icon: Wallet, bg: "#fffbeb", line: "#fee685", fg: "#7b3306", go: "#bb4d00" };
  const foot = advanceDue
    ? { ...pays, text: `Pay your advance of ${fullMoney(advanceLeft)} to start` }
    : v.overdue > 0
      ? { icon: AlertTriangle, bg: "#fff1f2", line: "#ffccd3", fg: "#a50036", text: "A visit is overdue — the office has been told." }
      : balance > 0 && v.open === 0 && p.status === "active"
        ? { ...pays, text: `All visits done — pay the balance of ${fullMoney(balance)}` }
        : balance > 0 && v.open > 0
          ? { icon: Lock, bg: S[50], line: S[100], fg: S[500], text: "The balance opens once every visit is done." }
          : balance === 0 && agreed > 0
            ? { icon: CheckCircle2, bg: "#ecfdf5", line: "#d0fae5", fg: "#006045", text: "Fully paid" }
            : null;
  const FootIcon = foot?.icon;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.amc}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 16 }}>
        <View style={styles.wrench}>
          <Wrench size={20} color="#e17100" />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text heading={false} numberOfLines={1} style={txt("800", 15, 22.5, S[900])}>{p.title || p.serviceId?.name || "AMC plan"}</Text>
          <Text style={[txt("700", 11, 16.5, S[400]), { marginTop: 2, fontFamily: "monospace" }]}>{p.projectNumber}</Text>
        </View>
        <Badge tone={tone} ring style={{ paddingVertical: 4 }}>{status}</Badge>
      </View>
      <View style={styles.contractor}>
        <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: S[800] }}>
          <Text style={txt("700", 11, 16.5, "#fff")}>{initials(p.contractorId?.businessName)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={txt("700", 12.5, 18.75, S[800])}>{p.contractorId?.businessName || "Contractor"}</Text>
          <Text style={txt("500", 10.5, 15.75, S[400])}>Your contractor</Text>
        </View>
      </View>
      <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
        <View style={{ marginBottom: 8, flexDirection: "row", alignItems: "center", gap: 6 }}>
          <CalendarCheck size={14} color={S[400]} />
          <Text style={[txt("800", 12, 18, S[700]), { flex: 1 }]}>Maintenance visits</Text>
          <Text style={txt("800", 12, 18, S[900])}>{v.total ? `${v.done} of ${v.total} done` : "Not scheduled yet"}</Text>
        </View>
        <Segments total={v.total} done={v.done} />
        {v.total ? (
          <Text style={[txt("600", 12, 18, v.overdue > 0 ? "#ec003f" : S[500]), { marginTop: 8 }]}>
            {v.overdue > 0 ? `${plural(v.overdue, "visit")} overdue` : v.open === 0 ? "All visits completed" : v.nextDue ? `Next visit · ${shortDate(v.nextDue)}` : ""}
          </Text>
        ) : null}
      </View>
      <View style={{ marginTop: 16, flexDirection: "row", borderTopWidth: 1, borderTopColor: S[100] }}>
        {[["Contract", agreed, S[900]], ["Paid", paid, "#009966"], ["Balance", balance, balance > 0 ? "#bb4d00" : S[400]]].map(([label, value, color], i) => (
          <View key={label} style={{ flex: 1, alignItems: "center", paddingHorizontal: 8, paddingVertical: 12, borderLeftWidth: i ? 1 : 0, borderLeftColor: S[100] }}>
            <Text style={caps}>{label}</Text>
            <Text heading={false} style={[txt("900", 14, 21, color), { marginTop: 2 }]}>{fullMoney(value)}</Text>
          </View>
        ))}
      </View>
      {foot ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: 1, borderTopColor: foot.line, backgroundColor: foot.bg, paddingHorizontal: 16, paddingVertical: 12 }}>
          <FootIcon size={16} color={foot.fg} />
          <Text style={[txt("700", 12.5, 18.75, foot.fg), { flex: 1 }]}>{foot.text}</Text>
          {foot.go ? <ChevronRight size={16} color={foot.go} /> : null}
        </View>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 4, paddingHorizontal: 16, paddingVertical: 10 }}>
          <Text style={txt("800", 12, 18, "#bb4d00")}>View details</Text>
          <ChevronRight size={16} color="#bb4d00" />
        </View>
      )}
    </Pressable>
  );
}

/** One segment per visit, filled for the ones that are done; a plain bar when there are many. */
function Segments({ total, done }) {
  if (!total) return null;
  if (total > 12)
    return (
      <View style={{ height: 8, borderRadius: 999, overflow: "hidden", backgroundColor: S[100] }}>
        <View style={{ height: "100%", borderRadius: 999, backgroundColor: "#00bc7d", width: `${(done / total) * 100}%` }} />
      </View>
    );
  return (
    <View style={{ flexDirection: "row", gap: 6 }}>
      {Array.from({ length: total }, (_, i) => <View key={i} style={{ flex: 1, height: 8, borderRadius: 999, backgroundColor: i < done ? "#00bc7d" : S[200] }} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  noticeRow: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 10, borderWidth: 1, backgroundColor: "#fff", padding: 12 },
  project: { gap: 14, borderRadius: 14, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", padding: 16, ...SHADOW["2xs"] },
  approve: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 24, borderWidth: 1, borderColor: "#fee685", backgroundColor: "#fffbeb", padding: 12 },
  stat: { flex: 1, alignItems: "center", borderRadius: 24, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", paddingHorizontal: 12, paddingVertical: 12, ...SHADOW.sm },
  amc: { borderRadius: 24, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", overflow: "hidden", ...SHADOW.sm },
  wrench: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "#fffbeb", borderWidth: 1, borderColor: "#fef3c6" },
  contractor: { marginHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, backgroundColor: S[50], paddingHorizontal: 12, paddingVertical: 8 },
});
