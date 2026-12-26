import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import SupplierShell from "../components/SupplierShell";
import Wallet from "../components/Wallet";
import supplierApi, { errorMessage } from "../supplierApi";
import { fullMoney, shortDate } from "../../shared/format";

const total = (rows, pick) => Math.round(rows.reduce((s, r) => s + pick(r), 0) * 100) / 100;

export default function SupplierPayments() {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    supplierApi.listOrders().then(setOrders).catch((e) => setError(errorMessage(e, "Could not load your payments")));
  }, []);

  const delivered = (orders || []).filter((o) => o.status === "delivered");
  const owed = delivered.filter((o) => o.money.due > 0);
  const paid = (orders || []).flatMap((o) => o.payments.filter((p) => !p.wallet).map((p) => ({ ...p, orderId: o.id, number: o.number })))
    .sort((a, b) => new Date(b.paidAt) - new Date(a.paidAt));

  return (
    <SupplierShell title="Payments">
      {error ? <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : null}
      {!orders ? (error ? null : <div className="h-32 animate-pulse rounded-2xl bg-gray-100" />) : (
        <>
          <Wallet />
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-gray-200 bg-white p-4"><p className="text-xs text-gray-500">Owed for deliveries</p><p className="text-lg font-bold text-gray-900">{fullMoney(total(owed, (o) => o.money.due))}</p></div>
            <div className="rounded-2xl border border-gray-200 bg-white p-4"><p className="text-xs text-gray-500">Paid to you</p><p className="text-lg font-bold text-emerald-700">{fullMoney(total(paid, (p) => p.amount))}</p></div>
          </div>
          {[["Waiting for payment", owed.map((o) => ({ key: o.id, to: o.id, title: o.number, note: `delivered ${shortDate(o.receipt?.at)}`, amount: o.money.due }))],
            ["Paid", paid.map((p) => ({ key: p.id, to: p.orderId, title: p.number, note: `${shortDate(p.paidAt)} · ${p.method}${p.reference ? ` · ${p.reference}` : ""}`, amount: p.amount }))],
          ].map(([title, rows]) => (
            <section key={title}>
              <h2 className="mb-2 text-sm font-bold text-gray-900">{title}</h2>
              <div className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
                {rows.length ? rows.map((r) => (
                  <Link key={r.key} to={`/material-supplier/orders/${r.to}`} className="flex justify-between gap-3 px-4 py-3 text-sm">
                    <span><b className="text-gray-900">{r.title}</b><span className="block text-xs text-gray-500">{r.note}</span></span>
                    <span className="font-semibold tabular-nums text-gray-900">{fullMoney(r.amount)}</span>
                  </Link>
                )) : <p className="px-4 py-4 text-sm text-gray-500">Nothing here yet.</p>}
              </div>
            </section>
          ))}
        </>
      )}
    </SupplierShell>
  );
}
