import { Button, Div, H2, H3, H4, Label, P, Span } from "@/dom/elements";
import { Img } from "@/dom/media";
import { Input, Option, Select } from "@/dom/forms";
import { localStorage, window } from "@/dom/browser";
import React, { useEffect, useMemo, useState } from "react";
import SellerPageHeader from "@/modules/seller/components/SellerPageHeader";
import {
  Shield,
  Edit2,
  Save,
  MapPin,
  Clock3,
  Upload,
  Loader2,
  LogOut,
  Trash2,
  AlertTriangle,
  Check,
} from "@/dom/lucide";
import { sellerApi } from "@/modules/seller/services/sellerApi";
import { toast } from "@/dom/toast";
import MapPicker from "@/shared/components/MapPicker";
import { clearModuleAuth } from "@/modules/Food/utils/auth";
import { useAuth } from "@/core/context/AuthContext";
import { formatOpeningHoursAMPM } from "@/shared/utils/timeFormat";
import { isPointInZone } from "@/shared/utils/pointInZone";
import {
  parseOpeningHours,
  buildOpeningHoursLabel,
  normalizeTimeValue,
  timeOptions,
} from "@/modules/seller/utils/openingHours";

const toDateInputValue = (value) => {
  if (!value) return "";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? String(value).slice(0, 10)
    : parsed.toLocaleDateString("en-CA");
};

const profileToForm = (data = {}) => ({
  name: data.name || "",
  shopName: data.shopName || "",
  phone: data.phone || "",
  email: data.email || "",
  alternatePhone: data.shopInfo?.alternatePhone || "",
  supportEmail: data.shopInfo?.supportEmail || "",
  openingHours: data.shopInfo?.openingHours || "",
  zoneId: data.shopInfo?.zoneId ? String(data.shopInfo.zoneId) : "",
  zoneSource: data.shopInfo?.zoneSource || "",
  zoneName: data.shopInfo?.zoneName || "",
  shopImage: data.shopInfo?.shopImage || "",
  businessType: data.shopInfo?.businessType || "",
  lat: data.location?.latitude ?? data.location?.coordinates?.[1] ?? "",
  lng: data.location?.longitude ?? data.location?.coordinates?.[0] ?? "",
  address: data.address || data.location?.formattedAddress || "",
  bankName: data.bankInfo?.bankName || "",
  accountHolderName: data.bankInfo?.accountHolderName || "",
  accountNumber: data.bankInfo?.accountNumber || "",
  ifscCode: data.bankInfo?.ifscCode || "",
  accountType: data.bankInfo?.accountType || "",
  upiId: data.bankInfo?.upiId || "",
  upiQrImage: data.bankInfo?.upiQrImage || "",
  panNumber: data.documents?.panNumber || "",
  gstRegistered: data.documents?.gstRegistered === true,
  gstNumber: data.documents?.gstNumber || "",
  gstLegalName: data.documents?.gstLegalName || "",
  fssaiNumber: data.documents?.fssaiNumber || "",
  fssaiExpiry: toDateInputValue(data.documents?.fssaiExpiry),
  fssaiImage: data.documents?.fssaiImage || "",
  shopLicenseNumber: data.documents?.shopLicenseNumber || "",
  shopLicenseExpiry: toDateInputValue(data.documents?.shopLicenseExpiry),
  shopLicenseImage: data.documents?.shopLicenseImage || "",
});

const inputClass =
  "w-full px-3 py-1.5 bg-slate-50/70 border border-slate-200 rounded-lg text-xs font-normal text-slate-900 outline-none focus:bg-white focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all disabled:opacity-70";

const Field = ({ label, value, pending, proposedValue, children, editing }) => (
  <Div className="space-y-1">
    <Label className="text-xs font-medium text-slate-700 block">
      {label}
      {pending ? (
        <Span className="ml-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-600">
          Pending
        </Span>
      ) : null}
    </Label>
    {editing ? (
      children
    ) : (
      <Div className="space-y-1">
        <P className="w-full px-3 py-1.5 bg-slate-50/70 border border-slate-200 rounded-lg text-xs font-normal text-slate-900 break-words min-h-[34px] flex items-center">
          {value || "—"}
        </P>
        {pending && proposedValue ? (
          <P className="rounded-md bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 border border-amber-100">
            Requested: {proposedValue}
          </P>
        ) : null}
      </Div>
    )}
  </Div>
);

