// Following a booking, shared by Construction and AMC (web construction/user/flavor.js):
// MySiteVisits.jsx, SiteVisitDetail.jsx, MyQuotes.jsx and SiteQuotationDetail.jsx.
import { router, useLocalSearchParams } from "expo-router";
import { Check, CheckCircle2, ChevronRight, ClipboardList, FileSignature, KeyRound, MapPin, RefreshCw, XCircle } from "lucide-react-native";
import { useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { flavorByKey, fullMoney } from "../../api/construction";
import {
  AdvancePayCard, AmcQuoteBreakdown, AmcVisitSchedule, AnswerBar, Block, BlockTitle, Contractor, DetailPage,
  ListCard, Note, openUrl, Para, siteVisitStatus, Table, TableRow, TotalCard, WideButton,
} from "../../components/construction/follow";
import CancelledNotice from "../../components/construction/CancelledNotice";
import { QuoteChanges, QuoteScope } from "../../components/construction/quoteParts";
import VideoCallCard from "../../components/construction/VideoCallCard";
import { Bones, ConPage, DarkButton, dateTime, EmptyState, num, PAD, plural, PRIMARY, S, SHADOW, shortDate, TONE } from "../../components/construction/ui";
import { errorMessage, useLoad } from "../../components/kit";
import { AppImage, Text, toast } from "../../components/ui";
import { NAV_CLEARANCE } from "../../components/shell/floating";
import useFocusReload from "../../hooks/useFocusReload";
import { goTo } from "../../navigation/back";

/** Booking list: header, then rows that are only drawn when scrolled to. */
export function BookingList({ title, subtitle, backTo, loading, boneHeight = 96, rows, keyOf, renderRow, gap = 10, top, empty, refreshing, onRefresh }) {
  const insets = useSafeAreaInsets();
  if (loading || !rows.length)
    return (
      <ConPage title={title} subtitle={subtitle} backTo={backTo} refreshing={refreshing} onRefresh={onRefresh} contentStyle={{ gap: 16 }}>
        {top || null}
        {loading ? <Bones height={boneHeight} /> : empty}
      </ConPage>
    );
  return (
    <ConPage
      title={title}
      subtitle={subtitle}
      backTo={backTo}
      list={
        <FlatList
          data={rows}
          keyExtractor={keyOf}
          renderItem={({ item }) => renderRow(item)}
          ListHeaderComponent={top ? <View style={{ marginBottom: 16 - gap }}>{top}</View> : null}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[PRIMARY]} />}
          contentContainerStyle={{ paddingHorizontal: PAD, paddingTop: 24, paddingBottom: insets.bottom + NAV_CLEARANCE, gap }}
        />
      }
    />
  );
}

export function MySiteVisitsScreen({ flavorKey }) {
  const flavor = flavorByKey(flavorKey);
  const { data, loading, refreshing, refresh, reload } = useLoad(() => flavor.api.listMySiteVisits(), [flavorKey]);
  useFocusReload(reload);
  const rows = data || [];
  return (
    <BookingList
      title="My Site Visits"
      subtitle={loading ? "Loading…" : plural(rows.length, "booking")}
      backTo={flavor.home}
      loading={loading}
      rows={rows}
      keyOf={(r) => String(r.id)}
      refreshing={refreshing}
      onRefresh={refresh}
      empty={
        <EmptyState
          icon={ClipboardList}
          title="No site visits yet"
          detail="Choose a residential or commercial package and book a site visit. You can follow it here."
          action={<DarkButton title="Browse packages" onPress={() => goTo(flavor.home)} />}
        />
      }
      renderRow={(r) => {
        const [status, tone] = siteVisitStatus(r);
        return (
          <ListCard
            title={r.package?.name}
            reference={r.reference}
            status={status}
            tone={tone}
            icon={MapPin}
            detail={`${r.site?.city || ""} · ≈ ${fullMoney(r.estimatedCost)} · ${shortDate(r.createdAt)}`}
            onPress={() => router.push(flavor.visitPath(r.id))}
          />
        );
      }}
    />
  );
}

// ---------- Quotations ----------

const FILTERS = [["live", "Pending"], ["accepted", "Accepted"], ["all", "All"]];
// A contract still waiting on the customer, unless its offer has lapsed.
const isLive = (v) => v.contract.status === "sent" && !v.contract.expired;
const QUOTE_TEXT = { sent: "Awaiting your answer", accepted: "Accepted", rejected: "Declined", cancelled: "Cancelled by the office" };

