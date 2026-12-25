import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, CalendarDays, ChevronRight, X, Zap } from "lucide-react";
import { earliestSlot, slotDays, slotTimes, timeLabel, whenLabel } from "../../shared/schedule";

/** A row that scrolls sideways without showing a scrollbar. */
const noScrollbar = "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

/** True once the customer has said when to come. */
export const isScheduled = (value) => value.mode === "instant" || (value.mode === "slot" && Boolean(value.at));

const slotRange = (at, minutes) => `${timeLabel(at)} - ${timeLabel(at.getTime() + minutes * 60 * 1000)}`;

function Option({ active, icon: Icon, title, note, extra, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex w-full items-center gap-3 rounded-xl border-2 p-3.5 text-left transition-colors ${
        active ? "border-orange-500 bg-orange-50/60" : "border-slate-200 bg-white hover:border-slate-300"
      }`}
    >
      <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${active ? "border-orange-500" : "border-slate-300"}`}>
        {active ? <span className="h-2 w-2 rounded-full bg-orange-500" /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
          <Icon className="h-4 w-4 text-orange-500" /> {title}
        </span>
        <span className="mt-0.5 block text-xs text-slate-500">{note}</span>
      </span>
      {extra ? <span className="shrink-0 rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-bold text-orange-700">{extra}</span> : null}
    </button>
  );
}

function Sheet({ value, onConfirm, onClose, windowHours, charge, slotMinutes, openTime, closeTime }) {
  const [draft, setDraft] = useState(value);
  // Sooner than this is what Instant is for.
  const soonest = earliestSlot(windowHours);
  const openTimes = (day) => slotTimes(day, slotMinutes, openTime, closeTime).filter((at) => at.getTime() >= soonest);
  const days = slotDays().filter((day) => openTimes(day).length);
  const selectedDay = draft.day ?? days[0];

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Select time slot"
        className="flex max-h-[90vh] w-full max-w-md flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5">
          <button type="button" onClick={onClose} aria-label="Back" className="rounded-lg p-1 text-slate-600 hover:bg-slate-100">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <p className="flex-1 text-base font-extrabold text-slate-900">Select Time Slot</p>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-slate-500 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
          <p className="text-[17px] font-extrabold leading-snug text-slate-900">When should the technician arrive?</p>

          <div className="space-y-2.5">
            <Option
              active={draft.mode === "instant"}
              icon={Zap}
              title="Instant"
              note={windowHours > 0 ? `Arrives within ${windowHours} hours` : "Arrives as soon as possible"}
              extra={charge > 0 ? `+₹${charge}` : ""}
              onClick={() => setDraft({ mode: "instant", at: null })}
            />
            <Option
              active={draft.mode === "slot"}
              icon={CalendarDays}
              title="Schedule for later"
              note="Select your preferred day & time"
              onClick={() => setDraft((d) => (d.mode === "slot" ? d : { mode: "slot", at: null, day: days[0] }))}
            />
          </div>

          {draft.mode === "slot" ? (
            <>
              {windowHours > 0 ? (
                <p className="text-[13px] leading-snug text-slate-500">Bookings need {windowHours}+ hours of notice.</p>
              ) : null}

              <div className={`flex gap-2 overflow-x-auto ${noScrollbar}`}>
                {days.map((day) => {
                  const active = day.getTime() === selectedDay.getTime();
                  return (
                    <button
                      key={day.toISOString()}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setDraft({ mode: "slot", at: null, day })}
                      className={`flex w-[3.4rem] shrink-0 flex-col items-center rounded-xl border-2 py-2 transition-colors ${
                        active ? "border-orange-500 bg-orange-50 text-orange-700" : "border-slate-200 text-slate-700 hover:border-slate-300"
                      }`}
                    >
                      <span className="text-[11px] font-semibold">{day.toLocaleDateString("en-IN", { weekday: "short" })}</span>
                      <span className="mt-0.5 text-base font-extrabold">{day.getDate()}</span>
                    </button>
                  );
                })}
              </div>

              <div>
                <p className="mb-2 text-sm font-extrabold text-slate-900">Select start time of service</p>
                <div className="grid grid-cols-2 gap-2">
                  {openTimes(selectedDay).map((at) => {
                    const active = draft.at?.getTime() === at.getTime();
                    return (
                      <button
                        key={at.getTime()}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setDraft({ mode: "slot", at, day: selectedDay })}
                        className={`rounded-xl border-2 py-2.5 text-xs font-bold transition-colors ${
                          active ? "border-orange-500 bg-orange-50 text-orange-700" : "border-slate-200 text-slate-700 hover:border-orange-300"
                        }`}
                      >
                        {slotRange(at, slotMinutes)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : null}
        </div>

        <div className="border-t border-slate-100 px-4 py-3.5">
          <button
            type="button"
            disabled={!isScheduled(draft)}
            onClick={() => onConfirm(draft)}
            className="w-full rounded-xl bg-orange-600 py-3 text-sm font-extrabold text-white shadow-md transition-colors hover:bg-orange-500 disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none"
          >
            Proceed
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * "When should we come?" — the chosen time on the form, and the popup to choose it: right away,
 * or a day and start time. `value` is { mode: "" | "instant" | "slot", at: Date | null }. Only
 * times that can still be booked are offered.
 */
export default function SchedulePicker({ value, onChange, open, onOpenChange, windowHours = 0, charge = 0, slotMinutes = 60, openTime, closeTime }) {
  const chosen = isScheduled(value);
  const Icon = value.mode === "instant" ? Zap : CalendarDays;
  const title = !chosen
    ? "Select date & time slot"
    : value.mode === "instant"
      ? "Instant visit"
      : whenLabel(value.at);
  const note = !chosen
    ? "Instant or a time that suits you"
    : value.mode === "instant"
      ? [windowHours > 0 ? `Within ${windowHours} hours` : "As soon as possible", charge > 0 ? `+₹${charge}` : ""].filter(Boolean).join(" · ")
      : "Scheduled visit";

  return (
    <div id="schedule-picker">
      <span className="mb-1.5 block text-sm font-medium text-gray-700">
        When should we come? <span className="text-red-500">*</span>
      </span>
      <button
        type="button"
        onClick={() => onOpenChange(true)}
        className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
          chosen ? "border-orange-300 bg-orange-50/60" : "border-dashed border-gray-300 bg-white hover:border-orange-300"
        }`}
      >
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${chosen ? "bg-orange-500 text-white" : "bg-gray-100 text-gray-500"}`}>
          <Icon className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-gray-900">{title}</span>
          <span className="block text-xs text-gray-500">{note}</span>
        </span>
        {chosen ? <span className="text-xs font-bold text-orange-600">Change</span> : <ChevronRight className="h-4 w-4 text-gray-400" />}
      </button>

      {open ? (
        <Sheet
          value={value}
          windowHours={windowHours}
          charge={charge}
          slotMinutes={slotMinutes}
          openTime={openTime}
          closeTime={closeTime}
          onClose={() => onOpenChange(false)}
          onConfirm={(next) => {
            onChange(next);
            onOpenChange(false);
          }}
        />
      ) : null}
    </div>
  );
}
