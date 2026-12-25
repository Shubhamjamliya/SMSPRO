import { useState } from "react";
import { toast } from "sonner";
import Button from "@/shared/components/ui/Button";
import Input from "@/shared/components/ui/Input";
import constructionAdminApi from "../services/adminApi";
import SelectBox from "./SelectBox";
import { CN_ADMIN_SELECT_CLASS } from "../utils/adminTheme";
import { fullMoney, shortDate } from "../../shared/format";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
const METHODS = ["UPI", "Bank transfer", "Cash", "Cheque"];
const EMPTY = { amount: "", method: METHODS[0], reference: "", paidAt: "" };

/** Money received from the customer for a material booking, recorded by hand. */
export default function BookingPayments({ request, onChanged }) {
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const total = request.quotation?.grandTotal || 0;
  const paid = (request.payments || []).filter((p) => !p.voidedAt).reduce((s, p) => s + p.amount, 0);
  const due = Math.max(0, Math.round((total - paid) * 100) / 100);
  const advanceDue = Math.max(0, Math.round((total * (request.quotation?.advancePercent || 0)) - paid * 100) / 100);
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const run = async (fn, done) => {
    setBusy(true);
    try {
      onChanged(await fn());
      setForm(EMPTY);
      toast.success(done);
    } catch (error) {
      toast.error(errorMessage(error, "Could not save the payment"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2 rounded-xl border border-gray-200 p-3 text-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Customer payment</p>
      <p className="text-gray-900">Paid <b>{fullMoney(paid)}</b> of {fullMoney(total)}{due > 0 ? <> · <b className="text-amber-700">{fullMoney(due)} due</b></> : " · fully paid"}</p>
      {advanceDue > 0 && request.status === "accepted" ? <p className="text-xs text-amber-700">Orders go to the chosen suppliers once {fullMoney(advanceDue)} more is paid.</p> : null}
      {(request.payments || []).map((p) => (
        <p key={p._id} className={`text-xs ${p.voidedAt ? "text-gray-400 line-through" : "text-gray-600"}`}>
          {shortDate(p.paidAt)} · {fullMoney(p.amount)} · {p.method}{p.reference ? ` · ${p.reference}` : ""}
          {!p.voidedAt ? (
            <button type="button" className="ml-2 font-semibold text-red-600" onClick={() => {
              const reason = window.prompt("Why is this payment entry wrong?");
              if (reason?.trim()) run(() => constructionAdminApi.voidBookingPayment(request._id, p._id, reason.trim()), "Payment struck out");
            }}>
              Strike out
            </button>
          ) : null}
        </p>
      ))}
      {due > 0 ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <Input label="Amount received (₹)" inputMode="decimal" value={form.amount} onChange={(e) => set("amount", e.target.value)} />
          <SelectBox className={`${CN_ADMIN_SELECT_CLASS} self-end`} value={form.method} onChange={(e) => set("method", e.target.value)}>
            {METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
          </SelectBox>
          <Input label="Reference" value={form.reference} onChange={(e) => set("reference", e.target.value)} />
          <Input label="Received on (blank = today)" type="date" value={form.paidAt} onChange={(e) => set("paidAt", e.target.value)} />
          <Button size="sm" className="sm:col-span-2" isLoading={busy} disabled={!(Number(form.amount) > 0)} onClick={() => run(() => constructionAdminApi.addBookingPayment(request._id, form), "Payment recorded")}>
            Record payment
          </Button>
        </div>
      ) : null}
    </div>
  );
}
