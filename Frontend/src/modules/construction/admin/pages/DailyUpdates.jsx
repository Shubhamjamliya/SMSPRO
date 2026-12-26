import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Phone } from "lucide-react";
import { PageHeader, SectionCard } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import constructionAdminApi from "../services/adminApi";
import { DailyUpdateRow, dayLabel } from "../../shared/DailyUpdateList";
import { CN_ADMIN_PAGE_CLASS } from "../utils/adminTheme";

/** Who has not sent today's update, and what came in during the last seven days. */
export default function DailyUpdates() {
  const [board, setBoard] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      setBoard(await constructionAdminApi.getDailyBoard());
      setError("");
    } catch (err) {
      setError(err?.response?.data?.message || "Could not load the daily updates");
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const show = async (update, shown) => {
    setBusy(update._id);
    try {
      await constructionAdminApi.showDailyUpdate(update._id, shown);
      await load();
      toast.success(shown ? "The customer can see it now" : "Hidden from the customer");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not change it");
    } finally {
      setBusy("");
    }
  };

  const project = (row) => (
    <Link to={`/admin/construction/projects/${row.projectId}`} className="font-semibold text-gray-900 underline-offset-2 hover:underline">
      {row.projectNumber}
    </Link>
  );

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader eyebrow="Construction" title="Daily Updates" description="Photos and notes contractors send from site each day." />
      {error ? <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : null}
      {!board && !error ? <div className="h-40 animate-pulse rounded-xl bg-gray-100" /> : null}
      {board ? (
        <div className="space-y-5">
          {!board.on ? (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Daily updates are switched off. Turn them on for a kind of project under{" "}
              <Link to="/admin/construction/settings" className="font-semibold underline">Module Settings</Link>.
            </p>
          ) : (
            <SectionCard
              title={`No update today (${board.missing.length} of ${board.expected})`}
              subtitle={board.offDay ? "Today is a weekly off day, so nobody is reminded." : `${dayLabel(board.today)}. Projects with work under way.`}
            >
              {board.missing.length ? (
                <ul className="divide-y divide-gray-100 text-sm">
                  {board.missing.map((m) => (
                    <li key={m.projectId} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div>
                        {project(m)}
                        <p className="text-xs text-gray-500">
                          {[m.contractorName, m.stageName, m.lastDay ? `last update ${dayLabel(m.lastDay)}` : "no update yet"].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      {m.contractorPhone ? (
                        <a href={`tel:${m.contractorPhone}`} className="flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700">
                          <Phone className="h-3.5 w-3.5" /> {m.contractorPhone}
                        </a>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-gray-500">{board.expected ? "Every project has sent today's update." : "No project has work under way."}</p>}
            </SectionCard>
          )}

          <SectionCard title="Last 7 days" subtitle="Problems are shown only here, never to the customer. Updates waiting for your check come first.">
            {board.recent.length ? (
              <ul className="divide-y divide-gray-100">
                {board.recent.map((u) => (
                  <DailyUpdateRow key={u._id} update={u}>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
                      <span>{project(u)} · {u.contractorName}</span>
                      <Button size="sm" variant="outline" disabled={busy === u._id} onClick={() => show(u, !u.visibleToCustomer)}>
                        {u.visibleToCustomer ? "Hide from customer" : "Show to customer"}
                      </Button>
                    </div>
                  </DailyUpdateRow>
                ))}
              </ul>
            ) : <p className="text-sm text-gray-500">Nothing has been sent in the last 7 days.</p>}
          </SectionCard>
        </div>
      ) : null}
    </div>
  );
}
