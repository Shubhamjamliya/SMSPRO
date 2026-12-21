// @native
import { Button as ElButton, Div, H2, H3, Label, P, Span } from "@/dom/elements";
import { Img } from "@/dom/media";
import { Event, FileReader, localStorage, navigator, objectUrl, revokeUrl, sessionStorage, window } from "@/dom/browser";
import { Form, Input as ElInput } from "@/dom/forms";
import { WEB_ORIGIN } from "@/config"
import { useState, useEffect, useRef, useMemo } from "react"
import { useNavigate, useSearchParams } from "@/dom/router"
import { motion, AnimatePresence } from "@/dom/motion"
import {
  User, UserPen, ShieldCheck, Gift,
  Edit, Trash2, Phone, Mail, LogOut,
  Eye, X,
  Settings, HelpCircle, FileText, Lock, Globe,
  Share2, Users, Wallet, CircleCheck, Clock3, CircleX, Loader2, ChevronRight, Upload,
} from "@/dom/lucide"
import { Button } from "@/modules/Food/components/ui/button"
import { Input } from "@/modules/Food/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/modules/Food/components/ui/dialog"
import { restaurantAPI } from "@/services/api"
import { clearModuleAuth, getCurrentUser } from "@/modules/Food/utils/auth"
import { ImageSourcePicker } from "@/modules/Food/components/ImageSourcePicker"
import { isFlutterBridgeAvailable } from "@/modules/Food/utils/imageUploadUtils"
import OptimizedImage from "@/modules/Food/components/OptimizedImage"
import { useCompanyName } from "@/modules/Food/hooks/useCompanyName"
import { toast } from "@/dom/toast"
import RestaurantPageShell from "@/modules/Food/components/restaurant/RestaurantPageShell"

const debugLog = (...args) => {}
const debugError = (...args) => {}

const TABS = [
  { id: "profile",  label: "Profile",      icon: User        },
  { id: "owner",    label: "Edit Owner",    icon: UserPen     },
  { id: "fssai",    label: "FSSAI",         icon: ShieldCheck },
  { id: "refer",    label: "Refer & Earn",  icon: Gift        },
]

const statusMeta = {
  credited: { label: "Credited",         icon: CircleCheck, bg: "bg-green-50", text: "text-green-700" },
  pending:  { label: "Pending Approval", icon: Clock3,       bg: "bg-amber-50", text: "text-amber-700" },
  rejected: { label: "Rejected",         icon: CircleX,      bg: "bg-red-50",     text: "text-red-700"     },
}

