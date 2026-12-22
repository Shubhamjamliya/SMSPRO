import { useEffect, useState } from "react";
import constructionAdminApi from "../services/adminApi";
import { dateTime } from "../../shared/format";

const DOT = {
  good: "bg-emerald-500",
  warn: "bg-amber-500",
  bad: "bg-red-500",
  neutral: "bg-gray-300",
};

/**
 * Everything that happened to one booking, in order, and who did it. For the office only: it names
 * the other contractors who were asked and the admin behind each quotation revision.
 */
export default function RequestTimeline({ requestId, refreshKey = 0, api = constructionAdminApi }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    setFailed(false);
    api
      .getPackageRequestTimeline(requestId)
      .then((result) => live && setData(result))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [api, requestId, refreshKey]);

  return (
    <div className="rounded-xl border border-gray-200 text-sm">
      <div className="flex items-center justify-between border-b border-gray-100 px-3 py-2.5">
        <p className="font-semibold text-gray-700">Timeline</p>
        {data?.contractor ? (
          <p className="text-xs text-gray-500">
            With {data.contractor}
            {data.assignedBy === "admin" ? " · placed by the office" : data.assignedBy ? " · took it themselves" : ""}
          </p>
        ) : null}
      </div>

      {failed ? (
        <p className="px-3 py-4 text-xs text-gray-500">The timeline could not be loaded.</p>
      ) : !data ? (
        <div className="space-y-3 px-3 py-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-4 animate-pulse rounded bg-gray-100" />
          ))}
        </div>
      ) : !data.events.length ? (
        <p className="px-3 py-4 text-xs text-gray-500">Nothing has happened on this booking yet.</p>
      ) : (
        <ol className="px-3 py-3">
          {data.events.map((event, i) => (
            <li key={`${event.at}-${i}`} className="relative flex gap-3 pb-4 last:pb-0">
              {i < data.events.length - 1 ? <span className="absolute left-[5px] top-3.5 h-full w-px bg-gray-200" /> : null}
              <span className={`relative mt-1 h-[11px] w-[11px] shrink-0 rounded-full ring-2 ring-white ${DOT[event.tone] || DOT.neutral}`} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="font-medium text-gray-900">{event.title}</p>
                  <p className="shrink-0 text-xs text-gray-400">{dateTime(event.at)}</p>
                </div>
                {event.detail ? <p className="text-xs text-gray-600">{event.detail}</p> : null}
                {event.actor?.name ? (
                  <p className="text-xs text-gray-400">
                    by {event.actor.name}
                    {event.actor.role ? ` · ${event.actor.role}` : ""}
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
