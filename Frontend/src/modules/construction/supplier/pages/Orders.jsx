import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import SupplierShell from "../components/SupplierShell";
import OfferCard from "../components/OfferCard";
import supplierApi, { errorMessage } from "../supplierApi";
import { ORDER_STATUS } from "../../shared/supply";
import { dateTime, fullMoney, shortDate } from "../../shared/format";

const GROUPS = [
  ["Waiting for your answer", ["sent"]],
  ["To deliver", ["confirmed", "dispatched"]],
  ["Finished", ["delivered", "rejected", "cancelled"]],
];
/** "Sent" is the office's word; for the supplier it is a new order. */
export const statusLabel = (status) => ({ sent: "New", confirmed: "Accepted", rejected: "You declined" }[status] || ORDER_STATUS[status]?.label);

export default function SupplierOrders() {
  const [orders, setOrders] = useState(null);
  const [enquiries, setEnquiries] = useState([]);
  const [error, setError] = useState("");

  const [offers, setOffers] = useState([]);

  const load = useCallback(() => Promise.all([supplierApi.listOrders(), supplierApi.listEnquiries()])
    .then(([rows, asked]) => { setOrders(rows); setEnquiries(asked.filter((e) => e.canAnswer)); setError(""); })
    .catch((e) => setError(errorMessage(e, "Could not load your orders"))), []);
  // Offers go to whoever is first, so they are looked for more often, and never hide the rest if they fail.
  const loadOffers = useCallback(() => supplierApi.listOffers().then(setOffers).catch(() => {}), []);
  useEffect(() => {
    load();
    loadOffers();
    const visible = (fn) => () => document.visibilityState === "visible" && fn();
    const timers = [setInterval(visible(load), 45000), setInterval(visible(loadOffers), 10000)];
    return () => timers.forEach(clearInterval);
  }, [load, loadOffers]);

  return (
    <SupplierShell title="Orders">
      {error ? <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : null}
      {!orders && !error ? <div className="h-32 animate-pulse rounded-2xl bg-gray-100" /> : null}
      {orders && !orders.length && !enquiries.length && !offers.length ? <p className="rounded-xl bg-white px-4 py-10 text-center text-sm text-gray-600">No orders yet. You will be told here when our office sends one.</p> : null}
      {offers.length ? (
        <section className="space-y-2">
          <h2 className="text-sm font-bold text-gray-900">New orders near you ({offers.length})</h2>
          {offers.map((o) => <OfferCard key={o.id} offer={o} onChanged={() => { loadOffers(); load(); }} />)}
        </section>
      ) : null}
      {enquiries.length ? (
        <section className="space-y-2">
          <h2 className="text-sm font-bold text-gray-900">Prices wanted ({enquiries.length})</h2>
          {enquiries.map((e) => (
            <Link key={e.id} to={`/material-supplier/enquiries/${e.id}`} className="block rounded-2xl border border-orange-200 bg-orange-50/50 p-4">
              <p className="line-clamp-2 text-sm font-semibold text-gray-900">{e.items.map((i) => `${i.name} ${i.quantity} ${i.unit}`).join(", ")}</p>
              <p className="mt-1 text-xs text-gray-600">{e.area}{e.distanceKm != null ? ` · ${e.distanceKm} km` : ""} · {{ asked: `answer by ${dateTime(e.expiresAt)}`, answered: "price sent", declined: "you said no", expired: "time passed, you can still answer" }[e.status]}</p>
            </Link>
          ))}
        </section>
      ) : null}
      {orders ? GROUPS.map(([title, statuses]) => {
        const rows = orders.filter((o) => statuses.includes(o.status));
        return rows.length ? (
          <section key={title} className="space-y-2">
            <h2 className="text-sm font-bold text-gray-900">{title} ({rows.length})</h2>
            {rows.map((o) => (
              <Link key={o.id} to={`/material-supplier/orders/${o.id}`} className="block rounded-2xl border border-gray-200 bg-white p-4">
                <div className="flex justify-between gap-2">
                  <p className="font-semibold text-gray-900">{o.number}</p>
                  <span className="text-xs font-semibold text-orange-700">{statusLabel(o.status)}</span>
                </div>
                <p className="mt-0.5 line-clamp-2 text-sm text-gray-700">{o.items.map((i) => `${i.name} ${i.quantity} ${i.unit}`).join(", ")}</p>
                <div className="mt-1.5 flex justify-between text-xs text-gray-500">
                  <span>{[o.area, o.deliveryDate ? `by ${shortDate(o.deliveryDate)}` : ""].filter(Boolean).join(" · ")}</span>
                  <span className="font-semibold text-gray-900">{fullMoney(o.total)}</span>
                </div>
              </Link>
            ))}
          </section>
        ) : null;
      }) : null}
    </SupplierShell>
  );
}