export function MyQuotesScreen({ flavorKey }) {
  const flavor = flavorByKey(flavorKey);
  const [filter, setFilter] = useState("live");
  const { data, loading, refreshing, refresh, reload, error } = useLoad(() => flavor.api.listMySiteVisits(), [flavorKey], { silent: true });
  useFocusReload(reload);
  const contracts = (data || []).filter((v) => v.contract);
  const live = contracts.filter(isLive);
  const rows = filter === "live" ? live : filter === "accepted" ? contracts.filter((v) => v.contract.status === "accepted") : contracts;
  const total = contracts.length;
  return (
    <BookingList
      title="My Quotations"
      subtitle={loading ? "Loading…" : live.length ? `${plural(live.length, "quotation")} awaiting your decision` : `${total} total quotation${total === 1 ? "" : "s"} received`}
      backTo={flavor.home}
      loading={loading}
      boneHeight={128}
      rows={rows}
      gap={12}
      keyOf={(v) => String(v.id)}
      refreshing={refreshing}
      onRefresh={refresh}
      top={
        <View style={{ gap: 16 }}>
          <View style={styles.tabs}>
            {FILTERS.map(([value, label]) => (
              <Pressable key={`${value}-${filter === value}`} accessibilityRole="tab" accessibilityState={{ selected: filter === value }} onPress={() => setFilter(value)} style={[styles.tab, filter === value && styles.tabOn]}>
                <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "800", color: filter === value ? S[900] : S[600] }}>{label}</Text>
              </Pressable>
            ))}
          </View>
          {error ? (
            <Text style={styles.error}>{errorMessage(error, "Could not load your quotations")}</Text>
          ) : null}
        </View>
      }
      empty={
        <EmptyState
          icon={FileSignature}
          title={filter === "live" ? "No quotations pending" : "No quotations received"}
          detail={total ? "No quotations matched the selected filter." : "Book a package, a budget-friendly service, or a site visit to receive a quotation once the visit report is in."}
          action={total ? null : <DarkButton title="Browse services" onPress={() => goTo(flavor.home)} />}
        />
      }
      renderRow={(v) => <QuoteRow visit={v} onPress={() => router.push(flavor.quotePath(v.id))} />}
    />
  );
}

function QuoteRow({ visit: v, onPress }) {
  const c = v.contract;
  const live = isLive(v);
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.quote, live && { borderColor: "#ffd230" }, pressed && { backgroundColor: S[50] }]}>
      <View style={styles.quoteIcon}>
        <FileSignature size={20} color="#e17100" />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text heading={false} numberOfLines={2} style={{ fontSize: 14, lineHeight: 19.25, fontWeight: "900", color: S[900] }}>{v.package?.name} · site visit contract</Text>
        <Text style={{ marginTop: 2, fontSize: 11, lineHeight: 16.5, fontWeight: "500", color: S[500] }}>
          {c.number} · {v.site?.city}
          {c.sentAt ? ` · Sent ${shortDate(c.sentAt)}` : ""}
        </Text>
        <Text style={{ marginTop: 4, fontSize: 11, lineHeight: 16.5, fontWeight: "700", color: live ? "#bb4d00" : c.status === "accepted" ? "#007a55" : S[600] }}>
          {c.expired ? "Expired" : QUOTE_TEXT[c.status] || c.status}
          {live && c.validUntil ? <Text style={{ fontSize: 11, fontWeight: "600", color: "#bb4d00" }}>  · Valid until {shortDate(c.validUntil)}</Text> : null}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text heading={false} style={{ fontSize: 14, lineHeight: 20, fontWeight: "900", color: S[900] }}>{fullMoney(c.price)}</Text>
        <ChevronRight size={16} color={S[400]} style={{ marginTop: 2 }} />
      </View>
    </Pressable>
  );
}

// ---------- One booking ----------

/** Answering calls return the updated booking; a failed one reloads what the server really has. */
function useAnswer(setData, reload) {
  const [busy, setBusy] = useState("");
  const run = async (name, fn, success) => {
    if (busy) return false;
    setBusy(name);
    try {
      const next = await fn();
      if (next) setData(next);
      if (success) toast.success(success);
      return true;
    } catch (error) {
      toast.error(errorMessage(error, "That did not work. Please try again."));
      await reload();
      return false;
    } finally {
      setBusy("");
    }
  };
  return [busy, run];
}
export { useAnswer };

