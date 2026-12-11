import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { PageHeader } from "@/shared/components/admin";
import { fieldOpsApi } from "@/modules/construction/admin/services/fieldOpsApi";
import { CN_ADMIN_PAGE_CLASS } from "@/modules/construction/admin/utils/adminTheme";
import { fullMoney } from "@/modules/construction/shared/format";
import amcAdminApi from "../services/amcAdminApi";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
const input = "w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#FF6A00]";
const primary = "inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#FF6A00] px-4 py-2 text-sm font-semibold text-white hover:bg-[#e65f00] disabled:opacity-50";
const EMPTY = { name: "", price: "", contractorPrice: "" };

const check = (row) => {
  if (!row.name.trim()) return "Give the add-on a name";
  if (row.price === "" || Number(row.price) < 0) return "Enter the customer price";
  if (row.contractorPrice === "" || Number(row.contractorPrice) < 0) return "Enter the contractor price";
  if (Number(row.contractorPrice) > Number(row.price)) return "The contractor price cannot be more than the customer price";
  return "";
};

/** One saved add-on: edit it in place. */
function Row({ addon, onChanged }) {
  const [form, setForm] = useState({ name: addon.name, price: String(addon.price), contractorPrice: String(addon.contractorPrice) });
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const dirty = form.name !== addon.name || form.price !== String(addon.price) || form.contractorPrice !== String(addon.contractorPrice);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const run = async (action, success) => {
    setBusy(true);
    try {
      await action();
      toast.success(success);
      await onChanged();
    } catch (error) {
      toast.error(errorMessage(error, "That did not work"));
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    const problem = check(form);
    if (problem) return toast.error(problem);
    run(() => amcAdminApi.updateAddon(addon.id, { name: form.name.trim(), price: Number(form.price), contractorPrice: Number(form.contractorPrice) }), "Saved");
  };

  const hidden = addon.status !== "active";

  return (
    <tr className={`border-t border-gray-100 ${hidden ? "bg-gray-50" : ""}`}>
      <td className="px-4 py-2"><input className={input} value={form.name} onChange={set("name")} maxLength={120} aria-label="Name" /></td>
      <td className="px-4 py-2"><input className={input} type="number" min={0} value={form.price} onChange={set("price")} aria-label="Customer price" /></td>
      <td className="px-4 py-2"><input className={input} type="number" min={0} value={form.contractorPrice} onChange={set("contractorPrice")} aria-label="Contractor price" /></td>
      <td className="whitespace-nowrap px-4 py-2 text-sm font-semibold tabular-nums text-gray-700">
        {fullMoney(Number(form.price || 0) - Number(form.contractorPrice || 0))}
      </td>
      <td className="px-4 py-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => amcAdminApi.updateAddon(addon.id, { status: hidden ? "active" : "inactive" }), hidden ? "Shown to contractors" : "Hidden")}
          className={`rounded-full px-3 py-1 text-xs font-semibold ${hidden ? "bg-gray-200 text-gray-600" : "bg-emerald-50 text-emerald-700"}`}
          title="Click to change"
        >
          {hidden ? "Hidden" : "Active"}
        </button>
      </td>
      <td className="px-4 py-2">
        <div className="flex justify-end gap-2">
          {dirty ? <button type="button" disabled={busy} onClick={save} className={primary}>Save</button> : null}
          {confirming ? (
            <button type="button" disabled={busy} onClick={() => run(() => amcAdminApi.removeAddon(addon.id), "Removed")} className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white">
              Yes, remove
            </button>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className="rounded-lg border border-gray-200 p-2 text-gray-500 hover:text-red-600" aria-label={`Remove ${addon.name}`}>
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}

/** Parts and extra work per service: what the customer pays and what the contractor gets. */
export default function Addons() {
  const [params, setParams] = useSearchParams();
  const [services, setServices] = useState(null);
  const [addons, setAddons] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      setAddons(await amcAdminApi.listAddons());
    } catch (error) {
      toast.error(errorMessage(error, "Could not load the add-ons"));
    }
  }, []);

  useEffect(() => {
    load();
    fieldOpsApi("amc")
      .listAmcServices()
      .then((rows) => setServices(rows.map((s) => ({ id: String(s._id), name: s.name, category: s.categoryId?.name || "" }))))
      .catch((error) => { setServices([]); toast.error(errorMessage(error, "Could not load the services")); });
  }, [load]);

  const selected = params.get("service") || services?.[0]?.id || "";
  const rows = useMemo(() => addons.filter((a) => a.subcategoryId === selected), [addons, selected]);
  const counts = useMemo(() => addons.reduce((m, a) => ({ ...m, [a.subcategoryId]: (m[a.subcategoryId] || 0) + 1 }), {}), [addons]);
  const current = services?.find((s) => s.id === selected);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const add = async (event) => {
    event.preventDefault();
    const problem = check(form);
    if (problem) return toast.error(problem);
    setAdding(true);
    try {
      await amcAdminApi.createAddon({ subcategoryId: selected, name: form.name.trim(), price: Number(form.price), contractorPrice: Number(form.contractorPrice) });
      toast.success("Add-on added");
      setForm(EMPTY);
      await load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not add it"));
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className={`${CN_ADMIN_PAGE_CLASS} !max-w-none`}>
      <PageHeader
        eyebrow="AMC · Catalogue"
        title="Add-ons"
        description="Parts or extra work a contractor can pick during an inspection. The service being inspected is shown to them first."
      />

      {!services ? (
        <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>
      ) : !services.length ? (
        <p className="py-12 text-center text-sm text-gray-500">Add a service first.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[17rem_1fr]">
          <aside className="rounded-xl border border-gray-200 bg-white p-2 lg:self-start">
            {services.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => { setParams({ service: s.id }, { replace: true }); setForm(EMPTY); }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left ${s.id === selected ? "bg-orange-50 text-[#FF6A00]" : "text-gray-700 hover:bg-gray-50"}`}
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{s.name}</span>
                  <span className="block truncate text-xs text-gray-400">{s.category}</span>
                </span>
                {counts[s.id] ? <span className="shrink-0 rounded-full bg-gray-100 px-2 text-xs font-semibold text-gray-600">{counts[s.id]}</span> : null}
              </button>
            ))}
          </aside>

          <div className="min-w-0 space-y-4">
            <form onSubmit={add} className="rounded-xl border border-gray-200 bg-white p-4">
              <h2 className="text-sm font-semibold text-gray-900">New add-on for {current?.name}</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_9rem_9rem_auto] sm:items-end">
                <label className="text-xs font-medium text-gray-600">Product or work
                  <input className={`${input} mt-1`} value={form.name} onChange={set("name")} maxLength={120} placeholder="RO membrane" />
                </label>
                <label className="text-xs font-medium text-gray-600">Customer pays ₹
                  <input className={`${input} mt-1`} type="number" min={0} value={form.price} onChange={set("price")} />
                </label>
                <label className="text-xs font-medium text-gray-600">Contractor gets ₹
                  <input className={`${input} mt-1`} type="number" min={0} value={form.contractorPrice} onChange={set("contractorPrice")} />
                </label>
                <button type="submit" disabled={adding} className={primary}>
                  {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Add
                </button>
              </div>
            </form>

            <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
              {rows.length ? (
                <table className="w-full min-w-[720px]">
                  <thead className="bg-gray-50 text-left text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                    <tr>
                      <th className="px-4 py-2.5">Name</th>
                      <th className="w-32 px-4 py-2.5">Customer ₹</th>
                      <th className="w-32 px-4 py-2.5">Contractor ₹</th>
                      <th className="px-4 py-2.5">You keep</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((a) => <Row key={`${a.id}-${a.name}-${a.price}-${a.contractorPrice}`} addon={a} onChanged={load} />)}
                  </tbody>
                </table>
              ) : (
                <p className="py-10 text-center text-sm text-gray-400">No add-on for {current?.name} yet.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
