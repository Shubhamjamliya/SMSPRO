// Web MyMaterialRequests.jsx and MaterialRequestDetail.jsx.
import { router, useLocalSearchParams } from "expo-router";
import { CheckCircle2, Layers, MapPin, Truck, XCircle } from "lucide-react-native";
import { View } from "react-native";
import constructionApi, { fullMoney } from "../../api/construction";
import { AnswerBar, Block, DetailPage, ListCard, Note, Para, Table, TableRow, TotalCard, WideButton } from "../../components/construction/follow";
import { DarkButton, dateTime, EmptyState, plural, S, shortDate } from "../../components/construction/ui";
import { useLoad } from "../../components/kit";
import { Text } from "../../components/ui";
import useFocusReload from "../../hooks/useFocusReload";
import { goTo } from "../../navigation/back";
import { BookingList, useAnswer } from "./VisitScreens";

const STATUS = {
  new: ["Sent — awaiting review", "amber"],
  quoted: ["Quote ready — respond", "blue"],
  accepted: ["Accepted — preparing delivery", "emerald"],
  rejected: ["Quote declined", "slate"],
  dispatched: ["On the way", "blue"],
  delivered: ["Delivered", "emerald"],
  cancelled: ["Cancelled", "slate"],
};
const shortRef = (id) => `#${String(id).slice(-6).toUpperCase()}`;
const isQuoted = (r) => Boolean(r.quotation?.status && r.quotation.status !== "none");
const total = (r) => (isQuoted(r) ? r.quotation.grandTotal : r.estimatedTotal);

export function MyMaterialRequestsScreen() {
  const { data, loading, refreshing, refresh, reload } = useLoad(() => constructionApi.listMyMaterialRequests());
  useFocusReload(reload);
  const rows = data || [];
  return (
    <BookingList
      title="Material Requests"
      subtitle={loading ? "Loading…" : plural(rows.length, "request")}
      backTo="/construction/materials"
      loading={loading}
      rows={rows}
      keyOf={(r) => String(r._id)}
      refreshing={refreshing}
      onRefresh={refresh}
      empty={
        <EmptyState
          icon={Layers}
          title="No material requests yet"
          detail="Add materials to a request from the Materials section and send it for a quote. You can follow it here."
          action={<DarkButton title="Browse materials" onPress={() => goTo("/construction/materials")} />}
        />
      }
      renderRow={(r) => {
        const [status, tone] = STATUS[r.status] || STATUS.new;
        return (
          <ListCard
            title={plural(r.items?.length || 0, "material")}
            reference={shortRef(r._id)}
            status={status}
            tone={tone}
            icon={MapPin}
            detail={`${r.delivery?.city || ""} · ${fullMoney(total(r))} · ${shortDate(r.createdAt)}`}
            onPress={() => router.push(`/construction/material-requests/${r._id}`)}
          />
        );
      }}
    />
  );
}

const small = { fontSize: 12, lineHeight: 16, color: S[500] };

