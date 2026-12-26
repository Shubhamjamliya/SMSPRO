import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import supplierApi, { errorMessage } from "../supplierApi";
import { fullMoney } from "../../shared/format";

const round2 = (n) => Math.round(n * 100) / 100;

/** A booking nearby that goes to the first supplier who accepts. They may take only some of the items. */
export default function OfferCard({ offer, onChanged }) {
  const navigate = useNavigate();
  const [skipped, setSkipped] = useState([]);
  const [busy, setBusy] = useState("");
  const [left, setLeft] = useState(1);

  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil((new Date(offer.expiresAt) - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [offer.expiresAt]);

  const chosen = offer.items.filter((i) => !skipped.includes(i.line));
  const earn = round2(chosen.reduce((s, i) => s + round2(i.rate * i.quantity), 0));

  const accept = async () => {
    setBusy("accept");
    try {
      const { orderId } = await supplierApi.acceptOffer(offer.id, chosen.map((i) => i.line));
      toast.success("The order is yours");
      navigate(`/material-supplier/orders/${orderId}`);
    } catch (e) {
      toast.error(errorMessage(e, "Could not accept this order"));
      setBusy("");
      onChanged();
    }
  };
  const decline = async () => {
    setBusy("decline");
    await supplierApi.declineOffer(offer.id).catch(() => {});
    onChanged();
  };

  if (!left) return null;
  return (
    <div className="rounded-2xl border-2 border-orange-400 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-gray-500">You earn</p>
          <p className="text-2xl font-bold tabular-nums text-gray-900">{fullMoney(earn)}</p>
        </div>
        <span className="rounded-full bg-orange-100 px-2.5 py-1 text-xs font-bold tabular-nums text-orange-800">
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} left
        </span>
      </div>
      <p className="mt-1 text-xs text-gray-600">Deliver to {offer.area}{offer.distanceKm != null ? `, about ${offer.distanceKm} km away` : ""}. GST and delivery are included.</p>
      <ul className="mt-3 divide-y divide-gray-100 border-y border-gray-100 text-sm">
        {offer.items.map((i) => (
          <li key={i.line}>
            <label className="flex items-center gap-3 py-2.5">
              {offer.items.length > 1 ? (
                <input
                  type="checkbox" className="h-4 w-4 accent-orange-600" checked={!skipped.includes(i.line)}
                  onChange={(e) => setSkipped((s) => (e.target.checked ? s.filter((x) => x !== i.line) : [...s, i.line]))}
                />
              ) : null}
              <span className="min-w-0 flex-1 text-gray-900">{[i.name, i.brand].filter(Boolean).join(", ")}<span className="block text-xs text-gray-500">{i.quantity} {i.unit} at {fullMoney(i.rate)}</span></span>
              <span className="font-semibold tabular-nums text-gray-900">{fullMoney(round2(i.rate * i.quantity))}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        <button type="button" disabled={Boolean(busy)} onClick={decline} className="rounded-xl border border-gray-300 px-4 py-3 text-sm font-semibold text-gray-700 disabled:opacity-50">Not this one</button>
        <button type="button" disabled={Boolean(busy) || !chosen.length} onClick={accept} className="flex-1 rounded-xl bg-orange-600 py-3 text-sm font-bold text-white disabled:opacity-50">
          {busy === "accept" ? "Accepting…" : "Accept order"}
        </button>
      </div>
      <p className="mt-2 text-center text-xs text-gray-500">The first supplier to accept gets it.</p>
    </div>
  );
}
