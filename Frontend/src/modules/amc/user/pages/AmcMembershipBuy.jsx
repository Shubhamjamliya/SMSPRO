import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { BadgeCheck, CheckCircle2, ShieldCheck } from "lucide-react";
import { useLocation as useAppLocation } from "@food/hooks/useLocation";
import { initRazorpayPayment } from "@food/utils/razorpay";
import amcApi from "../services/api";
import useProfileContact from "../services/useProfileContact";
import SchedulePicker, { isScheduled } from "../components/SchedulePicker";
import { whenLabel } from "../../shared/schedule";
import { ConstructionPageShell, ConstructionPageHeader, EmptyState } from "@/modules/construction/user/components/ui";
import SiteLocationPicker from "@/modules/construction/shared/SiteLocationPicker";
import { serviceIcon } from "../../shared/serviceIcons";
import { rupees, durationLabel, memberTheme } from "../components/MembershipBox";

const HOME_PATH = "/amc";

const labelClass = "mb-1 block text-sm font-medium text-gray-700";
const inputClass =
  "w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500";
const primaryButton =
  "inline-flex items-center justify-center rounded-xl bg-orange-600 px-4 py-3 text-sm font-extrabold text-white shadow-md transition-colors hover:bg-orange-500 disabled:opacity-50";

const longDate = (value) =>
  value ? new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";

/**
 * Buying a membership: where the visits will happen, then pay. The server owns every
 * figure — the price, the term and the services all come from the plan itself, so this
 * page only shows a preview and sends the customer's details.
 *
 * Money first: nothing is active until the payment is verified. If checkout is closed or
 * fails, the purchase is kept and can be paid again from here or from "My plans".
 *
 * With `single` it books one catalogue plan instead (?type=direct or ?type=inspection).
 */
