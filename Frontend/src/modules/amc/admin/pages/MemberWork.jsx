import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  AlertTriangle, ArrowLeft, CalendarDays, CheckCircle2, Loader2, MapPin, Phone, Undo2, UserCheck,
} from "lucide-react";
import { StatusBadge } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import amcAdminApi from "../services/amcAdminApi";
import { getImageUrl } from "@/shared/utils/getImageUrl";
import { shortDate, fullMoney } from "@/modules/construction/shared/format";
import { CN_ADMIN_PAGE_CLASS } from "@/modules/construction/admin/utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

const PLAN_STATUS = {
  active: { tone: "success", label: "Active" },
  expired: { tone: "neutral", label: "Expired" },
  pending_payment: { tone: "warning", label: "Not paid" },
  cancelled: { tone: "danger", label: "Cancelled" },
};
const VISIT_STATUS = {
  pending: { tone: "warning", label: "No date yet" },
  scheduled: { tone: "info", label: "Scheduled" },
  in_progress: { tone: "info", label: "Work going on" },
  completed: { tone: "success", label: "Done" },
  cancelled: { tone: "neutral", label: "Cancelled" },
};
const OFFER_STATUS = {
  pending: "waiting", accepted: "accepted", rejected: "declined", expired: "no reply", closed: "withdrawn",
};

const inputClass = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#FF6A00]";
const dayInput = (value) => {
  if (!value) return "";
  const d = new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function Photos({ label, urls }) {
  if (!urls?.length) return null;
  return (
    <div>
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {urls.map((url) => (
          <a key={url} href={getImageUrl(url)} target="_blank" rel="noopener noreferrer">
            <img src={getImageUrl(url)} alt={`${label} work`} className="h-14 w-14 rounded-lg border border-slate-200 object-cover" />
          </a>
        ))}
      </div>
    </div>
  );
}

/** One visit: the office sets its date, and can close it if the contractor could not. */
function VisitRow({ visit, running, run, busy }) {
  const [date, setDate] = useState(dayInput(visit.date));
  const [closing, setClosing] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => setDate(dayInput(visit.date)), [visit.date]);

  const canSchedule = running && ["pending", "scheduled"].includes(visit.status);
  const canClose = ["scheduled", "in_progress"].includes(visit.status);

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="w-16 text-sm font-semibold text-slate-800">Visit {visit.sequence}</span>
        <StatusBadge {...(VISIT_STATUS[visit.status] || { tone: "neutral", label: visit.status })} />
        {canSchedule ? (
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={date}
              min={dayInput(Date.now())}
              onChange={(e) => setDate(e.target.value)}
              className={inputClass}
              aria-label={`Date of visit ${visit.sequence}`}
            />
            <Button
              size="sm"
              variant="outline"
              disabled={busy || !date || date === dayInput(visit.date)}
              onClick={() => run(() => amcAdminApi.scheduleMembershipVisit(visit.id, date), "Date saved. The customer has been told.")}
            >
              {visit.date ? "Change date" : "Set date"}
            </Button>
          </div>
        ) : visit.date ? (
          <span className="inline-flex items-center gap-1 text-sm text-slate-600"><CalendarDays className="h-3.5 w-3.5" /> {shortDate(visit.date)}</span>
        ) : null}
        {visit.payout?.status === "paid" ? (
          <span className="text-xs font-semibold text-emerald-700">{fullMoney(visit.payout.amount)} paid to contractor</span>
        ) : visit.payout?.status === "failed" ? (
          <span className="text-xs font-semibold text-red-600">Contractor payment failed</span>
        ) : null}
        {canClose ? (
          <button type="button" onClick={() => setClosing((v) => !v)} className="ml-auto text-xs font-semibold text-slate-500 hover:text-slate-800">
            Close without app
          </button>
        ) : null}
      </div>

      {visit.otpAttempts >= 5 ? (
        <p className="mt-1 text-xs font-semibold text-red-600">OTP is locked after 5 wrong tries. Change the date to make a new one.</p>
      ) : null}
      {visit.note ? <p className="mt-1 text-xs text-slate-500">“{visit.note}”</p> : null}

      {closing && canClose ? (
        <div className="mt-2 flex flex-wrap gap-2">
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Why is the office closing it?" className={`${inputClass} min-w-[16rem] flex-1`} />
          <Button
            size="sm"
            disabled={busy || !note.trim()}
            onClick={() => run(() => amcAdminApi.completeMembershipVisit(visit.id, note.trim()), "Visit closed")}
          >
            Mark done
          </Button>
        </div>
      ) : null}

      {visit.beforePhotos.length || visit.afterPhotos.length ? (
        <div className="mt-2 flex flex-wrap gap-4">
          <Photos label="Before" urls={visit.beforePhotos} />
          <Photos label="After" urls={visit.afterPhotos} />
        </div>
      ) : null}
    </li>
  );
}

