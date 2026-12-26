import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import SupplierShell from "../components/SupplierShell";
import EnquiryReplyForm from "../../shared/EnquiryReplyForm";
import supplierApi, { errorMessage } from "../supplierApi";
import { dateTime } from "../../shared/format";

const NOTE = {
  answered: "Your price has been sent. You can change it until the customer gets a quotation.",
  declined: "You said you can't supply this. You can still send a price.",
  expired: "The time has passed, but you can still send a price.",
  won: "You were chosen. The order is under Orders.",
  closed: "This request is closed. Thank you for answering.",
};

export default function SupplierEnquiry() {
  const { id } = useParams();
  const [enquiry, setEnquiry] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => supplierApi.getEnquiry(id).then(setEnquiry)
    .catch((e) => setError(errorMessage(e, "Could not load this request"))), [id]);
  useEffect(() => { load(); }, [load]);

  const send = async (body) => {
    setBusy(true);
    try {
      setEnquiry(await supplierApi.replyEnquiry(id, body));
      toast.success("Answer sent");
    } catch (e) {
      toast.error(errorMessage(e, "Could not send your answer"));
      load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <SupplierShell title="Price request" backTo="/material-supplier/orders">
      {error ? <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : null}
      {!enquiry ? (error ? null : <div className="h-40 animate-pulse rounded-2xl bg-gray-100" />) : (
        <section className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4">
          <p className="text-sm text-gray-700">Deliver to <b>{enquiry.area}</b>{enquiry.distanceKm != null ? `, about ${enquiry.distanceKm} km away` : ""}</p>
          {enquiry.status === "asked" ? <p className="text-xs text-gray-500">Please answer by {dateTime(enquiry.expiresAt)}.</p> : null}
          {NOTE[enquiry.status] ? (
            <p className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-800">
              {enquiry.status === "answered" && enquiry.reply?.officePrice
                ? "This is our office's price, with delivery. Press Send price to agree, or change it first."
                : NOTE[enquiry.status]}
            </p>
          ) : null}
          {enquiry.canAnswer ? (
            <EnquiryReplyForm key={enquiry.status} enquiry={enquiry} busy={busy} onSubmit={send} />
          ) : enquiry.items.map((i) => <p key={i.line} className="text-sm text-gray-700">{[i.name, i.brand].filter(Boolean).join(", ")}: {i.quantity} {i.unit}</p>)}
        </section>
      )}
    </SupplierShell>
  );
}
