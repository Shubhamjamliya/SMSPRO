import { useCallback, useEffect, useState } from "react";
import { LifeBuoy, Loader2, Video } from "lucide-react";
import useOutgoingCall from "./useOutgoingCall";
import { dateTime } from "./format";

const OUTCOME = { ended: "", missed: "No answer", declined: "Declined", cancelled: "Cancelled" };

/** Past calls, newest first. Nothing is recorded but who called, when and for how long. */
export function CallHistory({ history, side }) {
  const caller = (c) => {
    if (c.startedBy === side) return "You called";
    return c.startedBy === "customer" ? "Customer called" : "Contractor called";
  };
  return (
    <ul className="divide-y divide-gray-100 text-[13px]">
      {history.map((c) => (
        <li key={c.id} className="flex items-baseline justify-between gap-3 py-2">
          <span className="text-gray-700">
            {caller(c)}{c.stageName ? ` · ${c.stageName}` : ""}
            <span className="block text-xs text-gray-500">{dateTime(c.at)}</span>
          </span>
          <span className="shrink-0 text-xs text-gray-500">{OUTCOME[c.status] || `${c.minutes} min`}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Video calls on a running project, for either side. With `stage` it is only a button beside that stage.
 * Shows nothing where the office has not switched calls on, except the past calls.
 * `api`: { getCalls, startCall, getCall, endCall }, all taking the project first.
 */
export default function ProjectVideoCall({ projectId, api, side, stage = null }) {
  const [state, setState] = useState(null);
  const [all, setAll] = useState(false);
  const load = useCallback(() => api.getCalls(projectId).then(setState).catch(() => {}), [api, projectId]);
  useEffect(() => { load(); }, [load]);

  const customer = side === "customer";
  const peer = customer ? "your contractor" : "the customer";
  const { phase, start, resume, overlay } = useOutgoingCall({
    start: () => api.startCall(projectId, stage?._id),
    get: (id) => api.getCall(projectId, id),
    end: (id) => api.endCall(projectId, id),
    peerName: customer ? "Your contractor" : "Your customer",
    remoteLabel: peer,
    rearCamera: !customer,
    noAnswer: (escalated) => {
      if (escalated) return "Your contractor could not take the call. Our support team will reach you soon.";
      return customer ? "Your contractor did not answer. You can try again." : "The customer did not answer. You can try again later.";
    },
    onChanged: load,
  });

  if (!state || (!state.enabled && (stage || !state.history.length))) return null;

  const label = state.activeCallId ? "Return to the call" : stage ? "See this stage live" : "Start video call";
  const button = (
    <button
      type="button"
      onClick={() => (state.activeCallId ? resume(state.activeCallId) : start())}
      disabled={phase !== "idle" || (!state.canCall && !state.activeCallId)}
      className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
    >
      {phase === "starting" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Video className="h-4 w-4" />} {label}
    </button>
  );
  const why = state.reason && !state.activeCallId ? <p className="mt-2 text-center text-xs text-gray-500">{state.reason}.</p> : null;

  if (stage) return state.escalated ? null : <div>{button}{why}{overlay}</div>;

  const shown = all ? state.history : state.history.slice(0, 3);
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4">
      <h2 className="flex items-center gap-2 text-sm font-bold text-gray-900">
        <Video className="h-4 w-4 text-orange-500" /> Video call
      </h2>
      {state.escalated ? (
        <p className="mt-2 flex gap-2 rounded-xl bg-amber-50 p-3 text-[13px] text-amber-900">
          <LifeBuoy className="mt-0.5 h-4 w-4 shrink-0" />
          Your contractor could not take the calls. Our support team has been told and will contact you soon.
        </p>
      ) : state.enabled ? (
        <>
          <p className="mb-3 mt-1 text-[13px] text-gray-600">
            {customer ? "See the work at your site live." : "Show the customer the work, or ask them something on site."}
          </p>
          {button}
          {why}
        </>
      ) : null}
      {state.history.length ? (
        <div className="mt-3 border-t border-gray-100 pt-1">
          <CallHistory history={shown} side={side} />
          {shown.length < state.history.length ? (
            <button type="button" onClick={() => setAll(true)} className="text-[13px] font-semibold text-orange-600">Show earlier calls</button>
          ) : null}
        </div>
      ) : null}
      {overlay}
    </section>
  );
}