export default function AmcMembershipBuy({ single = false }) {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const type = searchParams.get("type") === "inspection" ? "inspection" : "direct";
  const inspecting = single && type === "inspection";
  const navigate = useNavigate();
  const { location } = useAppLocation();

  const [loading, setLoading] = useState(true);
  const [plan, setPlan] = useState(null);
  const [unavailable, setUnavailable] = useState("");
  const [info, setInfo] = useState({
    name: "", phone: "", city: "", area: "", address: "", lat: null, lng: null,
    state: "", pincode: "", landmark: "",
  });
  useProfileContact(setInfo);
  const [schedule, setSchedule] = useState({ mode: "", at: null });
  const [choosingSlot, setChoosingSlot] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [mapAvailable, setMapAvailable] = useState(null);
  const [pending, setPending] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [done, setDone] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const pin = { latitude: location?.latitude, longitude: location?.longitude };
    (single ? amcApi.getPlanCheckout(id, type, pin) : amcApi.getMembership(id, pin))
      .then((row) => !cancelled && setPlan(row || null))
      .catch((error) => {
        if (cancelled) return;
        setPlan(null);
        setUnavailable(error?.response?.data?.message || "This plan is not available right now.");
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [id, single, type, location?.latitude, location?.longitude]);

  useEffect(() => {
    if (location?.city) setInfo((c) => (c.city ? c : { ...c, city: location.city }));
  }, [location?.city]);

  const handlePick = (place) => {
    setInfo((c) => ({
      ...c,
      address: place.address || c.address,
      lat: place.lat,
      lng: place.lng,
      city: place.city || c.city,
      area: place.area || c.area,
      state: place.state || c.state,
      pincode: place.pincode || c.pincode,
    }));
  };

  const verifyPayment = async (subscriptionId, response) => {
    setVerifying(true);
    try {
      const subscription = await amcApi.verifySubscriptionPayment(subscriptionId, {
        razorpayOrderId: response.razorpay_order_id,
        razorpayPaymentId: response.razorpay_payment_id,
        razorpaySignature: response.razorpay_signature,
      });
      setPending(null);
      setDone(subscription);
      window.scrollTo?.(0, 0);
    } catch (error) {
      toast.error(
        error?.response?.data?.message ||
          "We could not confirm your payment yet. If money was deducted your plan starts as soon as it is confirmed.",
      );
    } finally {
      setVerifying(false);
    }
  };

  const openCheckout = async (subscription, razorpay) => {
    setPending(subscription);
    await initRazorpayPayment({
      key: razorpay.key,
      amount: razorpay.amount,
      currency: razorpay.currency,
      order_id: razorpay.orderId,
      name: razorpay.name,
      description: razorpay.description,
      notes: razorpay.notes,
      prefill: { name: info.name.trim(), contact: info.phone.trim() },
      handler: (response) => verifyPayment(subscription.id, response),
      onError: (error) => toast.error(error?.description || "Payment failed. You can try again."),
      onClose: () => toast("Payment not completed. Your plan is saved — you can pay whenever you are ready."),
    });
  };

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    const city = info.city.trim();
    if (!info.name.trim() || !info.phone.trim()) {
      toast.error("Please enter your name and contact phone number.");
      return;
    }
    const hasPin = Number.isFinite(info.lat) && Number.isFinite(info.lng);
    if (mapAvailable !== false && !hasPin) {
      toast.error("Search your address and pin the exact spot on the map.");
      document.getElementById("site-location")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (mapAvailable === false && !info.address.trim()) {
      toast.error("Please type the full address.");
      return;
    }
    if (!city) {
      toast.error("Please enter the city.");
      return;
    }
    if (inspecting && !isScheduled(schedule)) {
      setChoosingSlot(true);
      return;
    }
    setSubmitting(true);
    try {
      const body = {
        contact: { name: info.name.trim(), phone: info.phone.trim() },
        address: info.address.trim(),
        landmark: info.landmark.trim(),
        area: info.area.trim(),
        city,
        state: info.state.trim(),
        pincode: info.pincode.trim(),
        location: hasPin ? { lat: info.lat, lng: info.lng } : null,
      };
      const { subscription, razorpay } = single
        ? await amcApi.bookPlan(plan.id, {
          ...body,
          type,
          ...(inspecting ? { scheduleMode: schedule.mode, scheduledAt: schedule.at?.toISOString() } : {}),
        })
        : await amcApi.purchaseMembership({ ...body, membershipId: plan.id });
      if (razorpay) await openCheckout(subscription, razorpay);
      else {
        setDone(subscription);
        window.scrollTo?.(0, 0);
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || "Could not start your purchase. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayPending = async () => {
    setSubmitting(true);
    try {
      const { subscription, razorpay } = await amcApi.getSubscriptionPayment(pending.id);
      await openCheckout(subscription, razorpay);
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || "Could not open the payment. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <ConstructionPageShell showBottomNav={false}>
        <ConstructionPageHeader title="Buy plan" backTo={HOME_PATH} />
        <div className="mx-auto w-full max-w-xl px-4 py-5"><p className="text-sm text-gray-500">Loading…</p></div>
      </ConstructionPageShell>
    );
  }

  // Paid and running.
  if (done) {
    const theme = memberTheme(done.plan?.tier);
    return (
      <ConstructionPageShell showBottomNav={false}>
        <ConstructionPageHeader title={done.bookingType === "inspection" ? "Inspection booked" : "Plan active"} backTo={HOME_PATH} />
        <div className="mx-auto w-full max-w-xl space-y-4 px-4 py-5">
          <div className="rounded-2xl bg-white p-5 text-center shadow-xs ring-1 ring-slate-200">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
            <h1 className="mt-2 text-lg font-extrabold text-slate-900">{done.plan?.name} {done.bookingType === "inspection" ? "booked" : "is active"}</h1>
            <p className="mt-1 text-xs font-medium text-slate-500">
              {done.bookingType === "inspection"
                ? done.schedule?.mode === "slot"
                  ? `Your visit is booked for ${whenLabel(done.schedule.at)}.`
                  : done.schedule?.windowHours > 0
                    ? `A technician will reach you within ${done.schedule.windowHours} hours.`
                    : "A technician is being sent to you as soon as possible."
                : `Covered until ${longDate(done.endsAt)} · ${done.daysLeft} days`}
            </p>
          </div>

          <p className="text-sm text-gray-600">
            {done.payment?.amount > 0 ? `Payment of ${rupees(done.payment.amount)} received. ` : ""}Reference {done.reference}.
          </p>

          <ul className="space-y-2">
            {done.services.map((service) => {
              const Icon = serviceIcon(service.icon);
              return (
                <li key={service.id} className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-700">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-900">{service.name}</span>
                  <span className="shrink-0 text-xs font-bold text-slate-700">{service.visitsTotal} visits</span>
                </li>
              );
            })}
          </ul>

          <button type="button" onClick={() => navigate(`/amc/my-plans/${done.id}`)} className={`${primaryButton} w-full`}>
            View my plan
          </button>
          <button
            type="button"
            onClick={() => navigate(HOME_PATH)}
            className="w-full rounded-md border border-gray-300 py-2.5 text-sm font-semibold text-gray-700"
          >
            Back to AMC
          </button>
        </div>
      </ConstructionPageShell>
    );
  }

  // Saved but not paid: the plan exists but gives no cover yet.
  if (pending) {
    return (
      <ConstructionPageShell showBottomNav={false}>
        <ConstructionPageHeader title="Complete payment" backTo={HOME_PATH} />
        <div className="mx-auto w-full max-w-xl px-4 py-5">
          <h1 className="text-lg font-semibold text-gray-900">Finish paying for {pending.plan?.name}</h1>
          <p className="mt-2 text-sm text-gray-600">
            Your plan is saved. Your cover starts the moment the {rupees(pending.payment?.amount)} payment is confirmed.
          </p>
          <button
            type="button"
            onClick={handlePayPending}
            disabled={submitting || verifying}
            className={`${primaryButton} mt-5 w-full sm:w-auto`}
          >
            {verifying ? "Confirming payment…" : `Pay ${rupees(pending.payment?.amount)}`}
          </button>
          <p className="mt-3 text-xs text-gray-500">
            Paid already? It can take a moment to confirm. Your plan starts automatically once it does.
          </p>
        </div>
      </ConstructionPageShell>
    );
  }

  if (!plan) {
    return (
      <ConstructionPageShell showBottomNav={false}>
        <ConstructionPageHeader title="Buy plan" backTo={HOME_PATH} />
        <div className="px-3.5 py-6 sm:px-4">
          <EmptyState
            icon={ShieldCheck}
            title="Plan not available"
            detail={unavailable}
            action={
              <button type="button" onClick={() => navigate(HOME_PATH)} className={primaryButton}>
                See other plans
              </button>
            }
          />
        </div>
      </ConstructionPageShell>
    );
  }

  const theme = memberTheme(plan.tier);
  const instantCharge = inspecting && schedule.mode === "instant" ? plan.instant?.charge || 0 : 0;
  const payable = (plan.advanceAmount || plan.price) + instantCharge;

  return (
    <ConstructionPageShell showBottomNav={false}>
      <ConstructionPageHeader
        title={inspecting ? "Book inspection" : `Book ${plan.name}`}
        backTo={single ? undefined : `/amc/m/${plan.id}`}
      />

      <div className="mx-auto w-full max-w-xl px-4 py-5">
        <div className="rounded-2xl border-t-[3px] border-orange-500 bg-white p-4 shadow-xs ring-1 ring-slate-200">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-orange-700">
            {inspecting ? "Inspection visit" : `${theme.label} plan`}
          </p>
          <h1 className="mt-1 text-lg font-extrabold text-slate-900">{plan.name}</h1>
          <p className="mt-1 text-xs font-medium text-slate-500">
            {plan.serviceCount} service{plan.serviceCount === 1 ? "" : "s"} · {plan.totalVisits} visits ·{" "}
            {durationLabel(plan.durationMonths)}
          </p>
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {plan.services.map((s) => {
              const Icon = serviceIcon(s.icon);
              return (
                <li key={s.id} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">
                  <Icon className="h-3 w-3 text-orange-500" /> {s.name} · {s.visits}×
                </li>
              );
            })}
          </ul>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div className="rounded-md border border-gray-200 p-4 text-sm">
            <div className="flex justify-between font-medium text-gray-900">
              <span>{plan.advanceAmount ? "Advance to pay now" : "Pay now"}</span>
              <span>{payable > 0 ? rupees(payable) : "Free"}</span>
            </div>
            {instantCharge > 0 ? (
              <div className="mt-1 flex justify-between text-gray-600">
                <span>Includes instant charge</span>
                <span>{rupees(instantCharge)}</span>
              </div>
            ) : null}
            {plan.advanceAmount ? (
              <div className="mt-1 flex justify-between text-gray-600">
                <span>{plan.balanceMode === "at_end" ? "Balance, before the last visit" : `Balance, over ${plan.totalVisits} visits`}</span>
                <span>{rupees(plan.price - plan.advanceAmount)}</span>
              </div>
            ) : null}
            <p className="mt-1 flex items-start gap-1.5 text-xs text-gray-500">
              <BadgeCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              {inspecting
                ? "A technician inspects first, then we send you the exact price. You pay it only if you agree."
                : `Your cover starts the day you pay and runs for ${durationLabel(plan.durationMonths)}.`}
              {!inspecting && plan.advanceAmount ? " If we cannot send anyone for a service, its advance comes back to your wallet." : ""}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="name" className={labelClass}>Full name <span className="text-red-500">*</span></label>
              <input id="name" type="text" value={info.name} onChange={(e) => setInfo((c) => ({ ...c, name: e.target.value }))} className={inputClass} required />
            </div>
            <div>
              <label htmlFor="phone" className={labelClass}>Mobile number <span className="text-red-500">*</span></label>
              <input id="phone" type="tel" value={info.phone} onChange={(e) => setInfo((c) => ({ ...c, phone: e.target.value }))} className={inputClass} required />
            </div>

            <div id="site-location" className="sm:col-span-2">
              <span className={labelClass}>Where should we visit? <span className="text-red-500">*</span></span>
              <SiteLocationPicker
                value={{ address: info.address, lat: info.lat, lng: info.lng }}
                onPick={handlePick}
                onAvailability={setMapAvailable}
                disabled={submitting || verifying}
              />
            </div>

            {mapAvailable === false ? (
              <div className="sm:col-span-2">
                <label htmlFor="address" className={labelClass}>Full address <span className="text-red-500">*</span></label>
                <textarea
                  id="address"
                  rows={2}
                  placeholder="House / flat number, street, locality"
                  value={info.address}
                  onChange={(e) => setInfo((c) => ({ ...c, address: e.target.value }))}
                  className={inputClass}
                />
              </div>
            ) : null}

            <div className="sm:col-span-2">
              <label htmlFor="landmark" className={labelClass}>Flat / house number or landmark</label>
              <input
                id="landmark"
                type="text"
                placeholder="Optional, e.g. Flat 302, near the temple"
                value={info.landmark}
                onChange={(e) => setInfo((c) => ({ ...c, landmark: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="city" className={labelClass}>City <span className="text-red-500">*</span></label>
              <input id="city" type="text" placeholder="e.g. Indore" value={info.city} onChange={(e) => setInfo((c) => ({ ...c, city: e.target.value }))} className={inputClass} required />
            </div>
            <div>
              <label htmlFor="locality" className={labelClass}>Area / locality</label>
              <input id="locality" type="text" placeholder="e.g. Vijay Nagar" value={info.area} onChange={(e) => setInfo((c) => ({ ...c, area: e.target.value }))} className={inputClass} />
            </div>
            <div>
              <label htmlFor="pincode" className={labelClass}>Pincode</label>
              <input
                id="pincode"
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="6 digits"
                value={info.pincode}
                onChange={(e) => setInfo((c) => ({ ...c, pincode: e.target.value.replace(/\D/g, "") }))}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="state" className={labelClass}>State</label>
              <input id="state" type="text" value={info.state} onChange={(e) => setInfo((c) => ({ ...c, state: e.target.value }))} className={inputClass} />
            </div>
          </div>

          {inspecting ? (
            <SchedulePicker
              value={schedule}
              onChange={setSchedule}
              open={choosingSlot}
              onOpenChange={setChoosingSlot}
              windowHours={plan.instant?.windowHours || 0}
              charge={plan.instant?.charge || 0}
              slotMinutes={plan.instant?.slotMinutes || 60}
              openTime={plan.instant?.openTime}
              closeTime={plan.instant?.closeTime}
            />
          ) : null}

          {inspecting && !isScheduled(schedule) ? (
            <button type="button" onClick={() => setChoosingSlot(true)} className={`${primaryButton} w-full`}>
              Select date &amp; time slot
            </button>
          ) : (
            <button type="submit" disabled={submitting || verifying} className={`${primaryButton} w-full`}>
              {submitting || verifying
                ? "Please wait…"
                : payable > 0 ? `Pay ${rupees(payable)}` : "Book free inspection"}
            </button>
          )}
        </form>
      </div>
    </ConstructionPageShell>
  );
}
