import { A, B, Button, Div, Label, Li, P, Span, Ul } from "@/dom/elements";
import { Img } from "@/dom/media";
import { Input, Option, Select, Textarea } from "@/dom/forms";
import { useCallback, useEffect, useState } from "react";
import { toast } from "@/dom/toast";
import { Camera, CheckCircle2, Clock, KeyRound, Loader2, MapPin, Navigation, Phone } from "@/dom/lucide";
import contractorApi from "@/modules/construction/contractor/services/contractorApi";
import ContractorShell from "@/modules/construction/contractor/components/ContractorShell";
import AddonPicker from "@/modules/construction/contractor/components/AddonPicker";
import { getImageUrl } from "@/shared/utils/getImageUrl";
import { fullMoney, shortDate, whenLabel } from "@/modules/construction/shared/format";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
const card = "rounded-xl border border-gray-200 bg-white p-4";
const primary =
  "rounded-xl bg-orange-500 px-4 py-2.5 text-[13px] font-bold text-white disabled:bg-gray-200 disabled:text-gray-400";

const TABS = [
  { value: "new", label: "New jobs" },
  { value: "visits", label: "My visits" },
  { value: "done", label: "Done" },
  { value: "zone", label: "My zone" },
];

const minutesLeft = (value) => Math.max(0, Math.ceil((new Date(value) - Date.now()) / 60000));
const dueByToday = (value) => {
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  return new Date(value) <= end;
};

function Offer({ offer, run, busy }) {
  return (
    <Li className={card}>
      <Div className="flex items-start justify-between gap-3">
        <Div>
          <P className="text-[15px] font-bold text-gray-900">{offer.wholePlan ? `${offer.planName} — whole plan` : offer.planName}</P>
          <P className="mt-0.5 flex items-center gap-1 text-[12px] text-gray-500">
            <MapPin className="h-3.5 w-3.5" /> {offer.area || "Your zone"}
          </P>
        </Div>
        <Span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700">
          <Clock className="h-3 w-3" /> {minutesLeft(offer.expiresAt)} min
        </Span>
      </Div>
      <Ul className="mt-3 space-y-1.5">
        {offer.services.map((s) => (
          <Li key={s.name} className="flex justify-between gap-3 rounded-lg bg-gray-50 px-3 py-2 text-[13px]">
            <Span className="font-semibold text-gray-800">{s.name} · {s.visits} visit{s.visits === 1 ? "" : "s"}</Span>
            <Span className="shrink-0 font-bold text-gray-900">{fullMoney(s.amountPerVisit)}/visit</Span>
          </Li>
        ))}
      </Ul>
      <P className="mt-2 text-[11.5px] text-gray-400">The customer's name, phone and address appear after you accept.</P>
      <Div className="mt-3 flex gap-2">
        <Button
          type="button"
          disabled={busy}
          onClick={() => run(() => contractorApi.rejectMembershipOffer(offer.subscriptionId, offer.offerId), "Job declined")}
          className="flex-1 rounded-xl border border-gray-300 py-2.5 text-[13px] font-semibold text-gray-700 disabled:opacity-50"
        >
          Decline
        </Button>
        <Button
          type="button"
          disabled={busy}
          onClick={() => run(() => contractorApi.acceptMembershipOffer(offer.subscriptionId, offer.offerId), "Job accepted")}
          className={`${primary} flex-[1.4]`}
        >
          Accept job
        </Button>
      </Div>
    </Li>
  );
}

function PhotoStep({ label, urls, onFile, busy }) {
  return (
    <Div>
      <P className="mb-1.5 text-[13px] font-bold text-gray-900">{label}</P>
      <Div className="flex flex-wrap gap-2">
        {urls.map((url) => (
          <Img key={url} src={getImageUrl(url)} alt={label} className="h-16 w-16 rounded-lg border border-gray-200 object-cover" />
        ))}
        {urls.length < 5 ? (
          <Label className="flex h-16 w-16 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-orange-400 text-orange-600">
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />}
            <Span className="text-[10px] font-bold">Add</Span>
            <Input
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) onFile(file);
              }}
            />
          </Label>
        ) : null}
      </Div>
    </Div>
  );
}

