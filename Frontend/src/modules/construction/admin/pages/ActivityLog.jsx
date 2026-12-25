import { useCallback, useEffect, useMemo, useState } from "react";
import { Lock, Search } from "lucide-react";
import constructionAdminApi from "../services/adminApi";
import { CN_ADMIN_PAGE_CLASS } from "../utils/adminTheme";

/**
 * BRD A10 — the full activity record.
 *
 * "A permanent, unchangeable record of every action taken on every project by
 * anyone, including your own staff. Your protection in any dispute, and a
 * requirement given that you are holding customer money."
 *
 * There is deliberately no edit or delete anywhere on this screen, and no
 * endpoint behind it that could do either — `platform_audit_logs` refuses
 * updates and deletes at the model. A record your own staff can quietly amend is
 * not protection in a dispute, it is the opposite.
 *
 * "Including your own staff" is why the actor is prominent: the entries that
 * matter most in an argument are the ones where the platform itself did something.
 *
 * Raw entries read like code ("package request contract confirmed by contractor"), so each one is
 * turned into a sentence, a category, and a one-line summary. Nothing is dropped: the raw action is
 * still searchable and shown on hover.
 */

// ---------------------------------------------------------------- categories

const CATEGORIES = [
  { key: "", label: "Everything" },
  { key: "booking", label: "Bookings", dot: "bg-sky-500", chip: "bg-sky-50 text-sky-700" },
  { key: "visit", label: "Site visits", dot: "bg-violet-500", chip: "bg-violet-50 text-violet-700" },
  { key: "quotation", label: "Quotations", dot: "bg-indigo-500", chip: "bg-indigo-50 text-indigo-700" },
  { key: "project", label: "Projects", dot: "bg-emerald-500", chip: "bg-emerald-50 text-emerald-700" },
  { key: "money", label: "Money", dot: "bg-amber-500", chip: "bg-amber-50 text-amber-800" },
  { key: "dispute", label: "Disputes", dot: "bg-rose-500", chip: "bg-rose-50 text-rose-700" },
  { key: "contractor", label: "Contractors", dot: "bg-teal-500", chip: "bg-teal-50 text-teal-700" },
  { key: "material", label: "Materials", dot: "bg-orange-500", chip: "bg-orange-50 text-orange-700" },
  { key: "other", label: "Other", dot: "bg-gray-400", chip: "bg-gray-100 text-gray-600" },
];
const CATEGORY = Object.fromEntries(CATEGORIES.map((c) => [c.key, c]));

/** Actions that moved money get picked out: they are what a dispute turns on. */
const MONEY = /release|refund|fund|payment|payout|commission|retention|paid|hold/i;

const short = (action) => String(action || "").replace(/^construction\./, "");

const categoryOf = (entry) => {
  const a = short(entry.action);
  if (/^package_request\.(journey_started|arrival_confirmed|report_submitted)/.test(a)) return "visit";
  if (/^package_request\.contract_/.test(a)) return "quotation";
  if (/^package_request\.(paid|fee_refunded|payment_failed)/.test(a)) return "money";
  if (/^package_request\./.test(a)) return "booking";
  if (/wallet_adjusted/.test(a)) return "money";
  if (/dispute/i.test(a)) return "dispute";
  if (/^contractor\./.test(a) || /^construction\.document/.test(String(entry.action))) return "contractor";
  if (/material/i.test(a)) return "material";
  if (MONEY.test(a)) return "money";
  if (/^(project|stage)\./.test(a)) return "project";
  if (/^quotation\./.test(a)) return "quotation";
  return "other";
};

// ---------------------------------------------------------------- sentences

