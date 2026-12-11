import { useState } from "react";
import { toast } from "sonner";
import { CalendarDays, CheckCircle2, KeyRound, Phone, UserCheck } from "lucide-react";
import { initRazorpayPayment } from "@food/utils/razorpay";
import amcApi from "../services/api";
import { SectionLabel } from "@/modules/construction/user/components/ui";
import { getImageUrl } from "@/shared/utils/getImageUrl";
import { rupees } from "./MembershipBox";

const card = "rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200";

const dayLabel = (value) =>
  new Date(value).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

const STATE = {
  pending: { label: "Date coming soon", className: "bg-slate-100 text-slate-600" },
  scheduled: { label: "Scheduled", className: "bg-blue-50 text-blue-700" },
  in_progress: { label: "Work going on", className: "bg-amber-50 text-amber-700" },
  completed: { label: "Done", className: "bg-emerald-50 text-emerald-700" },
  cancelled: { label: "Cancelled", className: "bg-slate-100 text-slate-500" },
};

function Photos({ label, urls }) {
  if (!urls?.length) return null;
  return (
    <div>
      <p className="mb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {urls.map((url) => (
          <a key={url} href={getImageUrl(url)} target="_blank" rel="noopener noreferrer">
            <img src={getImageUrl(url)} alt={`${label} the work`} className="h-14 w-14 rounded-lg object-cover ring-1 ring-slate-200" />
          </a>
        ))}
      </div>
    </div>
  );
}

/**
 * The working side of a bought plan: who is coming, on which day, the OTP to give at the
 * door, what is still to be paid and what was refunded. All of it comes from the server;
 * the only thing the customer does here is pay.
 */
export default function PlanVisits({ subscriptionId, extras, onPaid }) {
  const [paying, setPaying] = useState("");

  const pay = async (dueId) => {
    setPaying(dueId);
    try {
      const { razorpay } = await amcApi.getDuePayment(subscriptionId, dueId);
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
            await amcApi.verifyDuePayment(subscriptionId, dueId, {
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            toast.success("Payment received");
          } catch (error) {
            toast.error(error?.response?.data?.message || "We could not confirm your payment yet. It will update once confirmed.");
          }
          onPaid();
        },
        onError: (error) => toast.error(error?.description || "Payment failed. You can try again."),
        onClose: () => toast("Payment not completed. You can pay whenever you are ready."),
      });
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || "Could not open the payment. Please try again.");
    } finally {
      setPaying("");
    }
  };

  const { visits = [], dues = [], technicians = [], refunds = [] } = extras;
  const dueById = new Map(dues.map((d) => [d.id, d]));
  const live = visits.filter((v) => v.status !== "cancelled");
  const openDues = dues.filter((d) => d.status === "due");
  const balance = openDues.reduce((n, d) => n + d.amount, 0);

  const payButton = (due, text) => (
    <button
      type="button"
      onClick={() => pay(due.id)}
      disabled={Boolean(paying)}
      className="shrink-0 rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-orange-500 disabled:opacity-60"
    >
      {paying === due.id ? "Opening…" : text || `Pay ${rupees(due.amount)}`}
    </button>
  );

  return (
    <>
      {live.length ? (
        <section>
          <SectionLabel>Your visits</SectionLabel>
          <ul className="space-y-2.5">
            {live.map((v) => {
              const state = STATE[v.status] || STATE.pending;
              const due = v.payFirstDueId ? dueById.get(v.payFirstDueId) : null;
              return (
                <li key={v.id} className={card}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-extrabold text-slate-900">{v.serviceName}</p>
                      <p className="text-xs font-medium text-slate-500">Visit {v.sequence} of {v.totalForService}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold ${state.className}`}>{state.label}</span>
                  </div>
                  {v.date ? (
                    <p className="mt-2 flex items-center gap-1.5 text-[13px] font-bold text-slate-800">
                      <CalendarDays className="h-3.5 w-3.5 text-orange-500" /> {dayLabel(v.date)}
                    </p>
                  ) : null}

                  {due ? (
                    <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2">
                      <p className="text-xs font-semibold text-amber-900">Pay {rupees(due.amount)} before this visit can start.</p>
                      {payButton(due, "Pay now")}
                    </div>
                  ) : null}

                  {v.otp ? (
                    <div className="mt-2.5 rounded-xl border border-dashed border-orange-300 bg-orange-50 px-3 py-2.5">
                      <p className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                          <KeyRound className="h-4 w-4 text-orange-600" /> Visit OTP
                        </span>
                        <span className="text-xl font-extrabold tracking-[0.3em] text-slate-900">{v.otp}</span>
                      </p>
                      <p className="mt-1 text-[11px] font-medium text-slate-500">
                        Share it only when the technician is at your door.
                      </p>
                    </div>
                  ) : null}

                  {v.beforePhotos.length || v.afterPhotos.length ? (
                    <div className="mt-2.5 flex flex-wrap gap-4">
                      <Photos label="Before" urls={v.beforePhotos} />
                      <Photos label="After" urls={v.afterPhotos} />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {technicians.some((t) => !t.cancelled) ? (
        <section>
          <SectionLabel>Your technicians</SectionLabel>
          <ul className={`${card} divide-y divide-slate-100 !py-1`}>
            {technicians.filter((t) => !t.cancelled).map((t) => (
              <li key={t.subcategoryId} className="flex items-center gap-3 py-2.5">
                <UserCheck className={`h-4 w-4 shrink-0 ${t.technician ? "text-emerald-600" : "text-slate-300"}`} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-extrabold text-slate-900">{t.serviceName}</p>
                  <p className="truncate text-xs font-medium text-slate-500">{t.technician ? t.technician.name : "We are finding a technician"}</p>
                </div>
                {t.technician?.phone ? (
                  <a href={`tel:${t.technician.phone}`} className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700">
                    <Phone className="h-3.5 w-3.5" /> Call
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {refunds.length ? (
        <section>
          <SectionLabel>Refunds</SectionLabel>
          <ul className="space-y-2">
            {refunds.map((r, i) => (
              <li key={i} className="rounded-2xl bg-emerald-50 p-3.5 text-[13px] font-semibold text-emerald-900 ring-1 ring-emerald-100">
                {rupees(r.amount)} added to your wallet — {r.serviceName} was cancelled.
                {r.reason ? <span className="mt-0.5 block text-xs font-medium text-emerald-800">{r.reason}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {dues.length ? (
        <section>
          <SectionLabel action={<span className="text-xs font-bold text-slate-500">{balance ? `${rupees(balance)} left` : "All paid"}</span>}>
            Balance
          </SectionLabel>
          <ul className={`${card} divide-y divide-slate-100 !py-1`}>
            {dues.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-bold text-slate-800">{d.label}</p>
                  <p className="text-xs font-medium text-slate-500">{rupees(d.amount)}</p>
                </div>
                {d.status === "paid" ? (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-extrabold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" /> Paid
                  </span>
                ) : payButton(d)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
