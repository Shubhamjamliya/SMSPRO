import { Button, Span } from "@/dom/elements";
import { useState } from "react";
import { Loader2, Volume2 } from "@/dom/lucide";
import { toast } from "@/dom/toast";
import { restaurantAPI } from "@/services/api";

const debugError = (...args) => {};

export default function ResendNotificationButton({ orderId, mongoId, onSuccess }) {
  const [loading, setLoading] = useState(false);

  const handleResend = async (e) => {
    // Check if e exists before accessing stopPropagation
    if (e && typeof e.stopPropagation === "function") {
      e.stopPropagation(); // Prevent card click
    }

    if (loading) return;

    try {
      setLoading(true);
      const id = mongoId || orderId;
      const response = await restaurantAPI.resendDeliveryNotification(id);

      if (response.data?.success) {
        toast.success(
          `Notification sent to ${response.data.data?.notifiedCount || 0} delivery partners`,
        );
        // Refresh orders if onSuccess callback is provided
        if (onSuccess) {
           onSuccess();
        }
      } else {
        toast.error(response.data?.message || "Failed to send notification");
      }
    } catch (error) {
      debugError("Error resending notification:", error);
      toast.error(
        error.response?.data?.message ||
          "Failed to send notification. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      type="button"
      onClick={handleResend}
      disabled={loading}
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-blue-100 text-blue-700 border border-blue-300 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      title="Resend notification to delivery partners">
      {loading ? (
        <>
          <Loader2 className="w-3 h-3 animate-spin" />
          <Span>Sending...</Span>
        </>
      ) : (
        <>
          <Volume2 className="w-3 h-3" />
          <Span>Resend</Span>
        </>
      )}
    </Button>
  );
}
