// The Payments tab of a project: summary, the payment due now, cash requests, the plan, the money
// bar and the stage timeline (web ProjectDetail.jsx, MoneyBar.jsx, StageTimeline.jsx).
import { LinearGradient } from "expo-linear-gradient";
import { Check, Clock, ShieldCheck } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { fullMoney, PENDING_CASH } from "../../api/construction";
import { Text } from "../ui";
import { openUrl } from "./follow";
import { GradientButton } from "./projectDialogs";
import { PhotoTiles, Title } from "./projectParts";
import { SmallInput } from "./panelParts";
import { Badge, dateTime, S, SHADOW, shortDate } from "./ui";

const n = (v) => Number(v) || 0;
const bold = (weight, size, lineHeight, color) => ({ fontSize: size, lineHeight, fontWeight: weight, color });
const caps = { ...bold("800", 10, 15, S[400]), textTransform: "uppercase" };
const B = ({ children }) => <Text style={{ fontSize: 12, fontWeight: "700", color: S[900] }}>{children}</Text>;

export function Bar({ percent, color, height = 8 }) {
  return (
    <View style={{ height, borderRadius: 999, overflow: "hidden", backgroundColor: S[100] }}>
      <View style={{ height: "100%", borderRadius: 999, backgroundColor: color, width: `${Math.max(0, Math.min(100, percent))}%` }} />
    </View>
  );
}

/** Total / paid / left to pay, in one glance. */
export function PaymentSummary({ schedule, project }) {
  const agreed = n(project.agreedValue);
  const paid = n(project.fundedAmount);
  const list = schedule?.installments || [];
  return (
    <View style={[styles.card, { gap: 12 }]}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {[["Project cost", agreed, S[900]], ["You have paid", paid, "#007a55"], ["Still to pay", Math.max(0, Math.round((agreed - paid) * 100) / 100), "#bb4d00"]].map(([label, value, color]) => (
          <View key={label} style={{ flex: 1, alignItems: "center" }}>
            <Text style={[caps, { textAlign: "center" }]}>{label}</Text>
            <Text heading={false} style={bold("900", 14, 20, color)}>{fullMoney(value)}</Text>
          </View>
        ))}
      </View>
      <Bar percent={agreed > 0 ? Math.round((paid / agreed) * 100) : 0} color="#00bc7d" />
      {schedule ? <Text style={bold("500", 11, 16.5, S[500])}>{list.filter((i) => i.status === "paid").length} of {list.length} payments completed</Text> : null}
    </View>
  );
}

