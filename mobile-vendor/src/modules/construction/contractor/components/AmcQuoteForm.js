import { confirmAsync, window } from "@/dom/browser";
import { Button, Div, H2, Label, P, Span, Strong } from "@/dom/elements";
import { Input, Option, Select, Textarea } from "@/dom/forms";
import { useEffect, useRef, useState } from "react";
import { toast } from "@/dom/toast";
import { CheckCircle2, ClipboardCheck, Plus, Ruler, Trash2 } from "@/dom/lucide";
import contractorApi from "@/modules/construction/contractor/services/contractorApi";
import { PhotoPicker } from "@/modules/construction/shared/FilePicker";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

const ACCESS_OPTIONS = [
  { value: "easy", label: "Easy" },
  { value: "moderate", label: "Moderate" },
  { value: "difficult", label: "Difficult" },
];

const inputClass =
  "w-full rounded-lg border border-gray-300 px-3 py-2.5 text-[14px] outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 disabled:bg-gray-50";

const newLine = (spaceType = "") => ({
  key: `n-${Math.random().toString(36).slice(2)}`,
  spaceType,
  label: "",
  lengthFt: "",
  widthFt: "",
  quantity: 1,
});

/**
 * The AMC site visit: the contractor only MEASURES — kind of space, length × width, how many.
 * No prices here; the office's rate card prices the list, and the customer gets the approved quotation.
 * Sending also closes the visit report, which is what tells the office.
 *
 * `request.visit.report` supplies the photos / access / sent time once sent (read-only then).
 */