const SENTENCE = {
  "package_request.created": "Booking made",
  "package_request.paid": "Visiting fee paid",
  "package_request.payment_failed": "Visiting fee payment failed",
  "package_request.dispatched": "Offered to nearby contractors",
  "package_request.next_wave": "Offered to the next group of contractors",
  "package_request.resent_to_all": "Sent again to every contractor nearby",
  "package_request.redispatched": "Sent to the next batch of contractors",
  "package_request.awaiting_admin": "Sent to the office to place",
  "package_request.offered_by_office": "Office offered it to a contractor",
  "package_request.accepted": "Contractor accepted the booking",
  "package_request.journey_started": "Contractor started the journey",
  "package_request.arrival_confirmed": "Contractor arrived (OTP confirmed)",
  "package_request.report_submitted": "Site visit report sent",
  "package_request.contract_sent": "Quotation sent",
  "package_request.contract_confirmed_by_contractor": "Contractor confirmed the quotation",
  "package_request.contract_declined_by_contractor": "Contractor sent the quotation back",
  "package_request.contract_accepted": "Customer accepted the quotation",
  "package_request.contract_declined": "Customer declined the quotation",
  "package_request.status_changed": "Booking status changed",
  "package_request.fee_refunded": "Visiting fee refunded",
  "contractor.private_detail_viewed": "Contractor's private detail revealed",
  "contractor.wallet_adjusted": "Contractor's wallet adjusted",
};

const humanise = (text) => {
  const words = String(text || "").replace(/[._]/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Activity";
};

const sentenceOf = (entry) => SENTENCE[short(entry.action)] || humanise(short(entry.action));

// ---------------------------------------------------------------- actors

const actorOf = (entry) => {
  const by = entry.performedBy;
  if (by?.role === "CONTRACTOR") return { name: "Contractor", note: "" };
  if (by?.role === "USER") return { name: "Customer", note: "" };
  if (by?.name) return { name: by.name, note: by.roleName || by.role || "Office" };
  if (by?.role) return { name: humanise(String(by.role).toLowerCase()), note: "" };
  return { name: "System", note: "automatic" };
};

// ---------------------------------------------------------------- details

const MONEY_KEY = /amount|price|fee|cost|value|total/i;
const rupees = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

const formatValue = (key, value) => {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "number" && MONEY_KEY.test(key)) return rupees(value);
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value).replace(/_/g, " ");
};

const label = (key) => humanise(key.replace(/([A-Z])/g, " $1").toLowerCase());

/** One readable line for the entries we know; a tidy key/value fallback for the rest. */
const summaryOf = (entry) => {
  const a = entry.after || {};
  const b = entry.before || {};
  switch (short(entry.action)) {
    case "package_request.created":
      return [a.package, a.estimatedCost ? `estimate ${rupees(a.estimatedCost)}` : "", a.city].filter(Boolean).join(" · ");
    case "package_request.dispatched":
      return a.sent ? `${a.sent} of ${a.candidates ?? a.sent} nearby contractors` : "";
    case "package_request.accepted":
      return a.acceptanceFee ? `Acceptance fee ${rupees(a.acceptanceFee)}` : "No acceptance fee";
    case "package_request.report_submitted":
      return a.photos ? `${a.photos} photo${a.photos === 1 ? "" : "s"}` : "";
    case "package_request.contract_sent":
      return [a.number, a.price ? rupees(a.price) : "", a.revision > 1 ? `version ${a.revision}` : "", a.mode === "itemised" ? `${a.lines} lines` : a.mode === "lump_sum" ? "lump sum" : ""]
        .filter(Boolean).join(" · ");
    case "package_request.contract_confirmed_by_contractor":
    case "package_request.contract_declined_by_contractor":
    case "package_request.contract_accepted":
    case "package_request.contract_declined":
      return [a.number, a.note].filter(Boolean).join(" · ");
    case "contractor.wallet_adjusted":
      return [a.direction === "credit" ? `Added ${rupees(a.amount)}` : `Took ${rupees(a.amount)}`, a.reason].filter(Boolean).join(" · ");
    case "contractor.private_detail_viewed":
      return { pan: "PAN", aadhaar: "Aadhaar number", accountNumber: "Bank account number" }[a.field] || "A private number";
    case "package_request.status_changed":
      return b.status || a.status ? `${formatValue("status", b.status)} → ${formatValue("status", a.status)}` : "";
    default:
      break;
  }

  // Generic: a before → after change where there is one, otherwise the first few facts. Ids are noise here.
  const skip = /(^id$|Id$|Ids$|^userId$)/;
  const changed = entry.before && entry.after
    ? Object.keys(entry.after).filter((k) => !skip.test(k) && JSON.stringify(b[k]) !== JSON.stringify(a[k]))
    : [];
  if (changed.length) {
    return changed.slice(0, 3).map((k) => `${label(k)}: ${formatValue(k, b[k])} → ${formatValue(k, a[k])}`).join(" · ");
  }
  const facts = Object.entries({ ...(entry.meta || {}), ...a }).filter(([k, v]) => !skip.test(k) && v !== null && typeof v !== "object");
  return facts.slice(0, 3).map(([k, v]) => `${label(k)}: ${formatValue(k, v)}`).join(" · ");
};

