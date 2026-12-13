// Visit slots and the next-7-days picker shared by checkout and reschedule.
export const SLOTS = [
  { value: "09:00-11:00", label: "9 – 11 AM", start: "09:00", end: "11:00" },
  { value: "11:00-13:00", label: "11 AM – 1 PM", start: "11:00", end: "13:00" },
  { value: "13:00-15:00", label: "1 – 3 PM", start: "13:00", end: "15:00" },
  { value: "15:00-17:00", label: "3 – 5 PM", start: "15:00", end: "17:00" },
  { value: "17:00-19:00", label: "5 – 7 PM", start: "17:00", end: "19:00" },
];

export const dayOptions = () =>
  Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    d.setHours(0, 0, 0, 0);
    return {
      value: d.toISOString(),
      label: i === 0 ? "Today" : i === 1 ? "Tomorrow" : d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }),
    };
  });
