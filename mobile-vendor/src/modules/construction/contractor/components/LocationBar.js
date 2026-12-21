import { document } from "@/dom/browser";
import { Button, Div, H2, Header, P, Span } from "@/dom/elements";
import { useEffect, useState } from "react";
import { createPortal } from "@/dom/portal";
import { toast } from "@/dom/toast";
import { ArrowLeft, ChevronDown, MapPin } from "@/dom/lucide";
import contractorApi from "@/modules/construction/contractor/services/contractorApi";
import { updateContractorUser } from "@/modules/construction/contractor/utils/authContractor";
import BaseLocationField from "@/modules/construction/shared/BaseLocationField";

/**
 * "Where you are working from" — a small line under the contractor's name, like a delivery-app header.
 * New site-visit requests are offered to contractors near the customer, measured from THIS pin, so
 * moving it moves the work: a contractor who travels to another city changes it here and starts
 * receiving requests there. Requests already offered are not affected.
 */
export default function LocationBar({ contractor, onChanged }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);

  const current = contractor?.baseLocation || null;
  // "Kudwa, Maharashtra 441614" — the short form of the saved place, like a delivery-app header.
  const head = current ? (current.area || current.city || "") : "";
  const tail = current ? [current.state, current.pincode].filter(Boolean).join(" ") : "";
  const label = current ? ([head, tail].filter(Boolean).join(", ") || current.address) : "";

  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  const openSheet = () => {
    setDraft(current);
    setOpen(true);
  };

  const save = async () => {
    if (!draft || draft.lat == null) return toast.error("Pin your location on the map");
    if (!String(draft.address || "").trim()) return toast.error("Add the address of this location");
    setSaving(true);
    try {
      const updated = await contractorApi.updateProfile({ baseLocation: draft });
      updateContractorUser(updated);
      onChanged?.(updated);
      toast.success("Location changed — new requests will come from here");
      setOpen(false);
    } catch (error) {
      toast.error(error?.response?.data?.message || "Could not change your location");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        onClick={openSheet}
        title={current ? "Change your work location" : "Set your work location"}
        className={`-ml-0.5 inline-flex max-w-full items-center gap-1 rounded-md px-0.5 py-0.5 text-left text-[12px] font-semibold transition-colors ${
          current ? "text-gray-600" : "text-amber-700"
        }`}
      >
        <MapPin className={`h-3.5 w-3.5 shrink-0 ${current ? "text-orange-500" : "text-amber-600"}`} />
        <Span className="truncate">{current ? label : "Set your work location"}</Span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-gray-400" />
      </Button>

      {open ? createPortal(
        // At the document root, NOT inside the header: the header's blur would trap a fixed element in it.
        <Div className="fixed inset-0 z-[60] flex flex-col bg-slate-50" role="dialog" aria-modal="true" aria-label="Select location">
          <Header className="flex shrink-0 items-center gap-3 border-b border-gray-100 bg-white px-4 py-3">
            <Button
              type="button"
              onClick={() => setOpen(false)}
              disabled={saving}
              aria-label="Back"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-gray-100 text-gray-700"
            >
              <ArrowLeft className="h-4 w-4 stroke-[2.5]" />
            </Button>
            <Div className="min-w-0">
              <H2 className="text-[16px] font-bold leading-tight text-gray-900">Select location</H2>
              <P className="truncate text-[11.5px] text-gray-500">Choose the area you work from</P>
            </Div>
          </Header>

          <Div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
            <Div className="mx-auto max-w-lg space-y-3">
              <BaseLocationField value={draft} onChange={setDraft} disabled={saving} />
              <P className="rounded-xl bg-white px-3.5 py-3 text-[11.5px] leading-relaxed text-gray-500 ring-1 ring-gray-100">
                New site visits are offered to you when the customer is near this place. Requests you were already
                offered stay with you — only new ones follow the new location.
              </P>
            </Div>
          </Div>

          <Div className="shrink-0 border-t border-gray-100 bg-white px-4 py-3">
            <Div className="mx-auto max-w-lg">
              <Button
                type="button"
                onClick={save}
                disabled={saving}
                className="w-full rounded-xl bg-orange-500 py-3.5 text-[15px] font-bold text-white disabled:bg-gray-200 disabled:text-gray-400"
              >
                {saving ? "Saving…" : "Confirm location"}
              </Button>
            </Div>
          </Div>
        </Div>,
        document.body,
      ) : null}
    </>
  );
}
