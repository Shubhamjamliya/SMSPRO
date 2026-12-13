// Following a booking — shared by Construction and AMC (web construction/user/flavor.js):
// MySiteVisits.jsx, SiteVisitDetail.jsx (+ AdvancePayCard), MyQuotes.jsx, SiteQuotationDetail.jsx,
// MyMaterialRequests.jsx and MaterialRequestDetail.jsx.
import { useEffect, useMemo, useState } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Check, CheckCircle2, ClipboardList, Clock, FileSignature, HardHat, KeyRound, MapPin, Package, Phone, RefreshCw, Wallet } from "lucide-react-native";
import { Text, toast } from "../../components/ui";
import {
  Card,
  Chips,
  EmptyState,
  Field,
  KeyValue,
  ListRow,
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
import constructionApi, { flavorByKey, fullMoney } from "../../api/construction";

const TONE = {
  amber: { bg: "#FFFBEB", fg: "#78350F", border: "#FDE68A" },
  emerald: { bg: "#ECFDF5", fg: "#064E3B", border: "#A7F3D0" },
  blue: { bg: "#EFF6FF", fg: "#1E3A8A", border: "#BFDBFE" },
  slate: { bg: SLATE[100], fg: SLATE[800], border: SLATE[200] },
};

const STEPS = [
  { key: "assigned", label: "Contractor assigned" },
  { key: "on_the_way", label: "On the way" },
  { key: "arrived", label: "At your site" },
  { key: "report_submitted", label: "Visit complete" },
];

function headline(request) {
  if (request.payment?.status === "pending") return { title: "Payment pending", detail: "Your booking starts once the visiting fee is paid.", tone: "amber" };
  if (request.payment?.status === "refunded")
    return { title: "Visiting fee refunded", detail: "This booking has been closed and the fee returned to your wallet.", tone: "slate" };
  const c = request.contract;
  if (c?.status === "accepted") {
    return request.project
      ? { title: "Pay your advance to start", detail: "The contractor has confirmed. Pay the advance below and the work begins.", tone: "amber" }
      : { title: "Quotation accepted", detail: "Waiting for the contractor to confirm. You can pay your advance as soon as they do.", tone: "emerald" };
  }
  if (c?.status === "sent") return { title: "Your quotation is ready", detail: "Open the quotation to review the price and terms, then accept to go ahead.", tone: "amber" };
  if (c?.status === "cancelled")
    return {
      title: "Quotation cancelled",
      detail: c.responseNote ? `The office cancelled it: ${c.responseNote}.` : "The office cancelled this quotation. They may send a new one.",
      tone: "slate",
    };
  if (c?.status === "rejected") return { title: "Quotation declined", detail: "Our team will get in touch to talk it through.", tone: "slate" };
  switch (request.visit?.stage) {
    case "on_the_way":
      return { title: "Your contractor is on the way", detail: "Give them the OTP below when they reach your site.", tone: "blue" };
    case "arrived":
      return { title: "Your site is being measured", detail: "The contractor is at your site recording the details.", tone: "blue" };
    case "report_submitted":
      return { title: "Site visit complete", detail: "Our team is preparing your quotation from the contractor's report.", tone: "emerald" };
    case "assigned":
      return { title: "Contractor assigned", detail: "They will start their journey to your site shortly.", tone: "emerald" };
    default:
      return request.dispatchState === "awaiting_admin"
        ? { title: "Assigning a contractor", detail: "Our team is choosing the right contractor for your site visit.", tone: "amber" }
        : { title: "Finding a contractor", detail: "Your request has gone to contractors near you. We will tell you as soon as one accepts.", tone: "amber" };
  }
}

function Banner({ tone = "slate", title, detail }) {
  const t = TONE[tone] || TONE.slate;
  return (
    <View style={{ backgroundColor: t.bg, borderColor: t.border, borderWidth: 1, borderRadius: 14, padding: 14 }}>
      <Text style={{ fontSize: 15.5, fontWeight: "800", color: t.fg }}>{title}</Text>
      {detail ? <Text style={{ fontSize: 13, color: t.fg, opacity: 0.85, marginTop: 4 }}>{detail}</Text> : null}
    </View>
  );
}

function Stepper({ stage }) {
  const theme = useModuleTheme();
  const current = STEPS.findIndex((s) => s.key === stage);
  const finished = stage === "report_submitted";
  return (
    <View style={{ flexDirection: "row" }}>
      {STEPS.map((step, i) => {
        const done = i < current || finished;
        const active = i === current && !finished;
        return (
          <View key={step.key} style={{ flex: 1, alignItems: "center" }}>
            <View
              style={[
                styles.stepDot,
                done && { backgroundColor: theme.primary },
                active && { backgroundColor: "#fff", borderWidth: 2, borderColor: theme.primary },
              ]}
            >
              {done ? <Check size={13} color="#fff" /> : <Text style={{ fontSize: 11, fontWeight: "700", color: active ? theme.primary : SLATE[400] }}>{i + 1}</Text>}
            </View>
            <Text style={{ marginTop: 6, fontSize: 10, fontWeight: "700", textAlign: "center", color: done || active ? SLATE[800] : SLATE[400] }}>
              {step.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function ContractorCard({ contractor, footer }) {
  const theme = useModuleTheme();
  if (!contractor) return null;
  return (
    <Card style={{ marginTop: 14 }}>
      <Text style={styles.eyebrow}>YOUR CONTRACTOR</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 8 }}>
        <View style={[styles.icon, { backgroundColor: `${theme.primary}18` }]}>
          <HardHat size={20} color={theme.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontWeight: "800", color: SLATE[900] }}>{contractor.name}</Text>
          {contractor.owner ? <Text style={styles.small}>{contractor.owner}</Text> : null}
        </View>
        {contractor.phone ? (
          <Pressable onPress={() => Linking.openURL(`tel:${contractor.phone}`)} style={styles.callBtn}>
            <Phone size={13} color="#fff" />
            <Text style={{ color: "#fff", fontSize: 12, fontWeight: "700" }}>Call</Text>
          </Pressable>
        ) : null}
      </View>
      {footer}
    </Card>
  );
}

/** After the customer accepted a quotation: wait for the contractor, then pay the advance on the project. */
function AdvancePayCard({ request, flavor }) {
  const contract = request?.contract;
  if (contract?.status !== "accepted" || contract.contractorConfirmation?.status === "declined") return null;
  const project = request.project;
  const quoted = Number(request.amc?.quote?.advanceAmount ?? contract.advanceAmount) || 0;
  if (!project) {
    return (
      <View style={[styles.notice, { backgroundColor: "#EFF6FF", borderColor: "#BFDBFE" }]}>
        <View style={styles.inline}>
          <Clock size={15} color="#1E3A8A" />
          <Text style={{ fontSize: 14, fontWeight: "800", color: "#1E3A8A" }}>Waiting for the contractor to confirm</Text>
        </View>
        <Text style={{ fontSize: 13, color: "#1E40AF", marginTop: 4 }}>
          You accepted the quotation. As soon as the contractor confirms, you can pay your advance{quoted > 0 ? ` of ${fullMoney(quoted)}` : ""} here and the work starts.
        </Text>
      </View>
    );
  }
  const advance = Number(project.advanceAmount ?? quoted ?? project.agreedValue) || 0;
  const remaining = Math.max(0, Math.round((advance - (Number(project.fundedAmount) || 0)) * 100) / 100);
  if (remaining > 0) {
    return (
      <View style={[styles.notice, { backgroundColor: "#FFFBEB", borderColor: "#FCD34D", borderWidth: 2 }]}>
        <View style={styles.inline}>
          <Wallet size={15} color="#78350F" />
          <Text style={{ fontSize: 14, fontWeight: "800", color: "#78350F" }}>Pay your advance to start</Text>
        </View>
        <Text style={{ fontSize: 13, color: "#92400E", marginTop: 4 }}>
          The contractor has confirmed. Your advance is held safely and the work begins once it is paid.
        </Text>
        <Text style={{ fontSize: 26, fontWeight: "800", color: "#451A03", marginTop: 6 }}>{fullMoney(remaining)}</Text>
        <PrimaryButton
          style={{ marginTop: 10 }}
          title={`Pay advance ${fullMoney(remaining)}`}
          onPress={() => router.push({ pathname: flavor.projectPath(project.id), params: { tab: "payments" } })}
        />
      </View>
    );
  }
  return (
    <View style={[styles.notice, { backgroundColor: "#ECFDF5", borderColor: "#A7F3D0" }]}>
      <View style={styles.inline}>
        <CheckCircle2 size={15} color="#064E3B" />
        <Text style={{ fontSize: 14, fontWeight: "800", color: "#064E3B" }}>Advance paid</Text>
      </View>
      <Text style={{ fontSize: 13, color: "#065F46", marginTop: 4 }}>Your project is under way.</Text>
      <PrimaryButton variant="outline" style={{ marginTop: 10 }} title="View project" onPress={() => router.push(flavor.projectPath(project.id))} />
    </View>
  );
}

// ---------- Lists ----------

export function MySiteVisitsScreen({ flavorKey = "construction" }) {
  const flavor = flavorByKey(flavorKey);
  const { data, loading, refreshing, refresh } = useLoad(() => flavor.api.listMySiteVisits(), [flavorKey]);
  const rows = data || [];
  return (
    <Page title={flavorKey === "amc" ? "My AMCs" : "My site visits"} backTo={flavor.home} refreshing={refreshing} onRefresh={refresh}>
      {flavorKey === "amc" ? (
        <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
          <PrimaryButton variant="outline" style={{ flex: 1, height: 40 }} title="Quotations" onPress={() => router.push(flavor.quotes)} />
          <PrimaryButton variant="outline" style={{ flex: 1, height: 40 }} title="Projects" onPress={() => router.push(flavor.projects)} />
        </View>
      ) : null}
      {loading ? (
        <Loader />
      ) : rows.length ? (
        rows.map((v) => {
          const h = headline(v);
          return (
            <ListRow
              key={v.id}
              icon={ClipboardList}
              title={v.package?.name || titleCase(flavor.visitNoun)}
              subtitle={`${v.reference} · ${[v.site?.area, v.site?.city].filter(Boolean).join(", ")}`}
              onPress={() => router.push(flavor.visitPath(v.id))}
              badges={
                <>
                  <Pill tone={h.tone === "emerald" ? "green" : h.tone}>{h.title}</Pill>
                  <Pill>{formatDate(v.createdAt)}</Pill>
                </>
              }
            />
          );
        })
      ) : (
        <EmptyState
          icon={ClipboardList}
          title={`No ${flavor.visitNoun}s yet`}
          detail="Bookings you make show up here with their OTP and progress."
          action={<PrimaryButton title="Book now" onPress={() => router.dismissTo(flavor.home)} />}
        />
      )}
    </Page>
  );
}

export function MyQuotesScreen({ flavorKey = "construction" }) {
  const flavor = flavorByKey(flavorKey);
  const [filter, setFilter] = useState("all");
  const { data, loading, refreshing, refresh } = useLoad(async () => (await flavor.api.listMySiteVisits()).filter((v) => v.contract), [flavorKey]);
  const live = (v) => v.contract.status === "sent" && !v.contract.expired;
  const rows = useMemo(() => {
    const all = data || [];
    if (filter === "pending") return all.filter(live);
    if (filter === "accepted") return all.filter((v) => v.contract.status === "accepted");
    return all;
  }, [data, filter]);
  return (
    <Page title="My quotations" backTo={flavor.home} refreshing={refreshing} onRefresh={refresh}>
      <Chips
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: "All" },
          { value: "pending", label: "Awaiting answer" },
          { value: "accepted", label: "Accepted" },
        ]}
      />
      <View style={{ marginTop: 12 }}>
        {loading ? (
          <Loader />
        ) : rows.length ? (
          rows.map((v) => (
            <ListRow
              key={v.id}
              icon={FileSignature}
              title={v.package?.name || "Quotation"}
              subtitle={`${v.contract.number} · ${v.site?.city || ""}`}
              right={<Text style={{ fontSize: 14, fontWeight: "800", color: SLATE[900] }}>{fullMoney(v.contract.price)}</Text>}
              onPress={() => router.push(flavor.quotePath(v.id))}
              badges={<StatusPill status={v.contract.expired ? "expired" : v.contract.status} label={live(v) ? "Awaiting your answer" : undefined} />}
            />
          ))
        ) : (
          <EmptyState icon={FileSignature} title="No quotations yet" detail="Quotations arrive here after the site visit." />
        )}
      </View>
    </Page>
  );
}

// ---------- One booking ----------

export function SiteVisitDetailScreen({ flavorKey = "construction" }) {
  const { id } = useLocalSearchParams();
  const flavor = flavorByKey(flavorKey);
  const theme = useModuleTheme();
  const [busy, setBusy] = useState(false);
  const { data: request, setData, loading, reload, refreshing, refresh } = useLoad(() => flavor.api.getMySiteVisit(id), [id, flavorKey]);

  // The OTP appears and the stages move while this screen is open: keep it live.
  useEffect(() => {
    const t = setInterval(reload, 10000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const newOtp = async () => {
    setBusy(true);
    try {
      setData(await flavor.api.regenerateVisitOtp(id));
      toast.success("New OTP generated");
    } catch (e) {
      toast.error(e?.message || "That did not work. Please try again.");
      reload();
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Page title={flavor.visitTitle} backTo={flavor.visits}><Loader /></Page>;
  if (!request) {
    return (
      <Page title={flavor.visitTitle} backTo={flavor.visits}>
        <EmptyState title="We could not find this booking." />
      </Page>
    );
  }
  const info = headline(request);
  const visit = request.visit;
  const contract = request.contract;

  return (
    <Page
      title={flavor.visitTitle}
      subtitle={`${request.reference} · ${request.package?.name || ""}`}
      backTo={flavor.visits}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      <Banner {...info} />
      {visit ? (
        <Card style={{ marginTop: 14 }}>
          <Stepper stage={visit.stage} />
        </Card>
      ) : null}

      {visit?.stage === "on_the_way" ? (
        <Card style={{ marginTop: 14, borderWidth: 2, borderColor: theme.primary, alignItems: "center" }}>
          <View style={styles.inline}>
            <KeyRound size={16} color={theme.primary} />
            <Text style={{ fontSize: 13, fontWeight: "800", color: SLATE[700] }}>Your visit OTP</Text>
          </View>
          {visit.otp && !visit.otpLocked ? (
            <Text style={styles.otp}>{visit.otp}</Text>
          ) : (
            <Text style={{ marginTop: 8, fontSize: 13, fontWeight: "600", color: "#DC2626" }}>Too many wrong attempts — generate a new OTP.</Text>
          )}
          <Text style={[styles.small, { textAlign: "center" }]}>
            Only tell this to your contractor when they are at your site. It confirms that they really visited.
          </Text>
          <PrimaryButton
            variant="outline"
            style={{ marginTop: 10, height: 38 }}
            left={<RefreshCw size={14} color={SLATE[700]} />}
            title="Generate a new OTP"
            loading={busy}
            onPress={newOtp}
          />
        </Card>
      ) : null}

      <ContractorCard
        contractor={request.contractor}
        footer={
          visit?.startedAt || visit?.arrivedAt ? (
            <View style={{ borderTopWidth: 1, borderTopColor: SLATE[100], marginTop: 12, paddingTop: 10 }}>
              {visit.startedAt ? <Text style={styles.small}>Set off · {formatDate(visit.startedAt, true)}</Text> : null}
              {visit.arrivedAt ? <Text style={styles.small}>Reached your site · {formatDate(visit.arrivedAt, true)}</Text> : null}
              {visit.reportSubmittedAt ? <Text style={styles.small}>Report sent · {formatDate(visit.reportSubmittedAt, true)}</Text> : null}
            </View>
          ) : null
        }
      />

      {contract ? (
        <Card style={{ marginTop: 14, borderColor: contract.status === "sent" && !contract.expired ? theme.primary : SLATE[200] }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            <View>
              <View style={styles.inline}>
                <FileSignature size={15} color={theme.primary} />
                <Text style={{ fontSize: 15, fontWeight: "800", color: SLATE[900] }}>Quotation</Text>
              </View>
              <Text style={styles.small}>{contract.number}</Text>
            </View>
            <Text style={{ fontSize: 18, fontWeight: "800", color: SLATE[900] }}>{fullMoney(contract.price)}</Text>
          </View>
          <Text style={[styles.small, { fontWeight: "600" }]}>
            {contract.expired
              ? "Expired"
              : { sent: "Awaiting your answer", accepted: "You accepted this quotation", rejected: "You declined this quotation", cancelled: "Cancelled by the office" }[contract.status]}
            {contract.status === "sent" && !contract.expired && contract.validUntil ? ` · valid until ${formatDate(contract.validUntil)}` : ""}
          </Text>
          <PrimaryButton
            style={{ marginTop: 10, height: 44 }}
            title={contract.status === "sent" && !contract.expired ? "View quotation & respond" : "View quotation"}
            onPress={() => router.push(flavor.quotePath(request.id))}
          />
        </Card>
      ) : null}

      <AdvancePayCard request={request} flavor={flavor} />

      <Card style={{ marginTop: 14 }}>
        <Text style={styles.eyebrow}>YOUR BOOKING</Text>
        <View style={[styles.inline, { alignItems: "flex-start", marginTop: 8 }]}>
          <MapPin size={14} color={SLATE[400]} />
          <View style={{ flex: 1 }}>
            <Text style={styles.body}>{request.site?.address || [request.site?.area, request.site?.city].filter(Boolean).join(", ")}</Text>
            {request.site?.landmark ? <Text style={styles.small}>Landmark: {request.site.landmark}</Text> : null}
          </View>
        </View>
        <Text style={[styles.body, { marginTop: 6 }]}>
          {request.site?.totalBuiltUpArea > 0 ? `${Number(request.site.totalBuiltUpArea).toLocaleString("en-IN")} sq.ft · ` : ""}
          {request.package?.name} · ≈ {fullMoney(request.estimatedCost)}
        </Text>
        {request.visitingFee > 0 ? <Text style={styles.body}>Visiting fee paid: {fullMoney(request.visitingFee)}</Text> : null}
        <Text style={styles.small}>Booked {formatDate(request.createdAt, true)}</Text>
      </Card>
      <PrimaryButton variant="outline" style={{ marginTop: 14 }} title={`All my ${flavor.visitNoun}s`} onPress={() => router.dismissTo(flavor.visits)} />
    </Page>
  );
}

export function QuotationDetailScreen({ flavorKey = "construction" }) {
  const { id } = useLocalSearchParams();
  const flavor = flavorByKey(flavorKey);
  const theme = useModuleTheme();
  const [busy, setBusy] = useState("");
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");
  const { data: request, setData, loading, reload, refreshing, refresh } = useLoad(() => flavor.api.getMySiteVisit(id), [id, flavorKey]);

  const run = async (name, fn, success) => {
    setBusy(name);
    try {
      setData(await fn());
      toast.success(success);
      return true;
    } catch (e) {
      toast.error(e?.message || "That did not work. Please try again.");
      reload();
      return false;
    } finally {
      setBusy("");
    }
  };

  if (loading) return <Page title="Quotation" backTo={flavor.quotes}><Loader /></Page>;
  const contract = request?.contract;
  if (!contract) {
    return (
      <Page title="Quotation" backTo={flavor.quotes}>
        <EmptyState title="No quotation yet" detail="It arrives here after the site visit." />
      </Page>
    );
  }
  const canAnswer = contract.status === "sent" && !contract.expired;
  const report = request.visit?.report;
  const amcQuote = request.amc?.quote;
  const balance = Math.max(0, (contract.price || 0) - (contract.advanceAmount || 0));

  return (
    <Page
      title="Quotation"
      subtitle={`${contract.number} · ${request.package?.name || ""}`}
      backTo={flavor.quotes}
      refreshing={refreshing}
      onRefresh={refresh}
      footer={
        canAnswer && !declining ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <PrimaryButton variant="outline" style={{ flex: 1 }} title="Decline" disabled={Boolean(busy)} onPress={() => setDeclining(true)} />
            <PrimaryButton
              style={{ flex: 1.5 }}
              loading={busy === "accept"}
              title={`Accept · ${fullMoney(contract.price)}`}
              onPress={() => run("accept", () => flavor.api.acceptSiteVisitContract(id), "Accepted — waiting for the contractor to confirm")}
            />
          </View>
        ) : null
      }
    >
      <Card style={{ borderTopWidth: 3, borderTopColor: theme.primary }}>
        <Text style={styles.eyebrow}>QUOTED PRICE</Text>
        <Text style={{ fontSize: 28, fontWeight: "800", color: SLATE[900], marginTop: 4 }}>{fullMoney(contract.price)}</Text>
        <Text style={styles.small}>
          {contract.revision > 1 ? `Revision ${contract.revision} · ` : ""}Sent {contract.sentAt ? formatDate(contract.sentAt, true) : "—"}
          {canAnswer && contract.validUntil ? ` · valid until ${formatDate(contract.validUntil)}` : ""}
        </Text>
        <StatusPill status={contract.expired ? "expired" : contract.status} />
      </Card>

      {amcQuote?.lines?.length ? (
        <Section title={amcQuote.serviceTypeName || "What is quoted"}>
          <Card>
            {amcQuote.lines.map((l, i) => (
              <KeyValue
                key={i}
                label={`${l.label || l.spaceType || "Item"}${l.areaSqft ? ` · ${l.areaSqft} sq.ft` : ""}${l.quantity > 1 ? ` × ${l.quantity}` : ""}`}
                value={fullMoney(l.amount)}
              />
            ))}
            {amcQuote.discount ? <KeyValue label="Discount" value={`− ${fullMoney(amcQuote.discount)}`} tone="#047857" /> : null}
            <KeyValue strong label="Total" value={fullMoney(amcQuote.total)} />
            {amcQuote.totalVisits ? <Text style={styles.small}>{amcQuote.totalVisits} visits over {amcQuote.durationMonths} months</Text> : null}
          </Card>
        </Section>
      ) : null}

      <Section title="Price breakdown">
        <Card>
          <KeyValue label="Package estimate at booking" value={fullMoney(request.estimatedCost)} />
          <KeyValue strong label="Quoted price" value={fullMoney(contract.price)} />
          {contract.advanceAmount > 0 ? <KeyValue label="Advance to start work" value={fullMoney(contract.advanceAmount)} /> : null}
          {contract.advanceAmount > 0 ? <KeyValue label="Balance, paid in stages" value={fullMoney(balance)} /> : null}
          {request.visitingFee > 0 ? <KeyValue label="Visiting fee already paid" value={fullMoney(request.visitingFee)} /> : null}
          {contract.durationDays ? <KeyValue label="Estimated duration" value={`${contract.durationDays} days`} /> : null}
        </Card>
      </Section>

      {contract.scope && !request.amc ? (
        <Section title="Scope of work">
          <Card><Text style={styles.body}>{contract.scope}</Text></Card>
        </Section>
      ) : null}
      {contract.terms ? (
        <Section title="Terms">
          <Card><Text style={styles.body}>{contract.terms}</Text></Card>
        </Section>
      ) : null}

      {report ? (
        <Section title="From the site visit">
          <Card>
            {[
              ["Measurements", report.measurements],
              ["Site condition", report.siteCondition],
              ["Recommended scope", report.recommendedScope],
              ["Observations", report.observations],
            ]
              .filter(([, v]) => v)
              .map(([label, value]) => (
                <View key={label} style={{ marginBottom: 8 }}>
                  <Text style={styles.eyebrow}>{label.toUpperCase()}</Text>
                  <Text style={styles.body}>{value}</Text>
                </View>
              ))}
          </Card>
        </Section>
      ) : null}

      <ContractorCard
        contractor={request.contractor}
        footer={request.visit?.reportSubmittedAt ? <Text style={[styles.small, { marginTop: 8 }]}>Report sent {formatDate(request.visit.reportSubmittedAt, true)}</Text> : null}
      />

      {contract.status === "accepted" && (!contract.contractorConfirmation || contract.contractorConfirmation.status === "pending") ? (
        <Banner tone="emerald" title="Accepted" detail={`You accepted this quotation on ${formatDate(contract.respondedAt, true)}. Waiting for the contractor to confirm before work starts.`} />
      ) : null}
      {contract.status === "accepted" && contract.contractorConfirmation?.status === "declined" ? (
        <Banner tone="slate" title="Contractor could not take it on" detail="Our team will arrange another contractor and get in touch." />
      ) : null}
      {contract.status === "cancelled" ? (
        <Banner tone="slate" title="Cancelled" detail={`The office cancelled this quotation${contract.responseNote ? `: ${contract.responseNote}` : "."}`} />
      ) : null}
      {contract.status === "rejected" ? (
        <Banner
          tone="slate"
          title="Declined"
          detail={`You declined this quotation on ${formatDate(contract.respondedAt, true)}.${contract.responseNote ? ` “${contract.responseNote}”` : ""} Our team will get in touch.`}
        />
      ) : null}
      {contract.expired ? <Banner tone="slate" title="Expired" detail="This quotation is no longer valid. Our team can send a fresh one." /> : null}

      <AdvancePayCard request={request} flavor={flavor} />

      {declining ? (
        <Card style={{ marginTop: 14 }}>
          <Field label="Why are you declining? (optional)" value={note} onChangeText={setNote} multiline placeholder="Price, timeline, scope…" />
          <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
            <PrimaryButton variant="outline" style={{ flex: 1 }} title="Back" onPress={() => setDeclining(false)} />
            <PrimaryButton
              variant="dark"
              style={{ flex: 1.4 }}
              loading={busy === "decline"}
              title="Decline quotation"
              onPress={async () => {
                const ok = await run("decline", () => flavor.api.declineSiteVisitContract(id, note.trim()), "Quotation declined");
                if (ok) setDeclining(false);
              }}
            />
          </View>
        </Card>
      ) : null}

      <PrimaryButton variant="outline" style={{ marginTop: 14 }} title={`Open the ${flavor.visitNoun}`} onPress={() => router.push(flavor.visitPath(request.id))} />
    </Page>
  );
}

// ---------- Material requests ----------

const MATERIAL_STATUS = {
  new: "Waiting for a quote",
  quoted: "Quotation ready",
  accepted: "Accepted",
  rejected: "Declined",
  dispatched: "Dispatched",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export function MyMaterialRequestsScreen() {
  const { data, loading, refreshing, refresh } = useLoad(() => constructionApi.listMyMaterialRequests(), []);
  const rows = data || [];
  return (
    <Page title="My material requests" backTo="/construction/materials" refreshing={refreshing} onRefresh={refresh}>
      {loading ? (
        <Loader />
      ) : rows.length ? (
        rows.map((r) => (
          <ListRow
            key={r._id || r.id}
            icon={Package}
            title={r.reference || `${(r.items || []).length} item${(r.items || []).length === 1 ? "" : "s"}`}
            subtitle={`${(r.items || []).map((i) => i.name || i.materialName).filter(Boolean).slice(0, 3).join(", ")} · ${r.delivery?.city || ""}`}
            onPress={() => router.push(`/construction/material-requests/${r._id || r.id}`)}
            badges={
              <>
                <StatusPill status={r.status} label={MATERIAL_STATUS[r.status]} />
                <Pill>{formatDate(r.createdAt)}</Pill>
              </>
            }
          />
        ))
      ) : (
        <EmptyState
          icon={Package}
          title="No material requests yet"
          action={<PrimaryButton title="Browse materials" onPress={() => router.dismissTo("/construction/materials")} />}
        />
      )}
    </Page>
  );
}

export function MaterialRequestDetailScreen() {
  const { id } = useLocalSearchParams();
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const { data: request, setData, loading, reload, refreshing, refresh } = useLoad(() => constructionApi.getMyMaterialRequest(id), [id]);
  const answer = async (kind) => {
    setBusy(kind);
    try {
      setData(
        kind === "accept"
          ? await constructionApi.acceptMaterialQuotation(id, note.trim())
          : await constructionApi.rejectMaterialQuotation(id, note.trim()),
      );
      toast.success(kind === "accept" ? "Quotation accepted" : "Quotation declined");
    } catch (e) {
      toast.error(e?.message || "That did not work. Please try again.");
      reload();
    } finally {
      setBusy("");
    }
  };
  if (loading) return <Page title="Material request" backTo="/construction/material-requests"><Loader /></Page>;
  if (!request) return <Page title="Material request" backTo="/construction/material-requests"><EmptyState title="Request not found" /></Page>;
  const q = request.quotation;
  const canAnswer = q?.status === "sent" && !q.expired && request.status === "quoted";
  return (
    <Page title="Material request" subtitle={request.reference} backTo="/construction/material-requests" refreshing={refreshing} onRefresh={refresh}>
      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={{ fontSize: 15, fontWeight: "800", color: SLATE[900] }}>{MATERIAL_STATUS[request.status] || titleCase(request.status)}</Text>
          <StatusPill status={request.status} />
        </View>
        <Text style={styles.small}>Requested {formatDate(request.createdAt, true)}</Text>
      </Card>
      <Section title="Items">
        <Card>
          {(request.items || []).map((it, i) => (
            <KeyValue
              key={i}
              label={`${it.name || it.materialName || "Item"} × ${it.quantity} ${it.unit || ""}`}
              value={it.amount != null ? fullMoney(it.amount) : it.price != null ? fullMoney(it.price * it.quantity) : ""}
            />
          ))}
          {request.estimatedTotal != null ? <KeyValue strong label="Estimate at list rates" value={fullMoney(request.estimatedTotal)} /> : null}
        </Card>
      </Section>
      {q ? (
        <Section title="Quotation">
          <Card>
            <KeyValue label="Items" value={fullMoney(q.itemsTotal)} />
            {q.transportCharge ? <KeyValue label="Transport" value={fullMoney(q.transportCharge)} /> : null}
            {q.otherCharges ? <KeyValue label="Other charges" value={fullMoney(q.otherCharges)} /> : null}
            <KeyValue strong label="Total" value={fullMoney(q.grandTotal)} />
            {q.validUntil ? <Text style={styles.small}>Valid until {formatDate(q.validUntil)}</Text> : null}
            {q.notes ? <Text style={[styles.body, { marginTop: 6 }]}>{q.notes}</Text> : null}
            {q.responseNote ? <Text style={styles.small}>Your note: “{q.responseNote}”</Text> : null}
          </Card>
          {canAnswer ? (
            <>
              <Field label="Note (optional)" value={note} onChangeText={setNote} />
              <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                <PrimaryButton variant="outline" style={{ flex: 1 }} title="Decline" loading={busy === "reject"} disabled={Boolean(busy)} onPress={() => answer("reject")} />
                <PrimaryButton style={{ flex: 1.4 }} title={`Accept · ${fullMoney(q.grandTotal)}`} loading={busy === "accept"} disabled={Boolean(busy)} onPress={() => answer("accept")} />
              </View>
            </>
          ) : null}
        </Section>
      ) : (
        <View style={{ marginTop: 14 }}>
          <Banner tone="amber" title="Waiting for a quotation" detail="Our team is pricing your request with delivery charges." />
        </View>
      )}
      <Section title="Delivery">
        <Card>
          <Text style={styles.body}>
            {[request.delivery?.address, request.delivery?.landmark, request.delivery?.city, request.delivery?.state, request.delivery?.pincode]
              .filter(Boolean)
              .join(", ")}
          </Text>
          {request.notes ? <Text style={styles.small}>Notes: {request.notes}</Text> : null}
        </Card>
      </Section>
    </Page>
  );
}

const styles = StyleSheet.create({
  small: { fontSize: 12, color: SLATE[500], marginTop: 3 },
  body: { fontSize: 13, color: SLATE[700], lineHeight: 19 },
  eyebrow: { fontSize: 10.5, fontWeight: "800", letterSpacing: 0.8, color: SLATE[400] },
  inline: { flexDirection: "row", alignItems: "center", gap: 6 },
  icon: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  callBtn: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: SLATE[900], borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  stepDot: { width: 28, height: 28, borderRadius: 14, backgroundColor: SLATE[100], alignItems: "center", justifyContent: "center" },
  otp: { marginTop: 8, fontSize: 34, fontWeight: "800", letterSpacing: 10, color: SLATE[900] },
  notice: { borderWidth: 1, borderRadius: 14, padding: 14, marginTop: 14 },
});