// ---------------------------------------------------------------- dates

const dayKey = (iso) => new Date(iso).toDateString();
const dayHeading = (iso) => {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86400000);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
};
const timeOf = (iso) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });

const refOf = (entry) => (entry.entityId ? `#${String(entry.entityId).slice(-6).toUpperCase()}` : "");

// ---------------------------------------------------------------- page

const DATE_RANGES = [
  { key: "", label: "All time" },
  { key: "today", label: "Today" },
  { key: "7", label: "Last 7 days" },
  { key: "30", label: "Last 30 days" },
];

/** The start of a range, as an ISO time the server can compare against. */
const rangeStart = (key) => {
  if (!key) return undefined;
  const d = new Date();
  if (key === "today") d.setHours(0, 0, 0, 0);
  else d.setTime(Date.now() - Number(key) * 86400000);
  return d.toISOString();
};

const PAGE_SIZE = 50;

export default function ActivityLog() {
  const [entries, setEntries] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, totalPages: 1 });
  const [categoryCounts, setCategoryCounts] = useState({});
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState("");
  const [range, setRange] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Typing waits a moment before asking the server, so a word is one request, not one per letter.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // The server filters the WHOLE record, so a search or a category covers every page.
      const result = await constructionAdminApi.getActivity({
        page,
        limit: PAGE_SIZE,
        category: category || undefined,
        q: query || undefined,
        from: rangeStart(range),
      });
      setEntries(result.entries || []);
      setCategoryCounts(result.categoryCounts || {});
      setMeta({ total: result.total || 0, page: result.page || 1, totalPages: result.totalPages || 1 });
      setError("");
    } catch (err) {
      setError(err?.response?.data?.message || "Could not load the activity record");
    } finally {
      setLoading(false);
    }
  }, [page, category, range, query]);

  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => entries.map((e) => ({
    entry: e,
    category: categoryOf(e),
    sentence: sentenceOf(e),
    actor: actorOf(e),
    summary: summaryOf(e),
    ref: refOf(e),
  })), [entries]);

  const pick = (setter) => (value) => {
    setter(value);
    setPage(1);
  };
  const filtered = Boolean(category || range || query);

  // Entries are newest first, so each day's heading is simply the first of its run.
  const groups = useMemo(() => {
    const out = [];
    rows.forEach((r) => {
      const key = dayKey(r.entry.createdAt);
      const last = out[out.length - 1];
      if (last && last.key === key) last.rows.push(r);
      else out.push({ key, heading: dayHeading(r.entry.createdAt), rows: [r] });
    });
    return out;
  }, [rows]);

  const firstShown = meta.total ? (meta.page - 1) * PAGE_SIZE + 1 : 0;
  const lastShown = Math.min(meta.page * PAGE_SIZE, meta.total);

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <header className="mb-5">
        <h1 className="text-2xl font-bold text-gray-900">Activity record</h1>
        <p className="mt-1 text-sm text-gray-500">
          Every action taken on every project, by anyone — including your own team.
        </p>
      </header>

      <div className="mb-3 relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by action, person or booking reference (e.g. #9A0322)"
          className="w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[#FF6A00] focus:ring-2 focus:ring-[#FF6A00]/15"
        />
      </div>

      <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
        {CATEGORIES.map((c) => {
          const active = category === c.key;
          const count = c.key ? categoryCounts[c.key] ?? 0 : categoryCounts.all ?? 0;
          if (c.key && !count && !active) return null;
          return (
            <button
              key={c.key || "all"}
              type="button"
              onClick={() => pick(setCategory)(c.key)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                active ? "border-[#FF6A00] bg-[#FFF3EB] text-[#FF6A00]" : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
              }`}
            >
              {c.label} <span className="ml-0.5 text-gray-400">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-gray-400">When</span>
        {DATE_RANGES.map((r) => (
          <button
            key={r.key || "all"}
            type="button"
            onClick={() => pick(setRange)(r.key)}
            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
              range === r.key ? "border-gray-800 bg-gray-800 text-white" : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
            }`}
          >
            {r.label}
          </button>
        ))}
        {filtered ? (
          <button
            type="button"
            onClick={() => { setCategory(""); setRange(""); setSearch(""); setQuery(""); setPage(1); }}
            className="ml-auto text-xs font-semibold text-[#FF6A00] hover:underline"
          >
            Clear filters
          </button>
        ) : null}
      </div>

      {error ? <p className="mb-4 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : null}

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-xl bg-gray-100" />
          ))}
        </div>
      ) : groups.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white py-14 text-center text-sm text-gray-500">
          {filtered ? "Nothing matches that search or filter." : "Nothing recorded yet."}
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.key}>
              <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-wide text-gray-400">{group.heading}</h2>
              <ul className="overflow-hidden rounded-xl border border-gray-200 bg-white">
                {group.rows.map(({ entry, category: cat, sentence, actor, summary, ref }) => {
                  const style = CATEGORY[cat] || CATEGORY.other;
                  return (
                    <li
                      key={entry.id}
                      title={entry.action}
                      className={`flex gap-3 border-b border-gray-100 px-4 py-3 last:border-b-0 ${cat === "money" ? "bg-amber-50/40" : ""}`}
                    >
                      <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${style.dot || "bg-gray-400"}`} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <p className="text-sm font-semibold text-gray-900">{sentence}</p>
                          <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${style.chip}`}>{style.label}</span>
                          {ref ? <span className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] text-gray-500">{ref}</span> : null}
                        </div>
                        {summary ? <p className="mt-0.5 text-[13px] text-gray-600">{summary}</p> : null}
                        <p className="mt-0.5 text-xs text-gray-400">
                          by <span className="font-medium text-gray-600">{actor.name}</span>
                          {actor.note ? ` · ${actor.note}` : ""}
                        </p>
                      </div>
                      <p className="shrink-0 pt-0.5 text-xs tabular-nums text-gray-400">{timeOf(entry.createdAt)}</p>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {meta.total > 0 ? (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
          <span className="text-gray-500">
            Showing {firstShown}–{lastShown} of {meta.total} {filtered ? "matching " : ""}entries
          </span>
          {meta.totalPages > 1 ? (
            <div className="flex items-center gap-1.5">
              <button type="button" disabled={page <= 1} onClick={() => setPage(1)} className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 disabled:opacity-40">
                « First
              </button>
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 disabled:opacity-40">
                Previous
              </button>
              <span className="px-2 text-gray-500">Page {meta.page} of {meta.totalPages}</span>
              <button type="button" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 disabled:opacity-40">
                Next
              </button>
              <button type="button" disabled={page >= meta.totalPages} onClick={() => setPage(meta.totalPages)} className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 disabled:opacity-40">
                Last »
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <p className="mt-6 flex items-start gap-2 rounded-lg bg-gray-50 px-4 py-3 text-xs leading-relaxed text-gray-600">
        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" />
        <span>
          This record cannot be edited or deleted — not from this screen, and not through any endpoint. The storage
          layer refuses both. That is what makes it worth anything in a dispute.
        </span>
      </p>
    </div>
  );
}
