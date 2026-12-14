const minutesOf = (time) => {
  const [h, m] = String(time).split(":").map(Number);
  return h * 60 + m;
};

/**
 * The slot start times of one day: `minutes` apart, the first at `open`, the last finishing by
 * `close` (both 'HH:MM', set by the office).
 */
export const slotTimes = (day, minutes = 60, open = "09:00", close = "20:00") => {
  const length = minutes >= 15 ? minutes : 60;
  const out = [];
  for (let from = minutesOf(open); from + length <= minutesOf(close); from += length) {
    const at = new Date(day);
    at.setHours(0, from, 0, 0);
    out.push(at);
  }
  return out;
};

/** How many days ahead, today included, a slot can be booked. */
export const SLOT_DAYS = 7;

export const slotDays = () => Array.from({ length: SLOT_DAYS }, (_, i) => {
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() + i);
  return day;
});

/**
 * The first slot that can be booked: the start of this hour plus the instant window (at 12:20 with
 * a 4 hour window, 4 PM). With no window, half an hour from now. Same rule as the server.
 */
export const earliestSlot = (windowHours) => {
  if (!(windowHours > 0)) return Date.now() + 30 * 60 * 1000;
  const hour = new Date();
  hour.setMinutes(0, 0, 0);
  return hour.getTime() + windowHours * 60 * 60 * 1000;
};

export const timeLabel = (at) => new Date(at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true }).toUpperCase();

/** A date set without a time (older visits) is midnight UTC or local midnight: show the day only. */
const hasTime = (d) => !((d.getHours() === 0 && d.getMinutes() === 0) || (d.getUTCHours() === 0 && d.getUTCMinutes() === 0));

export const whenLabel = (value, mode) => {
  if (!value) return "";
  const d = new Date(value);
  const day = d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  const time = hasTime(d) ? `, ${d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}` : "";
  return `${mode === "instant" ? "Instant · " : ""}${day}${time}`;
};

/** The value an `<input type="datetime-local">` expects. */
export const inputDateTime = (value) => {
  if (!value) return "";
  const d = new Date(value);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
