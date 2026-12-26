import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { PhoneOff, Video } from "lucide-react";
import AgoraCall from "./AgoraCall";
import CallScreen from "./CallScreen";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
const ENDED = ["declined", "missed", "cancelled", "ended"];

/**
 * Ringing somebody: start, wait for an answer, talk, hang up. Used for the call during a site visit
 * and for calls on a running project. Put `overlay` on the page; it covers the screen during a call.
 *
 * `start()`, `get(id)` and `end(id)` talk to the server. `resumeId` is a call to pick up again at once;
 * `resume(id)` does the same from a button.
 */
export default function useOutgoingCall({ start: ring, get, end, resumeId, peerName, remoteLabel, rearCamera = false, noAnswer, onChanged }) {
  const [phase, setPhase] = useState("idle"); // idle | starting | ringing | live
  const [call, setCall] = useState(null);
  const [join, setJoin] = useState(null);
  const [left, setLeft] = useState(0);
  const callRef = useRef(null);
  callRef.current = call;
  const fns = useRef({});
  fns.current = { get, end, noAnswer, onChanged };

  const close = useCallback(() => {
    setPhase("idle");
    setCall(null);
    setJoin(null);
  }, []);

  const apply = useCallback((result) => {
    const { status } = result.call;
    if (ENDED.includes(status)) {
      close();
      if (status === "declined" || status === "missed") toast.error(fns.current.noAnswer(result.escalated));
      fns.current.onChanged?.();
      return;
    }
    setCall(result.call);
    if (status === "accepted" && result.join) {
      setJoin(result.join);
      setPhase("live");
    } else if (status === "ringing") {
      setPhase("ringing");
    }
  }, [close]);

  const resume = useCallback(async (id) => {
    try {
      const result = await fns.current.get(id);
      if (ENDED.includes(result.call.status)) fns.current.onChanged?.();
      else apply(result);
    } catch {
      /* the call is over or not ours: the page shows the normal button */
    }
  }, [apply]);

  useEffect(() => {
    if (resumeId && phase === "idle") resume(resumeId);
    // Only when the page learns of a call, not each time one ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeId]);

  // While it rings: ask the server every couple of seconds, and count down.
  const callId = call?.id;
  const ringExpiresAt = call?.ringExpiresAt;
  useEffect(() => {
    if (phase !== "ringing" || !callId) return undefined;
    let live = true;
    const count = () => setLeft(Math.max(0, Math.ceil((new Date(ringExpiresAt) - Date.now()) / 1000)));
    const poll = setInterval(async () => {
      try {
        const result = await fns.current.get(callId);
        if (live) apply(result); // an answer that arrives after hanging up must not reopen the call
      } catch {
        /* a dropped poll is retried on the next tick */
      }
    }, 2000);
    const tick = setInterval(count, 500);
    count();
    return () => {
      live = false;
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [phase, callId, ringExpiresAt, apply]);

  const start = async () => {
    setPhase("starting");
    try {
      const result = await ring();
      setCall(result.call);
      setPhase("ringing");
    } catch (error) {
      toast.error(errorMessage(error, "Could not start the video call"));
      close();
      onChanged?.();
    }
  };

  const hangUp = async (reason) => {
    const current = callRef.current;
    close();
    if (reason === "time") toast("The call reached its time limit.");
    if (current) await fns.current.end(current.id).catch(() => {});
    fns.current.onChanged?.();
  };

  const overlay = phase === "ringing" ? (
    <CallScreen className="items-center justify-center gap-4 bg-slate-950/95 px-6 text-center">
      <span className="flex h-20 w-20 animate-pulse items-center justify-center rounded-full bg-amber-500">
        <Video className="h-9 w-9" />
      </span>
      <div>
        <p className="text-lg font-extrabold">Calling {peerName}…</p>
        <p className="mt-1 text-sm text-slate-300">Waiting for them to answer · {left}s</p>
      </div>
      <button
        type="button"
        onClick={() => hangUp()}
        aria-label="Cancel call"
        className="mt-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-600 hover:bg-red-700"
      >
        <PhoneOff className="h-6 w-6" />
      </button>
    </CallScreen>
  ) : phase === "live" && join ? (
    <AgoraCall join={join} title={peerName} remoteLabel={remoteLabel} rearCamera={rearCamera} endsAt={call?.endsAt} onEnd={hangUp} />
  ) : null;

  return { phase, start, resume, overlay };
}
