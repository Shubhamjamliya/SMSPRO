// Razorpay Checkout through react-native-razorpay (web @food/utils/razorpay initRazorpayPayment).
// Resolves with {razorpay_order_id, razorpay_payment_id, razorpay_signature}; rejects with an
// Error whose `cancelled` flag is set when the partner closed the sheet.
import { Platform } from "react-native";
import RazorpayCheckout from "react-native-razorpay";

export async function openRazorpay({ key, orderId, amount, currency = "INR", name = "SMSPRO", description = "", prefill = {} }) {
  if (!key || !orderId) throw new Error("Failed to initialise the payment.");
  try {
    return await RazorpayCheckout.open({
      key,
      order_id: orderId,
      amount,
      currency,
      name,
      description,
      prefill: { name: prefill.name || "", email: prefill.email || "", contact: String(prefill.contact || "").replace(/\D/g, "").slice(-10) },
      theme: { color: "#FF6A00" },
    });
  } catch (raw) {
    let detail = null;
    try {
      detail = typeof raw?.description === "string" ? JSON.parse(raw.description)?.error : null;
    } catch {
      detail = null;
    }
    const err = new Error(detail?.description || (typeof raw?.description === "string" ? raw.description : "") || "Payment failed.");
    // Android Checkout.PAYMENT_CANCELED = 0; iOS cancel = 2.
    err.cancelled = raw?.code === (Platform.OS === "android" ? 0 : 2) || detail?.reason === "payment_cancelled";
    throw err;
  }
}
