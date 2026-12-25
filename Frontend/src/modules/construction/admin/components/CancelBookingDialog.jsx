import { useEffect, useState } from "react";
import { toast } from "sonner";
import Button from "@/shared/components/ui/Button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import constructionAdminApi from "../services/adminApi";
import { fullMoney } from "../../shared/format";
import { CN_DIALOG_CONTENT_CLASS } from "../utils/adminTheme";

/** Confirm a cancellation: why, and what goes back to whom. */
export default function CancelBookingDialog({ booking, open, onClose, onDone }) {
  const options = booking?.cancellable;
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setReason("");
  }, [open]);

  if (!options) return null;

  const submit = async () => {
    setBusy(true);
    try {
      const result = await constructionAdminApi.cancelBooking(booking.kind, booking.id, { reason: reason.trim() });
      toast.success(`Booking cancelled.${result?.refunded ? ` ${fullMoney(result.refunded)} added to the customer's wallet.` : ""}`);
      onClose();
      onDone?.();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Could not cancel the booking");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className={`${CN_DIALOG_CONTENT_CLASS} max-w-md`}>
        <DialogHeader className="shrink-0 border-b border-gray-100 px-4 py-3.5 pr-12 text-left sm:px-5">
          <DialogTitle className="text-base">Cancel booking {booking.reference}?</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 px-4 py-4 sm:px-5">
          <p className="text-sm text-gray-600">
            The customer and contractor are told, and no one visits. This cannot be undone.
          </p>

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Reason for cancelling * (the customer will see this)</span>
            <Textarea rows={2} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
          </label>

          {options.refundable > 0 ? (
            <p className="rounded-xl bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-800">
              {fullMoney(options.refundable)} will be added to the customer&apos;s wallet.
            </p>
          ) : null}
          {options.refundable <= 0 ? <p className="text-sm text-gray-500">There is nothing to refund to the customer.</p> : null}
          {options.contractorFee > 0 ? (
            <p className="text-sm text-gray-600">
              The contractor&apos;s {fullMoney(options.contractorFee)} acceptance fee goes back to their wallet.
            </p>
          ) : null}

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={onClose} disabled={busy}>Keep booking</Button>
            <Button className="bg-red-600 text-white hover:bg-red-700" onClick={submit} disabled={busy || !reason.trim()}>
              {busy ? "Cancelling…" : "Cancel booking"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