const ImageField = ({ label, url, pending, proposedUrl, editing, uploading, onSelect }) => (
  <Div className="space-y-1.5">
    <P className="text-xs font-medium text-slate-700">
      {label}
      {pending ? <Span className="ml-1.5 text-[10px] font-semibold text-amber-600">Pending</Span> : null}
    </P>
    {url ? (
      <Img src={url} alt={label} className="h-24 w-full max-w-[180px] rounded-lg border border-slate-200 object-cover" />
    ) : (
      <Div className="flex h-24 w-full max-w-[180px] items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-400">
        No image
      </Div>
    )}
    {pending && proposedUrl && proposedUrl !== url ? (
      <Div className="space-y-1">
        <P className="text-[10px] font-semibold uppercase tracking-wider text-amber-700">Requested image</P>
        <Img src={proposedUrl} alt={`${label} pending`} className="h-20 w-full max-w-[140px] rounded-lg border border-amber-200 object-cover" />
      </Div>
    ) : null}
    {editing ? (
      <Label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-[11px] font-semibold text-white transition-colors">
        {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
        {uploading ? "Uploading…" : "Replace"}
        <Input type="file" accept="image/*" className="hidden" disabled={uploading} onChange={onSelect} />
      </Label>
    ) : null}
  </Div>
);

const SellerProfile = () => {
  const { logout } = useAuth();
  const [profile, setProfile] = useState(null);
  const [formData, setFormData] = useState(profileToForm());
  const [isEditing, setIsEditing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isMapOpen, setIsMapOpen] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [uploadingImageKey, setUploadingImageKey] = useState(null);
  const [zones, setZones] = useState([]);
  const [zonesLoading, setZonesLoading] = useState(true);
  const [zoneLocked, setZoneLocked] = useState(false);
  const [hoursDraft, setHoursDraft] = useState({ openingTime: "", closingTime: "" });
  const [isSavingHours, setIsSavingHours] = useState(false);

  const hasPendingUpdate = profile?.hasPendingProfileUpdate === true;
  const proposed = profile?.pendingProfileChanges?.proposed || {};

  const pendingField = (path, liveValue) => {
    const parts = String(path).split(".");
    let node = proposed;
    for (const part of parts) {
      if (!node || typeof node !== "object") {
        return { liveValue, pending: false, proposedValue: null };
      }
      node = node[part];
    }
    if (node === undefined || node === null || node === "") {
      return { liveValue, pending: false, proposedValue: null };
    }
    if (path === "location" && typeof node === "object") {
      return {
        liveValue,
        pending: true,
        proposedValue: node.formattedAddress || node.address || "",
      };
    }
    return { liveValue, pending: true, proposedValue: node };
  };

  const fetchProfile = async () => {
    const sellerToken = localStorage.getItem("auth_seller");
    if (!sellerToken) {
      setIsLoading(false);
      return;
    }
    try {
      const response = await sellerApi.getProfile();
      const data = response.data.result;
      setProfile(data);
      setFormData(profileToForm(data));
      setHoursDraft(parseOpeningHours(data?.shopInfo?.openingHours || ""));
    } catch (error) {
      if (error?.response?.status !== 401) toast.error("Failed to fetch profile");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  useEffect(() => {
    const loadZones = async () => {
      try {
        setZonesLoading(true);
        const response = await sellerApi.getSellerZones();
        const payload = response?.data?.result || response?.data?.data || {};
        const quickZones = Array.isArray(payload?.zones) ? payload.zones : [];
        setZoneLocked(payload?.locked === true || payload?.isAdminHub === true);
        setZones(
          quickZones.map((zone) => ({
            ...zone,
            source: "quick",
            label: zone?.name || zone?.zoneName || zone?.serviceLocation || "Quick Zone",
          })),
        );
      } catch {
        setZones([]);
        setZoneLocked(false);
      } finally {
        setZonesLoading(false);
      }
    };
    loadZones();
  }, []);

  const selectedZone = useMemo(
    () =>
      zones.find(
        (zone) =>
          String(zone?._id || zone?.id || "") === String(formData.zoneId || "") &&
          String(zone?.source || "") === String(formData.zoneSource || ""),
      ) || null,
    [formData.zoneId, formData.zoneSource, zones],
  );

  const updateField = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleZoneChange = (value) => {
    if (zoneLocked || profile?.isAdminHub === true) return;
    const [zoneSource, zoneId] = value.split(":");
    const nextZone =
      zones.find(
        (zone) =>
          String(zone?._id || zone?.id || "") === String(zoneId || "") &&
          String(zone?.source || "") === String(zoneSource || ""),
      ) || null;
    setFormData((prev) => ({
      ...prev,
      zoneSource: zoneSource || "",
      zoneId: zoneId || "",
      zoneName: nextZone?.label || "",
      lat: "",
      lng: "",
      address: "",
    }));
  };

  const handleImageSelect = async (fieldKey, file) => {
    if (!file) return;
    setUploadingImageKey(fieldKey);
    try {
      const payload = new FormData();
      payload.append(fieldKey, file);
      const response = await sellerApi.updateProfile(payload);
      const result = response?.data?.result || {};
      await fetchProfile();
      toast.success(
        result?.hasPendingProfileUpdate
          ? "Image submitted for admin review"
          : "Image saved",
      );
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to upload image");
    } finally {
      setUploadingImageKey(null);
    }
  };

  const handleOpeningHoursChange = (key, value) => {
    setHoursDraft((prev) => ({ ...prev, [key]: normalizeTimeValue(value) }));
  };

  const handleSaveOpeningHours = async () => {
    if (!hoursDraft.openingTime || !hoursDraft.closingTime) {
      toast.error("Select both opening and closing time");
      return;
    }
    const openingHoursLabel = buildOpeningHoursLabel(
      hoursDraft.openingTime,
      hoursDraft.closingTime,
    );
    setIsSavingHours(true);
    try {
      updateField("openingHours", openingHoursLabel);
      const response = await sellerApi.updateProfile({ openingHours: openingHoursLabel });
      const result = response?.data?.result || {};
      setProfile(result);
      setFormData(profileToForm(result));
      setHoursDraft(parseOpeningHours(result?.shopInfo?.openingHours || openingHoursLabel));
      toast.success(
        result?.hasPendingProfileUpdate
          ? "Opening hours submitted for admin review"
          : "Opening hours saved",
      );
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to save opening hours");
    } finally {
      setIsSavingHours(false);
    }
  };

  const handleLocationSelect = async (location) => {
    if (
      selectedZone?.coordinates?.length >= 3 &&
      !isPointInZone(location.lat, location.lng, selectedZone.coordinates)
    ) {
      toast.error(
        `Store location must be inside ${selectedZone.label}. Pin your shop within the selected zone.`,
      );
      return;
    }
    const next = {
      lat: location.lat,
      lng: location.lng,
      address: location.address || location.formattedAddress || "",
    };
    setFormData((prev) => ({ ...prev, ...next }));
    try {
      await sellerApi.updateProfile(next);
      toast.success("Location change submitted for admin review");
      await fetchProfile();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to update location");
      await fetchProfile();
    }
  };

  const handleSubmit = async () => {
    if (!formData.zoneId) {
      toast.error("Please select a service zone");
      return;
    }
    if (formData.lat && formData.lng && selectedZone?.coordinates?.length >= 3) {
      if (!isPointInZone(formData.lat, formData.lng, selectedZone.coordinates)) {
        toast.error(
          `Store location must be inside ${selectedZone.label}. Update your map pin.`,
        );
        return;
      }
    }

    setIsSaving(true);
    try {
      const payload = new FormData();
      Object.entries(formData).forEach(([key, value]) => {
        if (["lat", "lng", "address", "businessType"].includes(key)) return;
        payload.append(key, typeof value === "boolean" ? String(value) : String(value ?? ""));
      });
      if (formData.lat !== "" && formData.lng !== "") {
        payload.append("lat", String(formData.lat));
        payload.append("lng", String(formData.lng));
        payload.append("address", formData.address || "");
      }

      const response = await sellerApi.updateProfile(payload);
      const result = response?.data?.result || {};
      setProfile(result);
      setFormData(profileToForm(result));
      setHoursDraft(parseOpeningHours(result?.shopInfo?.openingHours || ""));
      setIsEditing(false);
      toast.success(
        result?.hasPendingProfileUpdate
          ? "Changes submitted for admin approval"
          : "Profile updated successfully",
      );
      await fetchProfile();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to update profile");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    try {
      await sellerApi.deleteAccount();
      clearModuleAuth("seller");
      toast.success("Account deleted successfully");
      window.location.href = "/seller/auth";
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to delete account");
    } finally {
      setIsDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  const initialLocation = useMemo(
    () =>
      formData.lat !== "" && formData.lng !== ""
        ? { lat: Number(formData.lat), lng: Number(formData.lng) }
        : null,
    [formData.lat, formData.lng],
  );

  const openingHoursPreview =
    buildOpeningHoursLabel(hoursDraft.openingTime, hoursDraft.closingTime) ||
    formData.openingHours ||
    "Not set";

  const displayShopImage = formData.shopImage || profile?.shopInfo?.shopImage || "";
  const pendingShopImage = pendingField("shopInfo.shopImage", displayShopImage);

  if (isLoading) {
    return (
      <Div className="flex items-center justify-center min-h-[400px]">
        <Div className="animate-spin rounded-full h-8 w-8 border-b-2 border-slate-900" />
      </Div>
    );
  }

  return (
    <Div className="space-y-4 px-3.5 max-w-5xl mx-auto w-full pb-20">
      <SellerPageHeader
        title="Seller Profile"
        description="Manage your store details, documents, banking, and location."
      />

      <Div className="rounded-xl border border-slate-200/80 bg-gradient-to-r from-rose-50/70 via-white to-amber-50/60 p-3 shadow-xs flex items-center justify-between gap-3">
        <Div className="flex items-center gap-3 min-w-0">
          <Div className="h-12 w-12 rounded-full overflow-hidden bg-rose-500 text-white font-semibold text-base flex items-center justify-center shadow-xs border-2 border-white shrink-0">
            {displayShopImage ? (
              <Img src={displayShopImage} alt="Shop" className="h-full w-full object-cover" />
            ) : (
              <Span>{profile?.name?.charAt(0)?.toUpperCase() || "S"}</Span>
            )}
          </Div>
          <Div className="min-w-0 flex-1">
            <Div className="flex items-center gap-1.5 flex-wrap">
              <H2 className="text-sm font-semibold text-[#1c1c1e] tracking-tight truncate">
                {profile?.shopName || profile?.name || "Merchant Store"}
              </H2>
              <Span className="px-1.5 py-0.5 bg-rose-100/80 text-rose-700 text-[10px] font-medium uppercase rounded border border-rose-200/60">
                {formData.businessType || "Seller"}
              </Span>
              {formData.zoneName ? (
                <Span className="px-1.5 py-0.5 bg-primary/5 text-primary text-[10px] font-medium rounded border border-primary/20/60 truncate max-w-[140px]">
                  {formData.zoneName}
                </Span>
              ) : null}
              {(profile?.zoneTypeLabel ||
                profile?.zoneType ||
                selectedZone?.zoneType) && (
                <Span
                  className={`px-1.5 py-0.5 text-[10px] font-semibold uppercase rounded border ${
                    String(profile?.zoneType || selectedZone?.zoneType || "") ===
                    "single_vendor"
                      ? "bg-violet-50 text-violet-700 border-violet-200"
                      : "bg-sky-50 text-sky-700 border-sky-200"
                  }`}
                >
                  {profile?.zoneTypeLabel ||
                    (String(profile?.zoneType || selectedZone?.zoneType || "") ===
                    "single_vendor"
                      ? "Single Vendor"
                      : "Multi Vendor")}
                </Span>
              )}
            </Div>
            <P className="text-xs text-slate-500 font-normal truncate mt-0.5">
              {profile?.name || "Seller"}
            </P>
          </Div>
        </Div>
        <Div className="shrink-0">
          {!isEditing ? (
            <Button
              type="button"
              onClick={() => setIsEditing(true)}
              className="flex items-center gap-1 px-3 py-1.5 bg-white text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold shadow-xs transition-all"
            >
              <Edit2 className="h-3.5 w-3.5 text-slate-500" />
              <Span>Edit</Span>
            </Button>
          ) : (
            <Div className="flex items-center gap-1.5">
              <Button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setFormData(profileToForm(profile));
                  setHoursDraft(parseOpeningHours(profile?.shopInfo?.openingHours || ""));
                }}
                className="px-2.5 py-1.5 bg-white text-slate-600 border border-slate-200 rounded-lg text-xs font-medium"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleSubmit}
                disabled={isSaving || Boolean(uploadingImageKey)}
                className="px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-semibold flex items-center gap-1 shadow-xs disabled:opacity-70"
              >
                <Save className="h-3.5 w-3.5" />
                {isSaving ? "Saving..." : "Save"}
              </Button>
            </Div>
          )}
        </Div>
      </Div>

      {hasPendingUpdate ? (
        <Div className="rounded-xl border border-amber-200/70 bg-amber-50/80 p-3 flex items-start gap-2.5">
          <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <Div>
            <P className="text-xs font-semibold text-amber-900">Changes pending admin approval</P>
            <P className="mt-0.5 text-[11px] font-normal text-amber-800 leading-normal">
              Customers still see your approved details until admin reviews the updates.
            </P>
          </Div>
        </Div>
      ) : null}

      <Div className="grid grid-cols-1 gap-3.5">
        <Div className="space-y-3.5">
          <Div className="p-3.5 rounded-xl border border-slate-200/80 bg-white shadow-xs">
            <H3 className="text-xs font-semibold text-[#1c1c1e] tracking-tight mb-3 pb-2 border-b border-slate-100">
              Store details
            </H3>
            <Div className="grid grid-cols-1 gap-3">
              {[
                ["name", "Owner name"],
                ["shopName", "Shop name"],
                ["phone", "Primary phone"],
                ["email", "Email"],
                ["alternatePhone", "Alternate phone"],
                ["supportEmail", "Support email"],
              ].map(([key, label]) => {
                const pathName = key === "alternatePhone" || key === "supportEmail" ? `shopInfo.${key}` : key;
                const display = pendingField(pathName, formData[key]);
                return (
                  <Field
                    key={key}
                    label={label}
                    value={display.liveValue}
                    proposedValue={display.proposedValue}
                    pending={display.pending}
                    editing={isEditing}
                  >
                    <Input
                      value={formData[key] || ""}
                      onChange={(e) => updateField(key, e.target.value)}
                      disabled={key === "phone"}
                      className={inputClass}
                    />
                  </Field>
                );
              })}

              <Field
                label="Service zone"
                value={formData.zoneName || "—"}
                proposedValue={pendingField("shopInfo.zoneName", formData.zoneName).proposedValue}
                pending={pendingField("shopInfo.zoneName", formData.zoneName).pending}
                editing={isEditing}
              >
                <Select
                  value={`${formData.zoneSource}:${formData.zoneId}`}
                  onChange={(e) => handleZoneChange(e.target.value)}
                  disabled={zonesLoading || !isEditing || zoneLocked || profile?.isAdminHub === true}
                  className={inputClass}
                >
                  <Option value=":">{zonesLoading ? "Loading zones…" : "Select a service zone"}</Option>
                  {zones.map((zone) => {
                    const zoneId = String(zone?._id || zone?.id || "");
                    const zoneSource = String(zone?.source || "");
                    return (
                      <Option key={`${zoneSource}-${zoneId}`} value={`${zoneSource}:${zoneId}`}>
                        {zone.label}
                      </Option>
                    );
                  })}
                </Select>
                {(zoneLocked || profile?.isAdminHub === true) && (
                  <P className="mt-1 text-[11px] font-medium text-slate-500">
                    Admin Hub zone is fixed by admin and cannot be changed.
                  </P>
                )}
              </Field>

              <Field
                label="Zone type"
                value={
                  profile?.zoneTypeLabel ||
                  (String(profile?.zoneType || selectedZone?.zoneType || "") === "single_vendor"
                    ? "Single Vendor"
                    : String(profile?.zoneType || selectedZone?.zoneType || "") === "multi_vendor"
                      ? "Multi Vendor"
                      : "—")
                }
                editing={false}
              />

              <Field label="Business type" value={formData.businessType} editing={false} />
            </Div>

            <Div className="mt-3 pt-3 border-t border-slate-100">
              <ImageField
                label="Shop photo"
                url={displayShopImage}
                proposedUrl={pendingShopImage.proposedValue}
                pending={pendingShopImage.pending}
                editing={isEditing}
                uploading={uploadingImageKey === "shopImage"}
                onSelect={(e) => handleImageSelect("shopImage", e.target.files?.[0])}
              />
            </Div>
          </Div>

          <Div className="p-3.5 rounded-xl border border-slate-200/80 bg-white shadow-xs space-y-3">
            <Div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <H3 className="text-xs font-semibold text-[#1c1c1e] tracking-tight">Opening hours</H3>
              <Span className="rounded-md bg-slate-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 border border-slate-100">
                {isEditing
                  ? openingHoursPreview
                  : formatOpeningHoursAMPM(formData.openingHours) || formData.openingHours || "Not set"}
              </Span>
            </Div>
            {!isEditing && pendingField("shopInfo.openingHours", formData.openingHours).pending ? (
              <P className="rounded-md bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 border border-amber-100">
                Requested:{" "}
                {formatOpeningHoursAMPM(pendingField("shopInfo.openingHours", formData.openingHours).proposedValue) ||
                  pendingField("shopInfo.openingHours", formData.openingHours).proposedValue}
              </P>
            ) : null}
            {isEditing ? (
              <>
                <Div className="grid gap-3">
                  <Label className="space-y-1">
                    <Span className="text-xs font-medium text-slate-700">Opens at</Span>
                    <Select
                      className={inputClass}
                      value={hoursDraft.openingTime}
                      onChange={(e) => handleOpeningHoursChange("openingTime", e.target.value)}
                    >
                      <Option value="">Select opening time</Option>
                      {timeOptions.map((time) => (
                        <Option key={time.value} value={time.value}>{time.label}</Option>
                      ))}
                    </Select>
                  </Label>
                  <Label className="space-y-1">
                    <Span className="text-xs font-medium text-slate-700">Closes at</Span>
                    <Select
                      className={inputClass}
                      value={hoursDraft.closingTime}
                      onChange={(e) => handleOpeningHoursChange("closingTime", e.target.value)}
                    >
                      <Option value="">Select closing time</Option>
                      {timeOptions.map((time) => (
                        <Option key={time.value} value={time.value}>{time.label}</Option>
                      ))}
                    </Select>
                  </Label>
                </Div>
                <Div className="flex justify-end">
                  <Button
                    type="button"
                    onClick={handleSaveOpeningHours}
                    disabled={isSavingHours}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-70"
                  >
                    {isSavingHours ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                    {isSavingHours ? "Saving…" : "Save hours"}
                  </Button>
                </Div>
              </>
            ) : null}
          </Div>

          <Div className="p-3.5 rounded-xl border border-slate-200/80 bg-white shadow-xs space-y-3">
            <Div className="flex justify-between items-center pb-2 border-b border-slate-100">
              <H3 className="text-xs font-semibold text-[#1c1c1e] tracking-tight">Store location</H3>
              {isEditing ? (
                <Button
                  type="button"
                  onClick={() => {
                    if (!selectedZone) {
                      toast.error("Select a service zone before pinning your store");
                      return;
                    }
                    setIsMapOpen(true);
                  }}
                  disabled={!selectedZone}
                  className="bg-white text-slate-700 border border-slate-200 rounded-md px-3 py-1.5 text-xs font-medium shadow-xs disabled:opacity-60"
                >
                  {formData.lat !== "" && formData.lng !== "" ? "Change pin" : "Pick on map"}
                </Button>
              ) : null}
            </Div>

            {selectedZone ? (
              <Div className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2">
                <P className="text-[10px] font-semibold uppercase tracking-wider text-primary">Selected zone</P>
                <P className="mt-0.5 text-xs font-semibold text-red-900">{selectedZone.label}</P>
              </Div>
            ) : null}

            <Div className="bg-slate-50/70 p-3 rounded-lg border border-slate-200/60 space-y-3">
              <Div className="flex items-center gap-3 min-w-0">
                <Div
                  className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${
                    formData.lat !== "" && formData.lng !== ""
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-white text-slate-400 border border-slate-200"
                  }`}
                >
                  <MapPin className="h-4 w-4" />
                </Div>
                <Div className="min-w-0">
                  <P className="text-xs font-semibold text-[#1c1c1e] truncate">
                    {formData.lat !== "" && formData.lng !== "" ? "Store location pin set" : "Location not defined"}
                  </P>
                  <P className="text-[11px] text-slate-500 font-normal truncate mt-0.5">
                    {formData.address || "Mark your shop on the map for delivery accuracy."}
                  </P>
                </Div>
              </Div>
              {pendingField("location", formData.address).pending ? (
                <P className="rounded-md bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 border border-amber-100">
                  Requested: {pendingField("location", formData.address).proposedValue}
                </P>
              ) : null}
              {formData.lat !== "" && formData.lng !== "" ? (
                <Div className="pt-2.5 border-t border-slate-200/60 flex flex-wrap gap-4 text-xs">
                  <Div>
                    <Span className="text-[10px] font-medium text-slate-500 uppercase block">Latitude</Span>
                    <Span className="font-semibold text-slate-800 tabular-nums">{Number(formData.lat).toFixed(6)}</Span>
                  </Div>
                  <Div>
                    <Span className="text-[10px] font-medium text-slate-500 uppercase block">Longitude</Span>
                    <Span className="font-semibold text-slate-800 tabular-nums">{Number(formData.lng).toFixed(6)}</Span>
                  </Div>
                </Div>
              ) : null}
            </Div>

            <Div className="flex items-start gap-2 p-2.5 bg-amber-50/80 rounded-lg border border-amber-200/60">
              <Shield className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <P className="text-[11px] text-amber-800 font-normal leading-normal">
                Pin must stay inside your selected service zone. Place the marker at your physical storefront.
              </P>
            </Div>
          </Div>

          <Div className="p-3.5 rounded-xl border border-slate-200/80 bg-white shadow-xs">
            <H3 className="text-xs font-semibold text-[#1c1c1e] tracking-tight mb-3 pb-2 border-b border-slate-100">
              Compliance
            </H3>
            <Div className="grid grid-cols-1 gap-3">
              {[
                ["panNumber", "PAN number"],
                ["gstNumber", "GST number"],
                ["gstLegalName", "GST legal name"],
                ["fssaiNumber", "FSSAI number"],
                ["fssaiExpiry", "FSSAI expiry"],
                ["shopLicenseNumber", "Shop license"],
                ["shopLicenseExpiry", "Shop license expiry"],
              ].map(([key, label]) => {
                const display = pendingField(`documents.${key}`, formData[key]);
                return (
                  <Field
                    key={key}
                    label={label}
                    value={display.liveValue}
                    proposedValue={display.proposedValue}
                    pending={display.pending}
                    editing={isEditing}
                  >
                    <Input
                      type={String(key).includes("Expiry") ? "date" : "text"}
                      value={formData[key] || ""}
                      onChange={(e) => updateField(key, e.target.value)}
                      className={inputClass}
                    />
                  </Field>
                );
              })}
            </Div>
            <Div className="mt-3 pt-3 border-t border-slate-100 grid gap-3">
              <ImageField
                label="FSSAI image"
                url={formData.fssaiImage}
                proposedUrl={pendingField("documents.fssaiImage", formData.fssaiImage).proposedValue}
                pending={pendingField("documents.fssaiImage", formData.fssaiImage).pending}
                editing={isEditing}
                uploading={uploadingImageKey === "fssaiImage"}
                onSelect={(e) => handleImageSelect("fssaiImage", e.target.files?.[0])}
              />
              <ImageField
                label="Shop license image"
                url={formData.shopLicenseImage}
                proposedUrl={pendingField("documents.shopLicenseImage", formData.shopLicenseImage).proposedValue}
                pending={pendingField("documents.shopLicenseImage", formData.shopLicenseImage).pending}
                editing={isEditing}
                uploading={uploadingImageKey === "shopLicenseImage"}
                onSelect={(e) => handleImageSelect("shopLicenseImage", e.target.files?.[0])}
              />
            </Div>
          </Div>

          <Div className="p-3.5 rounded-xl border border-slate-200/80 bg-white shadow-xs">
            <H3 className="text-xs font-semibold text-[#1c1c1e] tracking-tight mb-3 pb-2 border-b border-slate-100">
              Bank & UPI
            </H3>
            <Div className="grid grid-cols-1 gap-3">
              {[
                ["bankName", "Bank name"],
                ["accountHolderName", "Account holder"],
                ["accountNumber", "Account number"],
                ["ifscCode", "IFSC code"],
                ["accountType", "Account type"],
                ["upiId", "UPI ID"],
              ].map(([key, label]) => {
                const display = pendingField(`bankInfo.${key}`, formData[key]);
                return (
                  <Field
                    key={key}
                    label={label}
                    value={display.liveValue}
                    proposedValue={display.proposedValue}
                    pending={display.pending}
                    editing={isEditing}
                  >
                    <Input
                      value={formData[key] || ""}
                      onChange={(e) => updateField(key, e.target.value)}
                      className={inputClass}
                    />
                  </Field>
                );
              })}
            </Div>
            <Div className="mt-3 pt-3 border-t border-slate-100">
              <ImageField
                label="UPI QR image"
                url={formData.upiQrImage}
                proposedUrl={pendingField("bankInfo.upiQrImage", formData.upiQrImage).proposedValue}
                pending={pendingField("bankInfo.upiQrImage", formData.upiQrImage).pending}
                editing={isEditing}
                uploading={uploadingImageKey === "upiQrImage"}
                onSelect={(e) => handleImageSelect("upiQrImage", e.target.files?.[0])}
              />
            </Div>
          </Div>
        </Div>

        <Div className="space-y-3.5">
          <Div className="p-3.5 rounded-xl border border-amber-200/70 bg-[#FFFDF5] shadow-xs space-y-3">
            <H4 className="text-xs font-semibold text-amber-900 pb-2 border-b border-amber-200/60">
              Security & Trust
            </H4>
            <Div className="flex items-center gap-2.5">
              <Div className="h-8 w-8 rounded-lg bg-amber-100/80 flex items-center justify-center shrink-0">
                <Shield className="h-4 w-4 text-amber-700" />
              </Div>
              <Div>
                <P className="text-xs font-semibold text-[#1c1c1e]">Verified seller account</P>
                <P className="text-[11px] text-slate-500">Keep docs and bank details up to date.</P>
              </Div>
            </Div>
          </Div>

          <Div className="p-3.5 rounded-xl border border-slate-200/80 bg-white shadow-xs space-y-3">
            <H4 className="text-xs font-semibold text-[#1c1c1e] pb-2 border-b border-slate-100">Account</H4>
            <Button
              type="button"
              onClick={logout}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 bg-white text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold shadow-xs"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </Button>
            <Button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 bg-rose-50 text-rose-600 border border-rose-200 rounded-lg text-xs font-semibold"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete account
            </Button>
          </Div>
        </Div>
      </Div>

      {showDeleteConfirm ? (
        <Div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 px-4 backdrop-blur-xs">
          <Div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-2xl border border-slate-200">
            <Div className="mb-2 flex items-center gap-2.5 text-rose-600">
              <AlertTriangle className="h-5 w-5" />
              <H3 className="text-sm font-semibold text-[#1c1c1e]">Delete seller account?</H3>
            </Div>
            <P className="text-xs font-normal text-slate-500 leading-relaxed">
              This disables your shop and catalog listings. Transaction records remain archived.
            </P>
            <Div className="mt-4 flex gap-2">
              <Button
                type="button"
                className="flex-1 px-3 py-1.5 bg-white text-slate-600 border border-slate-200 rounded-lg text-xs font-medium"
                onClick={() => setShowDeleteConfirm(false)}
                disabled={isDeleting}
              >
                Keep it
              </Button>
              <Button
                type="button"
                className="flex-1 px-3 py-1.5 bg-rose-600 text-white rounded-lg text-xs font-semibold disabled:opacity-70"
                onClick={handleDeleteAccount}
                disabled={isDeleting}
              >
                {isDeleting ? "Deleting…" : "Yes, delete"}
              </Button>
            </Div>
          </Div>
        </Div>
      ) : null}

      {isMapOpen ? (
        <MapPicker
          isOpen={isMapOpen}
          onClose={() => setIsMapOpen(false)}
          onConfirm={handleLocationSelect}
          initialLocation={initialLocation}
          zoneCoordinates={selectedZone?.coordinates || []}
          zoneLabel={selectedZone?.label || formData.zoneName || ""}
        />
      ) : null}
    </Div>
  );
}

export default SellerProfile;
