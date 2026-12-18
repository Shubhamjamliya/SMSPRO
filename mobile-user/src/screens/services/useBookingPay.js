// Paying for a booking online, or choosing cash, from its own page or from live tracking.
import hs from "../../api/homeservice";
import { useAction } from "../../components/kit";
import { toast } from "../../components/ui";
import { idOf } from "../../components/services/ui";
import { useAuth } from "../../context/AuthContext";
import { payAndVerify } from "../../lib/razorpay";

export default function useBookingPay(booking, onDone) {
  const { user } = useAuth();
  const [busy, run] = useAction();
  /** Opens Razorpay for an order the server made, and says how it went. */
  const checkout = async (razorpay, description, verify) => {
    const outcome = await payAndVerify({ razorpay, description, verify, prefill: { name: user?.name, phone: user?.phone } });
    if (outcome.status === "paid") toast.success("Payment successful!");
    else toast(outcome.cancelled ? "Payment not completed." : outcome.message);
    await onDone();
  };
  return {
    busy,
    run,
    checkout,
    payOnline: () =>
      run(async () => checkout(await hs.createPaymentOrder(idOf(booking)), `Payment for ${booking.serviceName || "service"}`, hs.verifyPayment), { errorFallback: "Failed to process payment" }),
    payAtHome: (after) =>
      run(async () => {
        await hs.confirmPayAtHome(idOf(booking));
        after?.();
        await onDone();
      }, { success: "Payment method selected!", errorFallback: "Failed to process request" }),
  };
}
