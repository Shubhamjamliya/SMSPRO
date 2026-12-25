import { Button, Div, P, Span } from "@/dom/elements";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "@/dom/router";
import { toast } from "@/dom/toast";
import { sessionStorage } from "@/dom/storage";
import { BellRing } from "@/dom/lucide";
import contractorApi from "@/modules/construction/contractor/services/contractorApi";
import { whenLabel } from "@/modules/construction/shared/format";
import { playAlertRing, stopAlertRing } from "@/modules/homeService/utils/notificationSound";

const POLL_MS = 4000;
/** Offers already announced while the app is running, so a page change does not ring again. */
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
    const timer = setInterval(check, POLL_MS);
    return () => clearInterval(timer);
  }, [check]);

  const ringing = offers.length > 0;

  useEffect(() => {
    if (!ringing) return undefined;
    playAlertRing(true);
    return () => stopAlertRing();
  }, [ringing]);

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
    <Div className="fixed inset-x-0 bottom-20 z-[150] px-4">
      <Div className="mx-auto max-w-lg rounded-2xl border-2 border-orange-500 bg-white p-4 shadow-2xl">
        <Div className="flex items-start gap-3">
          <Span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-500 text-white">
            <BellRing className="h-5 w-5" />
          </Span>
          <Div className="min-w-0 flex-1">
            <P className="text-[15px] font-bold text-gray-900">
              {latest.fromOffice ? "The office has sent you a job" : offers.length > 1 ? `${offers.length} new bookings` : "New booking"}
            </P>
            <P className="truncate text-[13px] text-gray-600">{[latest.title, latest.place].filter(Boolean).join(" · ")}</P>
          </Div>
          {secondsLeft != null && secondsLeft < 600 ? (
            <Span className="shrink-0 rounded-full bg-red-50 px-2.5 py-1 text-[13px] font-bold tabular-nums text-red-600">{secondsLeft}s</Span>
          ) : null}
        </Div>
        {latest.fee > 0 ? (
          <P className="mt-2 text-[12px] font-semibold text-amber-700">Accepting charges ₹{latest.fee} from your wallet.</P>
        ) : null}
        <Div className="mt-3 flex gap-2">
          <Button
            type="button"
            onClick={() => answer("accept")}
            disabled={Boolean(busy)}
            className="flex-1 rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {busy === "accept" ? "…" : "Accept"}
          </Button>
          <Button
            type="button"
            onClick={() => answer("reject")}
            disabled={Boolean(busy)}
            className="flex-1 rounded-lg border border-red-300 py-2.5 text-sm font-semibold text-red-600 disabled:opacity-60"
          >
            {busy === "reject" ? "…" : "Reject"}
          </Button>
        </Div>
        <Div className="mt-2 flex flex-row justify-between">
          <Button type="button" onClick={view} className="text-[13px] font-semibold text-gray-500">View details</Button>
          <Button type="button" onClick={() => setOffers([])} className="text-[13px] font-semibold text-gray-500">Later</Button>
        </Div>
      </Div>
    </Div>
  );
}