const STEPS = [["assigned", "Contractor assigned"], ["on_the_way", "On the way"], ["arrived", "At your site"], ["report_submitted", "Visit complete"]];

/** [title, detail, tone] shown on top, from where the booking has got to. */
function headline(r) {
  if (r.payment?.status === "pending") return ["Payment pending", "Your booking starts once the visiting fee is paid.", "amber"];
  if (r.status === "lost" && r.payment?.status !== "refunded") return ["Booking cancelled", "This booking has been closed.", "slate"];
  if (r.payment?.status === "refunded") return ["Visiting fee refunded", "This booking has been closed and the fee returned to your wallet.", "slate"];
  const c = r.contract;
  if (c?.status === "accepted")
    return r.project
      ? ["Pay your advance to start", "The contractor has confirmed. Pay the advance below and the work begins.", "amber"]
      : ["Quotation accepted", "Waiting for the contractor to confirm. You can pay your advance as soon as they do.", "emerald"];
  if (c?.status === "sent") return ["Your quotation is ready", "Open the quotation to review the price and terms, then accept to go ahead.", "amber"];
  if (c?.status === "cancelled")
    return ["Quotation cancelled", c.responseNote ? `The office cancelled it: ${c.responseNote}.` : "The office cancelled this quotation. They may send a new one.", "slate"];
  if (c?.status === "rejected") return ["Quotation declined", "Our team will get in touch to talk it through.", "slate"];
  switch (r.visit?.stage) {
    case "on_the_way": return ["Your contractor is on the way", "Give them the OTP below when they reach your site.", "blue"];
    case "arrived": return ["Your site is being measured", "The contractor is at your site recording the details.", "blue"];
    case "report_submitted": return ["Site visit complete", "Our team is preparing your quotation from the contractor's report.", "emerald"];
    case "assigned": return ["Contractor assigned", "They will start their journey to your site shortly.", "emerald"];
    default:
      return r.dispatchState === "awaiting_admin"
        ? ["Assigning a contractor", "Our team is choosing the right contractor for your site visit.", "amber"]
        : ["Finding a contractor", "Your request has gone to contractors near you. We will tell you as soon as one accepts.", "amber"];
  }
}
const HEAD_FG = { amber: "#7b3306", emerald: "#004f3b", blue: "#1c398e", slate: S[800] };

