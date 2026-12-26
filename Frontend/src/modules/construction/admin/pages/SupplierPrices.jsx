import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { PageHeader, AdminTable } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import constructionAdminApi from "../services/adminApi";
import { fullMoney, shortDate } from "../../shared/format";
import { CN_ADMIN_PAGE_CLASS } from "../utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

/** Suppliers' own prices: checked here before any is used. The customer's price is changed on the Materials page only. */
export default function SupplierPrices() {
  const [tab, setTab] = useState("waiting");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await constructionAdminApi.getSupplierPrices(tab));
      setError("");
    } catch (e) {
      setError(errorMessage(e, "Could not load supplier prices"));
    }
  }, [tab]);
  useEffect(() => { setData(null); load(); }, [load]);

  const act = async (fn, done) => {
    setBusy(true);
    try {
      const result = await fn();
      toast.success(done);
      if (result?.changed) toast.warning(`${result.changed} changed while you were looking. Check again.`);
    } catch (e) {
      toast.error(errorMessage(e, "That did not work"));
    } finally {
      setBusy(false);
      load();
    }
  };
  const seen = (rows) => rows.map((r) => ({ id: r.id, rate: r.rate }));
  const ask = (question) => window.prompt(question)?.trim();
  const reject = (row) => {
    const then = row.oldRate != null ? `Their old price of ${fullMoney(row.oldRate)} stays in use.` : row.officeRate ? `Your price of ${fullMoney(row.officeRate)} will be used.` : "They will be asked for a price on each booking.";
    const reason = ask(`Why is this price not approved? The supplier will see this. ${then}`);
    if (reason) act(() => constructionAdminApi.decideSupplierPrices({ items: seen([row]), approve: false, reason }), "Sent back to the supplier");
  };
  const stop = (row) => {
    const reason = ask("Why should this price not be used any more? The supplier will see this.");
    if (reason) act(() => constructionAdminApi.stopSupplierPrice(row.id, reason), "This price is no longer used");
  };

  const rows = data?.prices || [];
  const good = rows.filter((r) => !r.lowMargin);
  const waiting = tab === "waiting";
  const columns = [
    { key: "material", header: "Material", cell: (r) => <div><p className="font-semibold text-gray-900">{r.material}</p><p className="text-xs text-gray-500">{r.unit}</p></div> },
    { key: "supplier", header: "Supplier", cell: (r) => <div className="text-gray-700">{r.supplier.name}<p className="text-xs text-gray-500">{r.supplier.phone}{r.supplier.isActive ? "" : " · switched off"}</p></div> },
    ...(waiting ? [{ key: "old", header: "Old price", align: "right", cell: (r) => <span className="tabular-nums text-gray-500">{r.oldRate != null ? fullMoney(r.oldRate) : "New"}{r.officeRate ? <span className="block text-xs">your price {fullMoney(r.officeRate)}</span> : null}</span> }] : []),
    { key: "rate", header: waiting ? "New price" : "You pay", align: "right", cell: (r) => <span className="font-semibold tabular-nums text-gray-900">{fullMoney(r.rate)}</span> },
    { key: "customer", header: "Customer pays", align: "right", cell: (r) => <span className="tabular-nums text-gray-700">{fullMoney(r.customerPrice)}</span> },
    { key: "margin", header: "Your margin", align: "right", cell: (r) => <span className={`font-semibold tabular-nums ${r.lowMargin ? "text-red-600" : "text-emerald-700"}`}>{fullMoney(r.customerPrice - r.rate)}<span className="block text-xs font-normal">{r.marginPercent}%{r.lowMargin ? " · low" : ""}</span></span> },
    { key: "at", header: waiting ? "Sent" : "Approved", cell: (r) => <span className="text-gray-700">{shortDate(r.at)}{waiting ? null : <span className={`block text-xs ${r.inUse ? "text-gray-500" : "text-red-600"}`}>{!r.inUse ? "Too old, not used" : r.automatic ? "Small change, automatic" : "In use"}</span>}</span> },
    {
      key: "actions", header: "", align: "right", cell: (r) => (waiting ? (
        <div className="flex justify-end gap-1.5">
          <Button size="sm" variant="outline" disabled={busy} onClick={() => reject(r)}>Reject</Button>
          <Button size="sm" disabled={busy} onClick={() => act(() => constructionAdminApi.decideSupplierPrices({ items: seen([r]), approve: true }), "Approved")}>Approve</Button>
        </div>
      ) : <Button size="sm" variant="outline" disabled={busy} onClick={() => stop(r)}>Stop using</Button>),
    },
  ];

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="Construction · Material Services"
        title="Supplier Prices"
        description="What each supplier charges you, with GST and delivery. Only approved prices are used. The customer's price never changes from here."
        actions={waiting && good.length > 1 ? (
          <Button disabled={busy} onClick={() => act(() => constructionAdminApi.decideSupplierPrices({ items: seen(good), approve: true }), "Approved")}>
            Approve {good.length}{good.length < rows.length ? " with a good margin" : ""}
          </Button>
        ) : null}
      />
      {data && !data.on ? (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Price lists are switched off, so no price here is used. Turn them on under{" "}
          <Link to="/admin/construction/material-supply" className="font-semibold underline">Material Supply</Link>, Supplier app.
        </p>
      ) : null}
      {error ? <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : null}
      <div className="flex gap-2">
        {[["waiting", "Waiting for approval"], ["approved", "Approved"]].map(([key, label]) => (
          <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)} className={`rounded-lg px-3.5 py-2 text-sm font-medium ${tab === key ? "bg-gray-900 text-white" : "border border-gray-300 bg-white text-gray-700"}`}>{label}</button>
        ))}
      </div>
      <AdminTable columns={columns} data={rows} loading={!data && !error} getRowId={(r) => r.id} emptyState={waiting ? { title: "No price is waiting", description: "New prices from suppliers show up here." } : { title: "No approved prices yet", description: "Prices you approve are listed here." }} />
    </div>
  );
}
