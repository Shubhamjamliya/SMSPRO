// @native
import { Button as ElButton, Div, H2, Label, P, Section, Span } from "@/dom/elements";
import { Form, Input, Option, Select, Textarea } from "@/dom/forms";
import { useState, useEffect } from "react"
import { useNavigate, useParams } from "@/dom/router"
import { AlertCircle, Loader2, Save, Truck } from "@/dom/lucide"
import { Button } from "@/modules/Food/components/ui/button"
import { Switch } from "@/modules/Food/components/ui/switch"
import RestaurantPageShell from "@/modules/Food/components/restaurant/RestaurantPageShell"
import useRestaurantBackNavigation from "@/modules/Food/hooks/useRestaurantBackNavigation"
import { restaurantAPI } from "@/services/api"
import { toast } from "@/dom/toast"

const defaultFormData = {
  couponName: "",
  couponCode: "",
  description: "",
  discountType: "percentage",
  discountValue: "",
  maxDiscount: "",
  minOrderAmount: "",
  startDate: "",
  endDate: "",
  usageLimit: "",
  perUserLimit: 1,
  applicableCategories: [],
  applicableItems: [],
  termsAndConditions: "",
  freeDelivery: false,
}

const PAGE_WRAP = "px-4 py-4 space-y-4 pb-8"
const PANEL_CARD =
  "rounded-2xl border border-white/80 bg-white p-4 shadow-[0_20px_48px_-34px_rgba(15,23,42,0.45)]"

const inputClass =
  "w-full h-11 px-4 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500 text-sm transition-colors bg-slate-50 text-slate-900 focus:bg-white"

const sectionClass = PANEL_CARD

const chipClass = (selected) =>
  `px-3 py-2 rounded-full border text-sm font-medium transition-colors min-h-[40px] ${
    selected
      ? "bg-orange-500/10 border-orange-500 text-orange-500"
      : "bg-white border-gray-200 text-gray-600"
  }`