function Stepper({ stage }) {
  const complete = stage === "report_submitted";
  const current = STEPS.findIndex(([key]) => key === stage);
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
      {STEPS.map(([key, label], i) => {
        const done = complete || i < current;
        const active = !complete && i === current;
        return (
          <View key={key} style={{ flex: 1, alignItems: "center" }}>
            {i ? <View style={[styles.stepLine, { backgroundColor: complete || i <= current ? "#fe9a00" : S[200] }]} /> : null}
            <View key={`${done}${active}`} style={[styles.step, done ? { backgroundColor: "#fe9a00" } : active ? { backgroundColor: "#fff", borderWidth: 2, borderColor: "#fe9a00" } : null]}>
              {done ? <Check size={14} color="#fff" /> : <Text style={{ fontSize: 11, fontWeight: "700", color: active ? "#e17100" : S[400] }}>{i + 1}</Text>}
            </View>
            <Text style={{ marginTop: 6, paddingHorizontal: 2, fontSize: 10, lineHeight: 12.5, fontWeight: "700", textAlign: "center", color: done || active ? S[800] : S[400] }}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

const siteArea = (site) => (site?.totalBuiltUpArea > 0 ? `${num(site.totalBuiltUpArea)} sq.ft · ` : "");
const line = { fontSize: 14, lineHeight: 20, color: S[600] };

export function SiteVisitDetailScreen({ flavorKey }) {
  const { id } = useLocalSearchParams();
  const flavor = flavorByKey(flavorKey);
  const { data: request, setData, loading, refreshing, refresh, reload } = useLoad(() => flavor.api.getMySiteVisit(id), [id, flavorKey]);
  // The OTP appears and the stages move while this screen is open: keep it live.
  useFocusReload(reload, 10000);
  const [busy, run] = useAnswer(setData, reload);
  const page = { title: "Site visit", backTo: flavor.visits, loading, refreshing, onRefresh: refresh };
  if (!request) return <DetailPage {...page} missing="We could not find this booking." />;

  const [title, detail, tone] = headline(request);
  const { visit, contract, site, contractor } = request;
  const answerable = contract?.status === "sent" && !contract.expired;
  return (
    <DetailPage {...page} loading={false} subtitle={`${request.reference} · ${request.package?.name || ""}`}>
      {request.cancellation ? (
        <CancelledNotice cancellation={request.cancellation} />
      ) : (
        <View style={{ borderRadius: 14, borderWidth: 1, borderColor: TONE[tone].line, backgroundColor: TONE[tone].bg, padding: 16 }}>
          <Text heading={false} style={{ fontSize: 16, lineHeight: 24, fontWeight: "800", color: HEAD_FG[tone] }}>{title}</Text>
          <Text style={{ marginTop: 4, fontSize: 13, lineHeight: 19.5, fontWeight: "500", color: HEAD_FG[tone], opacity: 0.8 }}>{detail}</Text>
        </View>
      )}

      {visit ? <Block><Stepper stage={visit.stage} /></Block> : null}

      {visit?.stage === "on_the_way" ? (
        <View style={styles.otp}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <KeyRound size={16} color="#fe9a00" />
            <Text style={{ fontSize: 13, lineHeight: 19.5, fontWeight: "800", color: S[700] }}>Your visit OTP</Text>
          </View>
          {visit.otp && !visit.otpLocked ? (
            <Text selectable style={styles.code}>{visit.otp}</Text>
          ) : (
            <Text style={{ marginTop: 8, fontSize: 14, lineHeight: 20, fontWeight: "600", color: "#e7000b", textAlign: "center" }}>Too many wrong attempts — generate a new OTP.</Text>
          )}
          <Text style={{ marginTop: 6, fontSize: 12, lineHeight: 18, fontWeight: "500", color: S[500], textAlign: "center" }}>
            Only tell this to your contractor when they are at your site. It confirms that they really visited.
          </Text>
          <DarkButton title="Generate a new OTP" icon={RefreshCw} small color="#fff" line={S[300]} fg={S[700]} busy={busy === "otp"} onPress={() => run("otp", () => flavor.api.regenerateVisitOtp(id), "New OTP generated")} style={{ marginTop: 12, paddingHorizontal: 12, paddingVertical: 6, minHeight: 32 }} />
        </View>
      ) : null}

      {/* Video call to the contractor while they are visiting (Construction only) */}
      {flavor.key === "construction" && contractor ? <VideoCallCard request={request} flavor={flavor} onChanged={reload} /> : null}

      {contractor ? (
        <Block title="Your contractor">
          <Contractor contractor={contractor} detail={contractor.owner} />
          {visit?.startedAt || visit?.arrivedAt ? (
            <View style={styles.times}>
              {visit.startedAt ? <Text style={styles.time}>Set off · {dateTime(visit.startedAt)}</Text> : null}
              {visit.arrivedAt ? <Text style={styles.time}>Reached your site · {dateTime(visit.arrivedAt)}</Text> : null}
              {visit.reportSubmittedAt ? <Text style={styles.time}>Report sent · {dateTime(visit.reportSubmittedAt)}</Text> : null}
            </View>
          ) : null}
        </Block>
      ) : null}

      {contract ? (
        <Block style={answerable ? { borderColor: "#ffd230" } : null}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
            <View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <FileSignature size={16} color="#fe9a00" />
                <Text heading={false} style={{ fontSize: 15, lineHeight: 22.5, fontWeight: "800", color: S[900] }}>Quotation</Text>
              </View>
              <Text style={{ marginTop: 2, fontFamily: "monospace", fontSize: 11, lineHeight: 16.5, fontWeight: "700", color: S[400] }}>{contract.number}</Text>
            </View>
            <Text heading={false} style={{ fontSize: 18, lineHeight: 28, fontWeight: "900", color: S[900] }}>{fullMoney(contract.price)}</Text>
          </View>
          <Text style={{ marginTop: 6, fontSize: 12, lineHeight: 16, fontWeight: "600", color: S[500] }}>
            {contract.expired ? "Expired" : { sent: "Awaiting your answer", accepted: "You accepted this quotation", rejected: "You declined this quotation", cancelled: "Cancelled by the office" }[contract.status]}
            {answerable && contract.validUntil ? ` · valid until ${shortDate(contract.validUntil)}` : ""}
          </Text>
          <WideButton title={answerable ? "View quotation & respond" : "View quotation"} color="#fe9a00" style={{ marginTop: 12 }} onPress={() => router.push(flavor.quotePath(request.id))} />
        </Block>
      ) : null}

      <AdvancePayCard request={request} flavor={flavor} />

      <Block title="Your booking">
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
            <MapPin size={14} color={S[400]} style={{ marginTop: 3 }} />
            <View style={{ flex: 1 }}>
              <Text style={line}>{site?.address || [site?.area, site?.city].filter(Boolean).join(", ")}</Text>
              {site?.landmark ? <Text style={{ fontSize: 12, lineHeight: 16, color: S[500] }}>Landmark: {site.landmark}</Text> : null}
            </View>
          </View>
          <Text style={line}>{siteArea(site)}{request.package?.name} · ≈ {fullMoney(request.estimatedCost)}</Text>
          {request.visitingFee > 0 ? <Text style={line}>Visiting fee paid: {fullMoney(request.visitingFee)}</Text> : null}
          <Text style={{ fontSize: 12, lineHeight: 16, color: S[400] }}>Booked {dateTime(request.createdAt)}</Text>
        </View>
      </Block>

      <WideButton title="All my site visits" line={S[300]} fg={S[700]} weight="700" onPress={() => goTo(flavor.visits)} />
    </DetailPage>
  );
}

// ---------- One quotation ----------

const QUOTE_STATUS = {
  sent: ["Awaiting your answer", "amber"],
  accepted: ["Accepted", "emerald"],
  awaiting_contractor: ["Awaiting contractor", "amber"],
  rejected: ["Declined", "slate"],
  cancelled: ["Cancelled", "slate"],
  expired: ["Expired", "slate"],
};
const COST_SECTIONS = [
  ["material", "Materials required"],
  ["composite", "Work items (materials and labour included)"],
  ["labour", "Labour"],
  ["other", "Equipment, transport and other"],
];
const yesNo = (v) => (v === true ? "Yes" : v === false ? "No" : "—");

export function QuotationDetailScreen({ flavorKey }) {
  const { id } = useLocalSearchParams();
  const flavor = flavorByKey(flavorKey);
  const { data: request, setData, loading, refreshing, refresh, reload } = useLoad(() => flavor.api.getMySiteVisit(id), [id, flavorKey]);
  useFocusReload(reload);
  const [busy, run] = useAnswer(setData, reload);
  const [downloading, setDownloading] = useState(false);
  const contract = request?.contract;
  const page = { title: "Quotation", backTo: flavor.quotes, loading, refreshing, onRefresh: refresh };
  if (!contract) return <DetailPage {...page} missing={request ? "The office has not sent a quotation for this booking yet." : "We could not find this quotation."} />;

  const confirmation = contract.contractorConfirmation?.status || "pending";
  const accepted = contract.status === "accepted";
  const state = contract.expired ? "expired" : accepted && confirmation === "pending" ? "awaiting_contractor" : contract.status;
  const [status, tone] = QUOTE_STATUS[state] || QUOTE_STATUS.sent;
  const canAnswer = contract.status === "sent" && !contract.expired;
  const { amc, site, contractor } = request;
  const advance = contract.advanceAmount > 0;
  const itemised = contract.lineItems?.length > 0;
  const lineGroups = COST_SECTIONS
    .map(([type, key]) => ({ key, lines: (contract.lineItems || []).filter((l) => (l.costType || "composite") === type) }))
    .filter((g) => g.lines.length);
  const downloadPdf = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await flavor.api.downloadSiteVisitQuotation(id, `${contract.number}.pdf`);
    } catch (error) {
      toast.error(errorMessage(error, "Could not download the quotation"));
    } finally {
      setDownloading(false);
    }
  };
  return (
    <DetailPage {...page} loading={false} subtitle={`${contract.number} · ${request.package?.name || ""}`}>
      <TotalCard
        icon={FileSignature}
        label="Total quoted price"
        amount={contract.price}
        status={status}
        tone={tone}
        detail={`${contract.revision > 1 ? `Revision ${contract.revision} · ` : ""}Sent ${dateTime(contract.sentAt)}${canAnswer && contract.validUntil ? ` · valid until ${shortDate(contract.validUntil)}` : ""}`}
      />

      <QuoteChanges changes={contract.changes} />

      {amc ? <AmcQuoteBreakdown quote={amc.quote} /> : null}
      {amc ? <AmcVisitSchedule visits={amc.visits} planned={amc.planned} /> : null}

      {itemised ? (
        <Block title="What is included">
          <View style={{ gap: 12 }}>
            {lineGroups.map((g) => (
              <View key={g.key}>
                <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "800", color: S[700] }}>{g.key}</Text>
                <View style={styles.lines}>
                  {g.lines.map((l, i) => (
                    <View key={i} style={[styles.lineItem, i ? { borderTopWidth: 1, borderTopColor: S[100] } : null]}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontSize: 13, lineHeight: 18, color: S[800] }}>
                          {l.description}
                          {l.specification ? <Text style={{ fontSize: 13, lineHeight: 18, color: S[500] }}> ({l.specification})</Text> : null}
                        </Text>
                        <Text style={{ fontSize: 12, lineHeight: 16, color: S[500] }}>{l.quantity} {l.unit} × {fullMoney(l.rate)}</Text>
                      </View>
                      <Text style={{ fontSize: 13, lineHeight: 18, fontWeight: "700", color: S[900] }}>{fullMoney(l.amount)}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </View>
        </Block>
      ) : null}

      {amc ? null : (
        <Block title="Price breakdown">
          <Table>
            {itemised ? (
              <>
                <TableRow label="Item total" value={fullMoney(contract.subtotal)} />
                {contract.discountAmount > 0 ? <TableRow label={`Discount (${contract.discountPercent}%)`} value={`− ${fullMoney(contract.discountAmount)}`} /> : null}
                {contract.contingencyAmount > 0 ? <TableRow label={`Contingency (${contract.contingencyPercent}%)`} value={fullMoney(contract.contingencyAmount)} /> : null}
                {contract.gstPercent > 0 ? <TableRow label={`GST (${contract.gstPercent}%)`} value={fullMoney(contract.gstAmount)} /> : null}
                <TableRow label="Total payable" strong value={fullMoney(contract.price)} />
              </>
            ) : (
              <>
                <TableRow label="Package estimate at booking" value={fullMoney(request.estimatedCost)} />
                <TableRow label="Quoted price" strong value={fullMoney(contract.price)} />
              </>
            )}
            {advance ? <TableRow label="Advance to start work" value={fullMoney(contract.advanceAmount)} /> : null}
            {advance && !itemised ? <TableRow label="Balance, paid in stages" value={fullMoney(Math.max(0, (contract.price || 0) - contract.advanceAmount))} /> : null}
            {request.visitingFee > 0 ? <TableRow label="Visiting fee already paid" value={fullMoney(request.visitingFee)} /> : null}
            {contract.durationDays ? <TableRow label="Estimated duration" value={`${contract.durationDays} days`} /> : null}
          </Table>
        </Block>
      )}

      {itemised && contract.stages?.length ? (
        <Block title="Payment schedule">
          <Table>
            {contract.stages.map((st, i) => (
              <TableRow key={i} label={`${i + 1}. ${st.name}${st.isAdvance ? " (advance)" : ""} · ${st.percentage}%`} value={fullMoney(st.amount)} />
            ))}
          </Table>
          <Text style={{ marginTop: 8, fontSize: 12, lineHeight: 16, color: S[500] }}>The advance starts the work. The rest is paid to the contractor stage by stage, only after you approve each one.</Text>
        </Block>
      ) : null}

      {/* The PDF is laid out for a construction quotation; an AMC quote's visits are not in it. */}
      {!amc && flavor.api.downloadSiteVisitQuotation ? (
        <WideButton title={downloading ? "Downloading…" : "Download quotation (PDF)"} line={S[200]} fg={S[800]} onPress={downloadPdf} />
      ) : null}
      {contract.scope && !amc ? <Block title="Scope of work"><Para>{contract.scope}</Para></Block> : null}
      <QuoteScope inclusions={contract.inclusions} exclusions={contract.exclusions} />
      <Block title="Terms"><Para>{contract.terms}</Para></Block>

      {request.visit?.report && !amc ? <Findings report={request.visit.report} /> : null}

      {contractor ? (
        <Block title="Prepared for your visit by">
          <Contractor contractor={contractor} size={40} lines={1} detail={request.visit?.reportSubmittedAt ? `Report sent ${dateTime(request.visit.reportSubmittedAt)}` : null} />
        </Block>
      ) : null}

      <Block title="Your booking">
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
            <MapPin size={14} color={S[400]} style={{ marginTop: 3 }} />
            <Text style={[line, { flex: 1 }]}>{[site?.area, site?.city].filter(Boolean).join(", ")}</Text>
          </View>
          <Text style={line}>{request.package?.name} · {siteArea(site)}ref {request.reference}</Text>
        </View>
        <Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.push(flavor.visitPath(request.id))} style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}>
          <ClipboardList size={14} color="#bb4d00" />
          <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "800", color: "#bb4d00" }}>View site visit</Text>
        </Pressable>
      </Block>

      <AdvancePayCard request={request} flavor={flavor} />

      {accepted && confirmation === "pending" ? (
        <Note tone="emerald" icon={CheckCircle2}>You accepted this quotation on {dateTime(contract.respondedAt)}. Waiting for the contractor to confirm before work starts.</Note>
      ) : null}
      {accepted && confirmation === "accepted" ? (
        <Note tone="emerald" icon={CheckCircle2}>The contractor confirmed — your project is live under the Projects tab. Fund it to get started.</Note>
      ) : null}
      {accepted && confirmation === "declined" ? <Note icon={XCircle}>The contractor was unable to take this on. Our team will follow up with you.</Note> : null}
      {contract.status === "cancelled" ? (
        <Note icon={XCircle}>The office cancelled this quotation{contract.responseNote ? `: ${contract.responseNote}` : "."} If it is sent again with changes you will be notified.</Note>
      ) : null}
      {contract.status === "rejected" ? (
        <Note icon={XCircle}>You declined this quotation on {dateTime(contract.respondedAt)}.{contract.responseNote ? ` “${contract.responseNote}”` : ""} Our team will get in touch.</Note>
      ) : null}
      {contract.expired ? <Note>This quotation has expired. Our team can send you a fresh one.</Note> : null}

      {canAnswer ? (
        <AnswerBar
          amount={contract.price}
          color="#fe9a00"
          busy={busy}
          onAccept={() => run("accept", () => flavor.api.acceptSiteVisitContract(id), confirmation === "accepted" ? "Accepted — your project is ready" : "Accepted — waiting for the contractor to confirm")}
          onDecline={(note) => run("decline", () => flavor.api.declineSiteVisitContract(id, note), "Quotation declined")}
        />
      ) : null}
    </DetailPage>
  );
}

function Findings({ report: r }) {
  const texts = [["Measurements", r.measurements], ["Site condition", r.siteCondition], ["Recommended scope", r.recommendedScope], ["Observations", r.observations]].filter(([, v]) => v);
  return (
    <Block title="Site visit findings">
      <Table>
        {r.plotAreaSqft ? <TableRow label="Plot area" value={`${r.plotAreaSqft} sq.ft`} /> : null}
        {r.builtUpAreaSqft ? <TableRow label="Built-up area" value={`${r.builtUpAreaSqft} sq.ft`} /> : null}
        {r.floorsPlanned ? <TableRow label="Floors planned" value={r.floorsPlanned} /> : null}
        {r.access ? <TableRow label="Site access" value={r.access[0].toUpperCase() + r.access.slice(1)} /> : null}
        <TableRow label="Water available" value={yesNo(r.waterAvailable)} />
        <TableRow label="Electricity available" value={yesNo(r.electricityAvailable)} />
        {r.estimatedDurationDays ? <TableRow label="Contractor's duration estimate" value={`${r.estimatedDurationDays} days`} /> : null}
      </Table>
      {texts.map(([label, value]) => (
        <View key={label} style={{ marginTop: 12 }}>
          <BlockTitle>{label}</BlockTitle>
          <Para style={{ marginTop: 2 }}>{value}</Para>
        </View>
      ))}
      {r.materials?.length ? <SiteMaterials materials={r.materials} /> : null}
      {r.photos?.length ? (
        <View style={{ marginTop: 12 }}>
          <BlockTitle style={{ marginBottom: 6 }}>Site photos</BlockTitle>
          <PhotoGrid urls={r.photos} />
        </View>
      ) : null}
    </Block>
  );
}

/** The contractor's materials, floor by floor, without prices; the whole-building list comes last. */
function SiteMaterials({ materials }) {
  const floors = [...new Set(materials.map((m) => m.floor || ""))].sort((a, b) => (a === "" ? 1 : b === "" ? -1 : 0));
  return (
    <View style={{ marginTop: 12 }}>
      <BlockTitle style={{ marginBottom: 6 }}>Materials the contractor listed</BlockTitle>
      {floors.map((floor) => (
        <View key={floor || "whole"} style={styles.floor}>
          <Text style={styles.floorName}>{floor || "Whole building"}</Text>
          {materials.filter((m) => (m.floor || "") === floor).map((m, i) => (
            <View key={i} style={styles.material}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 13, lineHeight: 18, fontWeight: "600", color: S[800] }}>{m.description}</Text>
                {m.notes ? <Text style={{ fontSize: 12, lineHeight: 16, color: S[500] }}>{m.notes}</Text> : null}
              </View>
              <Text style={{ fontSize: 13, lineHeight: 18, fontWeight: "600", color: S[700] }}>{m.quantity} {m.unit}</Text>
            </View>
          ))}
        </View>
      ))}
      <Text style={{ fontSize: 11, lineHeight: 16, color: S[400] }}>Prices are in your quotation above.</Text>
    </View>
  );
}

