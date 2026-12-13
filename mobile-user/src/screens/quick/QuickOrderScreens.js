// Web OrdersPage + OrderDetailPage (/quick/orders, /quick/orders/:id): list, status, items, bill,
// delivery OTP, cancel, rating and a link to returns. Not ported: live rider map.
import { useEffect, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Package, Star } from "lucide-react-native";
import { Text } from "../../components/ui";
import {
  Card, Divider, EmptyState, Field, KeyValue, ListRow, Loader, Page, PrimaryButton, Section, SLATE, StatusPill, formatDate, rupees, titleCase, useAction, useLoad,
} from "../../components/kit";
import quick from "../../api/quick";

const DONE = ["delivered", "cancelled_by_user", "cancelled_by_restaurant", "cancelled_by_admin", "rejected"];
const isDone = (o) => DONE.includes(String(o?.orderStatus || o?.status || "").toLowerCase());
const statusOf = (o) => o?.orderStatus || o?.status || "";
const keyOf = (o) => o?.orderId || o?._id;

export function QuickOrdersScreen() {
  const { data, loading, refreshing, refresh } = useLoad(async () => (await quick.getOrders())?.result || []);
  return (
    <Page title="My orders" backTo="/quick" refreshing={refreshing} onRefresh={refresh}>
      {loading && !data ? (
        <Loader />
      ) : (data || []).length === 0 ? (
        <EmptyState icon={Package} title="No orders yet" detail="Your grocery orders will show up here." />
      ) : (
        <View style={{ gap: 10 }}>
          {data.map((o) => (
            <ListRow
              key={o._id}
              title={o.storeName || `Order ${o.orderNumber || ""}`}
              subtitle={`#${o.orderNumber || o.orderId} · ${o.itemCount || 0} item${o.itemCount === 1 ? "" : "s"} · ${formatDate(o.createdAt)}`}
              badges={<StatusPill status={statusOf(o)} />}
              right={<Text style={{ fontWeight: "700", color: SLATE[900] }}>{rupees(o.total)}</Text>}
              onPress={() => router.push(`/quick/orders/${keyOf(o)}`)}
            />
          ))}
        </View>
      )}
    </Page>
  );
}

function Stars({ value, onChange }) {
  return (
    <View style={{ flexDirection: "row", gap: 6, marginVertical: 8 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} hitSlop={4} onPress={() => onChange(n)}>
          <Star size={28} color="#F59E0B" fill={n <= value ? "#F59E0B" : "transparent"} />
        </Pressable>
      ))}
    </View>
  );
}

// Web order rating: the store (required) and the delivery partner (optional).
function RateOrder({ orderId, hasRider, onDone }) {
  const [store, setStore] = useState(0);
  const [rider, setRider] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, run] = useAction();
  const submit = () =>
    run(
      async () => {
        await quick.rateOrder(orderId, {
          restaurantRating: store,
          ...(rider ? { deliveryPartnerRating: rider } : {}),
          ...(comment.trim() ? { restaurantComment: comment.trim() } : {}),
        });
        await onDone();
      },
      { success: "Thanks for rating your order!" },
    );
  return (
    <Card>
      <Text style={{ fontWeight: "700", color: SLATE[900] }}>Rate the store</Text>
      <Stars value={store} onChange={setStore} />
      {hasRider ? (
        <>
          <Text style={{ fontWeight: "700", color: SLATE[900] }}>Rate the delivery partner</Text>
          <Stars value={rider} onChange={setRider} />
        </>
      ) : null}
      <Field placeholder="Anything to add? (optional)" value={comment} onChangeText={setComment} multiline />
      <PrimaryButton title="Submit rating" disabled={!store} loading={busy} onPress={submit} style={{ marginTop: 10 }} />
    </Card>
  );
}

