import { useState } from "react";
import contractorApi from "../services/contractorApi";
import { PhotoPicker } from "../../shared/FilePicker";
import { dayLabel } from "../../shared/DailyUpdateList";

const box = "mt-1.5 w-full rounded-xl border border-gray-300 px-3.5 py-3 text-sm outline-none focus:border-gray-500";

/** Today's record from site. It can be changed until the day ends; it never asks for payment. */
export default function DailyUpdateForm({ stage, config, saved, onSaved, onError }) {
  const [form, setForm] = useState({
    progressPercent: Number(stage.progressPercent) || 0,
    notes: saved?.note || "",
    photos: saved?.photos || [],
    workers: saved?.workers ?? "",
    noWork: Boolean(saved?.noWork),
    problem: saved?.problem || "",
  });
  const [busy, setBusy] = useState(false);
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const short = !form.noWork && form.photos.length < config.minPhotos;

  const save = async () => {
    setBusy(true);
    try {
      await contractorApi.updateStageProgress(stage._id, form);
      await onSaved();
    } catch (err) {
      onError(err?.response?.data?.message || "Could not save today's update");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-5 space-y-4 rounded-2xl bg-orange-50/60 p-4">
      <div>
        <h3 className="text-sm font-semibold text-gray-900">Today&apos;s update · {dayLabel(config.today)}</h3>
        <p className="mt-0.5 text-xs text-gray-600">
          {saved ? "Sent. You can change it until midnight." : "Not sent yet. The customer follows the work here."}
        </p>
      </div>

      <label className="flex items-center gap-2.5 text-sm font-medium text-gray-700">
        <input type="checkbox" checked={form.noWork} onChange={(e) => set("noWork", e.target.checked)} className="h-4 w-4 accent-gray-900" />
        No work today
      </label>

      {!form.noWork ? (
        <>
          <PhotoPicker
            values={form.photos}
            onChange={(v) => set("photos", v)}
            max={20}
            folder="construction/daily"
            label={config.minPhotos ? `Today's photos (at least ${config.minPhotos})` : "Today's photos (optional)"}
          />
          <label className="block text-xs font-medium text-gray-700">
            How far along is this stage? {form.progressPercent}%
            <input
              type="range" min={0} max={100} step={5} value={form.progressPercent}
              onChange={(e) => set("progressPercent", Number(e.target.value))}
              className="mt-2 w-full accent-gray-900"
            />
          </label>
          <label className="block text-xs font-medium text-gray-700">
            Workers on site (optional)
            <input type="number" inputMode="numeric" min={0} value={form.workers} onChange={(e) => set("workers", e.target.value)} className={box} />
          </label>
        </>
      ) : null}

      <label className="block text-xs font-medium text-gray-700">
        {form.noWork ? "Why? (optional)" : "What was done today (optional)"}
        <textarea rows={2} maxLength={3000} value={form.notes} onChange={(e) => set("notes", e.target.value)} className={box} />
      </label>

      <div>
        <p className="text-xs font-medium text-gray-700">Any problem? (optional, only our office sees this)</p>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {config.problemReasons.map((reason) => (
            <button
              key={reason} type="button" aria-pressed={form.problem === reason}
              onClick={() => set("problem", form.problem === reason ? "" : reason)}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium ${form.problem === reason ? "border-gray-900 bg-gray-900 text-white" : "border-gray-300 bg-white text-gray-700"}`}
            >
              {reason}
            </button>
          ))}
        </div>
        <input
          type="text" maxLength={500} aria-label="Problem in your own words" placeholder="Or write it here"
          value={form.problem} onChange={(e) => set("problem", e.target.value)} className={box}
        />
      </div>

      <button type="button" onClick={save} disabled={busy || short} className="w-full rounded-xl bg-orange-500 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
        {busy ? "Saving…" : saved ? "Save changes" : "Send today's update"}
      </button>
    </div>
  );
}
