import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import constructionApi from "../services/api";
import { fullMoney, shortDate } from "../../shared/format";

/** The same figures as the weekly notification, worked out live. Stays hidden if they cannot be loaded. */
export default function WeeklySummaryCard({ projectId }) {
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    let live = true;
    constructionApi.getProjectWeekly(projectId)
      .then((result) => { if (live) setSummary(result); })
      .catch(() => {});
    return () => { live = false; };
  }, [projectId]);

  if (!summary) return null;
  const { money, nextStage } = summary;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 text-[13px] text-slate-700">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-black text-slate-900">
          <CalendarDays className="h-4 w-4 text-amber-500" /> This week
        </h2>
        <span className="font-black tabular-nums text-slate-900">{summary.percentComplete}% complete</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${summary.percentComplete}%` }} />
      </div>

      <ul className="mt-3 space-y-1">
        {summary.stagesThisWeek.length ? (
          summary.stagesThisWeek.map((s) => (
            <li key={s.name} className="flex justify-between gap-3">
              <span>{s.name}</span>
              <span className="shrink-0 text-slate-500">{s.status.replaceAll("_", " ")}</span>
            </li>
          ))
        ) : (
          <li className="text-slate-500">No stage updates in the last 7 days.</li>
        )}
      </ul>

      {summary.photos.length ? (
        <div className="mt-3">
          <p className="text-slate-500">{summary.photoCount} new photo{summary.photoCount === 1 ? "" : "s"}</p>
          <div className="mt-1 flex gap-2 overflow-x-auto">
            {summary.photos.map((photo, index) => (
              <a key={index} href={photo.url} target="_blank" rel="noreferrer" className="shrink-0">
                <img src={photo.url} alt={photo.caption || "Site photo"} className="h-16 w-16 rounded-lg object-cover" />
              </a>
            ))}
          </div>
        </div>
      ) : null}

      <dl className="mt-3 grid grid-cols-2 gap-2">
        {[["Paid in", money.paidIn], ["Held safely", money.held], ["Released", money.released], ["Still to pay", money.balance]].map(([label, value]) => (
          <div key={label} className="rounded-lg bg-slate-50 px-3 py-2">
            <dt className="text-slate-500">{label}</dt>
            <dd className="font-bold tabular-nums text-slate-900">{fullMoney(value)}</dd>
          </div>
        ))}
      </dl>

      {summary.awaitingYou.length ? (
        <p className="mt-3 font-bold text-amber-700">Waiting for your approval: {summary.awaitingYou.join(", ")}</p>
      ) : null}
      {summary.delayed.map((s) => (
        <p key={s.name} className="mt-2 text-red-600">{s.name} is late (was due {shortDate(s.targetDate)})</p>
      ))}
      {nextStage ? (
        <p className="mt-2 text-slate-500">
          Next: {nextStage.name}{nextStage.targetDate ? `, due ${shortDate(nextStage.targetDate)}` : ""}
        </p>
      ) : null}
    </section>
  );
}