/** The one payment due now. The advance comes first; the next one opens once it is fully paid. */
export function PayNowCard({ project, schedule, busy, onPay }) {
  const current = schedule?.current || null;
  const [mode, setMode] = useState("online");
  const [amount, setAmount] = useState(current ? String(current.remaining) : "");
  // AMC: the office switches cash on or off. Construction: cash needs a project of ₹1 lakh or more.
  const otpMode = project.cashMode === "contractor_otp";
  const cashAllowed = project.cashAllowed ?? n(project.agreedValue) >= 100000;

  if (!current) {
    const confirming = (schedule?.installments || []).some((i) => i.status === "confirming");
    return (
      <View style={[styles.card, { borderColor: "#a4f4cf", backgroundColor: "#ecfdf5" }]}>
        <Text style={bold("600", 14, 20, "#004f3b")}>{confirming ? "Your cash payment is waiting for the office to confirm. Nothing else is due right now." : "All payments are complete. Thank you!"}</Text>
      </View>
    );
  }
  // AMC: the balance stays closed until every maintenance visit is done.
  if (schedule.lockedReason)
    return (
      <View style={[styles.card, { borderColor: "#fee685", backgroundColor: "#fffbeb" }]}>
        <Text style={[caps, { color: "#bb4d00" }]}>Next payment · {fullMoney(current.remaining)}</Text>
        <Text style={[bold("600", 14, 20, "#7b3306"), { marginTop: 4 }]}>{schedule.lockedReason}</Text>
        <Text style={[bold("500", 11, 16.5, "#973c00"), { marginTop: 4 }]}>You will be notified as soon as the last visit is completed, and the payment opens here.</Text>
      </View>
    );

  const value = n(amount);
  const valid = value > 0 && value <= current.remaining + 0.005;
  const cash = mode === "cash";
  return (
    <View style={[styles.card, { borderWidth: 2, borderColor: "#8ec5ff", overflow: "hidden", gap: 16 }]}>
      <LinearGradient colors={["#eff6ff", "#fff", "rgba(239,246,255,0.4)"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
        <View style={{ flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <ShieldCheck size={20} strokeWidth={2.2} color="#155dfc" />
          <Text heading style={[bold("900", 12, 16, S[900]), { flexShrink: 1, letterSpacing: 0.6, textTransform: "uppercase" }]}>{current.isAdvance ? "Step 1 · Pay your advance" : `Next payment · ${current.label}`}</Text>
        </View>
        {cashAllowed ? null : (
          <View style={styles.onlineOnly}>
            <Text style={bold("900", 10, 15, S[600])}>{otpMode ? "Online only" : "Online only (under ₹1,00,000)"}</Text>
          </View>
        )}
      </View>

      <View style={styles.due}>
        <Text style={caps}>{current.isAdvance ? "Advance amount" : "Amount due"}</Text>
        <Text heading={false} style={bold("900", 24, 32, S[900])}>{fullMoney(current.remaining)}</Text>
        {current.paidAmount > 0.005 ? <Text style={bold("500", 11, 16.5, S[500])}>{fullMoney(current.paidAmount)} of {fullMoney(current.amount)} already paid</Text> : null}
        <Text style={[bold("500", 11, 16.5, S[500]), { marginTop: 4 }]}>{current.isAdvance ? "Work on your project starts once the advance is paid." : "The remaining installments open after this one."}</Text>
      </View>

      <View>
        <Text style={[caps, { marginBottom: 6 }]}>How would you like to pay?</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {[["online", "Pay Online", true, S[900], "#fff"], ["cash", "Pay Cash", cashAllowed, "#fe9a00", "#020618"]].map(([key, label, allowed, bg, fg]) => {
            const on = mode === key;
            return (
              <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: on, disabled: !allowed }} disabled={!allowed} onPress={() => setMode(key)} style={[styles.mode, on && { backgroundColor: bg, borderColor: bg }, !allowed && { opacity: 0.4, backgroundColor: S[100] }]}>
                <Text style={bold("900", 12, 16, !allowed ? S[400] : on ? fg : S[700])}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.hint}>
        <Text style={bold("500", 11, 17.9, S[600])}>
          {!cash
            ? "Pay by UPI, card or netbanking. The amount is held by the platform for this project and released to the contractor only as work is approved."
            : otpMode
              ? "Raise the request and you get a 6-digit OTP. Hand the cash to your contractor and tell them the OTP — they enter it in their app, and the payment is confirmed on the spot."
              : "Hand the cash to our office team (never to the contractor), then raise the request. An admin confirms once it is received, and only then does it count."}
        </Text>
      </View>

      <View style={{ gap: 8 }}>
        <Text style={caps}>Amount to pay (₹)</Text>
        <View style={styles.amount}>
          <Text style={bold("800", 12, 16, S[400])}>₹</Text>
          <SmallInput value={amount} onChangeText={(t) => setAmount(t.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" placeholder="Amount" accessibilityLabel="Amount to pay" style={{ flex: 1, borderWidth: 0, backgroundColor: "transparent", paddingHorizontal: 0, paddingVertical: 10, fontWeight: "700" }} />
        </View>
        <Pressable accessibilityRole="button" disabled={!valid || busy} onPress={() => onPay(value, mode)} style={[styles.pay, { backgroundColor: cash ? "#fe9a00" : S[900] }, (!valid || busy) && { opacity: 0.5 }]}>
          <Text style={bold("900", 12, 16, cash ? "#020618" : "#fff")}>{busy ? "Processing…" : cash ? (otpMode ? "Get cash OTP" : "Raise Cash Request") : `Pay ${fullMoney(value)} Online`}</Text>
        </Pressable>
      </View>
      {!valid && amount !== "" ? <Text style={bold("700", 11, 16.5, "#ec003f")}>Enter an amount between ₹1 and {fullMoney(current.remaining)}.</Text> : null}
    </View>
  );
}

const INSTALLMENT = {
  paid: ["Paid", "#d0fae5", "#006045", "#5ee9b5"],
  confirming: ["Cash awaiting confirmation", "#fef3c6", "#973c00", "#ffd230"],
  due: ["Pay now", "#dbeafe", "#193cb8", "#8ec5ff"],
  upcoming: ["Upcoming", S[100], S[600], S[200]],
};

/** Every installment in order, advance first, and where each one stands. */
export function PaymentPlan({ schedule }) {
  if (!schedule?.installments?.length) return null;
  return (
    <View style={{ gap: 12 }}>
      <Title>Your payment plan</Title>
      <View style={[styles.card, { padding: 0, overflow: "hidden" }]}>
        {schedule.installments.map((i, index) => {
          const [label, bg, fg, line] = INSTALLMENT[i.status] || INSTALLMENT.upcoming;
          const paid = i.status === "paid";
          return (
            <View key={i.index} style={[styles.installment, index > 0 && { borderTopWidth: 1, borderTopColor: S[100] }, i.status === "due" && { backgroundColor: "rgba(239,246,255,0.6)" }]}>
              <View style={[styles.dot, { backgroundColor: paid ? "#00bc7d" : S[100] }]}>
                {paid ? <Check size={14} strokeWidth={3} color="#fff" /> : <Text style={bold("900", 11, 16.5, S[600])}>{i.index}</Text>}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text heading={false} style={bold("800", 14, 19.25, S[900])}>
                  {i.isAdvance ? "Advance" : `Installment ${i.index}`}
                  <Text style={{ fontSize: 14, fontWeight: "600", color: S[500] }}> · {i.label}</Text>
                </Text>
                {i.status === "due" && i.paidAmount > 0.005 ? <Text style={bold("500", 11, 16.5, S[500])}>{fullMoney(i.paidAmount)} paid, {fullMoney(i.remaining)} left</Text> : null}
                {i.note && i.status !== "due" ? <Text numberOfLines={2} style={bold("500", 11, 16.5, S[400])}>{i.note}</Text> : null}
              </View>
              <View style={{ alignItems: "flex-end", maxWidth: "42%" }}>
                <Text heading={false} style={bold("900", 14, 20, S[900])}>{fullMoney(i.amount)}</Text>
                <View style={[styles.state, { backgroundColor: bg, borderColor: line }]}>
                  <Text style={[bold("900", 10, 15, fg), { textAlign: "center" }]}>{label}</Text>
                </View>
              </View>
            </View>
          );
        })}
      </View>
      <Text style={bold("500", 11, 16.5, S[500])}>Installments are set by our team for your project. Each one opens after the one before it is paid.</Text>
    </View>
  );
}

const CASH = {
  pending: { line: "#ffd230", icon: "#fe9a00", iconFg: "#020618", chip: "#fef3c6", fg: "#7b3306", colors: ["#fff5e2", "#fffbeb", "#fffaf2"] },
  approved: { line: "#5ee9b5", icon: "#00bc7d", iconFg: "#fff", chip: "#d0fae5", fg: "#004f3b", colors: ["#d9f8ea", "#ecfdf5", "#f3fdfa"] },
  rejected: { line: "#ffa1ad", icon: "#ff2056", iconFg: "#fff", chip: "#ffe4e6", fg: "#8b0836", colors: ["#fff1f2", "#fff1f2"] },
};

export function CashRequests({ requests, onCancel, onNewOtp, busy }) {
  if (!requests?.length) return null;
  return (
    <View style={{ gap: 12 }}>
      <Title>Cash Payment Requests Status</Title>
      {requests.map((r) => <CashRequest key={r._id} request={r} busy={busy} onCancel={() => onCancel(r._id)} onNewOtp={() => onNewOtp(r._id)} />)}
    </View>
  );
}

function CashRequest({ request: r, onCancel, onNewOtp, busy }) {
  const pending = PENDING_CASH.includes(r.status);
  const otp = r.status === "pending_otp";
  const approved = r.status === "approved";
  const byContractor = r.collectedBy === "contractor";
  const c = CASH[pending ? "pending" : approved ? "approved" : "rejected"];
  const title = otp
    ? "Cash Request — Give the OTP to Your Contractor"
    : pending
      ? "Cash Request Raised — Awaiting Office Confirmation"
      : approved
        ? byContractor ? "Cash Paid to Your Contractor" : "Cash Received & Added to Your Project"
        : "Cash Payment Request Declined";
  const state = otp ? "Waiting for contractor" : pending ? "Waiting for Office" : approved ? "Received" : r.status === "cancelled" ? "Cancelled" : "Declined";
  const cancel = <Text accessibilityRole="button" onPress={busy ? undefined : onCancel} style={{ fontSize: 12, fontWeight: "700", color: "#c70036", textDecorationLine: "underline" }}>Cancel request</Text>;
  return (
    <View style={[styles.card, { borderColor: c.line, overflow: "hidden", gap: 12 }]}>
      <LinearGradient colors={c.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={[styles.clock, { backgroundColor: c.icon }]}>
            <Clock size={20} strokeWidth={2.2} color={c.iconFg} />
          </View>
          <View style={{ flex: 1 }}>
            <Text heading style={[bold("900", 12, 16, S[900]), { letterSpacing: -0.3 }]}>{title}</Text>
            <Text style={[bold("700", 11, 16.5, S[500]), { marginTop: 2 }]}>Raised on: <Text style={{ fontSize: 11, fontWeight: "700", color: S[800] }}>{dateTime(r.createdAt)}</Text></Text>
          </View>
        </View>
        <View style={[styles.cashChip, { backgroundColor: c.chip, borderColor: c.line }]}>
          {pending ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: "#fe9a00" }} /> : null}
          <Text style={[bold("900", 10, 15, c.fg), { flexShrink: 1, letterSpacing: 0.5, textTransform: "uppercase" }]}>{state}</Text>
        </View>
      </View>

      <View style={styles.cashFacts}>
        <View style={{ flex: 1 }}>
          <Text style={caps}>Requested Cash Amount</Text>
          <Text heading={false} style={bold("900", 14, 20, S[900])}>{fullMoney(r.amount)}</Text>
        </View>
        {r.receiptReference ? (
          <View style={{ flex: 1 }}>
            <Text style={caps}>Receipt</Text>
            <Text heading={false} style={bold("900", 12, 16, S[900])}>{r.receiptReference}</Text>
          </View>
        ) : null}
      </View>

      {otp && r.otp?.code ? (
        <View style={styles.otp}>
          <Text style={[caps, { letterSpacing: 0.5 }]}>Your cash OTP</Text>
          <Text selectable style={{ marginTop: 4, fontFamily: "monospace", fontSize: 34, lineHeight: 40, fontWeight: "900", letterSpacing: 12, color: S[900] }}>{r.otp.code}</Text>
          <Text style={[bold("500", 11, 16.5, S[500]), { marginTop: 8, textAlign: "center" }]}>
            Give this OTP to your contractor only when you hand over the {fullMoney(r.amount)} cash.{r.otp.expiresAt ? ` Valid until ${dateTime(r.otp.expiresAt)}.` : ""}
          </Text>
          <Text accessibilityRole="button" onPress={busy ? undefined : onNewOtp} style={[bold("700", 11, 16.5, "#bb4d00"), { marginTop: 4, paddingVertical: 4, textDecorationLine: "underline", opacity: busy ? 0.5 : 1 }]}>Generate a new OTP</Text>
        </View>
      ) : null}

      <View style={styles.cashText}>
        <Text style={bold("500", 12, 19.5, S[700])}>
          {otp ? (
            <>You will pay <B>{fullMoney(r.amount)}</B> in cash to your contractor. They enter your OTP in their app to confirm, and it counts as paid straight away.  {cancel}</>
          ) : pending ? (
            <>You raised a cash payment request on <B>{dateTime(r.createdAt)}</B> for <B>{fullMoney(r.amount)}</B>. Once you have handed the cash to our office, an admin will confirm receipt here.  {cancel}</>
          ) : approved ? (
            <>
              {byContractor ? "Your contractor confirmed receiving" : "Our office confirmed receipt of"} <B>{fullMoney(r.amount)}</B> on <B>{dateTime(r.adminApprovedAt || r.contractorApprovedAt)}</B>.{" "}
              {byContractor ? "It now counts as paid for your project." : "It is now held for your project and will be paid to the contractor stage by stage."}
            </>
          ) : r.status === "cancelled" ? (
            "You cancelled this request."
          ) : (
            `Our office could not confirm this cash payment.${r.rejectionReason ? ` Reason: ${r.rejectionReason}` : ""}`
          )}
        </Text>
      </View>
    </View>
  );
}

/** Released, held and pending amounts add up to the agreed project price. */
export function MoneyBar({ project }) {
  const agreed = n(project.agreedValue);
  const released = n(project.releasedAmount);
  const refunded = n(project.refundedAmount);
  const funded = n(project.fundedAmount);
  const retention = n(project.retentionHeld);
  const held = Math.max(0, funded - released - refunded);
  const pending = Math.max(0, agreed - funded);
  const figures = [["Paid to contractor", released, "#00bc7d"], ["Held by the platform", held, "#fe9a00"]];
  if (pending > 0.005) figures.push(["Still to pay", pending, S[300]]);
  if (refunded > 0.005) figures.push(["Returned to customer", refunded, "#ff2056"]);
  return (
    <View style={[styles.card, { borderRadius: 14, gap: 14 }]}>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
        <Text heading={false} style={[bold("900", 11, 16.5, S[400]), { flexShrink: 1, letterSpacing: 0.55, textTransform: "uppercase" }]}>Agreed Project Total</Text>
        <Text heading={false} style={bold("900", 20, 28, S[900])}>{fullMoney(agreed)}</Text>
      </View>
      <View style={styles.money}>
        {[[released, "#00bc7d"], [held, "#fe9a00"], [pending, S[200]]].map(([value, color], i) =>
          value > 0.005 && agreed > 0 ? <View key={i} style={{ height: "100%", borderRadius: 999, backgroundColor: color, width: `${Math.min(100, (value / agreed) * 100)}%` }} /> : null,
        )}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 12 }}>
        {figures.map(([label, value, color]) => (
          <View key={label} style={{ width: "50%", paddingRight: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
              <Text style={[bold("700", 12, 16, S[500]), { flexShrink: 1 }]}>{label}</Text>
            </View>
            <Text heading={false} style={[bold("900", 14, 20, S[900]), { marginTop: 2 }]}>{fullMoney(value)}</Text>
          </View>
        ))}
      </View>
      {retention > 0.005 ? (
        <View style={styles.retention}>
          <Text style={bold("500", 12, 19.5, "#7b3306")}>
            <Text style={{ fontSize: 12, fontWeight: "800", color: "#461901" }}>{fullMoney(retention)}</Text> is retained until defect liability expiry
            {project.retentionDueAt ? ` on ${new Date(project.retentionDueAt).toLocaleDateString("en-IN")}` : ""}, then paid to the contractor by our team.
          </Text>
        </View>
      ) : null}
      {held > 0.005 ? (
        <Text style={bold("500", 11, 17.9, S[500])}>Everything you pay goes to SMS Pro first. Our team pays the contractor stage by stage, only after you approve each completed stage.</Text>
      ) : null}
    </View>
  );
}

const STAGE = {
  pending: ["Not started", "gray"],
  in_progress: ["Under way", "blue"],
  submitted_for_approval: ["Waiting for your approval", "amber"],
  approved: ["Approved · payout in progress", "emerald"],
  payment_released: ["Paid", "emerald"],
  rejected: ["Sent back", "rose"],
  skipped: ["Skipped", "gray"],
};

export function StageTimeline({ stages, activeId, onSelect }) {
  if (!stages.length)
    return (
      <View style={styles.noStages}>
        <Text style={[bold("600", 12, 16, S[500]), { textAlign: "center" }]}>No milestone stages defined.</Text>
      </View>
    );
  return (
    <View>
      {stages.map((s, index) => {
        const done = ["payment_released", "approved"].includes(s.status);
        const active = String(s._id) === String(activeId);
        const [label, tone] = STAGE[s.status] || [s.status, "slate"];
        const waiting = s.status === "submitted_for_approval";
        return (
          <View key={s._id} style={{ flexDirection: "row", gap: 16 }}>
            <View style={{ alignItems: "center", width: 28 }}>
              <View style={[styles.stageDot, { backgroundColor: done ? "#00bc7d" : waiting ? "#fe9a00" : s.status === "in_progress" ? "rgba(254,154,0,0.8)" : S[200] }]}>
                {done ? <Check size={16} strokeWidth={3} color="#fff" /> : <Text style={bold("900", 12, 16, waiting || s.status === "in_progress" ? "#fff" : S[500])}>{s.sequence}</Text>}
              </View>
              {index < stages.length - 1 ? <View style={{ width: 2, flex: 1, marginVertical: 4, backgroundColor: "rgba(226,232,240,0.8)" }} /> : null}
            </View>
            <Pressable key={String(active)} accessibilityRole="button" accessibilityState={{ expanded: active }} onPress={() => onSelect(s)} style={[styles.stage, active && { borderColor: "#ffb900", backgroundColor: "#fffdf5" }]}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                <View style={{ flexShrink: 1 }}>
                  <Text heading={false} numberOfLines={1} style={bold("800", 14, 20, S[900])}>{s.name}</Text>
                  {s.isRetention ? <Text style={[bold("700", 12, 16, "#bb4d00"), { marginTop: 2 }]}>Defect Liability Retention Release</Text> : null}
                </View>
                <Badge tone={tone} ring textStyle={{ fontSize: 10.5, lineHeight: 15.75 }}>{label}</Badge>
              </View>
              <View style={{ marginTop: 8, flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 4 }}>
                <Text style={bold("800", 12, 16, S[900])}>{fullMoney(s.amount)}</Text>
                {s.percentage != null ? <Text style={bold("500", 12, 16, S[500])}>· {s.percentage}% of project</Text> : null}
                {s.targetDate ? <Text style={bold("500", 12, 16, S[500])}>· Target {shortDate(s.targetDate)}</Text> : null}
              </View>
              {s.status === "payment_released" && s.releasedAmount != null ? (
                <View style={{ marginTop: 8, alignSelf: "flex-start", borderRadius: 10, backgroundColor: "#ecfdf5", paddingHorizontal: 10, paddingVertical: 4 }}>
                  <Text style={bold("800", 12, 16, "#009966")}>✓ {fullMoney(s.releasedAmount)} Released to Contractor{n(s.retainedAmount) > 0 ? ` · ${fullMoney(s.retainedAmount)} in Retention` : ""}</Text>
                </View>
              ) : null}
              {s.status === "rejected" && s.rejectionReason ? (
                <View style={{ marginTop: 8, borderRadius: 10, borderWidth: 1, borderColor: "#ffe4e6", backgroundColor: "#fff1f2", paddingHorizontal: 10, paddingVertical: 6 }}>
                  <Text style={bold("700", 12, 16, "#c70036")}>Correction Requested: {s.rejectionReason}</Text>
                </View>
              ) : null}
              {s.status === "in_progress" && n(s.progressPercent) > 0 ? (
                <View style={{ marginTop: 12, gap: 4 }}>
                  <Bar height={6} percent={s.progressPercent} color="#fe9a00" />
                  <Text style={bold("700", 11, 16.5, "#bb4d00")}>{s.progressPercent}% work completed</Text>
                </View>
              ) : null}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

export function StagePanel({ stage, busy, onHold, onApprove, onReject }) {
  const sent = stage.submissions?.[0];
  return (
    <View style={[styles.card, { borderRadius: 14, padding: 18, gap: 14 }]}>
      <View>
        <Text heading style={bold("800", 14, 20, S[900])}>{stage.name}</Text>
        {stage.description ? <Text style={[bold("500", 12, 19.5, S[600]), { marginTop: 4 }]}>{stage.description}</Text> : null}
      </View>
      {sent ? (
        <View style={styles.evidence}>
          <Text style={bold("700", 11, 16.5, S[400])}>Submitted {dateTime(sent.createdAt)}{sent.attempt > 1 ? ` · Attempt ${sent.attempt}` : ""}</Text>
          {sent.notes ? <Text style={bold("500", 12, 19.5, S[700])}>{`"${sent.notes}"`}</Text> : null}
          <PhotoTiles photos={sent.photos} radius={14} onOpen={openUrl} />
        </View>
      ) : (
        <Text style={bold("500", 12, 16, S[400])}>No work evidence submitted for this stage yet.</Text>
      )}
      {stage.status !== "submitted_for_approval" ? null : onHold ? (
        <View style={{ borderRadius: 24, backgroundColor: "#fffbeb", padding: 12 }}>
          <Text style={bold("600", 12, 16, "#973c00")}>Project is on hold — approvals are temporarily paused.</Text>
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: 12, paddingTop: 8 }}>
          <GradientButton title="Approve Stage" colors={["#00bc7d", "#009966"]} disabled={busy} onPress={onApprove} style={{ flex: 1 }} />
          <Pressable accessibilityRole="button" disabled={busy} onPress={onReject} style={[styles.decide, { backgroundColor: S[100], borderWidth: 1, borderColor: S[200] }, busy && { opacity: 0.5 }]}>
            <Text style={bold("800", 12, 16, S[700])}>Request Correction</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", padding: 16, ...SHADOW.xs },
  onlineOnly: { borderRadius: 999, borderWidth: 1, borderColor: S[200], backgroundColor: S[100], paddingHorizontal: 10, paddingVertical: 2 },
  due: { borderRadius: 14, borderWidth: 1, borderColor: "#dbeafe", backgroundColor: "#fff", padding: 14, ...SHADOW["2xs"] },
  mode: { flex: 1, alignItems: "center", borderRadius: 14, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", paddingHorizontal: 12, paddingVertical: 10 },
  hint: { borderRadius: 14, borderWidth: 1, borderColor: "rgba(226,232,240,0.7)", backgroundColor: "rgba(255,255,255,0.8)", padding: 12 },
  amount: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 14, borderWidth: 1, borderColor: "#bedbff", backgroundColor: "#fff", paddingHorizontal: 12 },
  pay: { alignItems: "center", borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12 },
  installment: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  dot: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  state: { marginTop: 2, borderRadius: 999, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 2 },
  clock: { width: 36, height: 36, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  cashChip: { maxWidth: "40%", flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4 },
  cashFacts: { flexDirection: "row", gap: 8, borderRadius: 14, borderWidth: 1, borderColor: "rgba(226,232,240,0.8)", backgroundColor: "rgba(255,255,255,0.9)", padding: 12 },
  otp: { alignItems: "center", borderRadius: 14, borderWidth: 2, borderStyle: "dashed", borderColor: "#ffb900", backgroundColor: "#fff", padding: 16 },
  cashText: { borderRadius: 10, borderWidth: 1, borderColor: "rgba(226,232,240,0.5)", backgroundColor: "rgba(255,255,255,0.5)", padding: 10 },
  money: { flexDirection: "row", height: 12, padding: 2, borderRadius: 999, overflow: "hidden", backgroundColor: S[100] },
  retention: { borderRadius: 10, borderWidth: 1, borderColor: "rgba(254,230,133,0.6)", backgroundColor: "rgba(255,251,235,0.8)", padding: 10 },
  noStages: { borderRadius: 14, borderWidth: 1, borderStyle: "dashed", borderColor: S[300], backgroundColor: "#fff", padding: 20 },
  stageDot: { marginTop: 16, width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  stage: { flex: 1, marginBottom: 12, borderRadius: 14, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", padding: 14, ...SHADOW["2xs"] },
  evidence: { gap: 12, borderRadius: 24, borderWidth: 1, borderColor: S[200], backgroundColor: "rgba(248,250,252,0.7)", padding: 16 },
  decide: { flex: 1, alignItems: "center", borderRadius: 24, paddingVertical: 12 },
});
