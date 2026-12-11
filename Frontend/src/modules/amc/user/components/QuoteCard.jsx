import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { initRazorpayPayment } from "@food/utils/razorpay";
import amcApi from "../services/api";
import { rupees } from "./MembershipBox";

/** The price sent after an inspection: pay it to start the cover, or say no. */
export default function QuoteCard({ subscriptionId, quote, onChanged }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const accept = async () => {
    setBusy(true);
    try {
      const { subscription, razorpay } = await amcApi.acceptQuote(subscriptionId);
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
            await amcApi.verifySubscriptionPayment(subscription.id, {
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            toast.success("Payment received. Your plan is active.");
            navigate(`/amc/my-plans/${subscription.id}`);
          } catch (error) {
            toast.error(error?.response?.data?.message || "We could not confirm your payment yet.");
            onChanged();
          }
        },
        onError: (error) => toast.error(error?.description || "Payment failed. You can try again."),
        onClose: () => toast("Payment not completed. You can pay whenever you are ready."),
      });
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || "Could not open the payment.");
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  const decline = async () => {
    setBusy(true);
    try {
      await amcApi.declineQuote(subscriptionId);
      toast.success("We have noted that you do not want it");
    } catch (error) {
      toast.error(error?.response?.data?.message || "That did not work");
    } finally {
      await onChanged();
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border-t-[3px] border-orange-500 bg-white p-4 shadow-xs ring-1 ring-slate-200">
      <p className="text-[10px] font-extrabold uppercase tracking-wider text-orange-700">Price after inspection</p>
      <p className="mt-1 text-2xl font-extrabold text-slate-900">{rupees(quote.price)}</p>
      {quote.addons?.length || quote.feeDiscount ? (
        <ul className="mt-2 space-y-1 border-y border-slate-100 py-2 text-[13px] text-slate-700">
          <li className="flex justify-between gap-3"><span>Yearly cover</span><b>{rupees(quote.coverPrice)}</b></li>
          {(quote.addons || []).map((a) => (
            <li key={a.name} className="flex justify-between gap-3">
              <span>{a.name}{a.qty > 1 ? ` × ${a.qty}` : ""} <span className="text-slate-400">(one-time)</span></span>
              <b>{rupees(a.price * a.qty)}</b>
            </li>
          ))}
          {quote.feeDiscount ? (
            <li className="flex justify-between gap-3 text-emerald-700"><span>Inspection fee already paid</span><b>− {rupees(quote.feeDiscount)}</b></li>
          ) : null}
        </ul>
      ) : null}
      {quote.note ? <p className="mt-1 text-[13px] font-medium text-slate-600">{quote.note}</p> : null}
      {quote.status === "sent" ? (
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={decline} disabled={busy} className="flex-1 rounded-xl border border-slate-300 py-2.5 text-sm font-bold text-slate-700 disabled:opacity-60">
            Not now
          </button>
          <button type="button" onClick={accept} disabled={busy} className="flex-[1.4] rounded-xl bg-orange-600 py-2.5 text-sm font-extrabold text-white hover:bg-orange-500 disabled:opacity-60">
            Accept and pay
          </button>
        </div>
      ) : quote.status === "accepted" ? (
        <button type="button" onClick={() => navigate(`/amc/my-plans/${quote.coverId}`)} className="mt-3 w-full rounded-xl border border-slate-300 py-2.5 text-sm font-bold text-slate-700">
          Open your plan
        </button>
      ) : (
        <p className="mt-2 text-xs font-semibold text-slate-500">You declined this price.</p>
      )}
    </section>
  );
}
