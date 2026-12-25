import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { LifeBuoy, Loader2, PhoneOff, Video } from "lucide-react";
import AgoraCall from "../../shared/AgoraCall";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
const ENDED = ["declined", "missed", "cancelled", "ended"];

/**
 * "See your site live": the customer rings the contractor who is visiting. Shown while the
 * contractor is on the way or at the site. If the contractor lets it ring out or declines
 * twice, the office is told and this card turns into "our support team will reach you soon".
 */
export default function VideoCallCard({ request, flavor, onChanged }) {
  const info = request.videoCall;
  const api = flavor.api;
  const [phase, setPhase] = useState("idle"); // idle | starting | ringing | live
  const [call, setCall] = useState(null);
  const [join, setJoin] = useState(null);
  const [left, setLeft] = useState(0);
  const callRef = useRef(null);
  callRef.current = call;

  const close = useCallback(() => {
    setPhase("idle");
    setCall(null);
    setJoin(null);
  }, []);

  const apply = useCallback((result) => {
    const status = result.call.status;
    setCall(result.call);
    if (status === "accepted" && result.join) {
      setJoin(result.join);
      setPhase("live");
    } else if (status === "ringing") {
      setPhase("ringing");
    } else if (ENDED.includes(status)) {
      close();
      if (status === "declined" || status === "missed") {
        toast.error(
          result.escalated
            ? "Your contractor could not take the call. Our support team will reach you soon."
            : "Your contractor did not answer. You can try again.",
        );
      }
      onChanged?.();
    }
  }, [close, onChanged]);

  // A page reload in the middle of a call picks it back up.
  useEffect(() => {
    if (!info?.activeCallId || phase !== "idle") return undefined;
    let alive = true;
    api.getVideoCall(request.id, info.activeCallId)
      .then((r) => { if (alive && !ENDED.includes(r.call.status)) apply(r); })
      .catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info?.activeCallId]);

  // While it rings: ask the server every couple of seconds, and count down.
  useEffect(() => {
    if (phase !== "ringing" || !call) return undefined;
    const poll = setInterval(async () => {
      try {
        apply(await api.getVideoCall(request.id, call.id));
      } catch {
        /* a dropped poll is retried on the next tick */
      }
    }, 2000);
    const tick = setInterval(() => {
      setLeft(Math.max(0, Math.ceil((new Date(call.ringExpiresAt) - Date.now()) / 1000)));
    }, 500);
    setLeft(Math.max(0, Math.ceil((new Date(call.ringExpiresAt) - Date.now()) / 1000)));
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [phase, call, api, request.id, apply]);

  const start = async () => {
    setPhase("starting");
    try {
      const result = await api.startVideoCall(request.id);
      setCall(result.call);
      setPhase("ringing");
    } catch (error) {
      toast.error(errorMessage(error, "Could not start the video call"));
      close();
      onChanged?.();
    }
  };

  const hangUp = async () => {
    const current = callRef.current;
    close();
    if (current) await api.endVideoCall(request.id, current.id).catch(() => {});
    onChanged?.();
  };

  if (!info) return null;

  if (info.escalated) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-4">
        <p className="flex items-center gap-2 text-[15px] font-extrabold text-amber-900">
          <LifeBuoy className="h-4 w-4" /> Our support team will reach you soon
        </p>
        <p className="mt-1 text-[13px] font-medium text-amber-800">
          Your contractor could not take the video call. Our team has been told and will contact you shortly.
        </p>
      </div>
    );
  }

  return (
    <>
      {info.canCall ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="flex items-center gap-2 text-[15px] font-extrabold text-slate-900">
            <Video className="h-4 w-4 text-amber-500" /> See your site live
          </p>
          <p className="mt-1 text-[13px] font-medium text-slate-500">
            Video call your contractor to see how the work at your site is going.
          </p>
          <button
            type="button"
            onClick={start}
            disabled={phase !== "idle"}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 py-2.5 text-sm font-extrabold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {phase === "starting" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Video className="h-4 w-4" />}
            Start video call
          </button>
        </div>
      ) : null}

      {phase === "ringing" ? (
        <div className="fixed inset-0 z-[200] flex flex-col items-center justify-center gap-4 bg-slate-950/95 px-6 text-center text-white">
          <span className="flex h-20 w-20 animate-pulse items-center justify-center rounded-full bg-amber-500">
            <Video className="h-9 w-9" />
          </span>
          <div>
            <p className="text-lg font-extrabold">Calling {request.contractor?.name || "your contractor"}…</p>
            <p className="mt-1 text-sm text-slate-300">Waiting for them to answer · {left}s</p>
          </div>
          <button
            type="button"
            onClick={hangUp}
            aria-label="Cancel call"
            className="mt-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-600 hover:bg-red-700"
          >
            <PhoneOff className="h-6 w-6" />
          </button>
        </div>
      ) : null}

      {phase === "live" && join ? (
        <AgoraCall
          join={join}
          title={request.contractor?.name || "Your contractor"}
          remoteLabel="your contractor"
          onEnd={hangUp}
        />
      ) : null}
    </>
  );
}