export default function EditCouponPage() {
  const navigate = useNavigate()
  const goBack = useRestaurantBackNavigation()
  const { id } = useParams()
  const isNewCoupon = !id || id === "new"

  const [formData, setFormData] = useState(defaultFormData)
  const [categories, setCategories] = useState([])
  const [menuItems, setMenuItems] = useState([])

  useEffect(() => {
    let isMounted = true
    const fetchSelectables = async () => {
      try {
        const [catRes, menuRes] = await Promise.all([
          restaurantAPI.getCategories(),
          restaurantAPI.getMenu()
        ])
        if (!isMounted) return

        const catList = catRes?.data?.data?.categories || []
        setCategories(catList.map(c => ({ id: c._id || c.id, name: c.name })))

        const menuData = menuRes?.data?.data?.menu || menuRes?.data?.menu || menuRes?.data?.data || []
        const items = Array.isArray(menuData?.sections)
          ? menuData.sections.flatMap(s => s.items || [])
          : []
        setMenuItems(items.map(i => ({ id: i._id || i.id, name: i.name })))
      } catch (err) {
        console.error("Failed to load selectables:", err)
      }
    }
    fetchSelectables()
    return () => { isMounted = false }
  }, [])

  const [couponData, setCouponData] = useState(null)
  const [isFetching, setIsFetching] = useState(!isNewCoupon)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (isNewCoupon) return
    let isMounted = true
    const fetchCoupon = async () => {
      try {
        const res = await restaurantAPI.getCoupons()
        if (!isMounted) return
        const list = res?.data?.data || []
        const coupon = list.find(c => String(c._id) === String(id) || String(c.id) === String(id))
        setCouponData(coupon)
      } catch (err) {
        console.error(err)
      } finally {
        if (isMounted) setIsFetching(false)
      }
    }
    fetchCoupon()
    return () => { isMounted = false }
  }, [id, isNewCoupon])

  useEffect(() => {
    if (!isNewCoupon && couponData) {
      setFormData({
        couponName: couponData.couponName || "",
        couponCode: couponData.couponCode || "",
        description: couponData.description || "",
        discountType: couponData.discountType || "percentage",
        discountValue: couponData.discountValue || "",
        maxDiscount: couponData.maxDiscount || "",
        minOrderAmount: couponData.minOrderAmount || "",
        startDate: couponData.startDate ? new Date(couponData.startDate).toISOString().split("T")[0] : "",
        endDate: (couponData.endDate || couponData.expiryDate)
          ? new Date(couponData.endDate || couponData.expiryDate).toISOString().split("T")[0]
          : "",
        usageLimit: couponData.usageLimit || "",
        perUserLimit: couponData.perUserLimit || 1,
        applicableCategories: couponData.applicableCategories || [],
        applicableItems: couponData.applicableItems || [],
        termsAndConditions: couponData.termsAndConditions || "",
        freeDelivery: Boolean(couponData.freeDelivery),
      })
    }
  }, [isNewCoupon, couponData])

  const handleInputChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }))
  }

  const handleMultiSelect = (field, itemId) => {
    setFormData(prev => {
      const arr = prev[field]
      if (arr.includes(itemId)) {
        return { ...prev, [field]: arr.filter(i => i !== itemId) }
      }
      return { ...prev, [field]: [...arr, itemId] }
    })
  }

  const handleSubmit = async (e) => {
    e?.preventDefault?.()
    if (!formData.couponName.trim()) return toast.error("Coupon name is required")
    if (!formData.couponCode.trim()) return toast.error("Coupon code is required")
    if (!formData.discountValue || Number(formData.discountValue) <= 0) return toast.error("Discount value must be greater than 0")
    if (!formData.startDate) return toast.error("Start date is required")
    if (!formData.endDate) return toast.error("End date is required")

    const payload = {
      couponName: formData.couponName.trim(),
      couponCode: formData.couponCode.trim().toUpperCase(),
      discountType: formData.discountType,
      discountValue: Number(formData.discountValue),
      maxDiscount: Number(formData.maxDiscount) || 0,
      minOrderAmount: Number(formData.minOrderAmount) || 0,
      startDate: new Date(formData.startDate).toISOString(),
      endDate: new Date(formData.endDate).toISOString(),
      usageLimit: formData.usageLimit ? Number(formData.usageLimit) : null,
      perUserLimit: formData.perUserLimit ? Number(formData.perUserLimit) : 1,
      applicableCategories: formData.applicableCategories,
      applicableItems: formData.applicableItems,
      description: formData.description.trim(),
      termsAndConditions: formData.termsAndConditions.trim(),
      freeDelivery: Boolean(formData.freeDelivery),
    }

    setIsSaving(true)
    try {
      if (isNewCoupon) {
        await restaurantAPI.createCoupon(payload)
      } else {
        await restaurantAPI.updateCoupon(id, payload)
      }
      toast.success(isNewCoupon ? "Coupon created successfully" : "Coupon updated successfully")
      navigate("/food/restaurant/create-coupons")
    } catch (error) {
      toast.error(error?.response?.data?.message || `Failed to ${isNewCoupon ? "create" : "update"} coupon`)
    } finally {
      setIsSaving(false)
    }
  }

  const saveButton = (
    <Button
      type="button"
      onClick={handleSubmit}
      disabled={isSaving}
      className="bg-orange-500 text-white flex items-center gap-2 rounded-xl"
    >
      {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
      Save
    </Button>
  )

  if (isFetching) {
    return (
      <RestaurantPageShell
        title={isNewCoupon ? "Create Coupon" : "Edit Coupon"}
        onBack={goBack}
        flush
        maxWidth="full"
        contentClassName={PAGE_WRAP}
      >
        <Div className="flex items-center justify-center py-16">
          <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
        </Div>
      </RestaurantPageShell>
    )
  }

  return (
    <RestaurantPageShell
      title={isNewCoupon ? "Create Coupon" : "Edit Coupon"}
      subtitle={isNewCoupon ? "Submit a new campaign for admin approval." : "Update coupon details and resubmit for approval."}
      onBack={goBack}
      flush
      maxWidth="full"
      contentClassName={PAGE_WRAP}
      actions={<Div className="hidden">{saveButton}</Div>}
    >
      <Form onSubmit={handleSubmit} className="space-y-4">
        <Div className={`${PANEL_CARD} border-amber-100 bg-amber-50 `}>
          <Div className="flex gap-3">
            <AlertCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <Div>
              <P className="text-sm font-semibold text-amber-900">Campaign Approval</P>
              <P className="mt-1 text-xs text-amber-800 leading-relaxed">
                Coupons stay pending until admin approval. Once approved, customers can apply them at checkout.
              </P>
            </Div>
          </Div>
        </Div>

        {!isNewCoupon && couponData?.approvalStatus === "rejected" && couponData?.rejectionReason && (
          <Div className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
            <P className="text-xs font-bold text-rose-700 uppercase tracking-wider mb-1">Admin Feedback</P>
            <P className="text-sm text-rose-900">{couponData.rejectionReason}</P>
          </Div>
        )}

        <Div className="grid grid-cols-1 gap-4">
        <Section className={sectionClass}>
          <H2 className="text-base font-bold text-slate-950 mb-4">Basic Information</H2>
          <Div className="space-y-4">
            <Div className="grid grid-cols-1 gap-4">
              <Div>
                <Label className="block text-sm font-medium text-gray-700 mb-2">
                  Coupon Name <Span className="text-red-500">*</Span>
                </Label>
                <Input
                  type="text"
                  value={formData.couponName}
                  onChange={(e) => handleInputChange("couponName", e.target.value)}
                  className={inputClass}
                  placeholder="E.g. Diwali Special"
                  required
                />
              </Div>
              <Div>
                <Label className="block text-sm font-medium text-gray-700 mb-2">
                  Coupon Code <Span className="text-red-500">*</Span>
                </Label>
                <Input
                  type="text"
                  value={formData.couponCode}
                  onChange={(e) => handleInputChange("couponCode", e.target.value.toUpperCase())}
                  className={`${inputClass} uppercase tracking-wider font-semibold`}
                  placeholder="E.g. GET50"
                  required
                />
              </Div>
            </Div>
            <Div>
              <Label className="block text-sm font-medium text-gray-700 mb-2">Description</Label>
              <Textarea
                value={formData.description}
                onChange={(e) => handleInputChange("description", e.target.value)}
                rows={3}
                className={`${inputClass} h-auto py-3 resize-none`}
                placeholder="Short description of the offer..."
              />
            </Div>
          </Div>
        </Section>

        <Section className={sectionClass}>
          <H2 className="text-base font-bold text-slate-950 mb-4">Discount Details</H2>
          <Div className="grid grid-cols-1 gap-4">
            <Div>
              <Label className="block text-sm font-medium text-gray-700 mb-2">Discount Type</Label>
              <Select
                value={formData.discountType}
                onChange={(e) => handleInputChange("discountType", e.target.value)}
                className={inputClass}
              >
                <Option value="percentage">Percentage (%)</Option>
                <Option value="fixed">Fixed Flat (₹)</Option>
              </Select>
            </Div>
            <Div>
              <Label className="block text-sm font-medium text-gray-700 mb-2">
                Discount Value <Span className="text-red-500">*</Span>
              </Label>
              <Input
                type="number"
                value={formData.discountValue}
                onChange={(e) => handleInputChange("discountValue", e.target.value)}
                className={inputClass}
                placeholder={formData.discountType === "percentage" ? "10" : "50"}
                required
              />
            </Div>
            <Div>
              <Label className="block text-sm font-medium text-gray-700 mb-2">Maximum Discount (₹)</Label>
              <Input
                type="number"
                value={formData.maxDiscount}
                onChange={(e) => handleInputChange("maxDiscount", e.target.value)}
                className={inputClass}
                placeholder="Max cap amount"
              />
            </Div>
            <Div>
              <Label className="block text-sm font-medium text-gray-700 mb-2">Minimum Order Amount (₹)</Label>
              <Input
                type="number"
                value={formData.minOrderAmount}
                onChange={(e) => handleInputChange("minOrderAmount", e.target.value)}
                className={inputClass}
                placeholder="E.g. 199"
              />
            </Div>
          </Div>
        </Section>

        <Section
          className={`rounded-2xl border-2 p-4 transition-all duration-200 ${
            formData.freeDelivery
              ? "border-emerald-400 bg-gradient-to-br from-emerald-50 via-white to-teal-50 shadow-[0_8px_30px_-12px_rgba(16,185,129,0.45)]"
              : `${PANEL_CARD} border-slate-200 `
          }`}
        >
          <Div className="flex items-start justify-between gap-4">
            <Div className="flex items-start gap-3 min-w-0 flex-1">
              <Div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                  formData.freeDelivery
                    ? "bg-emerald-500 text-white shadow-lg shadow-emerald-500/30"
                    : "bg-gray-100 text-gray-500"
                }`}
              >
                <Truck className="h-5 w-5" />
              </Div>
              <Div className="min-w-0">
                <Div className="flex flex-wrap items-center gap-2">
                  <H2 className="text-base font-bold text-gray-900">
                    Offers Free Delivery
                  </H2>
                  {formData.freeDelivery ? (
                    <Span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                      Active perk
                    </Span>
                  ) : null}
                </Div>
                <P className="mt-1 text-sm text-gray-600 leading-relaxed">
                  Enable this to waive delivery charges when customers apply this coupon. Great for boosting first-time orders.
                </P>
              </Div>
            </Div>
            <Switch
              checked={formData.freeDelivery}
              onCheckedChange={(checked) => handleInputChange("freeDelivery", checked)}
              className="mt-1 data-[state=checked]:bg-emerald-500 data-[state=unchecked]:bg-gray-300"
              aria-label="Offers free delivery"
            />
          </Div>
        </Section>

        <Section className={sectionClass}>
          <H2 className="text-base font-bold text-slate-950 mb-4">Validity & Limits</H2>
          <Div className="grid grid-cols-1 gap-4">
            <Div>
              <Label className="block text-sm font-medium text-gray-700 mb-2">
                Start Date <Span className="text-red-500">*</Span>
              </Label>
              <Input
                type="date"
                value={formData.startDate}
                onChange={(e) => handleInputChange("startDate", e.target.value)}
                className={inputClass}
                required
              />
            </Div>
            <Div>
              <Label className="block text-sm font-medium text-gray-700 mb-2">
                End Date <Span className="text-red-500">*</Span>
              </Label>
              <Input
                type="date"
                value={formData.endDate}
                onChange={(e) => handleInputChange("endDate", e.target.value)}
                className={inputClass}
                required
              />
            </Div>
            <Div>
              <Label className="block text-sm font-medium text-gray-700 mb-2">Total Usage Limit</Label>
              <Input
                type="number"
                value={formData.usageLimit}
                onChange={(e) => handleInputChange("usageLimit", e.target.value)}
                className={inputClass}
                placeholder="Total allowed uses overall"
              />
            </Div>
            <Div>
              <Label className="block text-sm font-medium text-gray-700 mb-2">Limit Per User</Label>
              <Input
                type="number"
                value={formData.perUserLimit}
                onChange={(e) => handleInputChange("perUserLimit", e.target.value)}
                className={inputClass}
                placeholder="Default 1"
                min="1"
              />
            </Div>
          </Div>
        </Section>

        <Section className={sectionClass}>
          <H2 className="text-base font-bold text-slate-950 mb-1">Applicability</H2>
          <P className="text-sm text-gray-500 mb-4">Leave empty to apply to the entire restaurant</P>

          <Div className="space-y-5">
            <Div>
              <Label className="block text-sm font-medium text-gray-700 mb-2">Applicable Categories</Label>
              <Div className="flex flex-wrap gap-2">
                {categories.map(c => (
                  <ElButton
                    key={c.id}
                    type="button"
                    onClick={() => handleMultiSelect("applicableCategories", c.id)}
                    className={chipClass(formData.applicableCategories.includes(c.id))}
                  >
                    {c.name}
                  </ElButton>
                ))}
                {categories.length === 0 && <Span className="text-sm text-gray-400">No categories found</Span>}
              </Div>
            </Div>

            <Div>
              <Label className="block text-sm font-medium text-gray-700 mb-2">Applicable Items</Label>
              <Div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto rounded-xl border border-gray-100 bg-gray-50/50 p-3">
                {menuItems.map(item => (
                  <ElButton
                    key={item.id}
                    type="button"
                    onClick={() => handleMultiSelect("applicableItems", item.id)}
                    className={chipClass(formData.applicableItems.includes(item.id))}
                  >
                    {item.name}
                  </ElButton>
                ))}
                {menuItems.length === 0 && <Span className="text-sm text-gray-400">No items found</Span>}
              </Div>
            </Div>
          </Div>
        </Section>

        <Section className={`${sectionClass} `}>
          <H2 className="text-base font-bold text-slate-950 mb-4">Terms & Conditions</H2>
          <Textarea
            value={formData.termsAndConditions}
            onChange={(e) => handleInputChange("termsAndConditions", e.target.value)}
            rows={4}
            className={`${inputClass} h-auto py-3 resize-none`}
            placeholder="Any special conditions for this coupon..."
          />
        </Section>
        </Div>

        <ElButton
          type="submit"
          disabled={isSaving}
          className="w-full bg-orange-500 disabled:bg-orange-500/50 disabled:cursor-not-allowed text-white font-bold py-4 rounded-xl text-base transition-colors flex items-center justify-center gap-2"
        >
          {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
          {isSaving ? "Saving..." : isNewCoupon ? "Create Coupon" : "Update Coupon"}
        </ElButton>
      </Form>
    </RestaurantPageShell>
  )
}