export function MaterialRequestDetailScreen() {
  const { id } = useLocalSearchParams();
  const { data: request, setData, loading, refreshing, refresh, reload } = useLoad(() => constructionApi.getMyMaterialRequest(id), [id]);
  useFocusReload(reload);
  const [busy, run] = useAnswer(setData, reload);
  const page = { title: "Material request", backTo: "/construction/material-requests", loading, refreshing, onRefresh: refresh };
  if (!request) return <DetailPage {...page} missing="We could not find this request." />;

  const q = request.quotation;
  const quoted = isQuoted(request);
  const canAnswer = q?.status === "sent" && !q.expired && request.status === "quoted";
  const [status, tone] = STATUS[request.status] || STATUS.new;
  const d = request.delivery || {};
  return (
    <DetailPage {...page} loading={false} subtitle={shortRef(request._id)}>
      <TotalCard
        label={quoted ? "Total quoted" : "Estimated total (list price)"}
        amount={total(request)}
        status={status}
        tone={tone}
        detail={`Sent ${shortDate(request.createdAt)}${canAnswer && q.validUntil ? ` · quote valid until ${shortDate(q.validUntil)}` : ""}`}
      />

      <Block title="Materials requested">
        <Table>
          {(request.items || []).map((l, i) => (
            <View key={`${l.materialId}-${i}`} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingHorizontal: 12, paddingVertical: 10 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", color: S[900] }}>{l.name}</Text>
                <Text style={small}>{[l.brand, l.category].filter(Boolean).join(" · ")}</Text>
                <Text style={[small, { marginTop: 2, color: S[600] }]}>{l.quantity} × {fullMoney(l.price)} {l.unit}</Text>
              </View>
              <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "600", color: S[900] }}>{fullMoney(l.lineTotal)}</Text>
            </View>
          ))}
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, backgroundColor: S[50], paddingHorizontal: 12, paddingVertical: 10 }}>
            <Text style={{ flexShrink: 1, fontSize: 14, lineHeight: 20, fontWeight: "600", color: S[700] }}>Estimated total (at list price)</Text>
            <Text heading={false} style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: S[900] }}>{fullMoney(request.estimatedTotal)}</Text>
          </View>
        </Table>
      </Block>

      {quoted ? (
        <Block title="Quotation breakdown">
          <Table>
            <TableRow label="Materials" value={fullMoney(q.itemsTotal)} />
            {q.transportCharge > 0 ? <TableRow label="Transport / delivery" value={fullMoney(q.transportCharge)} /> : null}
            {q.otherCharges > 0 ? <TableRow label={q.otherChargesNote || "Other charges"} value={fullMoney(q.otherCharges)} /> : null}
            <TableRow label="Grand total" strong value={fullMoney(q.grandTotal)} />
          </Table>
          {q.notes ? <Para style={{ marginTop: 12 }}>{q.notes}</Para> : null}
        </Block>
      ) : null}

      <Block title="Deliver to">
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
          <MapPin size={14} color={S[400]} style={{ marginTop: 3 }} />
          <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: S[700] }}>{[d.address, d.landmark, d.city, d.state, d.pincode].filter(Boolean).join(", ")}</Text>
        </View>
      </Block>

      {["dispatched", "delivered"].includes(request.status) ? (
        <Block title="Delivery">
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
            <Truck size={16} color="#2b7fff" style={{ marginTop: 2 }} />
            <View style={{ flex: 1 }}>
              {d.dispatchedAt ? <Text style={{ fontSize: 14, lineHeight: 20, color: S[700] }}>Dispatched {dateTime(d.dispatchedAt)}</Text> : null}
              {d.deliveredAt ? <Text style={{ fontSize: 14, lineHeight: 20, color: S[700] }}>Delivered {dateTime(d.deliveredAt)}</Text> : null}
              {d.trackingNote ? <Text style={{ marginTop: 4, fontSize: 14, lineHeight: 20, color: S[600] }}>{d.trackingNote}</Text> : null}
            </View>
          </View>
        </Block>
      ) : null}

      {request.notes ? <Block title="Your note"><Para>{request.notes}</Para></Block> : null}

      {request.status === "new" ? <Note tone="amber">Our team is reviewing your request. You will be told as soon as a quotation is ready.</Note> : null}
      {q?.status === "accepted" && request.status === "accepted" ? (
        <Note tone="emerald" icon={CheckCircle2}>You accepted this quotation on {dateTime(q.respondedAt)}. Our team is arranging delivery.</Note>
      ) : null}
      {q?.status === "rejected" ? (
        <Note icon={XCircle}>You declined this quotation on {dateTime(q.respondedAt)}.{q.responseNote ? ` “${q.responseNote}”` : ""} Our team may send you a revised quote.</Note>
      ) : null}
      {q?.expired ? <Note>This quotation has expired. Our team can send you a fresh one.</Note> : null}
      {request.status === "cancelled" ? <Note>This request was cancelled.</Note> : null}

      {canAnswer ? (
        <AnswerBar
          amount={q.grandTotal}
          color="#155dfc"
          busy={busy}
          onAccept={() => run("accept", () => constructionApi.acceptMaterialQuotation(id), "Accepted — our team will arrange delivery")}
          onDecline={(note) => run("decline", () => constructionApi.rejectMaterialQuotation(id, note), "Quotation declined")}
        />
      ) : null}

      <WideButton title="Back to materials" line={S[300]} fg={S[700]} weight="600" onPress={() => goTo("/construction/materials")} />
    </DetailPage>
  );
}
