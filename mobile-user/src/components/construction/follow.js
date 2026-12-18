// Parts of the pages that follow a booking: quotation tables, the advance card, the AMC visit list
// (web AdvancePayCard.jsx, AmcQuoteView.jsx and the Block/Row helpers of the detail pages).
import { router } from "expo-router";
import { CalendarDays, CheckCircle2, ChevronRight, Clock, HardHat, Phone, Wallet } from "lucide-react-native";
import { Children, useState } from "react";
import { ActivityIndicator, Linking, Pressable, StyleSheet, TextInput, View } from "react-native";
import { fullMoney } from "../../api/construction";
import { Text, toast, useScopedFont } from "../ui";
import { Badge, Bones, ConPage, S, SHADOW, shortDate, TONE } from "./ui";

/** Where a booked site visit has got to. Web shared/format.js. */
export function siteVisitStatus(r) {
  if (r.payment?.status === "pending") return ["Payment pending", "amber"];
  if (r.payment?.status === "refunded") return ["Refunded", "slate"];
  if (r.contract?.status === "sent") return ["Contract ready", "amber"];
  if (r.contract?.status === "accepted") return ["Contract accepted", "emerald"];
  if (r.contract?.status === "rejected") return ["Contract declined", "slate"];
  switch (r.visit?.stage) {
    case "on_the_way": return ["Contractor on the way", "blue"];
    case "arrived": return ["Visit in progress", "blue"];
    case "report_submitted": return ["Visit complete", "emerald"];
    case "assigned": return ["Contractor assigned", "emerald"];
    default:
      return [r.dispatchState === "awaiting_admin" || r.dispatch?.state === "awaiting_admin" ? "Assigning a contractor" : "Finding a contractor", "amber"];
  }
}

export const call = (phone) => Linking.openURL(`tel:${phone}`).catch(() => toast.error("Could not open the dialer"));
export const openUrl = (url) => Linking.openURL(url).catch(() => toast.error("Could not open this file"));

/** Detail page shell: loading bones, then "not found", then the page. */
export function DetailPage({ title, subtitle, backTo, loading, missing, onRefresh, refreshing, children, ...rest }) {
  return (
    <ConPage title={title} subtitle={subtitle} backTo={backTo} nav={false} onRefresh={onRefresh} refreshing={refreshing} contentStyle={{ paddingTop: 20, gap: 16 }} {...rest}>
      {loading ? <Bones height={112} /> : missing ? <Text style={styles.missing}>{missing}</Text> : children}
    </ConPage>
  );
}

export const BlockTitle = ({ children, style }) => <Text style={[styles.blockTitle, style]}>{children}</Text>;

export function Block({ title, children, style }) {
  return (
    <View style={[styles.card, style]}>
      {title ? <BlockTitle>{title}</BlockTitle> : null}
      <View style={title ? { marginTop: 8 } : null}>{children}</View>
    </View>
  );
}

/** Bordered table; a rule between the rows that are actually there. */
export function Table({ children, style }) {
  return (
    <View style={[styles.table, style]}>
      {Children.toArray(children).map((child, i) => (
        <View key={child.key ?? i} style={i ? styles.rule : null}>{child}</View>
      ))}
    </View>
  );
}

export function TableRow({ label, value, strong }) {
  return (
    <View style={styles.row}>
      <Text style={{ flexShrink: 1, fontSize: 14, lineHeight: 20, color: S[500] }}>{label}</Text>
      <Text heading={false} style={{ flexShrink: 1, textAlign: "right", fontSize: 14, lineHeight: 20, color: S[900], fontWeight: strong ? "900" : "400" }}>{value}</Text>
    </View>
  );
}

export const Para = ({ children, style }) => <Text style={[{ fontSize: 13, lineHeight: 21, color: S[700] }, style]}>{children}</Text>;

/** One-line coloured message with an optional icon. */
export function Note({ tone = "slate", icon: Icon, children }) {
  const fg = { emerald: "#006045", amber: "#973c00", slate: S[700] }[tone];
  return (
    <View style={[styles.note, { backgroundColor: TONE[tone].bg }]}>
      {Icon ? <Icon size={16} color={fg} style={{ marginTop: 2 }} /> : null}
      <Text style={{ flex: 1, fontSize: 13, lineHeight: 19.5, fontWeight: "700", color: fg }}>{children}</Text>
    </View>
  );
}

