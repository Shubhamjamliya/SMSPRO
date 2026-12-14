/** Start times offered for a booked slot, 24-hour. */
export const SLOT_HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
/** How many days ahead, today included, a slot can be booked. */
export const SLOT_DAYS = 7;

export const slotDays = () => Array.from({ length: SLOT_DAYS }, (_, i) => {
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() + i);
  return day;
});

export const slotDate = (day, hour) => {
  const at = new Date(day);
  at.setHours(hour, 0, 0, 0);
  return at;
};

export const hourLabel = (hour) => `${hour % 12 || 12}:00 ${hour < 12 ? "AM" : "PM"}`;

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
