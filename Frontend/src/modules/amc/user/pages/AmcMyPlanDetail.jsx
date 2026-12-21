import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { CalendarClock, CalendarDays, Loader2, MapPin, ShieldCheck, Ticket } from "lucide-react";
import { initRazorpayPayment } from "@food/utils/razorpay";
import amcApi from "../services/api";
import { ConstructionPageShell, ConstructionPageHeader, EmptyState, SectionLabel } from "@/modules/construction/user/components/ui";
import { serviceIcon } from "../../shared/serviceIcons";
import { rupees, memberTheme } from "../components/MembershipBox";
import { longDate, elapsedPercent, STATUS_CHIP } from "./AmcMyPlans";
import PlanVisits from "../components/PlanVisits";
import QuoteCard from "../components/QuoteCard";
import CancelledNotice from "../../shared/CancelledNotice";

const LIST_PATH = "/amc/my-plans";

/**
 * One purchased plan: how long is left, the visits and their dates, and what is still to
 * be paid. The counts are the office's — the customer cannot change them from the app.
 */
export default function AmcMyPlanDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [plan, setPlan] = useState(null);
  const [extras, setExtras] = useState(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    try {
      const row = await amcApi.getMySubscription(id);
      setPlan(row);
      if (row && row.status !== "pending_payment") {
        // The plan still shows if this part fails; it is only the visit details.
        setExtras(await amcApi.getPlanExtras(id).catch(() => null));
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || "Could not load this plan");
      setPlan(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // The price arrives while the contractor is still there, so an open page picks it up by itself.
  const awaitingPrice = plan?.bookingType === "inspection" && plan.status === "active" && !plan.quote;
  useEffect(() => {
    if (!awaitingPrice) return undefined;
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, [awaitingPrice, load]);

  const payNow = async () => {
    setPaying(true);
    try {
      const { subscription, razorpay } = await amcApi.getSubscriptionPayment(id);
      await initRazorpayPayment({
        key: razorpay.key,
        amount: razorpay.amount,
        currency: razorpay.currency,
        order_id: razorpay.orderId,
        name: razorpay.name,
        description: razorpay.description,
        notes: razorpay.notes,
        handler: async (response) => {
          try {
            const next = await amcApi.verifySubscriptionPayment(subscription.id, {
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            setPlan(next);
            toast.success("Payment received. Your plan is active.");
            load();
          } catch (error) {
            toast.error(
              error?.response?.data?.message ||
                "We could not confirm your payment yet. If money was deducted your plan starts as soon as it is confirmed.",
            );
          }
        },
        onError: (error) => toast.error(error?.description || "Payment failed. You can try again."),
        onClose: () => toast("Payment not completed. You can pay whenever you are ready."),
      });
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || "Could not open the payment. Please try again.");
    } finally {
      setPaying(false);
    }
  };

  const cancelBooking = async () => {
    if (!window.confirm("Cancel this booking? You have not paid, so nothing will be charged.")) return;
    setCancelling(true);
    try {
      const next = await amcApi.cancelSubscription(id);
      setPlan(next);
      toast.success("Booking cancelled.");
    } catch (error) {
      toast.error(error?.response?.data?.message || "Could not cancel this booking");
      load();
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <ConstructionPageShell showBottomNav={false}>
        <ConstructionPageHeader title="My plan" backTo={LIST_PATH} />
        <div className="flex items-center justify-center py-24">
          <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        </div>
      </ConstructionPageShell>
    );
  }

  if (!plan) {
    return (
      <ConstructionPageShell showBottomNav={false}>
        <ConstructionPageHeader title="My plan" backTo={LIST_PATH} />
        <div className="px-3.5 py-6 sm:px-4">
          <EmptyState icon={Ticket} title="Plan not found" detail="It may belong to a different account." />
        </div>
      </ConstructionPageShell>
    );
  }

  const theme = memberTheme(plan.plan?.tier);
  const chip = STATUS_CHIP[plan.status] || STATUS_CHIP.expired;
  const running = plan.status === "active";
  const cancelled = plan.status === "cancelled";
  const expired = plan.status === "expired" || cancelled;
  const unpaid = plan.status === "pending_payment";

  return (
    <ConstructionPageShell showBottomNav={false}>
      <ConstructionPageHeader title={plan.plan?.name} subtitle={plan.reference} backTo={LIST_PATH} />

      <div className="space-y-5 px-3.5 py-4 sm:px-4">
        <div className={`rounded-2xl border-t-[3px] bg-white p-4 shadow-xs ring-1 ring-slate-200 ${expired ? "border-slate-300" : "border-orange-500"}`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-orange-700">
                {theme.label}
              </span>
              <h1 className="mt-2 text-xl font-extrabold leading-tight text-slate-900">{plan.plan?.name}</h1>
              {plan.plan?.tagline ? <p className="mt-0.5 text-xs font-medium text-slate-500">{plan.plan.tagline}</p> : null}
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold ${chip.className}`}>{chip.label}</span>
          </div>

          {unpaid ? (
            <p className="mt-4 text-sm font-semibold text-slate-700">
              Your cover starts the moment the {rupees(plan.payment?.amount)} payment is confirmed.
            </p>
          ) : (
            <div className="mt-4">
              <div className="flex items-end justify-between">
                <p className="text-3xl font-extrabold leading-none text-slate-900">
                  {running ? plan.daysLeft : 0}
                  <span className="ml-1 text-sm font-bold text-slate-500">days left</span>
                </p>
                <p className="text-right text-[11px] font-medium text-slate-500">
                  {longDate(plan.startsAt)} → {longDate(plan.endsAt)}
                </p>
              </div>
              <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${expired ? "bg-slate-400" : "bg-orange-500"}`}
                  style={{ width: `${elapsedPercent(plan)}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {unpaid ? (
          <button
            type="button"
            onClick={payNow}
            disabled={paying}
            className="w-full rounded-xl bg-orange-600 px-4 py-3 text-sm font-extrabold text-white shadow-md hover:bg-orange-500 disabled:opacity-60"
          >
            {paying ? "Opening payment…" : `Pay ${rupees(plan.payment?.amount)} to start`}
          </button>
        ) : null}

        {unpaid ? (
          <button
            type="button"
            onClick={cancelBooking}
            disabled={cancelling || paying}
            className="w-full rounded-xl border border-red-200 bg-white px-4 py-3 text-sm font-bold text-red-600 hover:bg-red-50 disabled:opacity-60"
          >
            {cancelling ? "Cancelling…" : "Cancel booking"}
          </button>
        ) : null}

        {cancelled ? (
          <CancelledNotice cancellation={plan.cancellation} />
        ) : expired ? (
          <p className="rounded-2xl bg-slate-100 p-3.5 text-[13px] font-medium text-slate-600">
            This plan ended on {longDate(plan.endsAt)}. You can pick a new plan from the AMC home screen.
          </p>
        ) : null}

        <section>
          <SectionLabel
            action={
              <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-500">
                <CalendarDays className="h-3.5 w-3.5" />
                {plan.services.reduce((n, s) => n + s.visitsLeft, 0)} of {plan.visitsTotal} left
              </span>
            }
          >
            Your services
          </SectionLabel>
          <ul className="space-y-2.5">
            {plan.services.map((service) => {
              const Icon = serviceIcon(service.icon);
              const pct = service.visitsTotal ? Math.round((service.visitsUsed / service.visitsTotal) * 100) : 0;
              return (
                <li key={service.id} className="rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-[14px] font-extrabold text-slate-900">{service.name}</h3>
                      <p className="text-xs font-medium text-slate-500">
                        {service.cancelled ? "Cancelled and refunded" : <>{service.visitsUsed} used · <b className="text-slate-800">{service.visitsLeft} left</b></>}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-xl bg-slate-100 px-2.5 py-1.5 text-center">
                      <span className="block text-base font-extrabold leading-none text-slate-900">{service.visitsLeft}</span>
                      <span className="block text-[9px] font-bold uppercase tracking-wide text-slate-500">left</span>
                    </span>
                  </div>
                  <div className="mt-2.5 flex gap-1">
                    {Array.from({ length: Math.min(service.visitsTotal, 12) }).map((_, i) => (
                      <span
                        key={i}
                        className={`h-1.5 flex-1 rounded-full ${
                          i < Math.round((pct / 100) * Math.min(service.visitsTotal, 12)) ? "bg-slate-300" : "bg-orange-500"
                        }`}
                      />
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {plan.quote ? <QuoteCard subscriptionId={id} quote={plan.quote} onChanged={load} /> : null}

        {plan.addons?.length ? (
          <section className="rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200">
            <p className="text-[13px] font-extrabold text-slate-900">Add-ons included</p>
            {plan.addons.map((a) => (
              <p key={a.name} className="mt-1 flex justify-between gap-3 text-[13px] font-medium text-slate-700">
                <span>{a.name}{a.qty > 1 ? ` × ${a.qty}` : ""}</span>
                <span>{rupees(a.price * a.qty)}</span>
              </p>
            ))}
          </section>
        ) : null}

        {extras ? <PlanVisits subscriptionId={id} extras={extras} onPaid={load} /> : null}

        <section className="space-y-2.5 rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200">
          <p className="flex items-start gap-2 text-[13px] font-medium text-slate-700">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            {[plan.site?.address, plan.site?.area, plan.site?.city].filter(Boolean).join(", ") || "—"}
          </p>
          <p className="flex items-center gap-2 text-[13px] font-medium text-slate-700">
            <CalendarClock className="h-4 w-4 shrink-0 text-slate-400" />
            Booked {longDate(plan.createdAt)} · plan price {rupees(plan.plan?.price)}
          </p>
          <p className="flex items-center gap-2 text-[13px] font-medium text-slate-700">
            <ShieldCheck className="h-4 w-4 shrink-0 text-slate-400" />
            Reference {plan.reference}
          </p>
        </section>

        <button
          type="button"
          onClick={() => navigate("/amc")}
          className="w-full rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold text-slate-700"
        >
          Back to AMC
        </button>
      </div>
    </ConstructionPageShell>
  );
}
