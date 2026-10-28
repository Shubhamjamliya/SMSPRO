import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Pencil, Plus, Trash2, Wrench } from "lucide-react";
import { PageHeader, AdminTable, StatusBadge } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import Input from "@/shared/components/ui/Input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import amcAdminApi from "../services/amcAdminApi";
import { SERVICE_ICON_KEYS, serviceIcon } from "../../shared/serviceIcons";
import {
  CN_ADMIN_PAGE_CLASS,
  CN_ADMIN_SELECT_CLASS,
  CN_DIALOG_CONTENT_CLASS,
} from "@/modules/construction/admin/utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

const EMPTY = { name: "", description: "", icon: "wrench", status: "active", displayOrder: 0, pricingMode: "area", unitLabel: "item", rateCards: [] };

const TIERS = [
  { value: "silver", label: "Silver" },
  { value: "gold", label: "Gold" },
  { value: "platinum", label: "Platinum" },
  { value: "other", label: "Other" },
];

const EMPTY_RATE = { tier: "silver", spaceType: "", baseAreaSqft: "", basePrice: "", extraRatePerSqft: "" };

const rateRowsFromService = (row) =>
  (row.rateCards || []).map((r) => ({
    tier: r.tier,
    spaceType: r.spaceType,
    baseAreaSqft: r.baseAreaSqft ?? "",
    basePrice: r.basePrice ?? "",
    extraRatePerSqft: r.extraRatePerSqft ?? "",
  }));

