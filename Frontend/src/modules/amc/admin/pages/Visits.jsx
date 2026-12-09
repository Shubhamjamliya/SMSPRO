import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  CalendarCheck, CalendarClock, CheckCircle2, ChevronDown, MapPin, Phone, Search, XCircle,
} from "lucide-react";
import { PageHeader, StatusBadge } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import Input from "@/shared/components/ui/Input";
import { Textarea } from "@/components/ui/textarea";
import amcAdminApi from "../services/amcAdminApi";
import { shortDate, dateTime, fullMoney } from "@/modules/construction/shared/format";
import { CN_ADMIN_PAGE_CLASS } from "@/modules/construction/admin/utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
const PAGE_SIZE = 20;

const TABS = [
  { value: "active", label: "Active", key: "active" },
  { value: "overdue", label: "Has overdue", key: "overdue" },
  { value: "completed", label: "Completed", key: "completed" },
  { value: "all", label: "All", key: "all" },
];

const PAY = {
  upcoming: { label: "Pays on completion", tone: "text-gray-500" },
  waiting_all: { label: "Paid after the last visit", tone: "text-amber-700" },
  waiting_funds: { label: "Done — waiting for the customer's payment", tone: "text-amber-700" },
  paid: { label: "Paid to the contractor", tone: "text-emerald-700" },
  cancelled: { label: "Cancelled", tone: "text-gray-400" },
};

const GRID = "md:grid-cols-[1.5fr_1.1fr_1.1fr_1fr_0.8fr_0.9fr_1.5rem]";
const inputDate = (d) => new Date(d).toISOString().slice(0, 10);

const visitTone = (v) => (v.status === "completed" ? "success" : v.status === "cancelled" ? "neutral" : v.overdue ? "danger" : v.started ? "info" : "warning");
const visitLabel = (v) => {
  if (v.status === "completed") return "Completed";
  if (v.status === "cancelled") return "Cancelled";
  if (v.started) return `In progress · ${v.progress}%`;
  return v.overdue ? "Overdue" : "Scheduled";
};

