// Visit slots (web utils/timeSlotUtils.js) and the next seven days, for checkout and reschedule.
const pad = (n) => String(n).padStart(2, "0");
const minutesOf = (text) => {
  const m = String(text || "").trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!m) return null;
  let h = Number(m[1]);
  if (/pm/i.test(m[3] || "") && h < 12) h += 12;
  if (/am/i.test(m[3] || "") && h === 12) h = 0;
  return h * 60 + Number(m[2]);
};
const clock24 = (t) => `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
const clock12 = (t) => `${Math.floor(t / 60) % 12 || 12}:${pad(t % 60)} ${Math.floor(t / 60) % 24 >= 12 ? "PM" : "AM"}`;

/** "14:00" or "14:00 - 16:00" in 12-hour form; anything else is returned as it is. */
export const timeText = (text) => {
  if (!text || /am|pm/i.test(text)) return text || "";
  return String(text).split("-").map((part) => {
    const t = minutesOf(part.trim().slice(0, 5));
    return t == null ? part.trim() : clock12(t);
  }).join(" - ");
};

export const sameDay = (a, b) => Boolean(a && b) && a.toDateString() === b.toDateString();

export const nextDays = (count = 7) =>
  Array.from({ length: count }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return d;
  });

export const dayText = (date) => date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

/** Bookable slots on `date`; today starts `windowHours` from now. */
export function slotsFor(date, { slotsStartTime = "09:00 AM", slotsEndTime = "09:00 PM", slotIntervalGap = 60, windowHours = 4 } = {}) {
  const start = minutesOf(slotsStartTime) ?? 540;
  const end = minutesOf(slotsEndTime) ?? 1260;
  const gap = Number(slotIntervalGap) || 60;
  const now = new Date();
  const earliest = sameDay(date, now) ? now.getHours() * 60 + now.getMinutes() + windowHours * 60 : 0;
  const slots = [];
  for (let t = start; t <= end; t += gap) {
    if (t >= earliest) slots.push({ value: clock24(t), end: clock24(t + gap), label: `${clock12(t)} - ${clock12(t + gap)}` });
  }
  return slots;
}
