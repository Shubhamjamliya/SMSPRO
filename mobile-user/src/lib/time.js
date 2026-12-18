/** Hermes prints "6:00 am" where browsers pad `hour: "2-digit"` to "06:00 am". */
export const padHour = (text) => text.replace(/(^|\s)(\d):/, "$10$2:");
export const clockTime = (date) => padHour(date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true }));