function Progress({ row }) {
  const pct = row.total ? Math.round((row.completed / row.total) * 100) : 0;
  return (
    <div className="min-w-[7rem]">
      <p className="text-sm font-semibold text-gray-900">{row.completed} of {row.total} done</p>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100">
        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function RowStatus({ row }) {
  if (row.overdue > 0) return <StatusBadge tone="danger" label={`${row.overdue} overdue`} />;
  if (row.scheduled === 0) return <StatusBadge tone="success" label="All done" />;
  if (row.inProgress > 0) return <StatusBadge tone="info" label="Visit in progress" />;
  return <StatusBadge tone="warning" label="On schedule" />;
}

/** One visit inside an opened contract, with its own actions that open right underneath it. */
function VisitItem({ visit: v, action, setAction, onDone }) {
  const [date, setDate] = useState(inputDate(v.dueDate));
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const pay = PAY[v.payout?.status] || null;
  const mine = action?.id === v.id ? action.type : null;

  const close = () => { setAction(null); setText(""); };

  const submit = async () => {
    setBusy(true);
    try {
      if (mine === "reschedule") {
        if (!date) return toast.error("Choose the new date");
        await amcAdminApi.rescheduleVisit(v.id, { dueDate: date, reason: text.trim() });
        toast.success("Visit rescheduled — the customer and contractor are told");
      } else if (mine === "complete") {
        await amcAdminApi.completeVisit(v.id, { note: text.trim() });
        toast.success("Visit marked complete");
      } else {
        await amcAdminApi.cancelVisit(v.id);
        toast.success("Visit cancelled");
      }
      close();
      await onDone();
    } catch (error) {
      toast.error(errorMessage(error, "That did not work"));
    } finally {
      setBusy(false);
    }
  };

  const titles = { reschedule: "Reschedule", complete: "Mark complete", cancel: "Cancel visit" };

  return (
    <li className="rounded-xl border border-gray-200 bg-white p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-gray-900">
            Visit {v.sequence} of {v.totalVisits} · {shortDate(v.dueDate)}
            {v.rescheduled ? <span className="ml-2 text-xs font-medium text-amber-700">rescheduled</span> : null}
          </p>
          {v.completedAt ? (
            <p className="text-xs text-gray-500">Completed {dateTime(v.completedAt)}{v.completedBy ? ` · ${v.completedBy}` : ""}</p>
          ) : v.startedAt ? (
            <p className="text-xs text-gray-500">Started {dateTime(v.startedAt)}</p>
          ) : null}
        </div>
        <StatusBadge tone={visitTone(v)} label={visitLabel(v)} />
      </div>

      {v.status === "scheduled" && v.started ? (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100">
          <div className="h-full rounded-full bg-blue-500" style={{ width: `${v.progress}%` }} />
        </div>
      ) : null}
      {v.note ? <p className="mt-1.5 text-xs text-gray-600">“{v.note}”</p> : null}
      {v.photos?.length ? (
        <div className="mt-2 flex gap-1.5 overflow-x-auto">
          {v.photos.map((url) => (
            <a key={url} href={url} target="_blank" rel="noopener noreferrer">
              <img src={url} alt="Visit" className="h-14 w-14 shrink-0 rounded-lg border border-gray-200 object-cover" />
            </a>
          ))}
        </div>
      ) : null}

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        {v.payout && pay ? (
          <p className="text-xs">
            <span className="font-semibold tabular-nums text-gray-900">{fullMoney(v.payout.amount)}</span>{" "}
            <span className={pay.tone}>· {pay.label}</span>
          </p>
        ) : <span />}
        {v.status === "scheduled" && !mine ? (
          <div className="flex gap-1.5">
            <Button variant="outline" size="sm" onClick={() => { setAction({ id: v.id, type: "reschedule" }); setDate(inputDate(v.dueDate)); }}>
              <CalendarClock className="mr-1.5 h-3.5 w-3.5" /> Reschedule
            </Button>
            <Button variant="outline" size="sm" onClick={() => setAction({ id: v.id, type: "complete" })}>
              <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> Complete
            </Button>
            <Button variant="outline" size="sm" className="border-red-200 text-red-600 hover:bg-red-50" onClick={() => setAction({ id: v.id, type: "cancel" })} title="Cancel visit">
              <XCircle className="h-3.5 w-3.5" />
            </Button>
          </div>
        ) : null}
      </div>

      {/* The action opens here, under the visit — no pop-up */}
      {mine ? (
        <div className="mt-3 space-y-2.5 rounded-lg border border-gray-200 bg-gray-50 p-3">
          <p className="text-sm font-semibold text-gray-900">{titles[mine]}</p>
          {mine === "reschedule" ? (
            <>
              <Input label="New date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              <Textarea rows={2} placeholder="Reason (optional, shown to the customer)" value={text} onChange={(e) => setText(e.target.value)} />
            </>
          ) : null}
          {mine === "complete" ? (
            <>
              <Textarea rows={2} placeholder="Note about the visit (optional)" value={text} onChange={(e) => setText(e.target.value)} />
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Completing a visit pays the contractor for it (Settings → Contractor payout). Normally the contractor completes
                it themselves with the customer's OTP.
              </p>
            </>
          ) : null}
          {mine === "cancel" ? (
            <p className="text-sm text-gray-600">A cancelled visit is not paid and no longer holds back the customer's balance.</p>
          ) : null}
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={close} disabled={busy}>Back</Button>
            <Button size="sm" variant={mine === "cancel" ? "danger" : undefined} isLoading={busy} onClick={submit}>
              {titles[mine]}
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}

/**
 * Maintenance visits, one row per CONTRACT. Click a row and its visits open right underneath it — their
 * dates, progress and payments, with reschedule / complete / cancel — and click again to fold it away.
 */
export default function Visits() {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, totalPages: 1 });
  const [counts, setCounts] = useState({});
  const [tab, setTab] = useState("active");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);

  const [openId, setOpenId] = useState(null);
  const [visitsBy, setVisitsBy] = useState({}); // requestId -> visits
  const [action, setAction] = useState(null);

  const load = async () => {
    try {
      const result = await amcAdminApi.getVisitContracts({ filter: tab, search: query || undefined, page, limit: PAGE_SIZE });
      setRows(result.rows);
      setMeta(result.meta);
      setCounts(result.counts);
    } catch (error) {
      toast.error(errorMessage(error, "Could not load the contracts"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, query, page]);

  const loadVisits = async (requestId) => {
    try {
      const result = await amcAdminApi.getVisits({ requestId, limit: 100 });
      setVisitsBy((m) => ({ ...m, [requestId]: [...result.rows].sort((a, b) => a.sequence - b.sequence) }));
    } catch (error) {
      toast.error(errorMessage(error, "Could not load the visits"));
      setOpenId(null);
    }
  };

  const toggle = (row) => {
    setAction(null);
    if (openId === row.requestId) {
      setOpenId(null);
      return;
    }
    setOpenId(row.requestId);
    loadVisits(row.requestId);
  };

  const refreshOpen = async () => {
    await Promise.all([openId ? loadVisits(openId) : null, load()]);
  };

  const tabClass = (active) =>
    "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors " +
    (active ? "border-[#FF6A00] bg-[#FFF3EB] text-[#FF6A00]" : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50");

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="AMC · Visits"
        title="Maintenance Visits"
        description="One line per contract. Click a contract to open all of its visits right below it — dates, progress and payments — and to move, complete or cancel any of them. The balance opens for the customer once every visit is done."
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-1 gap-2 overflow-x-auto pb-1">
          {TABS.map((t) => (
            <button key={t.value} type="button" className={tabClass(tab === t.value)} onClick={() => { setTab(t.value); setPage(1); setOpenId(null); }}>
              {t.label} ({counts[t.key] || 0})
            </button>
          ))}
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setPage(1); setOpenId(null); setQuery(search.trim()); }}>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Customer, contractor, plan"
              className="h-9 w-56 rounded-lg border border-gray-200 bg-white pl-8 pr-2 text-sm outline-none focus:border-[#FF6A00]"
            />
          </div>
          <Button type="submit" variant="outline" size="sm">Search</Button>
        </form>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className={`hidden gap-3 border-b border-gray-200 bg-gray-50 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500 md:grid ${GRID}`}>
          <span>Contract</span><span>Customer</span><span>Contractor</span><span>Visits</span><span>Next visit</span><span>Status</span><span />
        </div>

        {loading ? (
          <div className="space-y-px">{[0, 1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse bg-gray-50" />)}</div>
        ) : rows.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <CalendarCheck className="mx-auto h-10 w-10 text-gray-300" />
            <p className="mt-3 text-sm font-semibold text-gray-700">No contracts here</p>
            <p className="mt-1 text-xs text-gray-500">A contract appears once a customer signs it and the contractor confirms — its visits are scheduled automatically.</p>
          </div>
        ) : (
          rows.map((row) => {
            const opened = openId === row.requestId;
            const visits = visitsBy[row.requestId];
            return (
              <div key={row.requestId} className="border-b border-gray-100 last:border-b-0">
                <button
                  type="button"
                  onClick={() => toggle(row)}
                  aria-expanded={opened}
                  className={`grid w-full items-center gap-x-3 gap-y-2 px-4 py-3 text-left transition-colors hover:bg-gray-50 ${opened ? "bg-[#FFF8F3]" : ""} grid-cols-[1fr_auto] ${GRID}`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-gray-900">{row.plan}</p>
                    <p className="truncate text-xs text-gray-500">{row.reference}{row.city ? ` · ${row.city}` : ""}</p>
                  </div>
                  <div className="min-w-0 md:order-none">
                    <p className="truncate text-sm font-medium text-gray-900">{row.customer?.name || "—"}</p>
                    {row.customer?.phone ? <p className="text-xs text-gray-500">{row.customer.phone}</p> : null}
                  </div>
                  <span className="hidden truncate text-sm text-gray-900 md:block">{row.contractor?.name || "—"}</span>
                  <Progress row={row} />
                  <span className="hidden text-sm md:block">
                    {row.nextDue
                      ? <span className="text-gray-900">{shortDate(row.nextDue)}</span>
                      : <span className="text-gray-400">{row.lastCompleted ? `Done ${shortDate(row.lastCompleted)}` : "—"}</span>}
                  </span>
                  <span><RowStatus row={row} /></span>
                  <ChevronDown className={`hidden h-4 w-4 text-gray-400 transition-transform md:block ${opened ? "rotate-180 text-[#FF6A00]" : ""}`} />
                </button>

                {opened ? (
                  <div className="space-y-3 border-t border-orange-100 bg-gray-50/70 px-4 py-4">
                    <div className="grid gap-3 text-sm sm:grid-cols-2">
                      <div className="rounded-xl border border-gray-200 bg-white p-3">
                        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Customer</p>
                        <p className="mt-1 font-semibold text-gray-900">{row.customer?.name || "—"}</p>
                        {row.customer?.phone ? (
                          <a href={`tel:${row.customer.phone}`} className="mt-0.5 inline-flex items-center gap-1.5 text-[#FF6A00] hover:underline">
                            <Phone className="h-3.5 w-3.5" /> {row.customer.phone}
                          </a>
                        ) : null}
                        {row.city ? <p className="mt-0.5 flex items-center gap-1 text-xs text-gray-500"><MapPin className="h-3 w-3" /> {row.city}</p> : null}
                      </div>
                      <div className="rounded-xl border border-gray-200 bg-white p-3">
                        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Contractor</p>
                        <p className="mt-1 font-semibold text-gray-900">{row.contractor?.name || "—"}</p>
                        {row.contractor?.phone ? (
                          <a href={`tel:${row.contractor.phone}`} className="mt-0.5 inline-flex items-center gap-1.5 text-[#FF6A00] hover:underline">
                            <Phone className="h-3.5 w-3.5" /> {row.contractor.phone}
                          </a>
                        ) : null}
                        <p className="mt-0.5 text-xs text-gray-500">{row.completed} of {row.total} visits done</p>
                      </div>
                    </div>

                    {visits === undefined ? (
                      <div className="space-y-2">{[0, 1].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-gray-100" />)}</div>
                    ) : (
                      <ol className="space-y-2.5">
                        {visits.map((v) => (
                          <VisitItem key={v.id} visit={v} action={action} setAction={setAction} onDone={refreshOpen} />
                        ))}
                      </ol>
                    )}
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>

      {meta.totalPages > 1 ? (
        <div className="flex items-center justify-between text-sm text-gray-600">
          <span>{meta.total} contracts · page {meta.page} of {meta.totalPages}</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={meta.page <= 1} onClick={() => { setPage(meta.page - 1); setOpenId(null); }}>Previous</Button>
            <Button variant="outline" size="sm" disabled={meta.page >= meta.totalPages} onClick={() => { setPage(meta.page + 1); setOpenId(null); }}>Next</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
