// Web restaurant BusinessPlanPage (/food/restaurant/business-plan): the active subscription and
// the plans on offer. Buying opens Razorpay — a one-time order or a recurring subscription,
// whichever the server returns — then verifies and waits for the plan to turn active.
import { Alert, View } from "react-native";
import { Card, EmptyState, KeyValue, Loader, Page, PrimaryButton, Section, SLATE, StatusPill, Text, formatDate, rupees, toast, useAction, useLoad } from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../api/client";
import { openRazorpay } from "../../lib/razorpay";

const S = "/food/subscriptions";
const cfg = { params: { userType: "RESTAURANT" } };
const d = (res) => res?.data ?? res;

export default function RestaurantPlanScreen() {
  const { user } = useAuth();
  const [busy, run] = useAction();
  const { data, loading, refreshing, refresh, reload } = useLoad(async () => {
    const [plans, sub] = await Promise.all([api.get(`${S}/plans`, cfg), api.get(`${S}/my-subscription`, cfg).catch(() => null)]);
    return { plans: d(plans) || [], sub: d(sub) || null };
  });

  const waitForActive = async () => {
    for (let i = 0; i < 6; i += 1) {
      const sub = d(await api.get(`${S}/my-subscription`, cfg).catch(() => null));
      if (sub) return sub;
      await new Promise((ok) => setTimeout(ok, 2500));
    }
    return null;
  };

  const buy = (plan) =>
    run(async () => {
      const res = d(await api.post(`${S}/purchase`, { planId: plan._id }, cfg));
      const oneTime = Boolean(res?.orderId);
      let paid;
      try {
        paid = await openRazorpay({
          key: res?.key,
          ...(oneTime ? { orderId: res.orderId, amount: res.amount } : { subscriptionId: res?.subscriptionId }),
          name: "Business plan",
          description: `Subscription: ${plan.name}`,
          prefill: { name: user?.ownerName, email: user?.ownerEmail, contact: user?.primaryContactNumber },
        });
      } catch (e) {
        throw new Error(e.cancelled ? "Payment cancelled." : e.message);
      }
      await api.post(
        `${S}/verify`,
        oneTime
          ? { razorpayOrderId: paid.razorpay_order_id, razorpayPaymentId: paid.razorpay_payment_id, razorpaySignature: paid.razorpay_signature }
          : { razorpaySubscriptionId: paid.razorpay_subscription_id, razorpayPaymentId: paid.razorpay_payment_id, razorpaySignature: paid.razorpay_signature },
        cfg,
      ).catch(() => {});
      toast("Payment received. Activating…");
      const sub = await waitForActive();
      toast[sub ? "success" : "error"](sub ? "Subscription active." : "Still activating. Pull to refresh in a minute.");
      await reload();
    });

  const cancelRenew = () =>
    Alert.alert("Stop auto-renewal?", "Your plan stays active until it ends.", [
      { text: "Keep", style: "cancel" },
      { text: "Stop", style: "destructive", onPress: () => run(async () => { await api.post(`${S}/cancel-auto-renew`, {}, cfg); await reload(); }, { success: "Auto-renewal cancelled." }) },
    ]);

  const sub = data?.sub;
  return (
    <Page title="Business plan" backTo="/restaurant/more" refreshing={refreshing} onRefresh={refresh}>
      {loading && !data ? <Loader /> : (
        <>
          {sub ? (
            <Card>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={{ fontWeight: "800", fontSize: 16 }}>{sub.planName || sub.plan?.name || "Current plan"}</Text>
                <StatusPill status={sub.status || "active"} />
              </View>
              {sub.endDate || sub.expiresAt ? <KeyValue label="Valid till" value={formatDate(sub.endDate || sub.expiresAt)} /> : null}
              {sub.autoRenew ? <PrimaryButton title="Stop auto-renewal" variant="outline" style={{ marginTop: 10 }} disabled={busy} onPress={cancelRenew} /> : null}
            </Card>
          ) : null}
          <Section title="Plans">
            {(data.plans || []).length === 0 ? <EmptyState title="No plans available" /> : (
              <View style={{ gap: 10 }}>
                {data.plans.map((p) => (
                  <Card key={p._id}>
                    <Text style={{ fontWeight: "800", fontSize: 16 }}>{p.name}</Text>
                    <Text style={{ fontSize: 20, fontWeight: "800", marginTop: 4 }}>{rupees(p.price)} <Text style={{ fontSize: 12, color: SLATE[500] }}>/ {p.durationValue} {p.durationUnit}</Text></Text>
                    {p.description ? <Text style={{ color: SLATE[600], marginTop: 6 }}>{p.description}</Text> : null}
                    <PrimaryButton title="Choose plan" style={{ marginTop: 10 }} loading={busy} onPress={() => buy(p)} />
                  </Card>
                ))}
              </View>
            )}
          </Section>
        </>
      )}
    </Page>
  );
}
