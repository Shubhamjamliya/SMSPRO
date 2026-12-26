import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { FileSignature, Info, Pencil, Plus, Save, Search, Trash2 } from "lucide-react";
import { PageHeader, AdminTable, StatusBadge, SectionCard } from "@/shared/components/admin";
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
import constructionAdminApi from "../services/adminApi";
import ComboBox from "../components/ComboBox";
import RateListImport from "../components/RateListImport";
import RecipeImport from "../components/RecipeImport";
import RecipeEditor from "../components/RecipeEditor";
import { fullMoney } from "../../shared/format";
import {
  CN_ADMIN_PAGE_CLASS,
  CN_ADMIN_SELECT_CLASS,
  CN_DIALOG_CONTENT_CLASS,
} from "../utils/adminTheme";

import SelectBox from "../components/SelectBox";
const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

const SEGMENTS = [
  { value: "residential", label: "Residential" },
  { value: "commercial", label: "Commercial" },
  { value: "budget_service", label: "Budget friendly" },
  { value: "amc", label: "AMC" },
];
const SEGMENT_LABEL = Object.fromEntries(SEGMENTS.map((s) => [s.value, s.label]));

const SUGGESTED_GROUPS = [
  "Earthwork & excavation",
  "Foundation",
  "Structure (RCC)",
  "Masonry",
  "Plastering",
  "Flooring & tiles",
  "Plumbing",
  "Electrical",
  "Painting",
  "Carpentry & doors",
  "Finishing",
  "Repairs",
];
const SUGGESTED_UNITS = ["sq.ft", "sq.m", "cu.ft", "cu.m", "running ft", "running m", "nos", "kg", "lump sum", "day"];

const COST_TYPES = [
  { value: "material", label: "Material (goods supplied)" },
  { value: "composite", label: "Work with materials included" },
  { value: "labour", label: "Labour only" },
  { value: "other", label: "Equipment, transport, other" },
];
const COST_TYPE_LABEL = Object.fromEntries(COST_TYPES.map((c) => [c.value, c.label]));

const EMPTY_ITEM = {
  name: "",
  group: "",
  description: "",
  costType: "composite",
  specification: "",
  unit: "sq.ft",
  rate: "",
  minRate: "",
  maxRate: "",
  labourRate: "",
  labourMinRate: "",
  labourMaxRate: "",
  recipe: [],
  recipeChecked: false,
  segments: [],
  status: "active",
  displayOrder: 0,
};

function Hint({ children }) {
  return (
    <p className="mt-1.5 flex gap-1.5 text-xs leading-relaxed text-gray-500">
      <Info className="mt-0.5 h-3 w-3 shrink-0 text-gray-400" />
      <span>{children}</span>
    </p>
  );
}

// ---------------------------------------------------------------- Rate card

