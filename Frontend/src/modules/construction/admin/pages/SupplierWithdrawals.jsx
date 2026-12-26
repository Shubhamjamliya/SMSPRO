import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import constructionAdminApi from "../services/adminApi";
import { dateTime, fullMoney, shortDate } from "../../shared/format";
import { CN_ADMIN_PAGE_CLASS } from "../utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
const card = "space-y-2 rounded-xl border border-gray-200 bg-white p-4 text-sm";
const box = "rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-orange-500";

function Complaint({ complaint, busy, onDecide }) {
  const [rows, setRows] = useState(complaint.items.map((i) => ({ line: i.line, received: String(i.received), damaged: String(i.damaged) })));
  const [note, setNote] = useState("");
  const set = (index, patch) => setRows((all) => all.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  return (
    <div className={card}>
      <p className="font-semibold text-gray-900">{complaint.number} · {complaint.supplier} · booking {complaint.job}</p>
      <p className="text-red-700">{complaint.text} <span className="text-xs text-gray-500">({dateTime(complaint.at)})</span></p>
      {complaint.items.map((item, i) => (
        <div key={item.line} className="flex flex-wrap items-center gap-2">
          <span className="min-w-40 flex-1">{item.name}: {item.quantity} {item.unit} ordered</span>
          <label className="text-xs text-gray-600">Good <input className={`${box} w-24`} inputMode="decimal" value={rows[i].received} onChange={(e) => set(i, { received: e.target.value })} /></label>
          <label className="text-xs text-gray-600">Damaged <input className={`${box} w-24`} inputMode="decimal" value={rows[i].damaged} onChange={(e) => set(i, { damaged: e.target.value })} /></label>
        </div>
      ))}
      <input className={`${box} w-full`} maxLength={500} placeholder="Your answer: the customer and supplier will see it" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="outline" disabled={busy || note.trim().length < 3} onClick={() => onDecide({ uphold: false, note: note.trim() })}>Delivery was fine</Button>
        <Button size="sm" disabled={busy || note.trim().length < 3} onClick={() => onDecide({ uphold: true, note: note.trim(), items: rows })}>Customer is right: use these quantities</Button>
      </div>
    </div>
  );
}

/** What suppliers asked to take out of their wallet, and the complaints holding wallet money. */
export default function SupplierWithdrawals() {
  const [tab, setTab] = useState("open");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [references, setReferences] = useState({});

  const load = useCallback(async () => {
    try {
      setData(await constructionAdminApi.getSupplierWithdrawals(tab));
      setError("");
    } catch (e) {
      setError(errorMessage(e, "Could not load withdrawals"));
    }
  }, [tab]);
  useEffect(() => { setData(null); load(); }, [load]);

  const act = async (fn, done) => {
    setBusy(true);
    try {
      await fn();
      toast.success(done);
    } catch (e) {
      toast.error(errorMessage(e, "That did not work"));
    } finally {
      setBusy(false);
      load();
    }
  };
  const reject = (w) => {
    const reason = window.prompt("Why is this not approved? The supplier will see this.")?.trim();
    if (reason) act(() => constructionAdminApi.rejectWithdrawal(w.id, reason), "Back in their wallet");
  };

  const rows = data?.withdrawals || [];
  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="Construction · Material Services"
        title="Supplier Withdrawals"
        description="Approve, pay from your bank by hand, then enter the bank reference. Nothing is sent automatically."
      />
      {error ? <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : null}

      {data?.complaints.length ? (
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-gray-900">Delivery complaints</h2>
          {data.complaints.map((c) => (
            <Complaint key={c.orderId} complaint={c} busy={busy} onDecide={(body) => act(() => constructionAdminApi.resolveDeliveryComplaint(c.orderId, body), "Complaint closed")} />
          ))}
        </section>
      ) : null}

      <div className="flex gap-2">
        {[["open", "To do"], ["done", "Finished"]].map(([key, label]) => (
          <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)} className={`rounded-lg px-3.5 py-2 text-sm font-medium ${tab === key ? "bg-gray-900 text-white" : "border border-gray-300 bg-white text-gray-700"}`}>{label}</button>
        ))}
      </div>
      {data && !rows.length ? <p className={`${card} text-gray-500`}>{tab === "open" ? "No supplier is waiting for money." : "Nothing finished yet."}</p> : null}
      {rows.map((w) => (
        <div key={w.id} className={card}>
          <div className="flex flex-wrap justify-between gap-2">
            <p className="font-semibold text-gray-900">{w.supplier.name} <span className="font-normal text-gray-500">{w.supplier.phone}</span></p>
            <p className="text-lg font-bold tabular-nums text-gray-900">{fullMoney(w.amount)}</p>
          </div>
          <p className="text-xs text-gray-500">
            Asked {shortDate(w.askedAt)} · {w.status}
            {w.paidAt ? ` on ${shortDate(w.paidAt)} · ref ${w.reference}` : ""}{w.reason ? ` · ${w.reason}` : ""}
          </p>
          <p className="text-gray-700">
            {[w.bank.accountName, w.bank.accountNumber ? `A/c ${w.bank.accountNumber}` : "", w.bank.ifsc, w.bank.upi ? `UPI ${w.bank.upi}` : ""].filter(Boolean).join(" · ") || "No bank details"}
          </p>
          {w.short < 0 ? <p className="text-xs font-semibold text-red-600">Their wallet is short by {fullMoney(-w.short)}: a payment was cancelled. Reject this and let them ask again.</p> : null}
          {tab === "open" ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button size="sm" variant="outline" disabled={busy} onClick={() => reject(w)}>Reject</Button>
              {w.bankToCheck ? (
                <>
                  <span className="text-xs font-semibold text-amber-700">Bank details are new or changed. Confirm them with the supplier first.</span>
                  <Button size="sm" disabled={busy} onClick={() => act(() => constructionAdminApi.checkWithdrawalBank(w.id, w.bankKey), "Bank details checked")}>I have checked them</Button>
                </>
              ) : w.status === "requested" ? (
                <Button size="sm" disabled={busy} onClick={() => act(() => constructionAdminApi.approveWithdrawal(w.id), "Approved. Now pay it from your bank")}>Approve</Button>
              ) : null}
              {w.status === "approved" ? (
                <>
                  <input aria-label="Bank reference" className={box} placeholder="Bank reference (UTR)" value={references[w.id] || ""} onChange={(e) => setReferences((r) => ({ ...r, [w.id]: e.target.value }))} />
                  <Button size="sm" disabled={busy || (references[w.id] || "").trim().length < 3} onClick={() => act(() => constructionAdminApi.payWithdrawal(w.id, references[w.id].trim()), "Recorded as paid")}>I have paid it</Button>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
