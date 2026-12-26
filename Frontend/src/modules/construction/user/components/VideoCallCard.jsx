import { LifeBuoy, Loader2, Video } from "lucide-react";
import useOutgoingCall from "../../shared/useOutgoingCall";

/**
 * "See your site live": the customer rings the contractor who is visiting. Shown while the
 * contractor is on the way or at the site. If the contractor lets it ring out or declines
 * twice, the office is told and this card turns into "our support team will reach you soon".
 */
export default function VideoCallCard({ request, flavor, onChanged }) {
  const info = request.videoCall;
  const api = flavor.api;
  const { phase, start, overlay } = useOutgoingCall({
    start: () => api.startVideoCall(request.id),
    get: (callId) => api.getVideoCall(request.id, callId),
    end: (callId) => api.endVideoCall(request.id, callId),
    // A page reload in the middle of a call picks it back up.
    resumeId: info?.activeCallId,
    peerName: request.contractor?.name || "Your contractor",
    remoteLabel: "your contractor",
    noAnswer: (escalated) => (escalated
      ? "Your contractor could not take the call. Our support team will reach you soon."
      : "Your contractor did not answer. You can try again."),
    onChanged,
  });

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

      {overlay}
    </>
  );
}