/** Full-width rounded-lg button of the detail pages. */
export function WideButton({ title, onPress, color, fg = "#fff", line, busy, disabled, icon: Icon, tall, weight = "800", style }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={busy || disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.wide, { paddingVertical: tall ? 12 : 10, backgroundColor: color || "transparent" }, line && { borderWidth: 1, borderColor: line }, (busy || disabled) && { opacity: 0.5 }, pressed && { opacity: 0.85 }, style]}
    >
      {busy ? <ActivityIndicator size="small" color={fg} /> : Icon ? <Icon size={16} color={fg} /> : null}
      <Text heading={false} style={{ fontSize: 14, lineHeight: 20, fontWeight: weight, color: fg, textAlign: "center" }}>{title}</Text>
    </Pressable>
  );
}

export function Area({ style, height = 84, ...props }) {
  const font = useScopedFont("400");
  return <TextInput multiline placeholderTextColor="#757575" {...props} style={[styles.area, { height }, font, style]} />;
}

export function Contractor({ contractor, detail, size = 44, lines = 2 }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={[styles.hat, { width: size, height: size }]}>
        <HardHat size={20} color="#e17100" />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text heading={false} numberOfLines={lines} style={{ fontSize: 14, lineHeight: 19, fontWeight: "800", color: S[900] }}>{contractor.name}</Text>
        {detail ? <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, fontWeight: "500", color: S[500] }}>{detail}</Text> : null}
      </View>
      {contractor.phone ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Call ${contractor.name}`} onPress={() => call(contractor.phone)} style={styles.call}>
          <Phone size={14} color="#fff" />
          <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: "#fff" }}>Call</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Total price with its ringed status: top of a quotation or material request. */
export function TotalCard({ icon: Icon, label, amount, status, tone, detail }) {
  return (
    <View style={styles.card}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
        <View style={{ flexShrink: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {Icon ? <Icon size={16} color="#fe9a00" /> : null}
            <Text style={{ flexShrink: 1, fontSize: 13, lineHeight: 19.5, fontWeight: "800", color: S[500] }}>{label}</Text>
          </View>
          <Text heading={false} style={{ marginTop: 4, fontSize: 30, lineHeight: 34, fontWeight: "900", color: S[900] }}>{fullMoney(amount)}</Text>
        </View>
        <Badge tone={tone} ring style={{ paddingVertical: 4 }}>{status}</Badge>
      </View>
      <Text style={{ marginTop: 12, fontSize: 12, lineHeight: 18, fontWeight: "500", color: S[500] }}>{detail}</Text>
    </View>
  );
}

/** Accept, or say what should change and decline. `onDecline` resolves true when it went through. */
export function AnswerBar({ amount, color, busy, onAccept, onDecline }) {
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");
  if (!declining)
    return (
      <View style={{ flexDirection: "row", gap: 8 }}>
        <WideButton title="Decline" tall color="#fff" line={S[300]} fg={S[700]} weight="700" disabled={Boolean(busy)} onPress={() => setDeclining(true)} />
        <WideButton title={`Accept · ${fullMoney(amount)}`} tall color={color} busy={busy === "accept"} disabled={Boolean(busy)} onPress={onAccept} style={{ flex: 1 }} />
      </View>
    );
  return (
    <View style={[styles.card, { gap: 10 }]}>
      <Area value={note} onChangeText={setNote} placeholder="What would you like changed? (optional)" accessibilityLabel="What would you like changed?" />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <WideButton title="Back" line={S[300]} fg={S[700]} weight="700" disabled={Boolean(busy)} onPress={() => setDeclining(false)} style={{ flex: 1 }} />
        <WideButton
          title="Decline quotation"
          color={S[900]}
          weight="700"
          busy={busy === "decline"}
          disabled={Boolean(busy)}
          style={{ flex: 1 }}
          onPress={async () => {
            if (await onDecline(note.trim())) setDeclining(false);
          }}
        />
      </View>
    </View>
  );
}

/** White row of the booking lists. */
export function ListCard({ title, reference, status, tone, detail, icon: Icon, onPress }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.listCard, pressed && { backgroundColor: S[50] }]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <Text heading={false} numberOfLines={1} style={{ flexShrink: 1, fontSize: 14, lineHeight: 20, fontWeight: "800", color: S[900] }}>{title}</Text>
          <Text style={{ fontFamily: "monospace", fontSize: 11, lineHeight: 16.5, fontWeight: "700", color: S[400] }}>{reference}</Text>
        </View>
        <Badge tone={tone} style={{ marginTop: 8 }}>{status}</Badge>
        <View style={{ marginTop: 8, flexDirection: "row", alignItems: "center", gap: 4 }}>
          {Icon ? <Icon size={12} color={S[500]} /> : null}
          <Text style={{ flex: 1, fontSize: 12, lineHeight: 16, fontWeight: "500", color: S[500] }}>{detail}</Text>
        </View>
      </View>
      <ChevronRight size={16} color={S[400]} style={{ marginTop: 4 }} />
    </Pressable>
  );
}

/** After a quotation is accepted: wait for the contractor, then pay the advance. */
export function AdvancePayCard({ request, flavor }) {
  const contract = request?.contract;
  if (contract?.status !== "accepted" || contract.contractorConfirmation?.status === "declined") return null;
  const project = request.project;
  const quoted = Number(request.amc?.quote?.advanceAmount ?? contract.advanceAmount) || 0;
  if (!project)
    return (
      <PayBox icon={Clock} title="Waiting for the contractor to confirm" bg="#eff6ff" line="#bedbff" fg="#1c398e" textFg="#193cb8"
        text={`You accepted the quotation. As soon as the contractor confirms, you can pay your advance${quoted > 0 ? ` of ${fullMoney(quoted)}` : ""} here and the work starts.`} />
    );

  const advance = Number(project.advanceAmount ?? quoted) || 0;
  const remaining = Math.max(0, Math.round((advance - (Number(project.fundedAmount) || 0)) * 100) / 100);
  if (remaining > 0)
    return (
      <PayBox icon={Wallet} title="Pay your advance to start" bg="#fffbeb" line="#ffd230" width={2} fg="#7b3306" textFg="rgba(123,51,6,0.8)"
        text="The contractor has confirmed. Your advance is held safely and the work begins once it is paid.">
        <Text heading={false} style={{ marginTop: 8, fontSize: 26, lineHeight: 39, fontWeight: "900", color: "#461901" }}>{fullMoney(remaining)}</Text>
        <WideButton title={`Pay advance ${fullMoney(remaining)}`} tall color="#fe9a00" style={{ marginTop: 12 }} onPress={() => router.push(`${flavor.projectPath(project.id)}?tab=payments`)} />
      </PayBox>
    );
  return (
    <PayBox icon={CheckCircle2} title="Advance paid" bg="#ecfdf5" line="#a4f4cf" fg="#004f3b" textFg="#006045" text="Your project is under way.">
      <WideButton title="View project" color="#fff" line="#5ee9b5" fg="#006045" weight="700" style={{ marginTop: 12 }} onPress={() => router.push(flavor.projectPath(project.id))} />
    </PayBox>
  );
}

function PayBox({ icon: Icon, title, text, bg, line, width = 1, fg, textFg, children }) {
  return (
    <View style={{ borderRadius: 14, borderWidth: width, borderColor: line, backgroundColor: bg, padding: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon size={16} color={fg} />
        <Text heading={false} style={{ flex: 1, fontSize: 14, lineHeight: 21, fontWeight: "800", color: fg }}>{title}</Text>
      </View>
      <Text style={{ marginTop: 4, fontSize: 13, lineHeight: 21, color: textFg }}>{text}</Text>
      {children}
    </View>
  );
}

// ---------- AMC ----------

const VISIT_STATUS = {
  planned: ["Planned", S[100], S[700]],
  scheduled: ["Scheduled", "#eff6ff", "#1447e6"],
  completed: ["Done", "#ecfdf5", "#007a55"],
  cancelled: ["Cancelled", S[100], S[500]],
};

/** The visit dates of an AMC contract: tentative before it starts, real after. */
export function AmcVisitSchedule({ visits = [], planned = false, title = "Maintenance visits" }) {
  if (!visits.length) return null;
  const done = visits.filter((v) => v.status === "completed").length;
  return (
    <Block title={title}>
      <View style={{ flexDirection: "row", gap: 6, marginBottom: 8 }}>
        <CalendarDays size={14} color={S[500]} style={{ marginTop: 2 }} />
        <Text style={{ flex: 1, fontSize: 12, lineHeight: 18, fontWeight: "500", color: S[500] }}>
          {planned
            ? "Planned evenly across your plan. Dates are confirmed once the contractor starts, and we remind you before each visit."
            : `${done} of ${visits.length} visits done. We remind you the day before each visit.`}
        </Text>
      </View>
      <View style={{ gap: 6 }}>
        {visits.map((v) => {
          const late = v.overdue && v.status === "scheduled";
          const [label, bg, fg] = late ? ["Overdue", "#fef2f2", "#c10007"] : VISIT_STATUS[v.status] || VISIT_STATUS.scheduled;
          return (
            <View key={v.sequence} style={styles.visit}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8 }}>
                  <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: S[900] }}>Visit {v.sequence}</Text>
                  <Text style={{ fontSize: 14, lineHeight: 20, color: S[600] }}>{shortDate(v.dueDate)}</Text>
                  {v.rescheduled ? <Text style={{ fontSize: 11, color: "#bb4d00" }}>rescheduled</Text> : null}
                </View>
                <View style={[styles.chip, { backgroundColor: bg }]}>
                  {v.status === "completed" ? <CheckCircle2 size={12} color={fg} /> : null}
                  <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "700", color: fg }}>{v.started && v.status === "scheduled" ? "In progress" : label}</Text>
                </View>
              </View>
              {v.otp?.code ? (
                <View style={styles.otp}>
                  <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "800", letterSpacing: 0.5, color: "#bb4d00" }}>YOUR VISIT OTP</Text>
                  <Text selectable style={{ fontFamily: "monospace", fontSize: 24, lineHeight: 36, fontWeight: "900", letterSpacing: 7, color: S[900] }}>{v.otp.code}</Text>
                  <Text style={{ fontSize: 11, lineHeight: 16.5, color: S[500], textAlign: "center" }}>Tell this to the contractor when they arrive. It starts the visit.</Text>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </Block>
  );
}

/** The approved room-wise quotation: what was measured, what each costs, and how it is paid. */
export function AmcQuoteBreakdown({ quote }) {
  if (!quote) return null;
  return (
    <Block title={`${quote.serviceTypeName || "Maintenance"} · ${quote.durationMonths} months · ${quote.totalVisits} visits`}>
      <Table>
        {(quote.lines || []).map((l, i) => (
          <View key={i} style={styles.row}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "600", color: S[900] }}>{l.label || l.spaceType}</Text>
              <Text style={{ fontSize: 12, lineHeight: 18, color: S[500] }}>
                {l.label ? `${l.spaceType} · ` : ""}
                {l.areaSqft ? `${l.lengthFt && l.widthFt ? `${l.lengthFt} × ${l.widthFt} ft = ` : ""}${l.areaSqft} sq.ft` : `${fullMoney(l.unitPrice)} each`}
                {l.quantity > 1 ? ` × ${l.quantity}` : ""}
              </Text>
            </View>
            <Text heading={false} style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: S[900] }}>{fullMoney(l.amount)}</Text>
          </View>
        ))}
      </Table>
      <Table style={{ marginTop: 12 }}>
        <TableRow label="Subtotal" value={fullMoney(quote.subtotal)} />
        {quote.discount > 0 ? <TableRow label="Discount" value={`− ${fullMoney(quote.discount)}`} /> : null}
        <TableRow label="Total" value={fullMoney(quote.total)} strong />
        <TableRow label={quote.advancePercent >= 100 ? "Pay now (full advance)" : `Advance to start (${quote.advancePercent}%)`} value={fullMoney(quote.advanceAmount)} />
        {quote.balanceAmount > 0 ? <TableRow label="Balance, after all visits are done" value={fullMoney(quote.balanceAmount)} /> : null}
      </Table>
    </Block>
  );
}

const styles = StyleSheet.create({
  missing: { paddingVertical: 64, textAlign: "center", fontSize: 14, lineHeight: 20, color: S[500] },
  card: { borderRadius: 14, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", padding: 16 },
  blockTitle: { fontSize: 11, lineHeight: 16.5, fontWeight: "800", letterSpacing: 0.275, textTransform: "uppercase", color: S[400] },
  table: { borderRadius: 10, borderWidth: 1, borderColor: S[200], overflow: "hidden" },
  rule: { borderTopWidth: 1, borderTopColor: S[100] },
  row: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 16, paddingHorizontal: 12, paddingVertical: 10 },
  note: { flexDirection: "row", alignItems: "flex-start", gap: 6, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12 },
  wide: { minHeight: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 10, paddingHorizontal: 16 },
  area: { borderRadius: 10, borderWidth: 1, borderColor: S[300], backgroundColor: "#fff", paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: S[900], textAlignVertical: "top" },
  hat: { borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "#fffbeb", borderWidth: 1, borderColor: "#fee685" },
  call: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 10, backgroundColor: S[900], paddingHorizontal: 12, paddingVertical: 8 },
  listCard: { flexDirection: "row", alignItems: "flex-start", gap: 12, borderRadius: 14, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", padding: 14, ...SHADOW["2xs"] },
  visit: { borderRadius: 10, borderWidth: 1, borderColor: S[200], paddingHorizontal: 12, paddingVertical: 8, gap: 12 },
  chip: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  otp: { borderRadius: 10, borderWidth: 2, borderStyle: "dashed", borderColor: "#ffd230", backgroundColor: "#fffbeb", paddingHorizontal: 12, paddingVertical: 8, alignItems: "center" },
});
