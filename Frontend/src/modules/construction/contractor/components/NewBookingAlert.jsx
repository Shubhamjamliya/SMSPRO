import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { BellRing, Volume2 } from "lucide-react";
import contractorApi from "../services/contractorApi";
import { enableSound, startRinging } from "../../shared/ringer";
import { whenLabel } from "../../../amc/shared/schedule";

const POLL_MS = 4000;
/** Offers already announced in this browser tab, so a page change does not ring again. */
const SEEN_KEY = "contractor_announced_offers";

const readSeen = () => {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(SEEN_KEY) || "[]"));
  } catch {
    return new Set();
  }
};

/**
 * A new job offered to this contractor — a site visit or an AMC job — rings until they
 * look at it or dismiss it, on whichever contractor page they are.
 */
export default function NewBookingAlert() {
  const navigate = useNavigate();
  const location = useLocation();
  const [offers, setOffers] = useState([]); // the new ones being announced
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState("");
  const seen = useRef(readSeen());

  const check = useCallback(async () => {
    const [visits, jobs] = await Promise.all([
      contractorApi.listPackageRequests({ limit: 50 }).then((r) => r.rows).catch(() => null),
      contractorApi.getMembershipJobs().then((r) => r?.offers || []).catch(() => null),
    ]);
    if (!visits && !jobs) return;
    const open = [
      ...(visits || []).filter((v) => v.canRespond).map((v) => ({
        key: `visit-${v.id}`,
        title: v.package?.name || "Site visit",
        place: [v.site?.area, v.site?.city].filter(Boolean).join(", "),
        to: `/contractor/package-requests/${v.id}`,
        expiresAt: v.expiresAt,
        fromOffice: v.fromOffice,
        fee: v.acceptanceFee || 0,
        accept: () => contractorApi.acceptPackageRequest(v.id),
        reject: () => contractorApi.declinePackageRequest(v.id, { reason: "other" }),
      })),
      ...(jobs || []).map((j) => ({
        key: `job-${j.offerId}`,
        title: j.planName,
        place: [j.schedule ? whenLabel(j.schedule.at, j.schedule.mode) : "", j.area].filter(Boolean).join(" · "),
        to: "/contractor/amc-jobs",
        expiresAt: j.expiresAt,
        fromOffice: j.fromOffice,
        fee: 0,
        accept: () => contractorApi.acceptMembershipOffer(j.subscriptionId, j.offerId),
        reject: () => contractorApi.rejectMembershipOffer(j.subscriptionId, j.offerId),
      })),
    ];
    const stillOpen = new Set(open.map((o) => o.key));
    const fresh = open.filter((o) => !seen.current.has(o.key));
    fresh.forEach((o) => seen.current.add(o.key));
    if (fresh.length) sessionStorage.setItem(SEEN_KEY, JSON.stringify([...seen.current].slice(-200)));
    // Drop anything taken or expired meanwhile, add what just arrived.
    setOffers((current) => [...current.filter((o) => stillOpen.has(o.key)), ...fresh]);
  }, []);

  useEffect(() => {
    check();
    // Deliberately not paused when the tab is hidden: that is exactly when the sound matters.
    const timer = setInterval(check, POLL_MS);
    return () => clearInterval(timer);
  }, [check]);

  const ringing = offers.length > 0;

  useEffect(() => (ringing ? startRinging(setBlocked) : undefined), [ringing]);

  // Seconds left to answer; an offer whose time is up stops ringing.
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!ringing) return undefined;
    const tick = setInterval(() => {
      setNow(Date.now());
      setOffers((current) => {
        const open = current.filter((o) => !o.expiresAt || new Date(o.expiresAt) > Date.now());
        return open.length === current.length ? current : open;
      });
    }, 500);
    return () => clearInterval(tick);
  }, [ringing]);

  if (!ringing) return null;
  const latest = offers[offers.length - 1];
  const secondsLeft = latest.expiresAt ? Math.max(0, Math.ceil((new Date(latest.expiresAt) - now) / 1000)) : null;

  const view = () => {
    setOffers([]);
    if (location.pathname !== latest.to) navigate(latest.to);
  };

  const answer = async (which) => {
    setBusy(which);
    try {
      await latest[which]();
      toast.success(which === "accept" ? "The job is yours" : "Rejected");
      setOffers((current) => current.filter((o) => o.key !== latest.key));
      if (which === "accept" && location.pathname !== latest.to) navigate(latest.to);
    } catch (error) {
      toast.error(error?.response?.data?.message || "That did not work");
      setOffers((current) => current.filter((o) => o.key !== latest.key));
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="fixed inset-x-0 bottom-20 z-[150] px-4">
      <div className="mx-auto max-w-lg rounded-2xl border-2 border-orange-500 bg-white p-4 shadow-2xl">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 animate-pulse items-center justify-center rounded-xl bg-orange-500 text-white">
            <BellRing className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-bold text-gray-900">
              {latest.fromOffice ? "The office has sent you a job" : offers.length > 1 ? `${offers.length} new bookings` : "New booking"}
            </p>
            <p className="truncate text-[13px] text-gray-600">{[latest.title, latest.place].filter(Boolean).join(" · ")}</p>
          </div>
          {secondsLeft != null && secondsLeft < 600 ? (
            <span className="shrink-0 rounded-full bg-red-50 px-2.5 py-1 text-[13px] font-bold tabular-nums text-red-600">{secondsLeft}s</span>
          ) : null}
        </div>
        {blocked ? (
          <button
            type="button"
            onClick={() => enableSound().then(() => setBlocked(false)).catch(() => {})}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-amber-50 py-2 text-[13px] font-semibold text-amber-800"
          >
            <Volume2 className="h-4 w-4" /> Tap to turn the sound on
          </button>
        ) : null}
        {latest.fee > 0 ? (
          <p className="mt-2 text-[12px] font-semibold text-amber-700">Accepting charges ₹{latest.fee} from your wallet.</p>
        ) : null}
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => answer("accept")}
            disabled={Boolean(busy)}
            className="flex-1 rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {busy === "accept" ? "…" : "Accept"}
          </button>
          <button
            type="button"
            onClick={() => answer("reject")}
            disabled={Boolean(busy)}
            className="flex-1 rounded-lg border border-red-300 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
          >
            {busy === "reject" ? "…" : "Reject"}
          </button>
        </div>
        <div className="mt-2 flex justify-between text-[13px] font-semibold text-gray-500">
          <button type="button" onClick={view} className="hover:text-gray-800">View details</button>
          <button type="button" onClick={() => setOffers([])} className="hover:text-gray-800">Later</button>
        </div>
      </div>
    </div>
  );
}
