import { A, Button, Div, H2, Li, P, Section, Span, Ul } from "@/dom/elements";
import { Input } from "@/dom/forms";
import { document } from "@/dom/browser";
import { useCallback, useEffect, useState } from "react";
import { toast } from "@/dom/toast";
import { Banknote, CheckCircle2, Phone } from "@/dom/lucide";
import contractorApi from "@/modules/construction/contractor/services/contractorApi";
import { dateTime, fullMoney } from "@/modules/construction/shared/format";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

/** One cash hand-over: the contractor takes the cash, the customer reads out their OTP, the contractor types it in. */
function CashRow({ item, onDone }) {
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try {
      await contractorApi.confirmCash(item.id, otp);
      toast.success(`${fullMoney(item.amount)} cash confirmed`);
      onDone();
    } catch (error) {
      toast.error(errorMessage(error, "Could not confirm this payment"));
      onDone(); // attempts left / expiry may have changed
    } finally {
      setBusy(false);
      setOtp("");
    }
  };

  const locked = item.expired || item.attemptsLeft === 0;

  return (
    <Li className="rounded-2xl border border-amber-200 bg-white p-3.5">
      <Div className="flex items-start justify-between gap-3">
        <Div className="min-w-0">
          <P className="truncate text-[14px] font-bold text-gray-900">{item.customerName || "Customer"}</P>
          <P className="truncate text-[11.5px] text-gray-500">{item.projectNumber}{item.projectTitle ? ` · ${item.projectTitle}` : ""}</P>
          {item.customerPhone ? (
            <A href={`tel:${item.customerPhone}`} className="mt-0.5 inline-flex items-center gap-1 text-[12px] font-semibold text-orange-600">
              <Phone className="h-3 w-3" /> {item.customerPhone}
            </A>
          ) : null}
        </Div>
        <P className="shrink-0 text-[20px] font-black tabular-nums text-gray-900">{fullMoney(item.amount)}</P>
      </Div>

      {locked ? (
        <P className="mt-2.5 rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700">
          {item.expired ? "This OTP has expired." : "Too many wrong attempts."} Ask the customer to generate a new OTP in their app.
        </P>
      ) : (
        <Div className="mt-2.5">
          <P className="text-[11.5px] text-gray-500">
            Collect the cash, then enter the 6-digit OTP the customer shows you.
            {item.attemptsLeft < 5 ? ` ${item.attemptsLeft} attempt${item.attemptsLeft === 1 ? "" : "s"} left.` : ""}
          </P>
          <Div className="mt-2 flex gap-2">
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="• • • • • •"
              className="min-w-0 flex-1 rounded-xl border border-gray-300 py-2.5 text-center text-[18px] font-bold tracking-[0.4em] outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
            />
            <Button
              type="button"
              onClick={confirm}
              disabled={busy || otp.length !== 6}
              className="rounded-xl bg-orange-500 px-4 text-[13px] font-bold text-white disabled:bg-gray-200 disabled:text-gray-400"
            >
              {busy ? "…" : "Confirm cash"}
            </Button>
          </Div>
        </Div>
      )}
    </Li>
  );
}

/**
 * AMC cash the contractor is about to receive, shown on the dashboard while there is any. It also keeps the
 * last few confirmed ones so a contractor can see what they have collected.
 */
export default function CashToCollect() {
  const [rows, setRows] = useState(null);

  const load = useCallback(() => {
    contractorApi.listCashRequests().then(setRows).catch(() => setRows([]));
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(() => { if (document.visibilityState === "visible") load(); }, 15000);
    return () => clearInterval(timer);
  }, [load]);

  const pending = (rows || []).filter((r) => r.status === "pending_otp");
  const done = (rows || []).filter((r) => r.status === "approved").slice(0, 3);
  if (!pending.length && !done.length) return null;

  return (
    <Section className="space-y-2.5">
      {pending.length ? (
        <>
          <H2 className="flex items-center gap-1.5 text-[13px] font-extrabold uppercase tracking-wide text-amber-700">
            <Banknote className="h-4 w-4" /> Cash to collect ({pending.length})
          </H2>
          <Ul className="space-y-2.5">
            {pending.map((item) => <CashRow key={item.id} item={item} onDone={load} />)}
          </Ul>
        </>
      ) : null}
      {done.length ? (
        <Ul className="space-y-1.5">
          {done.map((d) => (
            <Li key={d.id} className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-[12px] text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <Span className="min-w-0 flex-1 truncate">
                {fullMoney(d.amount)} cash from {d.customerName || "customer"} confirmed{d.confirmedAt ? ` · ${dateTime(d.confirmedAt)}` : ""}
              </Span>
            </Li>
          ))}
        </Ul>
      ) : null}
    </Section>
  );
}