/** Maintenance services the office offers (plumbing, leakage, plaster, painting ...). Plans are built from these. */
export default function Services() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      setRows(await amcAdminApi.getServices());
    } catch (error) {
      toast.error(errorMessage(error, "Could not load services"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY, displayOrder: rows.length });
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      name: row.name || "",
      description: row.description || "",
      icon: row.icon || "wrench",
      status: row.status || "active",
      displayOrder: row.displayOrder ?? 0,
      pricingMode: row.pricingMode || "area",
      unitLabel: row.unitLabel || "item",
      rateCards: rateRowsFromService(row),
    });
    setErrors({});
    setModalOpen(true);
  };

  const addRate = (tier) =>
    setForm((prev) => ({ ...prev, rateCards: [...prev.rateCards, { ...EMPTY_RATE, tier }] }));
  const setRate = (index, patch) =>
    setForm((prev) => ({
      ...prev,
      rateCards: prev.rateCards.map((r, i) => (i === index ? { ...r, ...patch } : r)),
    }));
  const removeRate = (index) =>
    setForm((prev) => ({ ...prev, rateCards: prev.rateCards.filter((_, i) => i !== index) }));

  const save = async () => {
    if (!form.name.trim()) {
      setErrors({ name: "Service name is required" });
      toast.error("Service name is required");
      return;
    }
    const perItem = form.pricingMode !== "area";
    for (const [i, r] of form.rateCards.entries()) {
      const n = i + 1;
      if (!r.spaceType.trim()) return toast.error(`Rate ${n}: ${form.pricingMode === "unit" ? "name the item (e.g. Tap repair)" : "name the kind of space (e.g. Room, Hall)"}`);
      if (!perItem && !(Number(r.baseAreaSqft) > 0)) return toast.error(`Rate ${n} (${r.spaceType}): enter the base size in sq.ft`);
      if (r.basePrice === "" || Number(r.basePrice) < 0) return toast.error(`Rate ${n} (${r.spaceType}): enter the base price`);
      if (r.extraRatePerSqft !== "" && Number(r.extraRatePerSqft) < 0) return toast.error(`Rate ${n} (${r.spaceType}): the extra rate cannot be negative`);
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        icon: form.icon || "wrench",
        status: form.status || "active",
        displayOrder: Number(form.displayOrder) || 0,
        pricingMode: form.pricingMode,
        unitLabel: form.unitLabel.trim() || "item",
        rateCards: form.rateCards.map((r) => ({
          tier: r.tier,
          spaceType: r.spaceType.trim(),
          baseAreaSqft: perItem ? null : Number(r.baseAreaSqft),
          basePrice: Number(r.basePrice),
          extraRatePerSqft: perItem || r.extraRatePerSqft === "" ? 0 : Number(r.extraRatePerSqft),
        })),
      };
      if (editing) {
        await amcAdminApi.updateService(editing._id, payload);
        toast.success("Service updated");
      } else {
        await amcAdminApi.createService(payload);
        toast.success("Service added");
      }
      setModalOpen(false);
      load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not save service"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setDeletingBusy(true);
    try {
      await amcAdminApi.deleteService(deleting._id);
      toast.success("Service deleted");
      setDeleting(null);
      load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not delete service"));
    } finally {
      setDeletingBusy(false);
    }
  };

  const IconFor = ({ icon }) => {
    const Icon = serviceIcon(icon);
    return (
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-700">
        <Icon className="h-4.5 w-4.5" />
      </span>
    );
  };

  const rateSummary = (row) => {
    const count = (row.rateCards || []).length;
    if (!count) return <span className="text-xs font-medium text-amber-600">No rates set</span>;
    const tiers = [...new Set(row.rateCards.map((r) => r.tier))];
    return (
      <span className="text-xs text-gray-600">
        {row.pricingMode === "unit" ? "Per item · " : row.pricingMode === "sqft" ? "Per sq.ft · " : "By size · "}{count} rate{count === 1 ? "" : "s"} · {tiers.map((t) => TIERS.find((x) => x.value === t)?.label || t).join(", ")}
      </span>
    );
  };

  const columns = [
    {
      key: "name",
      header: "Service",
      cell: (row) => (
        <div className="flex min-w-0 items-center gap-3">
          <IconFor icon={row.icon} />
          <div className="min-w-0">
            <p className="truncate font-semibold text-gray-900">{row.name}</p>
            <p className="truncate text-xs text-gray-500">{row.description || "—"}</p>
          </div>
        </div>
      ),
    },
    { key: "rates", header: "Rate card", cell: (row) => rateSummary(row) },
    { key: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (row) => (
        <div className="flex justify-end gap-1.5">
          <Button variant="outline" size="sm" onClick={() => openEdit(row)} title="Edit service">
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDeleting(row)}
            title="Delete service"
            className="border-red-200 text-red-600 hover:bg-red-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  const renderMobileCard = (row) => (
    <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <IconFor icon={row.icon} />
          <p className="truncate font-semibold text-gray-900">{row.name}</p>
        </div>
        <StatusBadge status={row.status} />
      </div>
      <div className="mt-2">{rateSummary(row)}</div>
      <div className="mt-3 flex gap-1.5 border-t border-gray-200/80 pt-2">
        <Button size="sm" variant="outline" className="h-8 flex-1 text-xs" onClick={() => openEdit(row)}>
          <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit
        </Button>
        <Button size="sm" variant="outline" className="h-8 border-red-200 px-2.5 text-red-600" onClick={() => setDeleting(row)}>
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );

  const PreviewIcon = serviceIcon(form.icon);

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="AMC · Catalogue"
        title="AMC Services"
        description="The maintenance work you offer, such as plumbing, water leakage, plaster and painting. Build plans from these on the Plans page."
        actions={
          <Button onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" /> Add service
          </Button>
        }
      />

      <AdminTable
        columns={columns}
        data={rows}
        loading={loading}
        skeletonRows={4}
        getRowId={(row) => row._id}
        renderMobileCard={renderMobileCard}
        emptyState={{
          icon: <Wrench className="h-10 w-10" />,
          title: "No services yet",
          description: "Add the maintenance services you provide, then group them into plans.",
        }}
      />

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className={`${CN_DIALOG_CONTENT_CLASS} max-w-3xl`}>
          <DialogHeader className="shrink-0 border-b border-gray-100 px-4 py-3.5 pr-12 text-left sm:px-5">
            <DialogTitle className="text-base">{editing ? "Edit service" : "Add AMC service"}</DialogTitle>
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
            <Input
              label={<>Service name<span className="ml-0.5 text-red-500">*</span></>}
              placeholder="e.g. Plumbing & pipe maintenance"
              value={form.name}
              error={errors.name}
              onChange={(e) => setField("name", e.target.value)}
              disabled={saving}
            />

            <label className="block text-sm">
              <span className="mb-1.5 block text-sm font-medium text-gray-700">Description</span>
              <Textarea
                placeholder="What this covers, in plain words"
                rows={3}
                value={form.description}
                onChange={(e) => setField("description", e.target.value)}
                disabled={saving}
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <label className="block text-sm">
                <span className="mb-1.5 block text-sm font-medium text-gray-700">Icon</span>
                <select
                  className={CN_ADMIN_SELECT_CLASS}
                  value={form.icon}
                  onChange={(e) => setField("icon", e.target.value)}
                  disabled={saving}
                >
                  {SERVICE_ICON_KEYS.map((key) => <option key={key} value={key}>{key}</option>)}
                </select>
              </label>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-gray-100 text-gray-700">
                <PreviewIcon className="h-5 w-5" />
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1.5 block text-sm font-medium text-gray-700">Status</span>
                <select
                  className={CN_ADMIN_SELECT_CLASS}
                  value={form.status}
                  onChange={(e) => setField("status", e.target.value)}
                  disabled={saving}
                >
                  <option value="active">Active — available for plans</option>
                  <option value="inactive">Inactive — hidden</option>
                </select>
              </label>
              <Input
                label="Display order"
                type="number"
                min={0}
                value={form.displayOrder}
                onChange={(e) => setField("displayOrder", e.target.value)}
                disabled={saving}
              />
            </div>

            {/* Rate card: what a space costs, per plan tier */}
            <div className="rounded-xl border border-gray-200">
              <div className="border-b border-gray-100 bg-gray-50/70 px-3 py-2.5">
                <p className="text-sm font-semibold text-gray-900">Rate card</p>
                <label className="mt-2 block text-xs">
                  <span className="mb-1 block font-medium text-gray-600">How is this work priced?</span>
                  <select
                    className={CN_ADMIN_SELECT_CLASS}
                    value={form.pricingMode}
                    onChange={(e) => setField("pricingMode", e.target.value)}
                    disabled={saving}
                  >
                    <option value="area">By size — base price up to a size, then extra per sq.ft (painting, plaster)</option>
                    <option value="sqft">Per sq.ft — one flat rate for every sq.ft measured (cleaning, polishing)</option>
                    <option value="unit">Per item — a fixed price for each one counted (plumbing, electrical, fittings)</option>
                  </select>
                </label>
                {form.pricingMode === "unit" ? (
                  <div className="mt-2 max-w-xs">
                    <Input
                      label="What is one unit called?"
                      placeholder="item, bathroom, point, hour, visit ..."
                      value={form.unitLabel}
                      onChange={(e) => setField("unitLabel", e.target.value)}
                      disabled={saving}
                    />
                  </div>
                ) : null}
                <p className="mt-2 text-xs text-gray-500">
                  {form.pricingMode === "unit" ? (
                    <>The contractor only counts how many. Each {form.unitLabel.trim() || "item"} has a fixed <strong>price</strong> (e.g. Tap repair ₹250, Bathroom ₹1,200). Set it separately for each tier.</>
                  ) : form.pricingMode === "sqft" ? (
                    <>The contractor measures length × width. The price is the area × your <strong>rate per sq.ft</strong> (e.g. Floor cleaning ₹12 per sq.ft). Set it separately for each tier.</>
                  ) : (
                    <>The contractor only measures. The <strong>base price</strong> covers a space up to the <strong>base size</strong> (e.g. a 10×10 = 100 sq.ft room), and every extra sq.ft beyond it is charged the <strong>extra rate</strong>. Set it separately for each tier.</>
                  )}
                </p>
              </div>
              <div className="space-y-4 p-3">
                {TIERS.map((tier) => {
                  const indexes = form.rateCards.map((r, i) => (r.tier === tier.value ? i : -1)).filter((i) => i >= 0);
                  if (!indexes.length && tier.value === "other") return null;
                  return (
                    <div key={tier.value}>
                      <div className="mb-1.5 flex items-center justify-between">
                        <p className="text-xs font-bold uppercase tracking-wide text-gray-600">{tier.label}</p>
                        <button
                          type="button"
                          onClick={() => addRate(tier.value)}
                          disabled={saving}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF6A00] hover:underline"
                        >
                          <Plus className="h-3.5 w-3.5" /> {form.pricingMode === "unit" ? "Add item" : "Add space"}
                        </button>
                      </div>
                      {indexes.length === 0 ? (
                        <p className="rounded-lg border border-dashed border-gray-200 px-3 py-2 text-xs text-gray-400">
                          No {tier.label} rates yet.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {form.pricingMode !== "area" ? (
                            <div className="hidden grid-cols-[2fr_1fr_2rem] gap-2 px-1 text-[11px] font-semibold uppercase text-gray-400 sm:grid">
                              <span>{form.pricingMode === "unit" ? "Item" : "Space"}</span>
                              <span>{form.pricingMode === "unit" ? `Price per ${form.unitLabel.trim() || "item"} (₹)` : "Price per sq.ft (₹)"}</span>
                              <span />
                            </div>
                          ) : (
                            <div className="hidden grid-cols-[1.4fr_1fr_1fr_1fr_2rem] gap-2 px-1 text-[11px] font-semibold uppercase text-gray-400 sm:grid">
                              <span>Space</span><span>Base size (sq.ft)</span><span>Base price (₹)</span><span>Extra ₹ / sq.ft</span><span />
                            </div>
                          )}
                          {indexes.map((i) => {
                            const r = form.rateCards[i];
                            return (
                              <div key={i} className={`grid grid-cols-2 gap-2 rounded-lg bg-gray-50/60 p-2 sm:bg-transparent sm:p-0 ${form.pricingMode !== "area" ? "sm:grid-cols-[2fr_1fr_2rem]" : "sm:grid-cols-[1.4fr_1fr_1fr_1fr_2rem]"}`}>
                                <Input
                                  className="col-span-2 sm:col-span-1"
                                  placeholder={form.pricingMode === "unit" ? "Tap repair, Bathroom ..." : "Room, Hall, Kitchen ..."}
                                  value={r.spaceType}
                                  onChange={(e) => setRate(i, { spaceType: e.target.value })}
                                  disabled={saving}
                                />
                                {form.pricingMode !== "area" ? null : (
                                  <Input type="number" min={1} placeholder="100" value={r.baseAreaSqft} onChange={(e) => setRate(i, { baseAreaSqft: e.target.value })} disabled={saving} />
                                )}
                                <Input type="number" min={0} placeholder={form.pricingMode === "unit" ? "250" : form.pricingMode === "sqft" ? "12" : "3000"} value={r.basePrice} onChange={(e) => setRate(i, { basePrice: e.target.value })} disabled={saving} />
                                {form.pricingMode !== "area" ? null : (
                                  <Input type="number" min={0} step="0.5" placeholder="25" value={r.extraRatePerSqft} onChange={(e) => setRate(i, { extraRatePerSqft: e.target.value })} disabled={saving} />
                                )}
                                <button
                                  type="button"
                                  onClick={() => removeRate(i)}
                                  disabled={saving}
                                  title="Remove"
                                  className="flex h-10 items-center justify-center text-red-500 hover:text-red-700"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={() => addRate("other")}
                  disabled={saving}
                  className="text-xs text-gray-500 hover:underline"
                >
                  + Add a fallback rate used when a plan's own tier has no rates
                </button>
              </div>
            </div>
          </div>

          <DialogFooter className="shrink-0 gap-2 border-t border-gray-100 px-4 py-3 sm:px-5">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button className="w-full sm:w-auto" isLoading={saving} onClick={save}>
              {editing ? "Save changes" : "Add service"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className={`${CN_DIALOG_CONTENT_CLASS} max-w-md`}>
          <DialogHeader className="shrink-0 border-b border-gray-100 px-4 py-3.5 pr-12 text-left sm:px-5">
            <DialogTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-5 w-5 text-red-500" />
              Delete service
            </DialogTitle>
          </DialogHeader>
          <div className="px-4 py-4 sm:px-5">
            <p className="text-sm text-gray-600">
              Delete <strong className="text-gray-900">{deleting?.name}</strong>? A service that is still part of a
              plan, or is the service type of a plan, cannot be deleted — remove it from the plan first.
            </p>
          </div>
          <DialogFooter className="shrink-0 gap-2 border-t border-gray-100 px-4 py-3 sm:px-5">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setDeleting(null)} disabled={deletingBusy}>
              Cancel
            </Button>
            <Button variant="danger" className="w-full sm:w-auto" isLoading={deletingBusy} onClick={remove}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