/* ═══════════════════════════════════════════════════════════════════
   TAB 1 — Profile
═══════════════════════════════════════════════════════════════════ */
function ProfileTab({ restaurantData, loadingRestaurant, onLogout, isLoggingOut }) {
  const navigate = useNavigate()

  const userData = useMemo(() => {
    const session = getCurrentUser("restaurant")
    if (session?.name && session?.role) {
      return {
        name: session.name,
        phone: session.phone || restaurantData?.ownerPhone || restaurantData?.phone || "",
        email: session.email || restaurantData?.ownerEmail || restaurantData?.email || "",
        role: session.role.toUpperCase(),
        profileImage: session.profileImage || restaurantData?.profileImage,
      }
    }
    if (restaurantData) {
      return {
        name: restaurantData.ownerName || restaurantData.name || "Restaurant Owner",
        phone: restaurantData.ownerPhone || restaurantData.phone || "",
        email: restaurantData.ownerEmail || restaurantData.email || "",
        role: "OWNER",
        profileImage: restaurantData.profileImage,
      }
    }
    return { name: loadingRestaurant ? "Loading…" : "Restaurant Owner", phone: "", email: "", role: "OWNER" }
  }, [restaurantData, loadingRestaurant])

  const menuGroups = [
    {
      title: "Account",
      items: [
        { icon: Settings,  label: "Settings",          route: "/food/restaurant/onboarding?step=1" },
        { icon: Globe,     label: "Language",           value: "English", route: null },
      ]
    },
    {
      title: "Help & Legal",
      items: [
        { icon: HelpCircle, label: "Help Centre",        route: "/food/restaurant/help-centre/support" },
        { icon: FileText,   label: "Terms & Conditions", route: "/food/restaurant/terms" },
        { icon: Lock,       label: "Privacy Policy",     route: "#" },
      ]
    }
  ]

  return (
    <Div className="py-5 space-y-4">
      {/* Profile card */}
      <Div className="bg-white rounded-2xl border border-gray-100 p-5">
        <Div className="flex items-center gap-4">
          <Div className="relative flex-shrink-0">
            <Div className="w-16 h-16 rounded-2xl bg-gray-100 overflow-hidden flex items-center justify-center">
              {userData.profileImage?.url ? (
                <Img src={userData.profileImage.url} alt={userData.name} className="w-full h-full object-cover" />
              ) : (
                <User className="w-8 h-8 text-gray-300" strokeWidth={1.5} />
              )}
            </Div>
            <ElButton
              onClick={() => navigate("/food/restaurant/onboarding?step=1")}
              className="absolute -bottom-1 -right-1 w-7 h-7 bg-orange-500 rounded-full flex items-center justify-center shadow-sm"
            >
              <Edit className="w-3.5 h-3.5 text-white" strokeWidth={2.5} />
            </ElButton>
          </Div>
          <Div className="flex-1 min-w-0">
            <H2 className="text-base font-bold text-gray-900 truncate">{userData.name}</H2>
            <Div className="flex items-center gap-1.5 mt-1 mb-2">
              <ShieldCheck className="w-3.5 h-3.5 text-orange-500" strokeWidth={2} />
              <Span className="text-[11px] font-bold text-orange-500 uppercase tracking-wider">{userData.role}</Span>
            </Div>
            <Div className="space-y-0.5">
              {userData.phone && (
                <Div className="flex items-center gap-1.5">
                  <Phone className="w-3 h-3 text-gray-400 flex-shrink-0" />
                  <Span className="text-xs text-gray-500">{userData.phone}</Span>
                </Div>
              )}
              {userData.email && (
                <Div className="flex items-center gap-1.5">
                  <Mail className="w-3 h-3 text-gray-400 flex-shrink-0" />
                  <Span className="text-xs text-gray-500 truncate">{userData.email}</Span>
                </Div>
              )}
            </Div>
          </Div>
        </Div>
      </Div>

      {/* Menu groups */}
      {menuGroups.map((group) => (
        <Div key={group.title} className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <P className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-4 pt-3 pb-2">{group.title}</P>
          {group.items.map((item, idx, arr) => (
            <ElButton
              key={idx}
              onClick={() => item.route && navigate(item.route)}
              className={`w-full flex items-center gap-3 px-4 py-3.5 transition-colors text-left ${idx < arr.length - 1 ? "border-b border-gray-50" : ""}`}
            >
              <Div className="w-9 h-9 rounded-xl bg-gray-100 flex items-center justify-center flex-shrink-0">
                <item.icon className="w-4 h-4 text-gray-600" strokeWidth={2} />
              </Div>
              <Span className="flex-1 text-sm font-semibold text-gray-800">{item.label}</Span>
              {item.value && <Span className="text-xs text-gray-400">{item.value}</Span>}
              <ChevronRight className="w-4 h-4 text-gray-300 flex-shrink-0" />
            </ElButton>
          ))}
        </Div>
      ))}

      {/* Logout */}
      <ElButton
        onClick={onLogout}
        disabled={isLoggingOut}
        className="w-full flex items-center justify-center gap-2.5 bg-red-50 text-red-600 font-bold py-4 rounded-2xl border border-red-100 transition-colors disabled:opacity-60"
      >
        <LogOut style={{ width: 18, height: 18 }} strokeWidth={2} />
        {isLoggingOut ? "Logging out…" : "Logout"}
      </ElButton>

      <P className="text-center text-xs text-gray-300 pb-4">App Version 1.0.0</P>
    </Div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   TAB 2 — Edit Owner
═══════════════════════════════════════════════════════════════════ */
const STORAGE_KEY = "restaurant_owner_contact"

function EditOwnerTab({ onHasChanges }) {
  const navigate = useNavigate()
  const fileInputRef = useRef(null)
  const [ownerData, setOwnerData] = useState({ name: "", phone: "", email: "", photo: null })
  const [formData, setFormData] = useState({ name: "", phone: "", email: "", photo: null })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [profileImageFile, setProfileImageFile] = useState(null)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [isPhotoPickerOpen, setIsPhotoPickerOpen] = useState(false)

  const hasChanges = formData.name !== ownerData.name || formData.email !== ownerData.email || profileImageFile !== null

  useEffect(() => { onHasChanges?.(hasChanges) }, [hasChanges])

  useEffect(() => {
    let mounted = true
    ;(async () => {
      try {
        setLoading(true)
        const res = await restaurantAPI.getCurrentRestaurant()
        const data = res?.data?.data?.restaurant || res?.data?.restaurant
        if (data && mounted) {
          const d = { name: data.ownerName || data.name || "", phone: data.ownerPhone || data.primaryContactNumber || data.phone || "", email: data.ownerEmail || data.email || "", photo: data.profileImage?.url || null }
          setOwnerData(d); setFormData(d)
        }
      } catch {
        try { const s = localStorage.getItem(STORAGE_KEY); if (s && mounted) { const p = JSON.parse(s); setOwnerData(p); setFormData(p) } } catch {}
      } finally { if (mounted) setLoading(false) }
    })()
    return () => { mounted = false }
  }, [])

  const handleInput = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: field === "name" ? value.replace(/[^A-Za-z\s]/g, "") : value }))
  }

  const handlePhotoSelect = (file) => {
    if (!file) return
    if (file.size > 5 * 1024 * 1024) { toast.error("Image size too large. Max 5MB allowed."); return }
    setProfileImageFile(file)
    const reader = new FileReader()
    reader.onload = (e) => setFormData(prev => ({ ...prev, photo: e.target?.result }))
    reader.readAsDataURL(file)
  }

  const handleSave = async () => {
    try {
      setSaving(true)
      if (!/^[A-Za-z\s]+$/.test(formData.name.trim())) { toast.error("Name should only contain letters and spaces"); return }
      const email = formData.email ? String(formData.email).trim() : ""
      if (email && !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,5}$/.test(email)) { toast.error("Invalid email format"); return }

      let uploadedPhotoUrl = null
      if (profileImageFile) {
        try {
          const imgRes = await restaurantAPI.uploadProfileImage(profileImageFile)
          uploadedPhotoUrl = imgRes?.data?.data?.image?.url || imgRes?.data?.image?.url
        } catch { toast.error("Failed to upload profile image."); return }
      }

      const res = await restaurantAPI.updateProfile({ ownerName: formData.name.trim(), ownerEmail: email, ownerPhone: formData.phone.trim() })
      if (res?.data?.success) {
        const saved = uploadedPhotoUrl ? { ...formData, photo: uploadedPhotoUrl } : { ...formData }
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)) } catch {}
        window.dispatchEvent(new Event("ownerDataUpdated"))
        setOwnerData(saved); setProfileImageFile(null)
        toast.success("Owner details saved")
      } else { throw new Error("Invalid response") }
    } catch (e) { debugError(e); toast.error(e?.response?.data?.message || "Failed to save. Please try again.") }
    finally { setSaving(false) }
  }

  const handleDeleteAccount = async () => {
    if (isDeleting) return
    setIsDeleting(true)
    try {
      await restaurantAPI.deleteAccount()
      clearModuleAuth("restaurant")
      ;[STORAGE_KEY, "restaurant_onboarding", "restaurant_accessToken", "restaurant_authenticated", "restaurant_user", "restaurant_invited_users"].forEach(k => localStorage.removeItem(k))
      sessionStorage.removeItem("restaurantAuthData")
      window.dispatchEvent(new Event("restaurantAuthChanged"))
      setShowDeleteDialog(false)
      setTimeout(() => navigate("/restaurant/welcome", { replace: true }), 300)
    } catch (e) { debugError(e); toast.error(e?.response?.data?.message || "Failed to delete account."); setIsDeleting(false) }
  }

  return (
    <>
      <Div className="py-5 space-y-5">
        {/* Avatar */}
        <Div className="flex flex-col items-center gap-3">
          <Div className="w-24 h-24 bg-gray-200 rounded-full overflow-hidden flex items-center justify-center">
            {loading ? <User className="w-12 h-12 text-gray-400" /> : formData.photo ? <OptimizedImage src={formData.photo} alt="Owner" className="w-full h-full object-cover" /> : <User className="w-12 h-12 text-gray-400" />}
          </Div>
          <ElButton onClick={() => isFlutterBridgeAvailable() ? setIsPhotoPickerOpen(true) : fileInputRef.current?.click()} disabled={loading || saving} className="text-orange-500 text-sm font-medium transition-colors disabled:opacity-50">
            Edit photo
          </ElButton>
          <ElInput ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={e => handlePhotoSelect(e.target.files?.[0])} disabled={loading || saving} />
        </Div>

        {/* Fields */}
        <Div className="space-y-4">
          {[
            { field: "name",  label: "Name",         type: "text",  editable: true },
            { field: "phone", label: "Phone number",  type: "tel",   editable: false },
            { field: "email", label: "Email",         type: "email", editable: true },
          ].map(({ field, label, type, editable }) => (
            <Div key={field}>
              <Label className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5 block">{label}</Label>
              <Div className="relative">
                <Input
                  type={type}
                  value={loading ? "Loading…" : formData[field]}
                  onChange={e => editable && handleInput(field, e.target.value)}
                  placeholder={`Enter ${label.toLowerCase()}`}
                  className={`w-full ${editable ? "pr-9 focus:border-orange-500 focus:ring-orange-500" : ""} `}
                  readOnly={!editable}
                  disabled={loading || saving}
                />
                {editable && <Edit className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-orange-500" />}
              </Div>
            </Div>
          ))}
        </Div>

        {/* Save */}
        <Button
          onClick={handleSave}
          disabled={!hasChanges || loading || saving}
          className={`w-full h-12 text-sm font-bold rounded-2xl ${hasChanges && !loading && !saving ? "bg-orange-500 text-white" : "bg-gray-100 text-gray-400 cursor-not-allowed"} transition-colors`}
        >
          {saving ? "Saving…" : "Save changes"}
        </Button>

        {/* Delete account */}
        <Div className="pt-2">
          <ElButton onClick={() => setShowDeleteDialog(true)} className="flex items-center gap-2 text-red-500 transition-colors">
            <Trash2 className="w-4 h-4" />
            <Span className="text-sm">Delete your account</Span>
          </ElButton>
        </Div>
      </Div>

      {/* Delete dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent className="w-[90%] p-5 rounded-2xl">
          <DialogHeader className="text-center">
            <Div className="mx-auto mb-3 w-12 h-12 rounded-full bg-red-100 flex items-center justify-center">
              <Span className="text-2xl leading-none text-red-600">!</Span>
            </Div>
            <DialogTitle className="text-base font-semibold text-center">Delete your Appzeto account?</DialogTitle>
            <DialogDescription className="mt-2 text-sm text-gray-600 text-center">All information will be permanently deleted and cannot be recovered.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-col gap-2">
            <Button onClick={handleDeleteAccount} disabled={isDeleting} className="w-full bg-red-600 text-white font-semibold disabled:opacity-50">
              {isDeleting ? "Deleting…" : "Confirm"}
            </Button>
            <Button variant="outline" onClick={() => setShowDeleteDialog(false)} disabled={isDeleting} className="w-full disabled:opacity-50">Cancel</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ImageSourcePicker
        isOpen={isPhotoPickerOpen}
        onClose={() => setIsPhotoPickerOpen(false)}
        onFileSelect={handlePhotoSelect}
        title="Update owner photo"
        description="Choose how to upload your owner profile photo"
        fileNamePrefix="owner-photo"
        galleryInputRef={fileInputRef}
      />
    </>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   TAB 3 — FSSAI (editable; changes go for admin approval)
═══════════════════════════════════════════════════════════════════ */
function FssaiTab() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [showViewer, setShowViewer] = useState(false)
  const [isPhotoPickerOpen, setIsPhotoPickerOpen] = useState(false)
  const [pendingUpdateStatus, setPendingUpdateStatus] = useState("none")
  const [pendingUpdateReason, setPendingUpdateReason] = useState("")
  const [fssaiNumber, setFssaiNumber] = useState("")
  const [fssaiExpiry, setFssaiExpiry] = useState("")
  const [existingImageUrl, setExistingImageUrl] = useState("")
  const [uploadedFile, setUploadedFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState("")
  const fileInputRef = useRef(null)

  const formatExpiryInput = (value) => {
    if (!value) return ""
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return ""
    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, "0")
    const d = String(date.getDate()).padStart(2, "0")
    return `${y}-${m}-${d}`
  }

  const imageUrlFrom = (value) => {
    if (!value) return ""
    return typeof value === "string" ? value : String(value?.url || "")
  }

  const loadFssai = async () => {
    try {
      setLoading(true)
      const res = await restaurantAPI.getCurrentRestaurant()
      const data = res?.data?.data?.restaurant || res?.data?.restaurant
      if (!data) return

      const status = data.pendingUpdateStatus || "none"
      const pending = data.pendingUpdates || null
      setPendingUpdateStatus(status)
      setPendingUpdateReason(data.pendingUpdateReason || "")

      const usePending =
        (status === "pending" || status === "rejected") &&
        pending &&
        (pending.fssaiNumber !== undefined ||
          pending.fssaiExpiry !== undefined ||
          pending.fssaiImage !== undefined)

      const number = usePending && pending.fssaiNumber !== undefined
        ? pending.fssaiNumber
        : data.fssaiNumber
      const expiry = usePending && pending.fssaiExpiry !== undefined
        ? pending.fssaiExpiry
        : data.fssaiExpiry
      const image = usePending && pending.fssaiImage !== undefined
        ? pending.fssaiImage
        : data.fssaiImage

      setFssaiNumber(String(number || ""))
      setFssaiExpiry(formatExpiryInput(expiry))
      setExistingImageUrl(imageUrlFrom(image))
      setUploadedFile(null)
      setPreviewUrl("")
    } catch {
      toast.error("Failed to load FSSAI details")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadFssai()
  }, [])

  useEffect(() => {
    return () => {
      if (previewUrl) revokeUrl(previewUrl)
    }
  }, [previewUrl])

  const handleFileSelect = (file) => {
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image size too large. Max 5MB allowed.")
      return
    }
    if (previewUrl) revokeUrl(previewUrl)
    setUploadedFile(file)
    setPreviewUrl(objectUrl(file))
    toast.success("FSSAI license selected")
  }

  const handleFileClick = () => {
    if (isFlutterBridgeAvailable()) {
      setIsPhotoPickerOpen(true)
    } else {
      fileInputRef.current?.click()
    }
  }

  const displayImage = previewUrl || existingImageUrl

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (!fssaiNumber.trim()) {
      toast.error("FSSAI number is required")
      return
    }
    if (!/^\d{14}$/.test(fssaiNumber.trim())) {
      toast.error("FSSAI number must be exactly 14 digits")
      return
    }
    if (!fssaiExpiry) {
      toast.error("Expiry date is required")
      return
    }

    const expiryDate = new Date(fssaiExpiry)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    if (Number.isNaN(expiryDate.getTime()) || expiryDate < today) {
      toast.error("Expiry date must be today or in the future")
      return
    }
    if (!uploadedFile && !existingImageUrl) {
      toast.error("FSSAI license document is required")
      return
    }

    try {
      setSaving(true)
      let imageUrl = existingImageUrl

      if (uploadedFile) {
        setUploading(true)
        const uploadRes = await restaurantAPI.uploadMenuImage(uploadedFile)
        imageUrl = uploadRes?.data?.data?.menuImage?.url || uploadRes?.data?.menuImage?.url || ""
        if (!imageUrl) throw new Error("Failed to upload FSSAI document")
      }

      await restaurantAPI.updateProfile({
        fssaiNumber: fssaiNumber.trim(),
        fssaiExpiry,
        fssaiImage: imageUrl,
      })

      toast.success(
        pendingUpdateStatus === "rejected"
          ? "FSSAI changes resubmitted for admin approval"
          : "FSSAI changes sent for admin approval"
      )
      await loadFssai()
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || "Failed to update FSSAI details")
    } finally {
      setUploading(false)
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <Div className="py-20 flex items-center justify-center">
        <Loader2 className="w-7 h-7 text-gray-300 animate-spin" />
      </Div>
    )
  }

  const todayStr = new Date().toISOString().split("T")[0]

  return (
    <Div className="py-5 space-y-4">
      {pendingUpdateStatus === "pending" && (
        <Div className="rounded-2xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-800">
          Your FSSAI update is <Span className="font-semibold">Pending Approval</Span>. Edit and save to update the same request. Live approved values stay active until then.
        </Div>
      )}
      {pendingUpdateStatus === "rejected" && (
        <Div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <P className="font-semibold">Update rejected</P>
          <P className="mt-1">{pendingUpdateReason || "Please edit and resubmit."}</P>
        </Div>
      )}

      <Form onSubmit={handleSubmit} className="space-y-4">
        <Div className="bg-white rounded-2xl border border-gray-100 p-4 space-y-4">
          <Div>
            <Label className="block text-xs font-medium text-gray-500 mb-1.5">Registration number</Label>
            <ElInput
              type="text"
              inputMode="numeric"
              value={fssaiNumber}
              onChange={(e) => setFssaiNumber(e.target.value.replace(/\D/g, "").slice(0, 14))}
              placeholder="14-digit FSSAI number"
              className="w-full border border-gray-200 bg-white text-gray-900 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
            />
            <P className="text-[10px] text-gray-400 mt-1">Exactly 14 digits required</P>
          </Div>

          <Div>
            <Label className="block text-xs font-medium text-gray-500 mb-1.5">Valid until</Label>
            <ElInput
              type="date"
              value={fssaiExpiry}
              min={todayStr}
              onChange={(e) => setFssaiExpiry(e.target.value)}
              className="w-full border border-gray-200 bg-white text-gray-900 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
            />
          </Div>

          <Div>
            <Label className="block text-xs font-medium text-gray-500 mb-1.5">License document</Label>
            <Div
              onClick={handleFileClick}
              className="w-full rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 py-6 flex flex-col items-center justify-center text-center cursor-pointer transition-colors"
            >
              {displayImage ? (
                <Div className="space-y-2 w-full">
                  <Img
                    src={displayImage}
                    alt="FSSAI license"
                    className="h-28 w-auto mx-auto object-contain rounded-lg border border-gray-200 bg-white"
                  />
                  <P className="text-xs text-gray-500">
                    {uploadedFile ? uploadedFile.name : "Current license document"}
                  </P>
                  <P className="text-[10px] text-orange-500 font-medium">Tap to change document</P>
                </Div>
              ) : (
                <>
                  <Upload className="w-5 h-5 text-gray-400 mb-2" />
                  <P className="text-sm font-medium text-gray-900">Upload FSSAI license</P>
                  <P className="text-xs text-gray-500 mt-1">jpeg, png, or pdf (up to 5MB)</P>
                </>
              )}
              <ElInput
                ref={fileInputRef}
                type="file"
                className="hidden"
                accept="image/*,application/pdf"
                onChange={(e) => handleFileSelect(e.target.files?.[0])}
              />
            </Div>
            {displayImage && (
              <ElButton
                type="button"
                onClick={() => setShowViewer(true)}
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600"
              >
                <Eye className="w-3 h-3" /> View document
              </ElButton>
            )}
          </Div>
        </Div>

        <Div className="bg-white rounded-2xl border border-gray-100 p-4 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-orange-500 flex-shrink-0 mt-0.5" strokeWidth={2} />
          <P className="text-xs text-gray-500 leading-relaxed">
            FSSAI changes require admin approval. Your current approved license stays live until the new details are approved.
          </P>
        </Div>

        <ElButton
          type="submit"
          disabled={saving || uploading}
          className="w-full h-12 bg-orange-500 disabled:opacity-50 text-white font-semibold text-sm rounded-2xl active:scale-[0.98] transition-all flex items-center justify-center gap-2"
        >
          {(saving || uploading) && <Loader2 className="w-4 h-4 animate-spin" />}
          {saving || uploading
            ? "Submitting..."
            : pendingUpdateStatus === "rejected"
              ? "Edit & Resubmit"
              : "Save for Approval"}
        </ElButton>
      </Form>

      {showViewer && displayImage && (
        <Div className="fixed inset-0 z-[100] bg-black flex flex-col">
          <Div className="px-4 py-4 flex items-center justify-between border-b border-white/10">
            <H3 className="text-sm font-semibold text-white">FSSAI License Document</H3>
            <ElButton onClick={() => setShowViewer(false)} className="w-9 h-9 flex items-center justify-center rounded-full transition-colors">
              <X className="w-5 h-5 text-white" />
            </ElButton>
          </Div>
          <Div className="flex-1 flex items-center justify-center p-4 overflow-auto">
            <Img src={displayImage} alt="FSSAI License" className="max-w-full max-h-full object-contain rounded-xl" />
          </Div>
        </Div>
      )}

      <ImageSourcePicker
        isOpen={isPhotoPickerOpen}
        onClose={() => setIsPhotoPickerOpen(false)}
        onFileSelect={handleFileSelect}
        title="Upload FSSAI License"
        description="Choose how to upload your FSSAI license"
        fileNamePrefix="fssai-license"
        galleryInputRef={fileInputRef}
      />
    </Div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   TAB 4 — Refer & Earn
═══════════════════════════════════════════════════════════════════ */
function ReferEarnTab() {
  const companyName = useCompanyName()
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState({ referralCount: 0, totalReferralEarnings: 0, rewardAmount: 0, totalInvited: 0, creditedCount: 0, pendingCount: 0, rejectedCount: 0 })
  const [referredRestaurants, setReferredRestaurants] = useState([])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        setLoading(true)
        try { const r = await restaurantAPI.getCurrentRestaurant(); if (!cancelled) setProfile(r?.data?.data?.restaurant || r?.data?.restaurant) } catch { if (!cancelled) setProfile(getCurrentUser("restaurant")) }
        const res = await restaurantAPI.getReferralDetails()
        const s = res?.data?.data?.stats || {}
        if (!cancelled) {
          setStats({ referralCount: +s.referralCount || 0, totalReferralEarnings: +s.totalReferralEarnings || 0, rewardAmount: +s.rewardAmount || 0, totalInvited: +s.totalInvited || 0, creditedCount: +s.creditedCount || 0, pendingCount: +s.pendingCount || 0, rejectedCount: +s.rejectedCount || 0 })
          setReferredRestaurants(Array.isArray(res?.data?.data?.referredRestaurants) ? res.data.data.referredRestaurants : [])
        }
      } catch { if (!cancelled) toast.error("Failed to load referral details") }
      finally { if (!cancelled) setLoading(false) }
    })()
    return () => { cancelled = true }
  }, [])

  const refCode = profile?.referralCode || profile?._id || ""
  const referralLink = refCode ? `${WEB_ORIGIN}/food/restaurant/onboarding?ref=${encodeURIComponent(String(refCode))}` : ""
  const shareText = useMemo(() => `Join ${companyName} as a Restaurant Partner and earn ${stats.rewardAmount > 0 ? `₹${stats.rewardAmount}` : "rewards"} on approval! Use my referral link:`, [companyName, stats.rewardAmount])

  const handleShare = async () => {
    if (!referralLink) { toast.error("Referral link unavailable"); return }
    try {
      if (navigator.share) { await navigator.share({ title: `${companyName} Restaurant Referral`, text: shareText, url: referralLink }); return }
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(`${shareText} ${referralLink}`); toast.success("Referral link copied") }
      window.open(`https://wa.me/?text=${encodeURIComponent(`${shareText} ${referralLink}`)}`, "_blank", "noopener,noreferrer")
    } catch (e) { if (e?.name !== "AbortError") toast.error("Unable to share right now") }
  }

  return (
    <Div className="py-5 space-y-4">
      {/* Hero */}
      <Div className="bg-gradient-to-br from-orange-500 to-orange-600 rounded-2xl p-5 text-white">
        <Div className="flex items-center gap-3 mb-4">
          <Div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center flex-shrink-0">
            <Gift className="w-5 h-5 text-white" strokeWidth={2} />
          </Div>
          <Div>
            <P className="text-sm font-bold">Earn per successful referral</P>
            <P className="text-2xl font-black">₹{stats.rewardAmount}</P>
          </Div>
        </Div>
        <P className="text-sm text-orange-100 mb-4 leading-relaxed">Invite restaurants to join {companyName} and earn ₹{stats.rewardAmount} when they get approved!</P>
        <ElButton onClick={handleShare} disabled={!referralLink} className="w-full h-11 bg-white text-orange-500 font-bold text-sm rounded-xl disabled:opacity-50 flex items-center justify-center gap-2 active:scale-[0.98] transition-all">
          <Share2 className="w-4 h-4" strokeWidth={2.5} /> Share Referral Link
        </ElButton>
      </Div>

      {/* Stats */}
      <Div className="grid grid-cols-3 gap-3">
        {[
          { icon: Users,       label: "Invited",  value: stats.totalInvited },
          { icon: CircleCheck, label: "Approved", value: stats.creditedCount },
          { icon: Wallet,      label: "Earned",   value: `₹${stats.totalReferralEarnings}` },
        ].map(({ icon: Icon, label, value }) => (
          <Div key={label} className="bg-white rounded-2xl border border-gray-100 p-3 text-center">
            <Icon className="w-4 h-4 text-orange-500 mx-auto mb-1.5" strokeWidth={2} />
            <P className="text-xs text-gray-400">{label}</P>
            <P className="text-lg font-bold text-gray-900 mt-0.5">{value}</P>
          </Div>
        ))}
      </Div>

      {/* Referred restaurants list */}
      <Div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        <Div className="px-4 py-3 border-b border-gray-50">
          <P className="text-sm font-bold text-gray-900">Referred Restaurants</P>
        </Div>
        {loading ? (
          <Div className="flex items-center justify-center py-10"><Loader2 className="w-5 h-5 text-gray-300 animate-spin" /></Div>
        ) : referredRestaurants.length === 0 ? (
          <Div className="px-4 py-10 text-center">
            <P className="text-sm text-gray-400">No referrals yet.</P>
            <P className="text-xs text-gray-300 mt-1">Share your link to start inviting!</P>
          </Div>
        ) : (
          <Div className="divide-y divide-gray-50">
            {referredRestaurants.map((item) => {
              const meta = statusMeta[item?.status] || statusMeta.pending
              const StatusIcon = meta.icon
              const dateText = item?.invitedAt ? new Date(item.invitedAt).toLocaleDateString("en-IN") : "—"
              return (
                <Div key={item?.id || item?.refereeId} className="px-4 py-3 flex items-start justify-between gap-3">
                  <Div className="min-w-0">
                    <P className="text-sm font-semibold text-gray-900 truncate">{item?.name || "Restaurant"}</P>
                    <P className="text-xs text-gray-400 mt-0.5">{item?.phone || "Phone hidden"}</P>
                    <P className="text-[10px] text-gray-300 mt-0.5">Joined {dateText}</P>
                  </Div>
                  <Div className="text-right flex-shrink-0">
                    <Span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-full ${meta.bg} ${meta.text}`}>
                      <StatusIcon className="w-3 h-3" strokeWidth={2} /> {meta.label}
                    </Span>
                    <P className="text-xs font-bold text-gray-700 mt-1.5">+₹{Number(item?.earnedAmount) || 0}</P>
                  </Div>
                </Div>
              )
            })}
          </Div>
        )}
      </Div>
    </Div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   Main page
═══════════════════════════════════════════════════════════════════ */
export default function AccountSettings() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const companyName = useCompanyName()

  const paramTab = searchParams.get("tab")
  const validTabs = TABS.map(t => t.id)
  const [activeTab, setActiveTab] = useState(validTabs.includes(paramTab) ? paramTab : "profile")

  // Shared restaurant data (Profile + EditOwner both need it, avoid double fetch)
  const [restaurantData, setRestaurantData] = useState(null)
  const [loadingRestaurant, setLoadingRestaurant] = useState(true)
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  useEffect(() => {
    let mounted = true
    ;(async () => {
      try {
        const res = await restaurantAPI.getCurrentRestaurant()
        const data = res?.data?.data?.restaurant || res?.data?.restaurant
        if (data && mounted) setRestaurantData(data)
      } catch {}
      finally { if (mounted) setLoadingRestaurant(false) }
    })()
    return () => { mounted = false }
  }, [])

  const switchTab = (id) => {
    setActiveTab(id)
    setSearchParams({ tab: id }, { replace: true })
  }

  const handleLogout = async () => {
    if (isLoggingOut) return
    setIsLoggingOut(true)
    try {
      try { await restaurantAPI.logout() } catch {}
      clearModuleAuth("restaurant")
      localStorage.removeItem("restaurant_onboarding")
      window.dispatchEvent(new Event("restaurantAuthChanged"))
      navigate("/partners", { replace: true })
    } catch {
      clearModuleAuth("restaurant")
      navigate("/partners", { replace: true })
    } finally { setIsLoggingOut(false) }
  }

  const tabBar = (
    <Div className="flex gap-1 overflow-x-auto scrollbar-none -mb-px">
      {TABS.map(({ id, label, icon: Icon }) => {
        const active = activeTab === id
        return (
          <ElButton
            key={id}
            onClick={() => switchTab(id)}
            className={`flex items-center gap-1.5 px-4 py-3.5 text-xs font-bold whitespace-nowrap border-b-2 transition-all flex-shrink-0 ${
              active
                ? "border-orange-500 text-orange-500"
                : "border-transparent text-gray-500"
            }`}
          >
            <Icon className="w-3.5 h-3.5 flex-shrink-0" strokeWidth={active ? 2.5 : 2} />
            {label}
          </ElButton>
        )
      })}
    </Div>
  )

  return (
    <RestaurantPageShell
      title="Account"
      subtitle="Profile, compliance & referrals"
      maxWidth="lg"
      tabs={tabBar}
      contentClassName="py-4"
    >
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.15 }}
          >
            {activeTab === "profile" && <ProfileTab restaurantData={restaurantData} loadingRestaurant={loadingRestaurant} onLogout={handleLogout} isLoggingOut={isLoggingOut} />}
            {activeTab === "owner"   && <EditOwnerTab />}
            {activeTab === "fssai"   && <FssaiTab />}
            {activeTab === "refer"   && <ReferEarnTab />}
          </motion.div>
        </AnimatePresence>
    </RestaurantPageShell>
  )
}
