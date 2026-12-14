// Web seller Analytics (/seller/analytics) and DeliveryTracking (/seller/tracking). Charts are drawn
// as simple bars; the web's live rider map is shown as a list with call buttons.
import { useEffect, useState } from "react";
import { Linking, View } from "react-native";
import { Phone } from "lucide-react-native";
import { Card, Chips, EmptyState, KeyValue, Loader, Page, PrimaryButton, Section, SLATE, Stat, StatusPill, Text, rupees, useLoad, useRoleTheme } from "../../components/kit";
import { orderBucket } from "../../lib/orderStatus";
import seller from "../../api/seller";

const RANGES = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
];

function Bars({ rows }) {
  const theme = useRoleTheme();
  const max = Math.max(1, ...rows.map((r) => Number(r.sales) || 0));
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 6, height: 140 }}>
      {rows.map((r) => (
        <View key={r.key || r.name} style={{ flex: 1, alignItems: "center", gap: 4 }}>
          <View style={{ width: "100%", height: Math.max(2, ((Number(r.sales) || 0) / max) * 110), backgroundColor: theme.primary, borderRadius: 4 }} />
          <Text style={{ fontSize: 10, color: SLATE[500] }} numberOfLines={1}>{r.name}</Text>
        </View>
      ))}
    </View>
  );
}

export function SellerAnalyticsScreen() {
  const [range, setRange] = useState("weekly");
  const { data, loading, refreshing, refresh } = useLoad(() => seller.getStats(range), [range]);
  const o = data?.overview || {};
  const r = data?.returns || {};
  return (
    <Page title="Analytics" backTo="/seller/more" refreshing={refreshing} onRefresh={refresh}>
      <Chips value={range} onChange={setRange} options={RANGES} />
      {loading && !data ? (
        <Loader />
      ) : (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
            <Stat label="Net sales" value={o.totalSales ?? rupees(0)} />
            <Stat label="Gross sales" value={o.grossSales ?? rupees(0)} />
            <Stat label="Orders" value={o.totalOrders ?? "0"} />
            <Stat label="Avg order" value={o.avgOrderValue ?? rupees(0)} />
          </View>
          {data?.salesTrend?.length ? (
            <Section title="Sales trend">
              <Card><Bars rows={data.salesTrend} /></Card>
            </Section>
          ) : null}
          {data?.categoryMix?.length ? (
            <Section title="Orders by category">
              <Card>
                {data.categoryMix.map((c) => <KeyValue key={c.subject} label={c.subject} value={String(c.A)} />)}
              </Card>
            </Section>
          ) : null}
          <Section title="Returns">
            <Card>
              <KeyValue label="Total returns" value={String(r.totalReturns ?? o.totalReturns ?? 0)} />
              <KeyValue label="Active" value={String(r.activeReturns ?? 0)} />
              <KeyValue label="Waiting for you" value={String(r.pendingApproval ?? 0)} />
              <KeyValue label="Return rate" value={o.returnRate ?? "0%"} />
              <KeyValue label="Refunds deducted" value={o.returnDeductions ?? rupees(0)} />
            </Card>
          </Section>
        </>
      )}
    </Page>
  );
}

export function SellerTrackingScreen() {
  const { data, loading, refreshing, refresh, reload } = useLoad(async () => {
    const orders = (await seller.getOrders({ page: 1, limit: 100 }))?.items || [];
    return orders.filter((o) => ["confirmed", "packed", "ready_for_pickup", "out_for_delivery"].includes(orderBucket(o)));
  });
  useEffect(() => {
    const t = setInterval(reload, 20000);
    return () => clearInterval(t);
  }, [reload]);

  return (
    <Page title="Delivery tracking" backTo="/seller/more" refreshing={refreshing} onRefresh={refresh}>
      <View style={{ gap: 10 }}>
        {loading && !data ? (
          <Loader />
        ) : (data || []).length === 0 ? (
          <EmptyState title="No deliveries in progress" />
        ) : (
          data.map((o) => {
            const p = o.deliveryPartner;
            return (
              <Card key={o._id}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <Text style={{ fontWeight: "800", flex: 1 }}>#{o.orderId}</Text>
                  <StatusPill status={orderBucket(o)} />
                </View>
                <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 4 }}>{o.customer?.name || "Customer"}</Text>
                {p ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontWeight: "700" }}>{p.name || "Delivery partner"}</Text>
                      <Text style={{ fontSize: 12, color: SLATE[500] }}>{[p.vehicleType, p.vehicleNumber].filter(Boolean).join(" · ")}</Text>
                    </View>
                    {p.phone ? <PrimaryButton title="Call" left={<Phone size={16} color="#fff" />} onPress={() => Linking.openURL(`tel:${p.phone}`)} /> : null}
                  </View>
                ) : (
                  <Text style={{ fontSize: 12, color: "#B45309", marginTop: 8 }}>
                    {String(o.dispatchStatus || "").toLowerCase() === "failed" ? "No rider accepted yet — resend from Orders." : "Looking for a rider…"}
                  </Text>
                )}
              </Card>
            );
          })
        )}
      </View>
    </Page>
  );
}