export default function AmcQuoteForm({ requestId, locked, report, onSent }) {
  const [form, setForm] = useState(null);
  const [lines, setLines] = useState([]);
  const [note, setNote] = useState("");
  const [access, setAccess] = useState(report?.access || "");
  const [photos, setPhotos] = useState(report?.photos || []);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const dirty = useRef(false);

  useEffect(() => {
    let alive = true;
    contractorApi
      .getAmcQuote(requestId)
      .then((res) => {
        if (!alive) return;
        setForm(res);
        if (dirty.current) return;
        const d = res.draft;
        setLines(
          d?.lines?.length
            ? d.lines.map((l) => ({
                key: l._id, spaceType: l.spaceType, label: l.label || "",
                lengthFt: l.lengthFt ?? "", widthFt: l.widthFt ?? "", quantity: l.quantity || 1,
              }))
            : [newLine()],
        );
        setNote(d?.contractorNote || "");
      })
      .catch((e) => alive && setError(errorMessage(e, "Could not load the quotation form")));
    return () => { alive = false; };
  }, [requestId, locked]);

  const touch = (fn) => (...args) => { dirty.current = true; fn(...args); };
  const setLine = touch((key, patch) => setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l))));

  const areaOf = (l) => {
    const a = Number(l.lengthFt);
    const b = Number(l.widthFt);
    return a > 0 && b > 0 ? Math.round(a * b * 100) / 100 : 0;
  };
  const totalArea = lines.reduce((sum, l) => sum + areaOf(l) * (Number(l.quantity) || 1), 0);

  const payload = (submit) => ({
    submit,
    lines: lines
      .filter((l) => submit || l.spaceType || l.lengthFt || l.widthFt)
      .map((l) => ({
        ...(String(l.key).startsWith("n-") ? {} : { _id: l.key }),
        spaceType: l.spaceType,
        label: l.label,
        lengthFt: l.lengthFt === "" ? null : Number(l.lengthFt),
        widthFt: l.widthFt === "" ? null : Number(l.widthFt),
        quantity: Number(l.quantity) || 1,
      })),
    contractorNote: note,
    access,
    photos,
  });

  const save = async (submit) => {
    if (submit && !(await confirmAsync("Send these measurements to the office? You cannot change them afterwards."))) return;
    setBusy(submit ? "submit" : "draft");
    try {
      await contractorApi.saveAmcQuote(requestId, payload(submit));
      dirty.current = false;
      toast.success(submit ? "Sent to the office" : "Draft saved");
      onSent?.();
    } catch (e) {
      toast.error(errorMessage(e, "That did not work. Please try again."));
    } finally {
      setBusy("");
    }
  };

  if (error) return <P className="mt-3 text-[13px] text-red-600">{error}</P>;
  if (!form) return <Div className="mt-3 h-24 animate-pulse rounded-xl bg-gray-100" />;

  const types = form.spaceTypes || [];
  // Per-item work (plumbing ...) is counted, not measured.
  const byItem = form.plan?.pricingMode === "unit";

  return (
    <Div className="mt-4 rounded-xl border border-gray-200 p-4">
      <H2 className="flex items-center gap-2 text-[15px] font-bold text-gray-900">
        <Ruler className="h-4 w-4 text-orange-500" /> {byItem ? "List the work items" : "Measure the property"}
      </H2>
      <P className="mt-0.5 text-[12px] font-semibold text-orange-700">
        {form.plan?.serviceType} · <Span className="capitalize">{form.plan?.tier}</Span>
      </P>
      {locked ? (
        <Div className="mt-2 flex items-start gap-2 rounded-lg bg-emerald-50 px-3 py-2.5 text-[13px] text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <Span>Sent to the office. They price it and send the customer the quotation.</Span>
        </Div>
      ) : (
        <P className="mt-1 text-[13px] leading-relaxed text-gray-600">
          {byItem
            ? "Pick each kind of work and say how many there are. "
            : "List every room, hall or area with its length and width in feet. "}
          You don't set any price — the office does that. Save a draft as you go; sending is final.
        </P>
      )}

      <Div className="mt-4 space-y-3">
        {lines.map((l, i) => (
          <Div key={l.key} className="rounded-lg border border-gray-200 p-3">
            <Div className="flex items-center justify-between">
              <Span className="text-[12px] font-bold text-gray-500">#{i + 1}</Span>
              {!locked && lines.length > 1 ? (
                <Button type="button" aria-label="Remove" className="text-red-500" onClick={() => { dirty.current = true; setLines((p) => p.filter((x) => x.key !== l.key)); }}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              ) : null}
            </Div>
            <Div className="mt-1 grid grid-cols-2 gap-2.5">
              <Label className="block">
                <Span className="mb-1 block text-[12px] font-semibold text-gray-600">{byItem ? "Work item *" : "Kind of space *"}</Span>
                <Select className={inputClass} disabled={locked} value={l.spaceType} onChange={(e) => setLine(l.key, { spaceType: e.target.value })}>
                  <Option value="">Select</Option>
                  {types.map((t) => <Option key={t.spaceType} value={t.spaceType}>{t.spaceType}</Option>)}
                  {l.spaceType && !types.some((t) => t.spaceType === l.spaceType) ? <Option value={l.spaceType}>{l.spaceType}</Option> : null}
                </Select>
              </Label>
              <Label className="block">
                <Span className="mb-1 block text-[12px] font-semibold text-gray-600">Name (optional)</Span>
                <Input className={inputClass} disabled={locked} placeholder="Master bedroom" value={l.label} onChange={(e) => setLine(l.key, { label: e.target.value })} />
              </Label>
              {byItem ? null : (
                <>
                  <Label className="block">
                    <Span className="mb-1 block text-[12px] font-semibold text-gray-600">Length (ft) *</Span>
                    <Input inputMode="decimal" className={inputClass} disabled={locked} value={l.lengthFt} onChange={(e) => setLine(l.key, { lengthFt: e.target.value })} />
                  </Label>
                  <Label className="block">
                    <Span className="mb-1 block text-[12px] font-semibold text-gray-600">Width (ft) *</Span>
                    <Input inputMode="decimal" className={inputClass} disabled={locked} value={l.widthFt} onChange={(e) => setLine(l.key, { widthFt: e.target.value })} />
                  </Label>
                </>
              )}
              <Label className="block">
                <Span className="mb-1 block text-[12px] font-semibold text-gray-600">{byItem ? `Quantity (${form.plan?.unitLabel || "item"}) *` : "How many such"}</Span>
                <Input inputMode="numeric" className={inputClass} disabled={locked} value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value.replace(/\D/g, "") })} />
              </Label>
              {byItem ? null : (
                <Div className="flex items-end pb-2.5 text-[13px] text-gray-600">
                  {areaOf(l) ? `${areaOf(l)} sq.ft${Number(l.quantity) > 1 ? ` × ${l.quantity}` : ""}` : "—"}
                </Div>
              )}
            </Div>
          </Div>
        ))}
        {!locked ? (
          <Button
            type="button"
            onClick={() => { dirty.current = true; setLines((p) => [...p, newLine()]); }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-orange-300 px-3 py-2 text-[13px] font-semibold text-orange-600"
          >
            <Plus className="h-4 w-4" /> {byItem ? "Add another item" : "Add another room / area"}
          </Button>
        ) : null}
        {byItem ? null : (
          <P className="text-[12px] text-gray-500">Total measured: <Strong>{Math.round(totalArea * 100) / 100} sq.ft</Strong></P>
        )}
      </Div>

      <Div className="mt-4 space-y-3.5">
        <Label className="block">
          <Span className="mb-1 block text-[13px] font-semibold text-gray-700">Access to the site *</Span>
          <Div className="flex gap-2">
            {ACCESS_OPTIONS.map((o) => (
              <Button
                key={o.value}
                type="button"
                disabled={locked}
                onClick={() => { dirty.current = true; setAccess(o.value); }}
                className={`flex-1 rounded-lg border py-2 text-[13px] font-semibold ${access === o.value ? "border-orange-500 bg-orange-50 text-orange-700" : "border-gray-300 text-gray-600"}`}
              >
                {o.label}
              </Button>
            ))}
          </Div>
        </Label>
        <Label className="block">
          <Span className="mb-1 block text-[13px] font-semibold text-gray-700">Note for the office</Span>
          <Textarea rows={3} className={inputClass} disabled={locked} value={note} placeholder="Condition of walls, leakage, anything that affects the price"
            onChange={(e) => { dirty.current = true; setNote(e.target.value); }} />
        </Label>
        <PhotoPicker
          label="Site photos *"
          hint="Photos of the problem areas and of each room."
          folder="construction/site-visits"
          values={photos}
          disabled={locked}
          onChange={(p) => { dirty.current = true; setPhotos(p); }}
        />
      </Div>

      {!locked ? (
        <Div className="mt-5 flex gap-2">
          <Button type="button" onClick={() => save(false)} disabled={Boolean(busy)}
            className="flex-1 rounded-xl border border-gray-300 py-3 text-[14px] font-semibold text-gray-700 disabled:opacity-50">
            {busy === "draft" ? "Saving…" : "Save draft"}
          </Button>
          <Button type="button" onClick={() => save(true)} disabled={Boolean(busy)}
            className="flex flex-[1.4] items-center justify-center gap-1.5 rounded-xl bg-orange-500 py-3 text-[14px] font-semibold text-white disabled:bg-gray-200 disabled:text-gray-400">
            <ClipboardCheck className="h-4 w-4" />
            {busy === "submit" ? "Sending…" : "Send to office"}
          </Button>
        </Div>
      ) : null}
    </Div>
  );
}