/** One visit, step by step: before photo → customer's OTP → work → after photo → complete. */
function Visit({ visit, run, busy }) {
  const [otp, setOtp] = useState("");
  const [note, setNote] = useState("");
  const [picked, setPicked] = useState({});
  const [unlisted, setUnlisted] = useState(false);
  const done = visit.status === "completed";
  const inProgress = visit.status === "in_progress";
  const ready = visit.status === "scheduled" && dueByToday(visit.date);

  const photo = (kind) => (file) => run(() => contractorApi.addMembershipVisitPhoto(visit.id, kind, file), "Photo added");

  return (
    <Li className={card}>
      <Div className="flex items-start justify-between gap-3">
        <Div className="min-w-0">
          <P className="text-[15px] font-bold text-gray-900">{visit.serviceName}</P>
          <P className="text-[12px] text-gray-500">Visit {visit.sequence} of {visit.totalForService} · {visit.planName}</P>
        </Div>
        <Div className="shrink-0 text-right">
          <P className="text-[13px] font-bold text-gray-900">{visit.date ? whenLabel(visit.date) : "Date pending"}</P>
          <P className="text-[12px] font-semibold text-emerald-700">{fullMoney(visit.amount)}</P>
        </Div>
      </Div>

      <Div className="mt-2.5 rounded-lg bg-gray-50 p-3 text-[13px] text-gray-700">
        <P className="font-semibold text-gray-900">{visit.customer.name}</P>
        <P className="mt-0.5">{visit.address || "—"}</P>
        {!done ? (
          <Div className="mt-2 flex gap-2">
            <A href={`tel:${visit.customer.phone}`} className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-[12px] font-bold">
              <Phone className="h-3.5 w-3.5" /> Call
            </A>
            {visit.location ? (
              <A
                href={`https://www.google.com/maps/dir/?api=1&destination=${visit.location.lat},${visit.location.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-[12px] font-bold"
              >
                <Navigation className="h-3.5 w-3.5" /> Directions
              </A>
            ) : null}
          </Div>
        ) : null}
      </Div>

      {visit.toFit?.length ? (
        <Div className="mt-2.5 rounded-lg bg-orange-50 p-3 text-[13px]">
          <P className="font-bold text-orange-800">Also fit on this plan</P>
          {visit.toFit.map((a) => (
            <P key={a.name} className="flex justify-between gap-3 text-gray-800">
              <Span>{a.name} × {a.qty}</Span><Span className="font-semibold">+{fullMoney(a.amount)}</Span>
            </P>
          ))}
        </Div>
      ) : null}
      {done && visit.reported?.length ? (
        <P className="mt-2 text-[12.5px] text-gray-600">Reported: {visit.reported.map((a) => `${a.name} × ${a.qty}`).join(", ")}</P>
      ) : null}

      {done ? (
        <P className="mt-2.5 flex items-center gap-1.5 text-[12.5px] font-semibold text-emerald-700">
          <CheckCircle2 className="h-4 w-4" /> Completed {shortDate(visit.completedAt)}
        </P>
      ) : visit.status === "pending" ? (
        <P className="mt-2.5 text-[12.5px] text-gray-500">The office will set the date. You will get a notification.</P>
      ) : visit.status === "scheduled" && !ready ? (
        <P className="mt-2.5 text-[12.5px] text-gray-500">You can start this visit on {whenLabel(visit.date)}.</P>
      ) : ready ? (
        <Div className="mt-3 space-y-3 border-t border-gray-100 pt-3">
          <PhotoStep label="1. Reached? Take the BEFORE photo" urls={visit.beforePhotos} onFile={photo("before")} busy={busy} />
          {visit.paymentPending ? (
            <P className="rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] font-semibold text-amber-800">
              Ask the customer to pay the due amount in their app. The visit can start after that.
            </P>
          ) : null}
          <Div>
            <P className="flex items-center gap-1.5 text-[13px] font-bold text-gray-900">
              <KeyRound className="h-4 w-4 text-orange-500" /> 2. Enter the customer's OTP
            </P>
            {visit.otpLocked ? (
              <P className="mt-1 text-[12.5px] font-semibold text-red-600">Too many wrong tries. Ask the office to reschedule.</P>
            ) : (
              <Div className="mt-2 flex gap-2">
                <Input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder="6 digits"
                  aria-label="Visit OTP"
                  className="min-w-0 flex-1 rounded-xl border border-gray-300 py-2.5 text-center text-[18px] font-bold tracking-[0.3em] outline-none focus:border-orange-500"
                />
                <Button
                  type="button"
                  className={primary}
                  disabled={busy || otp.length !== 6 || !visit.beforePhotos.length || visit.paymentPending}
                  onClick={() => run(() => contractorApi.startMembershipVisit(visit.id, otp), "Visit started")}
                >
                  Start
                </Button>
              </Div>
            )}
          </Div>
        </Div>
      ) : inProgress ? (
        <Div className="mt-3 space-y-3 border-t border-gray-100 pt-3">
          <PhotoStep label="3. Work finished? Take the AFTER photo" urls={visit.afterPhotos} onFile={photo("after")} busy={busy} />
          {visit.isInspection ? (
            <AddonPicker visitId={visit.id} serviceName={visit.serviceName} value={picked} onChange={setPicked} />
          ) : null}
          {visit.isInspection ? (
            <Label className="flex items-start gap-2 text-[13px] text-gray-800">
              <Input type="checkbox" checked={unlisted} onChange={(e) => setUnlisted(e.target.checked)} className="mt-0.5 h-4 w-4 accent-orange-500" />
              <Span>Something needed is <B>not in the list</B>. Write it below; the office will send the price.</Span>
            </Label>
          ) : null}
          <Textarea
            rows={2}
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={unlisted ? "What is needed? (required)" : "What was done (optional)"}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-[14px] outline-none focus:border-orange-500"
          />
          <Button
            type="button"
            className={`${primary} w-full`}
            disabled={busy || !visit.afterPhotos.length || (unlisted && !note.trim())}
            onClick={() => run(
              () => contractorApi.completeMembershipVisit(visit.id, note.trim(), Object.entries(picked).map(([addonId, qty]) => ({ addonId, qty })), unlisted),
              !visit.isInspection ? "Visit completed"
                : unlisted ? "Done. The office will send the price to the customer."
                  : "Done. Ask the customer to open the app and accept the price.",
            )}
          >
            Complete visit
          </Button>
        </Div>
      ) : null}
    </Li>
  );
}

function Zone({ zone, run, busy }) {
  const [zoneId, setZoneId] = useState("");
  const [reason, setReason] = useState("");
  const request = zone.request;
  const pending = request?.status === "pending";
  const others = zone.zones.filter((z) => !zone.myZones.some((m) => m._id === z._id));

  return (
    <Div className="space-y-3">
      <Div className={card}>
        <P className="text-[12px] font-bold uppercase tracking-wide text-gray-400">Your zone</P>
        {zone.myZones.length ? (
          <P className="mt-1 text-[16px] font-bold text-gray-900">{zone.myZones.map((z) => z.name).join(", ")}</P>
        ) : (
          <P className="mt-1 text-[13px] font-semibold text-amber-700">
            You are not in any zone, so no AMC job can reach you. Set your location in your profile, or ask for a zone below.
          </P>
        )}
      </Div>
      {pending ? (
        <P className="rounded-xl bg-blue-50 px-4 py-3 text-[13px] font-semibold text-blue-800">
          Your request for {request.zoneName} is waiting for the office.
        </P>
      ) : (
        <Div className={`${card} space-y-2.5`}>
          <P className="text-[14px] font-bold text-gray-900">Ask to change zone</P>
          {request?.status === "rejected" ? <P className="text-[12px] text-red-600">Your last request was not approved.</P> : null}
          <Select value={zoneId} onChange={(e) => setZoneId(e.target.value)} aria-label="New zone" className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-[14px]">
            <Option value="">Choose a zone</Option>
            {others.map((z) => <Option key={z._id} value={z._id}>{z.name}</Option>)}
          </Select>
          <Input
            value={reason}
            maxLength={300}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason (optional)"
            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-[14px] outline-none focus:border-orange-500"
          />
          <Button
            type="button"
            className={`${primary} w-full`}
            disabled={busy || !zoneId}
            onClick={() => run(() => contractorApi.requestZoneChange(zoneId, reason.trim()), "Request sent to the office")}
          >
            Send request
          </Button>
        </Div>
      )}
    </Div>
  );
}

/** Membership work: jobs offered to this contractor, their visits, and their zone. */
export default function AmcJobs() {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState("new");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await contractorApi.getMembershipJobs());
    } catch (error) {
      toast.error(errorMessage(error, "Could not load your AMC jobs"));
      setData((current) => current || { offers: [], visits: [], zone: { myZones: [], zones: [], request: null } });
    }
  }, []);

  useEffect(() => {
    load();
    // New offers expire in minutes, and a customer may accept a price while you are there.
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [load]);

  const run = async (action, success) => {
    setBusy(true);
    try {
      await action();
      toast.success(success);
    } catch (error) {
      toast.error(errorMessage(error, "That did not work. Please try again."));
    } finally {
      await load();
      setBusy(false);
    }
  };

  const offers = data?.offers || [];
  const open = (data?.visits || []).filter((v) => v.status !== "completed");
  const done = (data?.visits || []).filter((v) => v.status === "completed");
  const counts = { new: offers.length, visits: open.length, done: done.length };

  const empty = (text) => <P className="py-16 text-center text-sm text-gray-500">{text}</P>;

  return (
    <ContractorShell title="AMC jobs" subtitle="Membership plans">
      <Div className="mb-3 flex gap-2 overflow-x-auto">
        {TABS.map((t) => (
          <Button
            key={t.value}
            type="button"
            onClick={() => setTab(t.value)}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold ${
              tab === t.value ? "border-orange-500 bg-orange-50 text-orange-700" : "border-gray-300 text-gray-600"
            }`}
          >
            {t.label}{counts[t.value] ? ` (${counts[t.value]})` : ""}
          </Button>
        ))}
      </Div>

      {!data ? (
        <Div className="space-y-3">{[0, 1].map((i) => <Div key={i} className="h-24 animate-pulse rounded-xl bg-gray-100" />)}</Div>
      ) : tab === "new" ? (
        offers.length ? (
          <Ul className="space-y-3">{offers.map((o) => <Offer key={o.offerId} offer={o} run={run} busy={busy} />)}</Ul>
        ) : empty("No new jobs right now.")
      ) : tab === "zone" ? (
        <Zone zone={data.zone} run={run} busy={busy} />
      ) : (tab === "visits" ? open : done).length ? (
        <Ul className="space-y-3">{(tab === "visits" ? open : done).map((v) => <Visit key={v.id} visit={v} run={run} busy={busy} />)}</Ul>
      ) : empty(tab === "visits" ? "No visits to do. Accept a job to see it here." : "No completed visits yet.")}
    </ContractorShell>
  );
}
