// Web seller Dashboard (/seller): sales overview for a range, returns summary, top products and
// the latest orders.
import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { Bell } from "lucide-react-native";
import { Card, Chips, EmptyState, ListRow, Loader, Page, Section, SLATE, Stat, StatusPill, Text, rupees, useLoad } from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import { orderBucket } from "../../lib/orderStatus";
import seller from "../../api/seller";

const RANGES = [
  { value: "daily", label: "Today" },
  { value: "weekly", label: "This week" },
  { value: "monthly", label: "This month" },
];

export default function SellerDashboardScreen() {
  const { user } = useAuth();
  const [range, setRange] = useState("daily");
  const { data, loading, refreshing, refresh } = useLoad(
    async () => {
      const [stats, orders] = await Promise.all([seller.getStats(range), seller.getOrders({ page: 1, limit: 5 })]);
      return { stats, orders: orders?.items || [] };
    },
    [range],
  );
  const o = data?.stats?.overview || {};

  return (
    <Page
      title={user?.shopName || "Seller dashboard"}
      subtitle={user?.name}
      refreshing={refreshing}
      onRefresh={refresh}
      right={<Bell size={22} color={SLATE[900]} onPress={() => router.push("/seller/notifications")} />}
    >
      <Chips value={range} onChange={setRange} options={RANGES} />
      {loading && !data ? (
        <Loader />
      ) : (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
            <Stat label="Sales" value={o.totalSales ?? rupees(0)} />
            <Stat label="Orders" value={o.totalOrders ?? "0"} />
            <Stat label="Avg order" value={o.avgOrderValue ?? rupees(0)} />
            <Stat label="Return rate" value={o.returnRate ?? "0%"} />
          </View>

          {data?.stats?.topProducts?.length ? (
            <Section title="Top products">
              <Card>
                {data.stats.topProducts.map((p, i) => (
                  <View key={p.name || i} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 6 }}>
                    <Text style={{ flex: 1 }} numberOfLines={1}>{p.name}</Text>
                    <Text style={{ color: SLATE[500] }}>{p.sales} sold · {p.revenue}</Text>
                  </View>
                ))}
              </Card>
            </Section>
          ) : null}

          <Section title="Latest orders" action={<Text style={{ fontWeight: "700", color: SLATE[600] }} onPress={() => router.push("/seller/orders")}>See all</Text>}>
            {data?.orders?.length ? (
              <View style={{ gap: 10 }}>
                {data.orders.map((ord) => (
                  <ListRow
                    key={ord._id}
                    title={`#${ord.orderId}`}
                    subtitle={`${ord.customer?.name || "Customer"} · ${(ord.items || []).length} item(s)`}
                    badges={<StatusPill status={orderBucket(ord)} />}
                    right={<Text style={{ fontWeight: "800" }}>{rupees(ord.pricing?.receivable ?? ord.pricing?.total)}</Text>}
                    onPress={() => router.push("/seller/orders")}
                  />
                ))}
              </View>
            ) : (
              <EmptyState title="No orders yet" />
            )}
          </Section>
        </>
      )}
    </Page>
  );
}
