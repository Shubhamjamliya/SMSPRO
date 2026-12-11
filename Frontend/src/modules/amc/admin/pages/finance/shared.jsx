import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";

export const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
export const card = "rounded-xl border border-gray-200 bg-white";
export const th = "px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500";
export const td = "px-4 py-3 text-sm tabular-nums text-gray-800";

const PRESETS = [
  ["all", "All time"],
  ["today", "Today"],
  ["week", "This week"],
  ["month", "This month"],
  ["lastMonth", "Last month"],
  ["year", "This year"],
  ["custom", "Custom"],
];

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const endOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
// "2026-12-10" from a date input means that day here, not midnight UTC.
const fromInput = (value) => {
  const [y, m, d] = String(value || "").split("-").map(Number);
  return y && m && d ? new Date(y, m - 1, d) : null;
};

const boundsOf = (preset, fromValue, toValue) => {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  if (preset === "today") return [startOfDay(now), endOfDay(now)];
  if (preset === "week") {
    const monday = new Date(y, m, now.getDate() - ((now.getDay() + 6) % 7));
    return [monday, endOfDay(now)];
  }
  if (preset === "month") return [new Date(y, m, 1), endOfDay(now)];
  if (preset === "lastMonth") return [new Date(y, m - 1, 1), endOfDay(new Date(y, m, 0))];
  if (preset === "year") return [new Date(y, 0, 1), endOfDay(now)];
  if (preset === "custom") {
    const a = fromInput(fromValue);
    const b = fromInput(toValue);
    if (a && b && a > b) return [startOfDay(b), endOfDay(a)];
    return [a, b ? endOfDay(b) : null];
  }
  return [null, null];
};

/** The chosen period, kept in the address so it survives refresh and moving between finance pages. */
export function useDateRange() {
  const [params, setParams] = useSearchParams();
  const preset = params.get("range") || "all";
  const from = params.get("from") || "";
  const to = params.get("to") || "";

  const query = useMemo(() => {
    const [a, b] = boundsOf(preset, from, to);
    return { ...(a ? { from: a.toISOString() } : {}), ...(b ? { to: b.toISOString() } : {}) };
  }, [preset, from, to]);

  const set = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next, { replace: true });
  };

  const label = PRESETS.find(([k]) => k === preset)?.[1] || "All time";
  const search = new URLSearchParams(
    Object.entries({ range: preset === "all" ? "" : preset, from, to }).filter(([, v]) => v),
  ).toString();

  return { preset, from, to, query, label, search, set };
}

export function DateRangeBar({ range }) {
  return (
    <div className={`${card} flex flex-wrap items-center gap-2 p-2.5`}>
      {PRESETS.map(([key, label]) => (
        <button
          key={key}
          type="button"
          onClick={() => range.set({ range: key === "all" ? "" : key, ...(key === "custom" ? {} : { from: "", to: "" }) })}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
            range.preset === key ? "bg-[#FF6A00] text-white" : "text-gray-600 hover:bg-gray-100"
          }`}
        >
          {label}
        </button>
      ))}
      {range.preset === "custom" ? (
        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
          <input type="date" aria-label="From date" value={range.from} onChange={(e) => range.set({ from: e.target.value })} className="rounded-lg border border-gray-200 px-2 py-1.5 text-xs text-gray-800" />
          to
          <input type="date" aria-label="To date" value={range.to} onChange={(e) => range.set({ to: e.target.value })} className="rounded-lg border border-gray-200 px-2 py-1.5 text-xs text-gray-800" />
        </div>
      ) : null}
    </div>
  );
}

export const monthLabel = (key) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
};

/** Download rows as a spreadsheet. `lines` is an array of arrays, the first one the headings. */
export const downloadCsv = (filename, lines) => {
  const cell = (value) => {
    let s = String(value ?? "");
    // A name typed by a customer must never run as a spreadsheet formula.
    if (typeof value === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const text = lines.map((line) => line.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([`﻿${text}`], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};
