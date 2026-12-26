import { useState } from "react";
import { toast } from "sonner";
import Button from "@/shared/components/ui/Button";
import constructionAdminApi from "../services/adminApi";
import { dateTime } from "../../shared/format";

const TEXT = {
  waiting: () => "Waiting for the customer's advance. Suppliers are offered this as soon as you record it.",
  offering: (s) => `Offered to nearby suppliers until ${dateTime(s.offersUntil)}. The first to accept gets it.`,
  taken: () => "Taken. The supplier's order is below.",
  none: () => "Nobody has taken all of it. Order the rest yourself below, or offer it again.",
};

/** Where a first-to-accept booking stands. Nothing for a booking the office quotes itself. */
export default function OfferState({ request, onChanged }) {
  const [busy, setBusy] = useState(false);
  const { sourcing } = request;
  if (sourcing?.mode !== "first" || !["accepted", "dispatched"].includes(request.status) || !TEXT[sourcing.state]) return null;
  const again = async () => {
    setBusy(true);
    try {
      const { suppliers, request: next } = await constructionAdminApi.offerBookingAgain(request._id);
      toast.success(`Offered to ${suppliers} supplier${suppliers === 1 ? "" : "s"}`);
      onChanged(next);
    } catch (error) {
      toast.error(error?.response?.data?.message || "Could not offer it again");
      onChanged();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm ${sourcing.state === "none" ? "bg-amber-50 text-amber-900" : "bg-sky-50 text-sky-900"}`}>
      <span className="min-w-0 flex-1">{TEXT[sourcing.state](sourcing)}</span>
      {sourcing.state === "none" ? <Button size="sm" isLoading={busy} onClick={again}>Offer again</Button> : null}
    </div>
  );
}