/** One service of the plan: who does it, its visits, and the refund if nobody can. */
function ServiceCard({ subscriptionId, service, visits, running, run, busy }) {
  const [panel, setPanel] = useState("");
  const [contractors, setContractors] = useState(null);
  const [chosen, setChosen] = useState("");
  const [reason, setReason] = useState("");

  const cancelled = service.assignment === "cancelled";

  const openAssign = async () => {
    setPanel("assign");
    setContractors(null);
    setChosen("");
    try {
      setContractors(await amcAdminApi.getServiceContractors(subscriptionId, service.subcategoryId));
    } catch (error) {
      toast.error(errorMessage(error, "Could not load contractors"));
      setPanel("");
    }
  };

  const state = cancelled
    ? { tone: "neutral", label: "Refunded" }
    : service.contractor
      ? { tone: "success", label: "Contractor assigned" }
      : service.assignment === "needs_admin"
        ? { tone: "danger", label: "Needs a contractor" }
        : { tone: "warning", label: "Asking contractors" };

  return (
    <section className={`rounded-xl border bg-white p-4 ${service.assignment === "needs_admin" ? "border-red-300" : "border-slate-200"}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-slate-900">{service.name}</h3>
          <p className="text-xs text-slate-500">
            {service.visitsUsed} of {service.visitsTotal} visits done · contractor gets {fullMoney(service.contractorAmount)} a visit
          </p>
        </div>
        <StatusBadge {...state} />
      </div>

      {service.contractor ? (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-700">
          <UserCheck className="h-4 w-4 text-emerald-600" />
          <b>{service.contractor.name}</b>
          <a href={`tel:${service.contractor.phone}`} className="text-[#FF6A00] hover:underline">{service.contractor.phone}</a>
        </p>
      ) : null}

      {service.offers.length ? (
        <p className="mt-1.5 text-xs text-slate-500">
          Asked: {service.offers.map((o) => `${o.name} (${OFFER_STATUS[o.status] || o.status}${o.wholePlan ? ", whole plan" : ""})`).join(" · ")}
        </p>
      ) : null}

      {running && !cancelled ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={openAssign}>
            {service.contractor ? "Change contractor" : "Assign contractor"}
          </Button>
          {!service.contractor ? (
            <Button size="sm" variant="outline" onClick={() => setPanel("refund")}>
              <Undo2 className="mr-1.5 h-3.5 w-3.5" /> Refund to wallet
            </Button>
          ) : null}
        </div>
      ) : null}

      {panel === "assign" ? (
        <div className="mt-3 rounded-lg bg-slate-50 p-3">
          {contractors === null ? (
            <p className="text-sm text-slate-500">Loading contractors…</p>
          ) : contractors.length === 0 ? (
            <p className="text-sm text-amber-800">No approved contractor has a zone yet. Give one a zone on the Contractors page.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              <select value={chosen} onChange={(e) => setChosen(e.target.value)} className={`${inputClass} min-w-[18rem] flex-1`} aria-label="Contractor">
                <option value="">Choose a contractor</option>
                {contractors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.phone} — {c.inZone ? "in this zone" : "other zone"}, {c.doesService ? "does this work" : "other trade"}
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                disabled={busy || !chosen}
                onClick={async () => {
                  const ok = await run(() => amcAdminApi.assignServiceContractor(subscriptionId, service.subcategoryId, chosen), "Contractor assigned");
                  if (ok) setPanel("");
                }}
              >
                Assign
              </Button>
              <Button size="sm" variant="outline" onClick={() => setPanel("")}>Cancel</Button>
            </div>
          )}
        </div>
      ) : null}

      {panel === "refund" ? (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3">
          <p className="text-sm text-red-900">
            This cancels <b>{service.name}</b> from the plan and puts its share of the money paid into the customer's wallet. It cannot be undone.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Reason, e.g. no contractor in this area" className={`${inputClass} min-w-[16rem] flex-1`} />
            <Button
              size="sm"
              disabled={busy}
              onClick={async () => {
                const ok = await run(() => amcAdminApi.refundService(subscriptionId, service.subcategoryId, reason.trim()), "Refunded to the customer's wallet");
                if (ok) setPanel("");
              }}
            >
              Yes, refund
            </Button>
            <Button size="sm" variant="outline" onClick={() => setPanel("")}>Keep</Button>
          </div>
        </div>
      ) : null}

      <ul className="mt-3 divide-y divide-slate-100 border-t border-slate-100">
        {visits.map((v) => <VisitRow key={v.id} visit={v} running={running} run={run} busy={busy} />)}
      </ul>
    </section>
  );
}

/** After the inspection visit: the office sends the price of the yearly cover. */
function QuotePanel({ sub, run, busy }) {
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");
  const quote = sub.quote;

  if (!sub.inspected) {
    return (
      <p className="rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-900">
        Inspection booking. Set the visit date below; you can send the price once the visit is done.
      </p>
    );
  }

  return (
    <section className="rounded-xl border border-blue-200 bg-white p-4">
      <h2 className="text-sm font-bold text-slate-900">Price after inspection</h2>
      {quote ? (
        <p className="mt-1 text-sm text-slate-700">
          <b>{fullMoney(quote.price)}</b> —{" "}
          {quote.status === "sent" ? "waiting for the customer" : quote.status === "accepted" ? "accepted and paid" : "declined by the customer"}
          {quote.status === "accepted" && quote.coverId ? (
            <a href={`/admin/amc/members/${quote.coverId}`} className="ml-2 font-semibold text-[#FF6A00] hover:underline">Open the plan</a>
          ) : null}
        </p>
      ) : (
        <p className="mt-1 text-sm text-slate-500">The visit is done. Enter the price of the cover.</p>
      )}
      {quote?.status !== "accepted" && sub.status === "active" ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <input type="number" min={1} value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Price ₹" aria-label="Price" className={`${inputClass} w-32`} />
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={600} placeholder="What the inspection found (customer sees this)" className={`${inputClass} min-w-[16rem] flex-1`} />
          <Button
            size="sm"
            disabled={busy || !(Number(price) >= 1)}
            onClick={async () => {
              const ok = await run(() => amcAdminApi.sendInspectionPrice(sub.id, Number(price), note.trim()), "Price sent to the customer");
              if (ok) setPrice("");
            }}
          >
            {quote ? "Send new price" : "Send price"}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

/** Everything the office does for one member: contractors, visit dates, money. */
export default function MemberWork() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [sub, setSub] = useState(null);
  const [work, setWork] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      // The work call also finishes any set-up and moves the contractor search on, so read it first.
      const nextWork = await amcAdminApi.getSubscriptionWork(id);
      setWork(nextWork);
      setSub(await amcAdminApi.getSubscription(id));
    } catch (error) {
      toast.error(errorMessage(error, "Could not load this member"));
      navigate("/admin/amc/members", { replace: true });
    }
  }, [id, navigate]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (action, success) => {
    setBusy(true);
    try {
      await action();
      toast.success(success);
      return true;
    } catch (error) {
      toast.error(errorMessage(error, "That did not work"));
      return false;
    } finally {
      await load();
      setBusy(false);
    }
  };

  if (!sub || !work) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  const running = sub.status === "active";
  const waiting = running ? work.services.filter((s) => s.assignment === "needs_admin") : [];
  const money = sub.money || {};

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <button type="button" onClick={() => navigate("/admin/amc/members")} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" /> Members
      </button>

      <div className="rounded-xl border border-t-4 border-slate-200 border-t-[#FF6A00] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">{sub.contact?.name || "Customer"}</h1>
            <p className="text-sm text-slate-500">{sub.plan.name} · {sub.reference}</p>
          </div>
          <StatusBadge {...(PLAN_STATUS[sub.status] || { tone: "neutral", label: sub.status })} />
        </div>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-600">
          <span className="inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" /> {sub.contact?.phone || "—"}</span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5" /> {[sub.site?.address, sub.site?.area, sub.site?.city].filter(Boolean).join(", ") || "—"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="h-3.5 w-3.5" />
            {sub.startsAt ? `${shortDate(sub.startsAt)} → ${shortDate(sub.endsAt)}` : "Not started"}
          </span>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Plan price", sub.plan.price, "text-slate-900"],
            ["Received", money.collected, "text-emerald-700"],
            ["Still to pay", money.balanceDue, "text-amber-700"],
            ["Refunded", money.refunded, "text-red-700"],
          ].map(([label, value, tone]) => (
            <div key={label} className="rounded-lg bg-slate-50 px-3 py-2">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
              <dd className={`text-lg font-bold ${tone}`}>{fullMoney(value || 0)}</dd>
            </div>
          ))}
        </dl>
      </div>

      {waiting.length ? (
        <p className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          No contractor accepted {waiting.map((s) => s.name).join(", ")}. Assign one yourself, or refund it to the customer's wallet.
        </p>
      ) : null}

      {sub.bookingType === "inspection" && sub.status !== "pending_payment" ? <QuotePanel sub={sub} run={run} busy={busy} /> : null}

      {sub.status === "pending_payment" ? (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">The customer has not paid yet, so there are no visits.</p>
      ) : (
        work.services.map((service) => (
          <ServiceCard
            key={service.subcategoryId}
            subscriptionId={id}
            service={service}
            visits={work.visits.filter((v) => v.subcategoryId === service.subcategoryId)}
            running={running}
            run={run}
            busy={busy}
          />
        ))
      )}

      {work.refunds.length ? (
        <section className="rounded-xl border border-red-200 bg-white p-4">
          <h2 className="mb-2 text-sm font-bold text-slate-900">Refunds sent to the customer's wallet</h2>
          <ul className="space-y-2">
            {work.refunds.map((r, i) => (
              <li key={`${r.at}-${i}`} className="text-sm text-slate-700">
                <b className="text-red-700">{fullMoney(r.amount)}</b> refunded for <b>{r.serviceName}</b> on {shortDate(r.at)}
                {r.reason ? <span className="text-slate-500"> — {r.reason}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {work.dues.length ? (
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="mb-2 text-sm font-bold text-slate-900">Balance payments</h2>
          <ul className="divide-y divide-slate-100">
            {work.dues.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="text-slate-700">{d.label}</span>
                <span className="flex items-center gap-3">
                  <b className="text-slate-900">{fullMoney(d.amount)}</b>
                  {d.status === "paid" ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> Paid {shortDate(d.paidAt)}</span>
                  ) : (
                    <span className={`text-xs font-semibold ${d.status === "due" ? "text-amber-700" : "text-slate-400"}`}>{d.status === "due" ? "Not paid yet" : "Cancelled"}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
