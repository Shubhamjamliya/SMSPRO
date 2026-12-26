import { useEffect, useState } from "react";
import { toast } from "sonner";
import constructionApi from "../services/api";
import { dateTime } from "../../shared/format";

/** The codes the customer reads out on delivery, and a complaint afterwards. Shows nothing when codes are not used. */
export default function DeliveryCodes({ requestId, status }) {
  const [deliveries, setDeliveries] = useState([]);
  const [open, setOpen] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    constructionApi.getDeliveries(requestId).then(setDeliveries).catch(() => toast.error("Could not load your delivery code"));
  }, [requestId, status]);

  const run = async (fn, done) => {
    setBusy(true);
    try {
      setDeliveries(await fn());
      setOpen("");
      setText("");
      toast.success(done);
    } catch (error) {
      toast.error(error?.response?.data?.message || "That did not go through");
    } finally {
      setBusy(false);
    }
  };

  return deliveries.map((d, index) => (
    <div key={d.id} className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
      <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-400">Delivery {deliveries.length > 1 ? index + 1 : ""}</p>
      {d.items.map((i, n) => (
        <p key={n}>
          {i.name}: {i.quantity} {i.unit}
          {d.status === "delivered" && (i.received < i.quantity || i.damaged > 0) ? <b className="text-amber-700"> · {i.received} good{i.damaged > 0 ? `, ${i.damaged} damaged` : ""}</b> : null}
        </p>
      ))}
      {d.status === "delivered" ? (
        <p className="font-semibold text-emerald-700">Delivered {dateTime(d.deliveredAt)}</p>
      ) : (
        <div className="rounded-lg bg-amber-50 p-3 text-center">
          <p className="text-3xl font-black tracking-[0.35em] text-slate-900">{d.code}</p>
          <p className="mt-1 text-[12px] font-bold text-amber-800">Give this code only after you have checked the material.</p>
          {d.blocked ? (
            <button type="button" disabled={busy} onClick={() => run(() => constructionApi.newDeliveryCode(requestId, d.id), "Here is your new code")} className="mt-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white">
              Wrong code was tried too often. Get a new one
            </button>
          ) : null}
        </div>
      )}
      {d.complaint ? (
        <p className="rounded-lg bg-slate-100 p-3">
          Your complaint: {d.complaint.text}<br />
          <b>{d.complaint.status === "open" ? "Our team is looking at it." : d.complaint.answer}</b>
        </p>
      ) : d.canComplain ? (
        open === d.id ? (
          <div className="space-y-2">
            <textarea rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder="What is wrong?" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-[14px] outline-none focus:border-blue-500" />
            <div className="flex gap-2">
              <button type="button" onClick={() => setOpen("")} className="flex-1 rounded-lg border border-slate-300 py-2.5 font-bold">Back</button>
              <button type="button" disabled={busy || text.trim().length < 3} onClick={() => run(() => constructionApi.complainAboutDelivery(requestId, d.id, text.trim()), "Complaint sent")} className="flex-1 rounded-lg bg-slate-900 py-2.5 font-bold text-white disabled:opacity-50">Send complaint</button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setOpen(d.id)} className="w-full rounded-lg border border-slate-300 py-2.5 font-bold">
            Something wrong? Tell us before {dateTime(d.complainUntil)}
          </button>
        )
      ) : null}
    </div>
  ));
}
