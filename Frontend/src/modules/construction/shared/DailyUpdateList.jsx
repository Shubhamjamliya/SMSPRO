import { useEffect, useState } from "react";
import { Camera, Users } from "lucide-react";

/** "2026-12-26" as "Sat, 26 Dec". The day is India's, so it is never shifted to the viewer's time zone. */
export const dayLabel = (day) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** One day on site. `children` is for the office's own buttons. */
export function DailyUpdateRow({ update, showStage = true, children }) {
  return (
    <li className="py-3 text-[13px] text-gray-700">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="font-bold text-gray-900">{dayLabel(update.day)}</p>
        <p className="text-xs text-gray-500">
          {[showStage ? update.stageName : "", update.noWork ? "No work" : `${update.progressPercent}% done`].filter(Boolean).join(" · ")}
        </p>
      </div>
      {update.note ? <p className="mt-1 whitespace-pre-line break-words leading-relaxed">{update.note}</p> : null}
      {update.workers > 0 ? (
        <p className="mt-1 flex items-center gap-1 text-xs text-gray-500">
          <Users className="h-3.5 w-3.5" /> {update.workers} worker{update.workers === 1 ? "" : "s"} on site
        </p>
      ) : null}
      {update.problem ? <p className="mt-1 text-xs font-medium text-red-600">Problem: {update.problem}</p> : null}
      {update.photos?.length ? (
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {update.photos.map((url, i) => (
            <a key={url} href={url} target="_blank" rel="noreferrer" className="shrink-0">
              <img src={url} alt={`Site on ${dayLabel(update.day)}, photo ${i + 1}`} loading="lazy" className="h-20 w-20 rounded-lg object-cover ring-1 ring-gray-200" />
            </a>
          ))}
        </div>
      ) : null}
      {children}
    </li>
  );
}

/**
 * The day-by-day record of a project, newest first. `load({ before, stageId })` returns { updates, more }.
 * Hidden while there is nothing to show, unless `emptyText` is given.
 */
export default function DailyUpdateList({ load, stageId = "", title = "Daily updates", first = 3, emptyText = "", version = 0 }) {
  const [updates, setUpdates] = useState(null);
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    load({ stageId })
      .then((r) => { if (live) { setUpdates(r.updates); setMore(r.more); } })
      .catch(() => { if (live) setUpdates([]); });
    return () => { live = false; };
    // `load` is written inline by the callers; what it loads depends only on these two.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stageId, version]);

  if (!updates || (!updates.length && !emptyText)) return null;

  const showMore = async () => {
    if (!open) { setOpen(true); return; }
    setBusy(true);
    try {
      const r = await load({ stageId, before: updates.at(-1).day });
      setUpdates((prev) => [...prev, ...r.updates]);
      setMore(r.more);
    } catch {
      // The button stays, so it can simply be pressed again.
    } finally {
      setBusy(false);
    }
  };
  const shown = open ? updates : updates.slice(0, first);

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4">
      <h2 className="flex items-center gap-2 text-sm font-bold text-gray-900">
        <Camera className="h-4 w-4 text-orange-500" /> {title}
      </h2>
      {updates.length ? (
        <ul className="divide-y divide-gray-100">
          {shown.map((u) => <DailyUpdateRow key={u._id} update={u} showStage={!stageId} />)}
        </ul>
      ) : <p className="mt-2 text-[13px] text-gray-500">{emptyText}</p>}
      {shown.length < updates.length || more ? (
        <button type="button" onClick={showMore} disabled={busy} className="mt-1 text-[13px] font-semibold text-orange-600 disabled:opacity-50">
          {busy ? "Loading…" : "Show earlier days"}
        </button>
      ) : null}
    </section>
  );
}
