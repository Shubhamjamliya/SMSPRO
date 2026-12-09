import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { CalendarCheck, CheckCircle2, Clock, KeyRound, MapPin, Wallet } from "lucide-react";
import contractorApi from "../services/contractorApi";
import { PhotoPicker } from "../../shared/FilePicker";
import { dateTime, fullMoney, shortDate } from "../../shared/format";
import ContractorShell from "../components/ContractorShell";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

const TABS = [
  { value: "scheduled", label: "Upcoming" },
  { value: "completed", label: "Done" },
];

const PAY = {
  upcoming: { label: "On completion", tone: "bg-slate-100 text-slate-600" },
  waiting_all: { label: "Paid after the last visit", tone: "bg-amber-50 text-amber-700" },
  waiting_funds: { label: "Waiting for the customer's payment", tone: "bg-amber-50 text-amber-700" },
  paid: { label: "Paid to your wallet", tone: "bg-emerald-50 text-emerald-700" },
  cancelled: { label: "Cancelled", tone: "bg-slate-100 text-slate-500" },
};

/** One maintenance visit: start it with the customer's OTP, record how far along it is, complete it at 100%. */
function VisitCard({ visit, onChanged }) {
  const [otp, setOtp] = useState("");
  const [progress, setProgress] = useState(visit.progress || 0);
  const [note, setNote] = useState(visit.note || "");
  const [photos, setPhotos] = useState(visit.photos || []);
  const [busy, setBusy] = useState("");

  const run = async (name, fn, success) => {
    setBusy(name);
    try {
      await fn();
      if (success) toast.success(success);
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error, "That did not work. Please try again."));
      onChanged();
    } finally {
      setBusy("");
    }
  };

  const start = () => run("start", () => contractorApi.startAmcVisit(visit.id, otp), "Visit started");
  const save = () => run("save", () => contractorApi.saveAmcVisitProgress(visit.id, { progress: Math.min(progress, 99), note, photos }), "Progress saved");
  const complete = () => run("complete", () => contractorApi.completeAmcVisit(visit.id, { note, photos }), "Visit completed");

  const done = visit.status === "completed";
  const pay = PAY[visit.payout?.status] || PAY.upcoming;
  const canComplete = progress >= 100 && photos.length > 0;

  return (
    <li className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[15px] font-bold text-gray-900">{shortDate(visit.dueDate)}</p>
          <p className="text-[12px] text-gray-500">Visit {visit.sequence} of {visit.totalVisits} · {visit.planName}</p>
        </div>
        {done ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" /> Done
          </span>
        ) : visit.started ? (
          <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700">In progress</span>
        ) : visit.overdue ? (
          <span className="shrink-0 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-700">Overdue</span>
        ) : (
          <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600">Scheduled</span>
        )}
      </div>

      <p className="mt-2 flex items-start gap-1.5 text-[13px] text-gray-600">
        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" />
        {[visit.site?.address, visit.site?.area, visit.site?.city].filter(Boolean).join(", ") || "—"}
      </p>

      {visit.payout ? (
        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2">
          <span className="text-[12px] text-gray-500">This visit pays you</span>
          <span className="text-right">
            <span className="block text-[15px] font-black tabular-nums text-gray-900">{fullMoney(visit.payout.amount)}</span>
            <span className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${pay.tone}`}>{pay.label}</span>
          </span>
        </div>
      ) : null}

      {visit.rescheduled && !done ? <p className="mt-1.5 text-[11px] text-amber-700">The office moved this date.</p> : null}

      {done ? (
        <p className="mt-2 text-[12px] text-gray-500">
          Completed {dateTime(visit.completedAt)}{visit.note ? ` — ${visit.note}` : ""}
        </p>
      ) : !visit.started && !visit.canStart ? (
        <p className="mt-3 flex items-center gap-1.5 rounded-lg bg-slate-50 px-3 py-2.5 text-[12.5px] text-slate-600">
          <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          You can start this visit from <strong className="font-bold">{shortDate(visit.startsFrom)}</strong> — the day before it is due.
        </p>
      ) : !visit.started ? (
        <div className="mt-3 border-t border-gray-100 pt-3">
          <p className="flex items-center gap-1.5 text-[13px] font-bold text-gray-900">
            <KeyRound className="h-4 w-4 text-orange-500" /> Start the visit
          </p>
          <p className="mt-0.5 text-[12px] text-gray-500">Reach the site, then ask the customer for the 6-digit OTP in their app.</p>
          <div className="mt-2 flex gap-2">
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="• • • • • •"
              className="min-w-0 flex-1 rounded-xl border border-gray-300 py-2.5 text-center text-[18px] font-bold tracking-[0.4em] outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
            />
            <button
              type="button"
              onClick={start}
              disabled={Boolean(busy) || otp.length !== 6}
              className="rounded-xl bg-orange-500 px-4 text-[13px] font-bold text-white hover:bg-orange-600 disabled:bg-gray-200 disabled:text-gray-400"
            >
              {busy === "start" ? "…" : "Start"}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-3 border-t border-gray-100 pt-3">
          <label className="block">
            <span className="mb-1 block text-[13px] font-semibold text-gray-700">How far along is this visit? {progress}%</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={progress}
              onChange={(e) => setProgress(Number(e.target.value))}
              className="w-full accent-orange-500"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[13px] font-semibold text-gray-700">What was done</span>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Describe the work done on this visit."
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-[14px] outline-none focus:border-orange-500"
            />
          </label>
          <PhotoPicker label="Photos of the work *" folder="amc/visits" values={photos} onChange={setPhotos} />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={save}
              disabled={Boolean(busy) || progress >= 100}
              className="flex-1 rounded-xl border border-gray-300 py-3 text-[14px] font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              {busy === "save" ? "Saving…" : "Save progress"}
            </button>
            <button
              type="button"
              onClick={complete}
              disabled={Boolean(busy) || !canComplete}
              className="flex-[1.4] rounded-xl bg-orange-500 py-3 text-[14px] font-semibold text-white hover:bg-orange-600 disabled:bg-gray-200 disabled:text-gray-400"
            >
              {busy === "complete" ? "Completing…" : "Complete visit"}
            </button>
          </div>
          {!canComplete ? (
            <p className="text-[11.5px] text-gray-400">Move the slider to 100% and add at least one photo to complete the visit and get paid.</p>
          ) : null}
        </div>
      )}
    </li>
  );
}

/** The maintenance visits of the AMC contracts this contractor holds, and what they have earned from them. */
export default function AmcVisits() {
  const [tab, setTab] = useState("scheduled");
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const data = await contractorApi.listAmcVisits({ status: tab });
      setRows(data.visits);
      setSummary(data.summary);
    } catch (error) {
      toast.error(errorMessage(error, "Could not load your visits"));
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  return (
    <ContractorShell title="Maintenance visits" subtitle="AMC contracts">
      {summary ? (
        <section className="mb-4 rounded-2xl bg-gradient-to-br from-slate-900 to-orange-950 p-4 text-white">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-300">
            <Wallet className="h-3.5 w-3.5" /> Your AMC earnings
          </p>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="text-[18px] font-black tabular-nums">{fullMoney(summary.contractNet)}</p>
              <p className="text-[10.5px] text-slate-300">Your share of the contracts</p>
            </div>
            <div>
              <p className="text-[18px] font-black tabular-nums text-emerald-300">{fullMoney(summary.paidNet)}</p>
              <p className="text-[10.5px] text-slate-300">Reached you</p>
            </div>
            <div>
              <p className="text-[18px] font-black tabular-nums text-amber-300">{fullMoney(summary.waitingNet)}</p>
              <p className="text-[10.5px] text-slate-300">Earned, on the way</p>
            </div>
          </div>
        </section>
      ) : null}

      <div className="mb-3 flex gap-2">
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setTab(t.value)}
            className={`rounded-full border px-3.5 py-1.5 text-[13px] font-semibold ${
              tab === t.value ? "border-orange-500 bg-orange-50 text-orange-700" : "border-gray-300 text-gray-600"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-gray-100" />)}</div>
      ) : rows.length === 0 ? (
        <div className="py-16 text-center text-sm text-gray-500">
          <CalendarCheck className="mx-auto mb-2 h-8 w-8 text-gray-300" />
          {tab === "scheduled" ? "No upcoming maintenance visits." : "No completed visits yet."}
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((v) => <VisitCard key={v.id} visit={v} onChanged={load} />)}
        </ul>
      )}
      <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-[11px] text-gray-400">
        <Clock className="h-3 w-3" /> Each visit is paid to your wallet as soon as it is completed, as set by the office.
      </p>
    </ContractorShell>
  );
}