function RateCard() {
  const [rows, setRows] = useState([]);
  const [usedGroups, setUsedGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_ITEM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const { items, groups } = await constructionAdminApi.getQuoteItems();
      setRows(items);
      setUsedGroups(groups);
    } catch (error) {
      toast.error(errorMessage(error, "Could not load the rate card"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const groupOptions = useMemo(() => {
    const seen = new Map();
    [...usedGroups, ...SUGGESTED_GROUPS].forEach((g) => {
      if (!seen.has(g.toLowerCase())) seen.set(g.toLowerCase(), g);
    });
    return [...seen.values()];
  }, [usedGroups]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (groupFilter && row.group?.toLowerCase() !== groupFilter.toLowerCase()) return false;
      if (!q) return true;
      return [row.name, row.group].some((v) => v?.toLowerCase().includes(q));
    });
  }, [rows, search, groupFilter]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  };

  const toggleSegment = (value) =>
    setField(
      "segments",
      form.segments.includes(value) ? form.segments.filter((s) => s !== value) : [...form.segments, value],
    );

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_ITEM, group: groupFilter, displayOrder: rows.length });
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      name: row.name || "",
      group: row.group || "",
      description: row.description || "",
      costType: row.costType || "composite",
      specification: row.specification || "",
      unit: row.unit || "sq.ft",
      rate: row.rate ?? "",
      minRate: row.minRate ?? "",
      maxRate: row.maxRate ?? "",
      labourRate: row.labourRate ?? "",
      labourMinRate: row.labourMinRate ?? "",
      labourMaxRate: row.labourMaxRate ?? "",
      recipe: row.recipe || [],
      recipeChecked: Boolean(row.recipeChecked),
      segments: row.segments || [],
      status: row.status || "active",
      displayOrder: row.displayOrder ?? 0,
    });
    setErrors({});
    setModalOpen(true);
  };

  const save = async () => {
    const next = {};
    if (!form.name.trim()) next.name = "Item name is required";
    if (!form.group.trim()) next.group = "Choose or type a group";
    if (form.rate === "" || Number.isNaN(Number(form.rate)) || Number(form.rate) < 0) next.rate = "Enter the rate in rupees";
    if (form.minRate !== "" && form.maxRate !== "" && Number(form.minRate) > Number(form.maxRate)) {
      next.minRate = "Minimum is above the maximum";
    }
    if (form.minRate !== "" && form.rate !== "" && Number(form.rate) < Number(form.minRate)) next.rate = "Rate is below the minimum";
    if (form.maxRate !== "" && form.rate !== "" && Number(form.rate) > Number(form.maxRate)) next.rate = "Rate is above the maximum";
    const both = form.costType === "composite";
    if (both && form.labourRate === "" && (form.labourMinRate !== "" || form.labourMaxRate !== "")) next.labourRate = "Enter the rate without material";
    if (both && form.labourRate !== "" && Number(form.labourRate) > Number(form.rate)) next.labourRate = "Must not be above the rate with material";
    if (both && form.recipe.some((r) => !r.name.trim() || !r.unit.trim() || !(Number(r.quantity) > 0) || !(Number(r.rate) > 0))) next.recipe = "Fill in the name, unit, quantity and usual price of every material";
    setErrors(next);
    if (Object.keys(next).length) {
      toast.error(Object.values(next)[0]);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        group: form.group.trim(),
        description: form.description.trim(),
        costType: form.costType,
        specification: form.specification.trim(),
        unit: form.unit.trim() || "sq.ft",
        rate: Number(form.rate),
        minRate: form.minRate === "" ? null : Number(form.minRate),
        maxRate: form.maxRate === "" ? null : Number(form.maxRate),
        ...Object.fromEntries(["labourRate", "labourMinRate", "labourMaxRate"].map((k) => [k, both && form[k] !== "" ? Number(form[k]) : null])),
        ...(both ? { recipe: form.recipe, recipeChecked: form.recipeChecked } : {}),
        segments: form.segments,
        status: form.status,
        displayOrder: Number(form.displayOrder) || 0,
      };
      if (editing) {
        await constructionAdminApi.updateQuoteItem(editing._id, payload);
        toast.success("Item updated");
      } else {
        await constructionAdminApi.createQuoteItem(payload);
        toast.success("Item added to the rate card");
      }
      setModalOpen(false);
      load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not save the item"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setDeletingBusy(true);
    try {
      await constructionAdminApi.deleteQuoteItem(deleting._id);
      toast.success("Item removed. Quotations already sent are unchanged.");
      setDeleting(null);
      load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not delete the item"));
    } finally {
      setDeletingBusy(false);
    }
  };

  const bandText = (row) =>
    row.minRate != null || row.maxRate != null
      ? `${row.minRate != null ? fullMoney(row.minRate) : "—"} to ${row.maxRate != null ? fullMoney(row.maxRate) : "—"}`
      : "No limit";

  const columns = [
    {
      key: "name",
      header: "Item",
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-gray-900">{row.name}</p>
          <p className="truncate text-xs text-gray-500">
            {row.group} · {COST_TYPE_LABEL[row.costType] || "Work with materials included"}
            {row.specification ? ` · ${row.specification}` : ""}
          </p>
          {row.recipe?.length ? <p className={`text-xs font-semibold ${row.recipeChecked ? "text-emerald-700" : "text-amber-700"}`}>{row.recipeChecked ? "Material recipe checked" : "Draft recipe: engineer to check"}</p> : null}
        </div>
      ),
    },
    {
      key: "rate",
      header: "Rate",
      cell: (row) => (
        <span className="text-sm font-semibold tabular-nums text-gray-900">
          {fullMoney(row.rate)} <span className="text-xs font-normal text-gray-500">/ {row.unit}</span>
          {row.labourRate != null ? <span className="block text-xs font-normal text-gray-500">{fullMoney(row.labourRate)} without material</span> : null}
        </span>
      ),
    },
    { key: "band", header: "Allowed range", cell: (row) => <span className="text-xs text-gray-600">{bandText(row)}</span> },
    {
      key: "segments",
      header: "Offered for",
      cell: (row) => (
        <span className="text-xs text-gray-600">
          {row.segments?.length ? row.segments.map((s) => SEGMENT_LABEL[s] || s).join(", ") : "All project types"}
        </span>
      ),
    },
    { key: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (row) => (
        <div className="flex justify-end gap-1.5">
          <Button variant="outline" size="sm" onClick={() => openEdit(row)} title="Edit item">
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDeleting(row)}
            title="Delete item"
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
        <div className="min-w-0">
          <p className="truncate font-semibold text-gray-900">{row.name}</p>
          <p className="truncate text-xs text-gray-500">{row.group}</p>
        </div>
        <StatusBadge status={row.status} />
      </div>
      <p className="mt-2 text-sm font-semibold tabular-nums text-gray-900">
        {fullMoney(row.rate)} <span className="text-xs font-normal text-gray-500">/ {row.unit}{row.labourRate != null ? ` · ${fullMoney(row.labourRate)} without material` : ""}</span>
      </p>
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

  const filtered = Boolean(search || groupFilter);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input className="pl-9" placeholder="Search items, groups…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <SelectBox className={`${CN_ADMIN_SELECT_CLASS} sm:w-56`} value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)}>
          <option value="">All groups</option>
          {usedGroups.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </SelectBox>
        <RateListImport existing={rows} onImported={load} />
        <RecipeImport onImported={load} />
        <Button onClick={openCreate}>
          <Plus className="mr-1.5 h-4 w-4" /> Add item
        </Button>
      </div>

      <AdminTable
        columns={columns}
        data={filteredRows}
        loading={loading}
        skeletonRows={6}
        getRowId={(row) => row._id}
        renderMobileCard={renderMobileCard}
        emptyState={{
          icon: <FileSignature className="h-10 w-10" />,
          title: filtered ? "No items match" : "The rate card is empty",
          description: filtered
            ? "Try clearing the filters."
            : "Add the work items you price jobs from: excavation, RCC slab, painting. The quotation builder picks from this list.",
        }}
      />

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className={`${CN_DIALOG_CONTENT_CLASS} max-w-2xl lg:max-w-5xl lg:!max-h-[min(90dvh,820px)]`}>
          <DialogHeader className="shrink-0 border-b border-gray-100 px-4 py-3.5 pr-12 text-left sm:px-5">
            <DialogTitle className="text-base">{editing ? "Edit rate card item" : "Add rate card item"}</DialogTitle>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5 lg:flex lg:overflow-hidden">
            {/* Two columns on a wide screen, each scrolling on its own: what the item is on the left, what it costs and where it applies on the right. */}
            <div className="grid gap-5 lg:min-h-0 lg:flex-1 lg:grid-cols-2 lg:grid-rows-[minmax(0,1fr)] lg:gap-x-6">
              <div className="space-y-4 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-2">
                <Input
                  label="Item name *"
                  placeholder="e.g. RCC slab (M25)"
                  value={form.name}
                  error={errors.name}
                  onChange={(e) => setField("name", e.target.value)}
                  disabled={saving}
                />
                <ComboBox
                  label="Group *"
                  placeholder="Pick one or type a new one"
                  value={form.group}
                  options={groupOptions}
                  error={errors.group}
                  onChange={(value) => setField("group", value)}
                  disabled={saving}
                />
                <label className="block text-sm">
                  <span className="mb-1.5 block text-sm font-medium text-gray-700">What the rate pays for</span>
                  <SelectBox className={CN_ADMIN_SELECT_CLASS} value={form.costType} onChange={(e) => setField("costType", e.target.value)} disabled={saving}>
                    {COST_TYPES.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </SelectBox>
                  <Hint>Material and "work with materials included" items are offered to contractors when they list site materials. Labour and other items are not.</Hint>
                </label>
                <Input
                  label="Specification"
                  placeholder="e.g. OPC 53 grade, 50 kg bag"
                  value={form.specification}
                  onChange={(e) => setField("specification", e.target.value)}
                  disabled={saving}
                />
                <label className="block text-sm">
                  <span className="mb-1.5 block text-sm font-medium text-gray-700">Description</span>
                  <Textarea rows={2} value={form.description} onChange={(e) => setField("description", e.target.value)} disabled={saving} />
                </label>
              </div>

              <div className="space-y-4 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-2">
                <div className="grid gap-3 sm:grid-cols-3">
                  <Input
                    label={form.costType === "composite" ? "Rate with material (₹) *" : "Rate (₹) *"}
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.rate}
                    error={errors.rate}
                    onChange={(e) => setField("rate", e.target.value)}
                    disabled={saving}
                  />
                  <ComboBox
                    label="Per"
                    placeholder="sq.ft"
                    value={form.unit}
                    options={SUGGESTED_UNITS}
                    onChange={(value) => setField("unit", value)}
                    disabled={saving}
                  />
                  <Input
                    label="Display order"
                    type="number"
                    min={0}
                    value={form.displayOrder}
                    onChange={(e) => setField("displayOrder", e.target.value)}
                    disabled={saving}
                  />
                </div>
                <div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      label="Lowest allowed rate (₹)"
                      type="number"
                      min={0}
                      step="0.01"
                      placeholder="No limit"
                      value={form.minRate}
                      error={errors.minRate}
                      onChange={(e) => setField("minRate", e.target.value)}
                      disabled={saving}
                    />
                    <Input
                      label="Highest allowed rate (₹)"
                      type="number"
                      min={0}
                      step="0.01"
                      placeholder="No limit"
                      value={form.maxRate}
                      onChange={(e) => setField("maxRate", e.target.value)}
                      disabled={saving}
                    />
                  </div>
                  <Hint>
                    A quotation line priced outside this range is flagged when the office builds the quote. Switch on
                    "Refuse out-of-range rates" under Defaults to block it instead.
                  </Hint>
                </div>
                {form.costType === "composite" ? (
                  <div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      {[["labourRate", "Rate without material (₹)", "Not set"], ["labourMinRate", "Lowest allowed (₹)", "No limit"], ["labourMaxRate", "Highest allowed (₹)", "No limit"]].map(([key, label, placeholder]) => (
                        <Input key={key} label={label} type="number" min={0} step="0.01" placeholder={placeholder} value={form[key]} error={errors[key]} onChange={(e) => setField(key, e.target.value)} disabled={saving} />
                      ))}
                    </div>
                    <Hint>Used when the company or the customer supplies the material: the contractor gets this rate, and the rest is the material.</Hint>
                    <div className="mt-3">
                      <RecipeEditor
                        recipe={form.recipe}
                        unit={form.unit}
                        checked={form.recipeChecked}
                        materialShare={form.labourRate !== "" && form.rate !== "" ? round2(Number(form.rate) - Number(form.labourRate)) : null}
                        disabled={saving}
                        onChange={(value) => setField("recipe", value)}
                        onChecked={(value) => setField("recipeChecked", value)}
                      />
                    </div>
                  </div>
                ) : null}
                <div>
                  <span className="mb-1.5 block text-sm font-medium text-gray-700">Offered for</span>
                  <div className="flex flex-wrap gap-2">
                    {SEGMENTS.map((s) => {
                      const on = form.segments.includes(s.value);
                      return (
                        <button
                          key={s.value}
                          type="button"
                          onClick={() => toggleSegment(s.value)}
                          disabled={saving}
                          className={
                            "rounded-full border px-3 py-1 text-xs font-semibold transition-colors " +
                            (on
                              ? "border-[#FF6A00] bg-[#FF6A00]/10 text-[#FF6A00]"
                              : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50")
                          }
                        >
                          {s.label}
                        </button>
                      );
                    })}
                  </div>
                  <Hint>Leave all unselected to offer this item for every project type.</Hint>
                </div>
                <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-gray-700">
                  <input
                    type="checkbox"
                    checked={form.status === "active"}
                    onChange={(e) => setField("status", e.target.checked ? "active" : "inactive")}
                    className="h-4 w-4 rounded border-gray-300 text-[#FF6A00]"
                  />
                  Active (available in the quotation builder)
                </label>
              </div>
            </div>
          </div>
          <DialogFooter className="shrink-0 gap-2 border-t border-gray-100 px-4 py-3 sm:px-5">
            <Button variant="outline" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={save} isLoading={saving}>
              {editing ? "Save changes" : "Add item"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className={CN_DIALOG_CONTENT_CLASS}>
          <DialogHeader className="border-b border-gray-100 px-4 py-3.5 text-left">
            <DialogTitle className="text-base">Delete "{deleting?.name}"?</DialogTitle>
          </DialogHeader>
          <p className="px-4 py-4 text-sm text-gray-600">
            It leaves the rate card. Quotations that already used it keep their own copy and are not changed.
          </p>
          <DialogFooter className="gap-2 border-t border-gray-100 px-4 py-3">
            <Button variant="outline" onClick={() => setDeleting(null)} disabled={deletingBusy}>
              Cancel
            </Button>
            <Button onClick={remove} isLoading={deletingBusy} className="bg-red-600 hover:bg-red-700">
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ------------------------------------------------------- Defaults & stages

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

function Defaults() {
  const [q, setQ] = useState(null);
  const [saving, setSaving] = useState(false);
  const [segment, setSegment] = useState("residential");

  useEffect(() => {
    constructionAdminApi
      .getSettings()
      .then((s) => setQ(s?.quotation || {}))
      .catch((error) => toast.error(errorMessage(error, "Could not load quotation settings")));
  }, []);

  if (!q) return <div className="h-40 animate-pulse rounded-xl border border-gray-200 bg-gray-50" />;

  const set = (key, value) => setQ((prev) => ({ ...prev, [key]: value }));

  const templates = q.stageTemplates || [];
  const current = templates.find((t) => t.segment === segment) || { segment, stages: [] };
  const total = round2(current.stages.reduce((sum, s) => sum + (Number(s.percentage) || 0), 0));

  const setStages = (stages) => {
    const rest = templates.filter((t) => t.segment !== segment);
    set("stageTemplates", [...rest, { segment, stages }]);
  };
  const editStage = (index, patch) =>
    setStages(current.stages.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  const removeStage = (index) => setStages(current.stages.filter((_, i) => i !== index));
  const addStage = () =>
    setStages([...current.stages, { name: "", percentage: 0, description: "", isAdvance: false }]);

  const save = async () => {
    for (const t of templates) {
      const sum = round2(t.stages.reduce((s, x) => s + (Number(x.percentage) || 0), 0));
      if (Math.abs(sum - 100) > 0.01) {
        toast.error(`${SEGMENT_LABEL[t.segment]} stages add up to ${sum}%. They must add up to 100%.`);
        return;
      }
      if (t.stages.some((s) => !s.name.trim())) {
        toast.error(`Every ${SEGMENT_LABEL[t.segment]} stage needs a name`);
        return;
      }
    }
    setSaving(true);
    try {
      const next = await constructionAdminApi.updateSettings({ quotation: q });
      setQ(next?.quotation || q);
      toast.success("Quotation defaults saved");
    } catch (error) {
      toast.error(errorMessage(error, "Could not save quotation defaults"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <SectionCard
        title="Pricing defaults"
        subtitle="What every itemised quotation starts with. The office can change GST and contingency on a single quotation, within these limits."
        action={
          <Button size="sm" isLoading={saving} onClick={save}>
            <Save className="mr-1.5 h-3.5 w-3.5" /> Save
          </Button>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input label="GST (%)" type="number" min={0} max={28} step="0.01" value={q.gstPercent ?? 18} onChange={(e) => set("gstPercent", e.target.value)} />
          <Input label="Contingency (%)" type="number" min={0} max={25} step="0.01" value={q.contingencyPercent ?? 0} onChange={(e) => set("contingencyPercent", e.target.value)} />
          <Input label="Largest discount (%)" type="number" min={0} max={100} step="0.01" value={q.maxDiscountPercent ?? 10} onChange={(e) => set("maxDiscountPercent", e.target.value)} />
          <Input label="Quotation valid for (days)" type="number" min={1} max={90} value={q.defaultValidDays ?? 7} onChange={(e) => set("defaultValidDays", e.target.value)} />
        </div>
        <label className="mt-4 flex cursor-pointer items-start gap-2.5">
          <input
            type="checkbox"
            checked={Boolean(q.enforceRateBands)}
            onChange={(e) => set("enforceRateBands", e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-gray-300 text-[#FF6A00]"
          />
          <span>
            <span className="text-sm font-medium text-gray-700">Refuse out-of-range rates</span>
            <Hint>Off: a line outside its rate card range is only flagged to the office. On: the quotation cannot be sent.</Hint>
          </span>
        </label>
        <label className="mt-4 block text-sm">
          <span className="mb-1.5 block text-sm font-medium text-gray-700">Usually not included (one per line)</span>
          <Textarea
            rows={4}
            value={(q.defaultExclusions || []).join("\n")}
            onChange={(e) => set("defaultExclusions", e.target.value.split("\n"))}
          />
        </label>
        <label className="mt-4 block text-sm">
          <span className="mb-1.5 block text-sm font-medium text-gray-700">Default terms</span>
          <Textarea rows={6} value={q.defaultTerms || ""} onChange={(e) => set("defaultTerms", e.target.value)} />
          <Hint>Pre-filled on every new quotation. The office can edit them per quotation.</Hint>
        </label>
      </SectionCard>

      <SectionCard
        title="Payment stages"
        subtitle="The payment plan a quotation starts with, per project type. These become the project's milestones when the customer accepts."
        action={
          <Button size="sm" isLoading={saving} onClick={save}>
            <Save className="mr-1.5 h-3.5 w-3.5" /> Save
          </Button>
        }
      >
        <div className="mb-4 flex flex-wrap gap-2">
          {SEGMENTS.map((s) => (
            <button
              key={s.value}
              type="button"
              onClick={() => setSegment(s.value)}
              className={
                "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors " +
                (segment === s.value
                  ? "border-[#FF6A00] bg-[#FF6A00]/10 text-[#FF6A00]"
                  : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50")
              }
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="space-y-2">
          {current.stages.map((stage, index) => (
            <div key={index} className="grid items-end gap-2 rounded-xl border border-gray-200 p-3 sm:grid-cols-[1fr_110px_auto_auto]">
              <Input label={index === 0 ? "Stage name" : undefined} value={stage.name} onChange={(e) => editStage(index, { name: e.target.value })} />
              <Input
                label={index === 0 ? "Share (%)" : undefined}
                type="number"
                min={0}
                max={100}
                step="0.01"
                value={stage.percentage}
                onChange={(e) => editStage(index, { percentage: e.target.value })}
              />
              <label className="flex h-10 cursor-pointer items-center gap-2 text-xs font-medium text-gray-700">
                <input
                  type="checkbox"
                  checked={Boolean(stage.isAdvance)}
                  onChange={(e) => editStage(index, { isAdvance: e.target.checked })}
                  className="h-4 w-4 rounded border-gray-300 text-[#FF6A00]"
                />
                Advance
              </label>
              <Button variant="outline" size="sm" className="h-10 border-red-200 text-red-600" onClick={() => removeStage(index)} disabled={current.stages.length <= 1} title="Remove stage">
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <Button variant="outline" size="sm" onClick={addStage}>
            <Plus className="mr-1.5 h-3.5 w-3.5" /> Add stage
          </Button>
          <span className={`text-sm font-semibold tabular-nums ${Math.abs(total - 100) > 0.01 ? "text-red-600" : "text-emerald-600"}`}>
            Total {total}% {Math.abs(total - 100) > 0.01 ? "· must be 100%" : "✓"}
          </span>
        </div>
        <Hint>Mark the stage the customer pays to start work as "Advance". Retention is held separately under Module Settings.</Hint>
      </SectionCard>
    </div>
  );
}

// ---------------------------------------------------------------- Page

export default function QuotationSetup() {
  const [tab, setTab] = useState("rates");
  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="Construction · Configuration"
        title="Quotation Setup"
        description="Everything the quotation builder uses: the rate card the office prices from, the default GST and terms, and the payment stages each kind of project starts with."
      />
      <div className="flex gap-2 border-b border-gray-200">
        {[
          ["rates", "Rate card"],
          ["defaults", "Defaults & stages"],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={
              "-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors " +
              (tab === value ? "border-[#FF6A00] text-[#FF6A00]" : "border-transparent text-gray-500 hover:text-gray-800")
            }
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "rates" ? <RateCard /> : <Defaults />}
    </div>
  );
}