export function QuickOrderDetailScreen() {
  const { id } = useLocalSearchParams();
  const [busy, run] = useAction();
  const { data: o, loading, refreshing, refresh, reload } = useLoad(async () => (await quick.getOrder(id))?.result, [id]);
  const [, setTick] = useState(0);

  // No quick-order socket events in the app yet: poll while the order is still moving.
  useEffect(() => {
    if (!o || isDone(o)) return undefined;
    const t = setInterval(() => {
      reload();
      setTick((n) => n + 1);
    }, 15000);
    return () => clearInterval(t);
  }, [o, reload]);

  const cancel = () =>
    Alert.alert("Cancel order?", "This cannot be undone.", [
      { text: "Keep order", style: "cancel" },
      {
        text: "Cancel order",
        style: "destructive",
        onPress: () =>
          run(async () => {
            await quick.cancelOrder(id, { reason: "Cancelled by customer" });
            await reload();
          }, { success: "Order cancelled." }),
      },
    ]);

  const p = o?.pricing || {};
  const addr = o?.address;
  const otp = o?.handoverOtp || o?.deliveryOtp;

  return (
    <Page title="Order" subtitle={o?.orderNumber ? `#${o.orderNumber}` : undefined} backTo="/quick/orders" refreshing={refreshing} onRefresh={refresh}>
      {loading && !o ? (
        <Loader />
      ) : !o ? (
        <EmptyState title="Order not found" />
      ) : (
        <>
          <Card>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <Text style={{ fontSize: 16, fontWeight: "800", color: SLATE[900], flex: 1 }}>{o.storeName || "Store"}</Text>
              <StatusPill status={statusOf(o)} />
            </View>
            <Text style={{ color: SLATE[500], fontSize: 12, marginTop: 6 }}>{formatDate(o.createdAt, true)}</Text>
            {addr?.formattedAddress ? <Text style={{ color: SLATE[600], fontSize: 12, marginTop: 6 }}>{addr.formattedAddress}</Text> : null}
          </Card>

          {otp && !isDone(o) ? (
            <Section title="Delivery OTP">
              <Card>
                <Text style={{ fontSize: 26, fontWeight: "800", letterSpacing: 6, color: SLATE[900], textAlign: "center" }}>{otp}</Text>
                <Text style={{ fontSize: 12, color: SLATE[500], textAlign: "center", marginTop: 4 }}>Share this with the delivery partner on arrival.</Text>
              </Card>
            </Section>
          ) : null}

          {o.dispatch?.deliveryPartnerName || o.rider?.name ? (
            <Section title="Delivery partner">
              <Card>
                <Text style={{ fontWeight: "700", color: SLATE[900] }}>{o.rider?.name || o.dispatch.deliveryPartnerName}</Text>
                {o.rider?.phone ? <Text style={{ color: SLATE[500], fontSize: 12, marginTop: 2 }}>{o.rider.phone}</Text> : null}
              </Card>
            </Section>
          ) : null}

          <Section title="Items">
            <Card>
              {(o.items || []).map((it, i) => (
                <View key={i}>
                  {i > 0 ? <Divider /> : null}
                  <KeyValue
                    label={`${it.name}${it.variantName ? ` (${it.variantName})` : ""} × ${it.quantity}`}
                    value={rupees(Number(it.price) * Number(it.quantity))}
                  />
                </View>
              ))}
            </Card>
          </Section>

          <Section title="Bill">
            <Card>
              {p.subtotal != null ? <KeyValue label="Item total" value={rupees(p.subtotal)} /> : null}
              {p.deliveryFee ? <KeyValue label="Delivery" value={rupees(p.deliveryFee)} /> : null}
              {p.platformFee ? <KeyValue label="Platform fee" value={rupees(p.platformFee)} /> : null}
              {p.tax ? <KeyValue label="GST" value={rupees(p.tax)} /> : null}
              {p.discount ? <KeyValue label="Discount" value={`- ${rupees(p.discount)}`} /> : null}
              <Divider />
              <KeyValue label="Total" value={rupees(p.total ?? o.total)} strong />
              <KeyValue label="Payment" value={`${titleCase(o.payment?.method || o.paymentMethod)} · ${titleCase(o.payment?.status || o.paymentStatus)}`} />
            </Card>
          </Section>

          {(o.items || []).some((it) => it.returnEligible && Number(it.remainingReturnableQuantity) > 0) ? (
            <View style={{ marginTop: 18 }}>
              <PrimaryButton title="Return items" variant="outline" onPress={() => router.push(`/quick/orders/${keyOf(o)}/return`)} />
            </View>
          ) : null}

          {String(statusOf(o)).toLowerCase() === "delivered" ? (
            <Section title="Your rating">
              {o.ratings?.seller?.rating || o.ratings?.restaurant?.rating ? (
                <Card>
                  <Text style={{ color: "#F59E0B", fontSize: 18 }}>{"★".repeat(Number(o.ratings?.seller?.rating || o.ratings?.restaurant?.rating) || 0)}</Text>
                </Card>
              ) : (
                <RateOrder orderId={keyOf(o)} hasRider={Boolean(o.dispatch?.deliveryPartnerId)} onDone={reload} />
              )}
            </Section>
          ) : null}

          {!isDone(o) && ["confirmed", "created", "pending", "placed", "accepted"].includes(String(statusOf(o)).toLowerCase()) ? (
            <View style={{ marginTop: 18 }}>
              <PrimaryButton title="Cancel order" variant="outline" tone="#DC2626" disabled={busy} onPress={cancel} />
            </View>
          ) : null}
        </>
      )}
    </Page>
  );
}