/** Three photos to a row; a tap opens the full picture. */
export function PhotoGrid({ urls, height = 80 }) {
  const rows = [];
  for (let i = 0; i < urls.length; i += 3) rows.push(urls.slice(i, i + 3));
  return (
    <View style={{ gap: 8 }}>
      {rows.map((row) => (
        <View key={row[0]} style={{ flexDirection: "row", gap: 8 }}>
          {[0, 1, 2].map((i) =>
            row[i] ? (
              <Pressable key={i} accessibilityRole="imagebutton" accessibilityLabel="Open photo" onPress={() => openUrl(row[i])} style={{ flex: 1, height, borderRadius: 10, borderWidth: 1, borderColor: S[200], overflow: "hidden" }}>
                <AppImage placeholderType="none" src={row[i]} width={300} contentFit="cover" style={{ width: "100%", height: "100%" }} />
              </Pressable>
            ) : (
              <View key={i} style={{ flex: 1 }} />
            ),
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: "row", gap: 4, padding: 4, borderRadius: 24, backgroundColor: "rgba(226,232,240,0.6)" },
  tab: { flex: 1, alignItems: "center", borderRadius: 14, paddingVertical: 8 },
  tabOn: { backgroundColor: "#fff", ...SHADOW.xs },
  error: { borderRadius: 24, overflow: "hidden", backgroundColor: "#fff1f2", paddingHorizontal: 16, paddingVertical: 12, fontSize: 12, lineHeight: 16, fontWeight: "600", color: "#c70036" },
  quote: { flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 14, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", padding: 16, ...SHADOW["2xs"] },
  quoteIcon: { width: 44, height: 44, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "#fffbeb", borderWidth: 1, borderColor: "#fee685" },
  step: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: S[100] },
  stepLine: { position: "absolute", right: "50%", top: 13, height: 2, width: "100%" },
  otp: { borderRadius: 14, borderWidth: 2, borderColor: "#ffb900", backgroundColor: "#fff", padding: 16, alignItems: "center" },
  code: { marginTop: 8, fontFamily: "monospace", fontSize: 34, lineHeight: 51, fontWeight: "900", letterSpacing: 12, color: S[900] },
  lines: { marginTop: 4, borderRadius: 8, borderWidth: 1, borderColor: S[200], overflow: "hidden" },
  lineItem: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12, paddingHorizontal: 12, paddingVertical: 8 },
  floor: { marginBottom: 8, borderRadius: 8, borderWidth: 1, borderColor: S[200], overflow: "hidden" },
  floorName: { backgroundColor: S[50], paddingHorizontal: 12, paddingVertical: 6, fontSize: 12, lineHeight: 16, fontWeight: "700", color: S[600] },
  material: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12, borderTopWidth: 1, borderTopColor: S[100], paddingHorizontal: 12, paddingVertical: 8 },
  times: { marginTop: 12, borderTopWidth: 1, borderTopColor: S[100], paddingTop: 12, gap: 4 },
  time: { fontSize: 12, lineHeight: 16, fontWeight: "500", color: S[500] },
});
