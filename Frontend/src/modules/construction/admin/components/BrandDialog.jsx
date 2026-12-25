import { useEffect, useState } from "react";
import { toast } from "sonner";
import Button from "@/shared/components/ui/Button";
import Input from "@/shared/components/ui/Input";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import MediaUploadField from "@/shared/components/MediaUploadField";
import constructionAdminApi from "../services/adminApi";
import SelectBox from "./SelectBox";
import { CN_ADMIN_SELECT_CLASS, CN_DIALOG_CONTENT_CLASS } from "../utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

/**
 * Add or edit a brand: its name and its logo. Used by the Brands page and, as a quick "New brand",
 * from inside the material form, so an admin never has to leave one screen to create the other.
 *
 *   brand     the brand being edited, or null to create one
 *   onSaved   (brand) => void   called with the saved brand
 */
export default function BrandDialog({ open, brand, onClose, onSaved, initialName = "" }) {
  const [name, setName] = useState("");
  const [logo, setLogo] = useState("");
  const [status, setStatus] = useState("active");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(brand?.name || initialName);
    setLogo(brand?.logo || "");
    setStatus(brand?.status || "active");
    setError("");
  }, [open, brand, initialName]);

  const save = async () => {
    if (!name.trim()) {
      setError("Brand name is required");
      return;
    }
    setSaving(true);
    try {
      const body = { name: name.trim(), logo, status };
      const saved = brand
        ? await constructionAdminApi.updateBrand(brand._id, body)
        : await constructionAdminApi.createBrand(body);
      toast.success(brand ? "Brand updated" : "Brand created");
      onSaved?.(saved);
    } catch (err) {
      const message = errorMessage(err, "Could not save the brand");
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className={`${CN_DIALOG_CONTENT_CLASS} max-w-md`}>
        <DialogHeader className="shrink-0 border-b border-gray-100 px-4 py-3.5 pr-12 text-left sm:px-5">
          <DialogTitle className="text-base">{brand ? "Edit brand" : "New brand"}</DialogTitle>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          <Input
            label={<>Brand name<span className="ml-0.5 text-red-500">*</span></>}
            placeholder="e.g. UltraTech"
            value={name}
            error={error}
            onChange={(e) => { setName(e.target.value); setError(""); }}
            disabled={saving}
            autoFocus
          />
          <MediaUploadField
            label="Logo"
            helperText="Optional. A square image works best; shown on the material cards."
            value={logo}
            onChange={setLogo}
            folder="construction/brands"
            accept="image/jpeg,image/png,image/webp"
            disabled={saving}
          />
          <label className="block text-sm">
            <span className="mb-1.5 block text-sm font-medium text-gray-700">Status</span>
            <SelectBox className={CN_ADMIN_SELECT_CLASS} value={status} onChange={(e) => setStatus(e.target.value)} disabled={saving}>
              <option value="active" dot="bg-emerald-500" hint="Can be picked for materials; shown to customers">Active</option>
              <option value="inactive" dot="bg-gray-400" hint="Cannot be picked; its name and logo are hidden from customers">Inactive</option>
            </SelectBox>
          </label>
        </div>
        <DialogFooter className="shrink-0 gap-2 border-t border-gray-100 px-4 py-3 sm:px-5">
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button isLoading={saving} onClick={save}>{brand ? "Save changes" : "Create brand"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
