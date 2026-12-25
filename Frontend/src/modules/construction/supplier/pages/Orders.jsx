import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import SupplierShell from "../components/SupplierShell";
import supplierApi, { errorMessage } from "../supplierApi";
import { ORDER_STATUS } from "../../shared/supply";
import { fullMoney, shortDate } from "../../shared/format";

const GROUPS = [
  ["Waiting for your answer", ["sent"]],
  ["To deliver", ["confirmed", "dispatched"]],
  ["Finished", ["delivered", "rejected", "cancelled"]],
];
/** "Sent" is the office's word; for the supplier it is a new order. */
export const statusLabel = (status) => ({ sent: "New", confirmed: "Accepted", rejected: "You declined" }[status] || ORDER_STATUS[status]?.label);

export default function SupplierOrders() {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = () => supplierApi.listOrders()
      .then((rows) => { setOrders(rows); setError(""); })
      .catch((e) => setError(errorMessage(e, "Could not load your orders")));
    load();
    const timer = setInterval(() => document.visibilityState === "visible" && load(), 45000);
    return () => clearInterval(timer);
  }, []);

  return (
    <SupplierShell title="Orders">
      {error ? <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : null}
      {!orders && !error ? <div className="h-32 animate-pulse rounded-2xl bg-gray-100" /> : null}
      {orders && !orders.length ? <p className="rounded-xl bg-white px-4 py-10 text-center text-sm text-gray-600">No orders yet. You will be told here when our office sends one.</p> : null}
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
