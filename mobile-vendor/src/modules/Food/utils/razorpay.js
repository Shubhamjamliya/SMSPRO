// @native
// Razorpay Checkout through its Android SDK, with the web's options and callbacks.
import RazorpayCheckout from "react-native-razorpay";

const errorOf = (raw) => {
  try {
    const parsed = JSON.parse(raw?.description)?.error;
    if (parsed) return parsed;
  } catch {
    // description is plain text
  }
  return { description: raw?.description && raw.description !== "undefined" ? raw.description : "Payment failed. Please try again.", reason: raw?.reason };
};

/** handler(response) on success, onError(error) on failure, onClose() when the user backs out. */
export async function initRazorpayPayment({ key, amount, currency = "INR", order_id, name, description, prefill = {}, notes = {}, image, handler, onError, onClose }) {
  let response;
  try {
    response = await RazorpayCheckout.open({
      key,
      amount,
      currency,
      order_id,
      name: name || "SMSPRO",
      description: description || "Order Payment",
      prefill: { name: prefill.name || "", email: prefill.email || "", contact: prefill.contact || "" },
      notes,
      theme: { color: "#FF6A00" },
      retry: { enabled: true, max_count: 3 },
      ...(image ? { image } : {}),
    });
  } catch (raw) {
    const error = errorOf(raw);
    const cancelled = raw?.code === 0 || /cancel/i.test(`${error.reason || ""} ${error.description || ""}`);
    if (cancelled) onClose?.({ reason: "dismiss", razorpayOrderId: order_id });
    else onError?.(error);
    return;
  }
  await handler?.(response);
}

/** checkout.js's class, for the screens that use `new Razorpay(options).open()`. */
export class Razorpay {
  constructor(options) { this.options = options; }
  on(event, fn) { if (event === "payment.failed") this.failed = fn; }
  open() {
    const { modal, ...options } = this.options;
    initRazorpayPayment({ ...options, onClose: () => modal?.ondismiss?.(), onError: (error) => { this.failed?.({ error }); modal?.ondismiss?.(); } });
  }
}
