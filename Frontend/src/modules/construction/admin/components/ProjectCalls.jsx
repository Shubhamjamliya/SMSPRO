import { useEffect, useState } from "react";
import { toast } from "sonner";
import constructionAdminApi from "../services/adminApi";
import { CallHistory } from "../../shared/ProjectVideoCall";

/** The project's video calls for the office: who called whom, and a customer nobody answered. */
export default function ProjectCalls({ projectId }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { constructionAdminApi.getProjectCalls(projectId).then(setData).catch(() => {}); }, [projectId]);
  if (!data || (!data.escalated && !data.history.length)) return null;

  const handled = async () => {
    setBusy(true);
    try {
      setData(await constructionAdminApi.resolveProjectCalls(projectId));
      toast.success("Marked as handled");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not save it");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4">
      <h2 className="text-sm font-bold text-gray-900">Video calls</h2>
      {data.escalated ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 p-3 text-[13px] text-amber-900">
          <span>The contractor missed two calls. Call the customer; they cannot start a video call until this is marked.</span>
          <button type="button" onClick={handled} disabled={busy} className="rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50">
            I called them
          </button>
        </div>
      ) : null}
      <CallHistory history={data.history} />
    </section>
  );
}
