import { useNavigate } from "react-router-dom";
import { Wallet, XCircle } from "lucide-react";

/** A cancelled booking, as the customer sees it: why, and what came back to their wallet. */
export default function CancelledNotice({ cancellation }) {
  const navigate = useNavigate();
  if (!cancellation) return null;
  const { reason, refunded, at } = cancellation;
  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
      <p className="flex items-center gap-2 text-[15px] font-extrabold text-rose-800">
        <XCircle className="h-4 w-4" /> Booking cancelled
      </p>
      {at ? (
        <p className="mt-0.5 text-[11px] font-medium text-rose-700/70">
          {new Date(at).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}
        </p>
      ) : null}
      {reason ? (
        <p className="mt-2 text-[13px] text-rose-900">
          <span className="font-bold">Reason:</span> {reason}
        </p>
      ) : null}
      {refunded > 0 ? (
        <div className="mt-3 rounded-xl bg-white p-3">
          <p className="text-[13px] font-bold text-emerald-700">
            ₹{Number(refunded).toLocaleString("en-IN")} refunded to your wallet
          </p>
          <button
            type="button"
            onClick={() => navigate("/food/user/wallet?from=construction")}
            className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 underline"
          >
            <Wallet className="h-3.5 w-3.5" /> View wallet
          </button>
        </div>
      ) : null}
    </div>
  );
}
