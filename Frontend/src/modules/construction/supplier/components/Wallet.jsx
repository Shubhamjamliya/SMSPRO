import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import supplierApi, { errorMessage } from "../supplierApi";
import { fullMoney, shortDate } from "../../shared/format";

const STATE = { requested: "With our office", approved: "Approved, being paid", paid: "Paid", rejected: "Not approved" };

/** Money credited for confirmed deliveries, and asking for it. Shows nothing while the office does not use wallets. */
export default function Wallet() {
  const [wallet, setWallet] = useState(null);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => supplierApi.getWallet().then(setWallet)
    .catch((e) => toast.error(errorMessage(e, "Could not load your wallet"))), []);
  useEffect(() => { load(); }, [load]);
  if (!wallet?.on) return null;

  const ask = async () => {
    setBusy(true);
    try {
      await supplierApi.withdraw(amount);
      setAmount("");
      toast.success("Sent to our office");
    } catch (e) {
      toast.error(errorMessage(e, "That did not go through"));
    } finally {
      setBusy(false);
      load();
    }
  };
  const canAsk = wallet.available >= 1 && !wallet.reserved;

  return (
    <section className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4">
      <div>
        <p className="text-xs text-gray-500">Wallet: you can take out</p>
        <p className="text-2xl font-bold tabular-nums text-gray-900">{fullMoney(Math.max(0, wallet.available))}</p>
        {wallet.held > 0 ? <p className="text-xs text-gray-500">{fullMoney(wallet.held)} more is in its waiting time or under a complaint.</p> : null}
        {wallet.available < 0 ? <p className="text-xs font-semibold text-red-600">{fullMoney(-wallet.available)} was cancelled after it left your wallet. It comes off your next deliveries.</p> : null}
      </div>
      {!wallet.hasBank ? (
        <p className="text-sm text-amber-800"><Link to="/material-supplier/profile" className="font-semibold underline">Add your bank account or UPI</Link> to take money out.</p>
      ) : canAsk ? (
        <div className="flex gap-2">
          <input aria-label="Amount to withdraw" inputMode="decimal" placeholder="Amount (₹)" value={amount} onChange={(e) => setAmount(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2.5 text-[15px] outline-none focus:border-orange-500" />
          <button type="button" disabled={busy || !(Number(amount) >= 1)} onClick={ask} className="rounded-xl bg-orange-600 px-4 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Please wait…" : "Withdraw"}</button>
        </div>
      ) : null}
      {wallet.withdrawals.map((w) => (
        <p key={w.id} className="flex justify-between gap-3 border-t border-gray-100 pt-2 text-sm">
          <span className="text-gray-700">{STATE[w.status]}<span className="block text-xs text-gray-500">{shortDate(w.paidAt || w.askedAt)}{w.status === "paid" ? ` · ref ${w.reference}` : ""}{w.reason ? ` · ${w.reason}` : ""}</span></span>
          <span className="font-semibold tabular-nums text-gray-900">{fullMoney(w.amount)}</span>
        </p>
      ))}
    </section>
  );
}
