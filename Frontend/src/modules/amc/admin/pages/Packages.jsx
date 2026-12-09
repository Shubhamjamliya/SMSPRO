import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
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
import MediaUploadField from "@/shared/components/MediaUploadField";
import amcAdminApi from "../services/amcAdminApi";
import ChipListEditor from "@/modules/construction/admin/components/ChipListEditor";
import { fullMoney } from "@/modules/construction/shared/format";
import { TIER_THEME } from "../../shared/serviceIcons";
import {
  CN_ADMIN_PAGE_CLASS,
  CN_ADMIN_SELECT_CLASS,
  CN_DIALOG_CONTENT_CLASS,
} from "@/modules/construction/admin/utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

const EMPTY = {
  name: "",
  tagline: "",
  badge: "",
  tier: "silver",
  durationMonths: 12,
  serviceTypeId: "",
  totalVisits: 4,
  price: "",
  visitingFee: 0,
  description: "",
  features: [],
  terms: "",
  image: "",
  status: "active",
  displayOrder: 0,
};

/** The yearly maintenance plans. Only the office creates these; each is built from the AMC services. */
export default function Packages() {
  const [rows, setRows] = useState([]);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const activeServices = useMemo(() => services.filter((s) => s.status === "active"), [services]);

  const load = async () => {
    setLoading(true);
    try {
      const [packages, serviceRows] = await Promise.all([amcAdminApi.getPackages(), amcAdminApi.getServices()]);
      setRows(packages);
      setServices(serviceRows);
    } catch (error) {
      toast.error(errorMessage(error, "Could not load plans"));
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
      tagline: row.tagline || "",
      badge: row.badge || "",
      tier: row.tier || "other",
      durationMonths: row.durationMonths ?? 12,
      serviceTypeId: String(row.serviceTypeId?._id || row.serviceTypeId || ""),
      totalVisits: row.totalVisits ?? 4,
      price: row.price ?? "",
      visitingFee: row.visitingFee ?? 0,
      description: row.description || "",
      features: row.features || [],
      terms: row.terms || "",
      image: row.image || "",
      status: row.status || "active",
      displayOrder: row.displayOrder ?? 0,
    });
    setErrors({});
    setModalOpen(true);
  };

  const save = async () => {
    const nextErrors = {};
    if (!form.name.trim()) nextErrors.name = "Plan name is required";
    if (form.price !== "") {
      const n = Number(form.price);
      if (Number.isNaN(n) || !Number.isInteger(n) || n < 0) nextErrors.price = "Use a whole number of rupees, or leave it empty";
    }
    const fee = Number(form.visitingFee);
    if (Number.isNaN(fee) || !Number.isInteger(fee) || fee < 0) nextErrors.visitingFee = "Use a whole number of rupees";
    const months = Number(form.durationMonths);
    if (!Number.isInteger(months) || months < 1) nextErrors.durationMonths = "At least 1 month";
    if (!form.serviceTypeId) nextErrors.serviceTypeId = "Choose the service type this plan is priced from";
    const visits = Number(form.totalVisits);
    if (!Number.isInteger(visits) || visits < 0 || visits > 60) nextErrors.totalVisits = "Use a whole number from 0 to 60";

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      toast.error(Object.values(nextErrors)[0]);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        tagline: form.tagline.trim(),
        badge: form.badge.trim(),
        tier: form.tier,
        durationMonths: months,
        serviceTypeId: form.serviceTypeId,
        totalVisits: visits,
        price: form.price === "" ? null : Number(form.price),
        visitingFee: fee,
        description: form.description.trim(),
        features: form.features,
        terms: form.terms.trim(),
        image: form.image || "",
        status: form.status || "active",
        displayOrder: Number(form.displayOrder) || 0,
        // The plan covers exactly its service type — that is what the customer and contractor see listed.
        services: [{ serviceId: form.serviceTypeId, visitsPerYear: 0, note: "" }],
      };
      if (editing) {
        await amcAdminApi.updatePackage(editing._id, payload);
        toast.success("Plan updated");
      } else {
        await amcAdminApi.createPackage(payload);
        toast.success("Plan created");
      }
      setModalOpen(false);
      load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not save plan"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setDeletingBusy(true);
    try {
      await amcAdminApi.deletePackage(deleting._id);
      toast.success("Plan deleted");
      setDeleting(null);
      load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not delete plan"));
    } finally {
      setDeletingBusy(false);
    }
  };

  // The rate card that will price this plan: its service type at its tier, else the type's fallback rows.
  const rateCardFor = (serviceTypeId, tier) => {
    const type = services.find((s) => s._id === serviceTypeId);
    if (!type) return { type: null, rows: [] };
    const all = type.rateCards || [];
    const own = all.filter((r) => r.tier === tier);
    return { type, rows: own.length ? own : all.filter((r) => r.tier === "other") };
  };
  const formRate = rateCardFor(form.serviceTypeId, form.tier);

  const serviceChips = (row) => {
    const names = (row.services || []).map((line) => line.serviceId?.name).filter(Boolean);
    if (!names.length) return <span className="text-xs text-gray-400">No services</span>;
    return (
      <div className="flex flex-wrap gap-1">
        {names.slice(0, 4).map((name) => (
          <span key={name} className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700">{name}</span>
        ))}
        {names.length > 4 ? <span className="text-[11px] text-gray-500">+{names.length - 4} more</span> : null}
      </div>
    );
  };

  const priceCell = (row) => (
    <div className="text-sm">
      {row.price != null ? (
        <span className="font-semibold tabular-nums text-gray-900">From {fullMoney(row.price)}<span className="text-xs font-normal text-gray-500"> /yr</span></span>
      ) : (
        <span className="text-xs text-gray-500">Quoted after inspection</span>
      )}
      <p className="text-xs text-gray-500">Visit fee: {row.visitingFee > 0 ? fullMoney(row.visitingFee) : "Free"}</p>
    </div>
  );

  const columns = [
    {
      key: "name",
      header: "Plan",
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-gray-900">
            {row.name}
            <span className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${TIER_THEME[row.tier]?.badge || TIER_THEME.other.badge}`}>
              {TIER_THEME[row.tier]?.label || "Plan"}
            </span>
          </p>
          <p className="truncate text-xs text-gray-500">{row.tagline || `${row.durationMonths} months`}</p>
        </div>
      ),
    },
    {
      key: "type",
      header: "Priced from",
      cell: (row) => {
        const name = row.serviceTypeId?.name;
        if (!name) return <span className="text-xs font-medium text-amber-600">No service type</span>;
        return (
          <div className="text-sm">
            <p className="text-gray-900">{name}</p>
            <p className="text-xs text-gray-500">{row.totalVisits ?? 0} visit{row.totalVisits === 1 ? "" : "s"} / {row.durationMonths} mo</p>
          </div>
        );
      },
    },
    { key: "services", header: "Services", cell: serviceChips },
    { key: "price", header: "Price", cell: priceCell },
    { key: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (row) => (
        <div className="flex justify-end gap-1.5">
          <Button variant="outline" size="sm" onClick={() => openEdit(row)} title="Edit plan">
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setDeleting(row)} title="Delete plan" className="border-red-200 text-red-600 hover:bg-red-50">
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  const renderMobileCard = (row) => (
    <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-gray-900">{row.name}</p>
          <div className="mt-1">{priceCell(row)}</div>
        </div>
        <StatusBadge status={row.status} />
      </div>
      <div className="mt-2">{serviceChips(row)}</div>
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

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="AMC · Catalogue"
        title="AMC Plans"
        description="Yearly maintenance plans, for example Silver, Gold and Platinum. Each plan is priced from one service type (set its rate card on the Services page). The customer pays the inspection visit fee; a nearby contractor inspects, and you then quote the yearly amount."
        actions={
          <Button onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" /> Create plan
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
          icon: <ShieldCheck className="h-10 w-10" />,
          title: "No plans yet",
          description: "Add your AMC services first, then create plans that bundle them.",
        }}
      />

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className={`${CN_DIALOG_CONTENT_CLASS} max-w-2xl`}>
          <DialogHeader className="shrink-0 border-b border-gray-100 px-4 py-3.5 pr-12 text-left sm:px-5">
            <DialogTitle className="text-base">{editing ? "Edit plan" : "Create AMC plan"}</DialogTitle>
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label={<>Plan name<span className="ml-0.5 text-red-500">*</span></>}
                placeholder="e.g. Silver Home Care"
                value={form.name}
                error={errors.name}
                onChange={(e) => setField("name", e.target.value)}
                disabled={saving}
              />
              <Input
                label="Tagline"
                placeholder="e.g. Essential upkeep for one year"
                value={form.tagline}
                onChange={(e) => setField("tagline", e.target.value)}
                disabled={saving}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-sm">
                <span className="mb-1.5 block text-sm font-medium text-gray-700">Tier (card colour)</span>
                <select className={CN_ADMIN_SELECT_CLASS} value={form.tier} onChange={(e) => setField("tier", e.target.value)} disabled={saving}>
                  <option value="silver">Silver</option>
                  <option value="gold">Gold</option>
                  <option value="platinum">Platinum</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <Input
                label="Duration (months)"
                type="number"
                min={1}
                value={form.durationMonths}
                error={errors.durationMonths}
                onChange={(e) => setField("durationMonths", e.target.value)}
                disabled={saving}
              />
              <Input
                label="Badge"
                placeholder="e.g. Most popular"
                value={form.badge}
                onChange={(e) => setField("badge", e.target.value)}
                disabled={saving}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Starting price per year (₹)"
                type="number"
                min={0}
                step={1}
                placeholder="Optional"
                helperText="A guide shown on the card. The real yearly amount is quoted after the inspection."
                value={form.price}
                error={errors.price}
                onChange={(e) => setField("price", e.target.value)}
                disabled={saving}
              />
              <Input
                label="Inspection visit fee (₹)"
                type="number"
                min={0}
                step={1}
                helperText="Paid by the customer before a contractor is sent. 0 means a free visit."
                value={form.visitingFee}
                error={errors.visitingFee}
                onChange={(e) => setField("visitingFee", e.target.value)}
                disabled={saving}
              />
            </div>

            {/* Pricing basis and visit schedule */}
            <div className="rounded-xl border border-gray-200 p-3">
              <p className="text-sm font-semibold text-gray-900">Pricing and visits</p>
              <p className="mb-3 text-xs text-gray-500">
                The contractor measures the rooms; the quotation is priced from the rate card of this service type at the
                tier chosen above. After the customer signs, the visits are spread evenly over the plan period.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="mb-1.5 block text-sm font-medium text-gray-700">
                    Service type<span className="ml-0.5 text-red-500">*</span>
                  </span>
                  <select
                    className={CN_ADMIN_SELECT_CLASS}
                    value={form.serviceTypeId}
                    onChange={(e) => setField("serviceTypeId", e.target.value)}
                    disabled={saving}
                  >
                    <option value="">Select a service type</option>
                    {activeServices.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                  </select>
                  {errors.serviceTypeId ? <span className="mt-1 block text-xs text-red-600">{errors.serviceTypeId}</span> : null}
                </label>
                <Input
                  label="Maintenance visits in the term"
                  type="number"
                  min={0}
                  max={60}
                  helperText="Spread evenly over the duration. 0 = none scheduled."
                  value={form.totalVisits}
                  error={errors.totalVisits}
                  onChange={(e) => setField("totalVisits", e.target.value)}
                  disabled={saving}
                />
              </div>
              {form.serviceTypeId ? (
                formRate.rows.length === 0 ? (
                  <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    {formRate.type?.name} has no rates for the {form.tier} tier yet. Add them on the Services page, or
                    this plan cannot be quoted.
                  </p>
                ) : (
                  <p className="mt-3 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">
                    Rates used ({form.tier}):{" "}
                    {formRate.rows.map((r) => (r.pricing === "sqft"
                      ? `${r.spaceType} ${fullMoney(r.basePrice)}/sq.ft`
                      : r.pricing === "unit" || r.baseAreaSqft == null
                        ? `${r.spaceType} ${fullMoney(r.basePrice)} each`
                        : `${r.spaceType} ${fullMoney(r.basePrice)} up to ${r.baseAreaSqft} sq.ft` + (r.extraRatePerSqft ? ` + ₹${r.extraRatePerSqft}/sq.ft extra` : ""))).join(" · ")}
                  </p>
                )
              ) : null}
            </div>

            <label className="block text-sm">
              <span className="mb-1.5 block text-sm font-medium text-gray-700">Description</span>
              <Textarea
                placeholder="Who this plan is for, in plain words"
                rows={3}
                value={form.description}
                onChange={(e) => setField("description", e.target.value)}
                disabled={saving}
              />
            </label>

            <ChipListEditor
              label="Extra benefits"
              helperText="Each line becomes a tick on the card, e.g. “24x7 helpline”. Press Enter to add."
              placeholder="e.g. Priority response within 24 hours"
              values={form.features}
              onChange={(next) => setField("features", next)}
              disabled={saving}
            />

            <label className="block text-sm">
              <span className="mb-1.5 block text-sm font-medium text-gray-700">Terms</span>
              <Textarea
                placeholder="What is covered, what is not, how minor materials are treated"
                rows={3}
                value={form.terms}
                onChange={(e) => setField("terms", e.target.value)}
                disabled={saving}
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1.5 block text-sm font-medium text-gray-700">Status</span>
                <select className={CN_ADMIN_SELECT_CLASS} value={form.status} onChange={(e) => setField("status", e.target.value)} disabled={saving}>
                  <option value="active">Active — shown in the app</option>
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

            <MediaUploadField
              label="Image"
              helperText="Optional"
              value={form.image}
              onChange={(next) => setField("image", next)}
              folder="amc/packages"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              disabled={saving}
            />
          </div>

          <DialogFooter className="shrink-0 gap-2 border-t border-gray-100 px-4 py-3 sm:px-5">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button className="w-full sm:w-auto" isLoading={saving} onClick={save}>
              {editing ? "Save changes" : "Create plan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className={`${CN_DIALOG_CONTENT_CLASS} max-w-md`}>
          <DialogHeader className="shrink-0 border-b border-gray-100 px-4 py-3.5 pr-12 text-left sm:px-5">
            <DialogTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-5 w-5 text-red-500" />
              Delete plan
            </DialogTitle>
          </DialogHeader>
          <div className="px-4 py-4 sm:px-5">
            <p className="text-sm text-gray-600">
              Delete <strong className="text-gray-900">{deleting?.name}</strong>? It disappears from the customer app
              straight away. Bookings already made keep the plan details they were sold with.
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
