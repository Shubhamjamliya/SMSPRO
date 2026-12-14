import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Phone, PhoneOff, Video } from "lucide-react";
import contractorApi from "../services/contractorApi";
import AgoraCall from "../../shared/AgoraCall";

/**
 * The customer's video call ringing in the contractor's app, whichever page they are on.
 * It asks the server every few seconds; a call that nobody answers within its time simply
 * stops being offered (and counts as a miss on the server — see videoCall.service.js).
 */
export default function IncomingVideoCall() {
  const [incoming, setIncoming] = useState(null);
  const [left, setLeft] = useState(0);
  const [live, setLive] = useState(null); // { call, join }
  const [busy, setBusy] = useState(false);
  const liveRef = useRef(null);
  liveRef.current = live;

  const check = useCallback(async () => {
    if (liveRef.current || document.visibilityState !== "visible") return;
    try {
      const { call } = await contractorApi.getIncomingVideoCall();
      setIncoming(call || null);
    } catch {
      /* offline or signed out: try again next time */
    }
  }, []);

  useEffect(() => {
    check();
    const timer = setInterval(check, 4000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [check]);

  // Count down locally, and drop the ring when its time is up.
  useEffect(() => {
    if (!incoming) return undefined;
    navigator.vibrate?.([300, 200, 300]);
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((new Date(incoming.ringExpiresAt) - Date.now()) / 1000));
      setLeft(seconds);
      if (seconds === 0) setIncoming(null);
    };
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [incoming]);

  const accept = async () => {
    setBusy(true);
    try {
      const result = await contractorApi.acceptVideoCall(incoming.id);
      setLive({ call: result.call, join: result.join, name: incoming.customerName });
      setIncoming(null);
    } catch (error) {
      toast.error(error?.response?.data?.message || "This call has ended");
      setIncoming(null);
    } finally {
      setBusy(false);
    }
  };

  const decline = async () => {
    const id = incoming.id;
    setIncoming(null);
    await contractorApi.declineVideoCall(id).catch(() => {});
  };

  const endLive = async () => {
    const current = liveRef.current;
    setLive(null);
    if (current) await contractorApi.endVideoCall(current.call.id).catch(() => {});
  };

  if (live) {
    return (
      <AgoraCall
        join={live.join}
        title={`Video call · ${live.name}`}
        remoteLabel="the customer"
        rearCamera
        onEnd={endLive}
      />
    );
  }

  if (!incoming) return null;

  return (
    <div className="fixed inset-0 z-[200] flex flex-col items-center justify-center gap-5 bg-slate-950/95 px-6 text-center text-white">
      <span className="flex h-20 w-20 animate-pulse items-center justify-center rounded-full bg-orange-500">
        <Video className="h-9 w-9" />
      </span>
      <div>
        <p className="text-lg font-extrabold">{incoming.customerName} is calling you</p>
        <p className="mt-1 text-sm text-slate-300">
          Video call for {incoming.reference}
          {incoming.packageName ? ` · ${incoming.packageName}` : ""}
        </p>
        <p className="mt-1 text-xs text-slate-400">Show them the site. Ringing for {left}s</p>
      </div>
      <div className="mt-4 flex items-center gap-10">
        <button
          type="button"
          onClick={decline}
          aria-label="Decline"
          className="flex h-16 w-16 items-center justify-center rounded-full bg-red-600 hover:bg-red-700"
        >
          <PhoneOff className="h-7 w-7" />
        </button>
        <button
          type="button"
          onClick={accept}
          disabled={busy}
          aria-label="Accept"
          className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60"
        >
          <Phone className="h-7 w-7" />
        </button>
      </div>
    </div>
  );
}
