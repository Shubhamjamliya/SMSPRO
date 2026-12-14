import { CalendarDays, Zap } from "lucide-react";
import { SLOT_HOURS, hourLabel, slotDate, slotDays } from "../../shared/schedule";

const chip = (on) =>
  `rounded-lg border px-3 py-2 text-xs font-bold transition-colors disabled:opacity-35 ${
    on ? "border-orange-500 bg-orange-50 text-orange-700" : "border-gray-200 bg-white text-gray-700"
  }`;

/**
 * "When should we come?" — right away, or a day and time the customer picks.
 * `value` is { mode: "instant" | "slot", at: Date | null }.
 */
export default function SchedulePicker({ value, onChange }) {
  const days = slotDays();
  const selectedDay = value.day ?? days[0];
  const soonest = Date.now() + 30 * 60 * 1000;

  return (
    <div id="schedule-picker">
      <span className="mb-1.5 block text-sm font-medium text-gray-700">
        When should we come? <span className="text-red-500">*</span>
      </span>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => onChange({ mode: "instant", at: null })} className={`${chip(value.mode === "instant")} flex items-center justify-center gap-1.5 py-3 text-sm`}>
          <Zap className="h-4 w-4" /> Instant
        </button>
        <button type="button" onClick={() => onChange({ mode: "slot", at: null, day: days[0] })} className={`${chip(value.mode === "slot")} flex items-center justify-center gap-1.5 py-3 text-sm`}>
          <CalendarDays className="h-4 w-4" /> Choose a slot
        </button>
      </div>

      {value.mode === "instant" ? (
        <p className="mt-1.5 text-xs text-gray-500">A technician is sent as soon as possible.</p>
      ) : null}

      {value.mode === "slot" ? (
        <div className="mt-3 space-y-3">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {days.map((day, i) => (
              <button
                key={day.toISOString()}
                type="button"
                onClick={() => onChange({ mode: "slot", at: null, day })}
                className={`${chip(day.getTime() === selectedDay.getTime())} shrink-0`}
              >
                {i === 0 ? "Today" : i === 1 ? "Tomorrow" : day.toLocaleDateString("en-IN", { weekday: "short" })}
                <span className="block text-[11px] font-semibold opacity-70">
                  {day.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                </span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {SLOT_HOURS.map((hour) => {
              const at = slotDate(selectedDay, hour);
              return (
                <button
                  key={hour}
                  type="button"
                  disabled={at.getTime() < soonest}
                  onClick={() => onChange({ mode: "slot", at, day: selectedDay })}
                  className={chip(value.at?.getTime() === at.getTime())}
                >
                  {hourLabel(hour)}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
