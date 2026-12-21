import { confirmAsync, window } from "@/dom/browser";
import { Button, Div, P, Span } from "@/dom/elements";
import { useEffect, useState } from "react"
import { useNavigate } from "@/dom/router"
import useRestaurantBackNavigation from "@/modules/Food/hooks/useRestaurantBackNavigation"
import { motion } from "@/dom/motion"
import {
  BadgeCheck,
  Clock3,
  Edit2,
  Loader2,
  Plus,
  Trash2,
  AlertCircle,
  Truck,
} from "@/dom/lucide"
import { restaurantAPI } from "@/services/api"
import { toast } from "@/dom/toast"
import RestaurantPageShell from "@/modules/Food/components/restaurant/RestaurantPageShell"

const PAGE_WRAP = "px-4 py-4 space-y-4"
const PANEL_CARD =
  "rounded-2xl border border-white/80 bg-white p-4 shadow-[0_20px_48px_-34px_rgba(15,23,42,0.45)]"

const statusBadgeClass = (status) => {
  const value = String(status || "Pending").toLowerCase()
  if (value === "approved") return "bg-emerald-50 text-emerald-700 border-emerald-200"
  if (value === "rejected") return "bg-rose-50 text-rose-700 border-rose-200"
  return "bg-amber-50 text-amber-700 border-amber-200"
}

const normalizeStatus = (status) => {
  const value = String(status || "pending").toLowerCase()
  if (value === "approved") return "Approved"
  if (value === "rejected") return "Rejected"
  return "Pending"
}

export default function CreateCouponsPage() {
  const navigate = useNavigate()
  const goBack = useRestaurantBackNavigation()
  const [coupons, setCoupons] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchCoupons()
  }, [])

  const fetchCoupons = async () => {
    try {
      setLoading(true)
      const response = await restaurantAPI.getCoupons()
      const list = response?.data?.data || []
      setCoupons(Array.isArray(list) ? list : [])
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to load coupons")
      setCoupons([])
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteCoupon = async (coupon) => {
    if (!(await confirmAsync(`Are you sure you want to delete coupon "${coupon.couponCode}"?`))) return

    try {
      await restaurantAPI.deleteCoupon(coupon._id || coupon.id)
      toast.success("Coupon deleted successfully")
      fetchCoupons()
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to delete coupon")
    }
  }

  return (
    <RestaurantPageShell
      title="Create Coupons"
      subtitle="Submit campaigns for admin review & approval."
      onBack={goBack}
      flush
      maxWidth="full"
      contentClassName={PAGE_WRAP}
    >
      <Div className={PANEL_CARD}>
        <Div className="flex gap-3">
          <AlertCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <Div>
            <P className="text-sm font-semibold text-slate-950">Campaign Approval System</P>
            <P className="mt-1 text-xs text-slate-600 leading-relaxed">
              Every coupon remains pending until approved by the admin. Once approved, users can apply it to orders from your outlet. Editing resets status to pending.
            </P>
          </Div>
        </Div>
      </Div>

      <Div className="flex justify-end w-full mb-6 mt-2">
        <Button
          type="button"
          onClick={() => navigate("/food/restaurant/coupon/new")}
          className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-orange-400 px-6 py-2.5 text-sm font-semibold text-white transition-all shadow-lg shadow-orange-500/25 transform"
        >
          <Plus className="h-5 w-5" />
          Create New Coupon
        </Button>
      </Div>

      {loading ? (
        <Div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
        </Div>
      ) : coupons.length === 0 ? (
        <Div className="rounded-[28px] border border-dashed border-slate-200 bg-white/70 px-4 py-16 text-center shadow-[0_18px_40px_-34px_rgba(15,23,42,0.35)]">
          <P className="text-base font-semibold text-slate-700">No coupons yet</P>
          <P className="mt-2 text-sm text-slate-500">
            Create a custom campaign code and boost your orders.
          </P>
        </Div>
      ) : (
        <Div className="grid grid-cols-1 gap-5">
          {coupons.map((coupon) => {
            const status = normalizeStatus(coupon?.approvalStatus || coupon?.status)
            const startFormatted = coupon?.startDate
              ? new Date(coupon.startDate).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })
              : "N/A"
            const endFormatted = (coupon?.endDate || coupon?.expiryDate)
              ? new Date(coupon.endDate || coupon.expiryDate).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })
              : "N/A"

            return (
              <motion.div
                key={coupon._id || coupon.id}
                layout
                className={`${PANEL_CARD} flex flex-col justify-between group transition-colors relative overflow-hidden`}
              >
                <Div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-orange-500/10 to-transparent rounded-bl-full -z-10 opacity-0 transition-opacity"></Div>
                <Div>
                  <Div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <Span className="text-sm font-extrabold text-slate-950 tracking-wider bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200">
                      {coupon.couponCode}
                    </Span>
                    <Div className="flex items-center gap-2">
                      {status === "Pending" && coupon.previousApproved ? (
                        <Span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 border border-amber-200">
                          Resubmitted
                        </Span>
                      ) : null}
                      <Span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-bold ${statusBadgeClass(status)}`}>
                        {status === "Approved" ? <BadgeCheck className="mr-1 h-3.5 w-3.5" /> : <Clock3 className="mr-1 h-3.5 w-3.5" />}
                        {status}
                      </Span>
                    </Div>
                  </Div>

                  <Div className="space-y-1.5 mb-6">
                    <P className="text-base font-bold text-slate-950 truncate">
                      {coupon.couponName || "Coupon"}
                    </P>
                    <P className="text-lg font-extrabold text-orange-500">
                      {coupon.discountType === "percentage" ? `${coupon.discountValue}% OFF` : `₹${coupon.discountValue} FLAT OFF`}
                    </P>
                    <Div className="text-xs text-slate-500 mt-2 space-y-1">
                      <P>Min. Order: <Span className="font-semibold text-slate-700">₹{coupon.minOrderAmount || 0}</Span></P>
                      <P>Valid: {startFormatted} to {endFormatted}</P>
                      {coupon.usageLimit ? (
                        <P>{coupon.usedCount || 0} / {coupon.usageLimit} uses</P>
                      ) : null}
                    </Div>
                    {coupon.freeDelivery ? (
                      <Span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 mt-2 text-[11px] font-bold text-emerald-700 w-max">
                        <Truck className="h-3.5 w-3.5" />
                        Free delivery
                      </Span>
                    ) : null}
                    {coupon.description ? (
                      <P className="text-xs text-slate-500 italic mt-2 line-clamp-2">
                        &ldquo;{coupon.description}&rdquo;
                      </P>
                    ) : null}
                  </Div>
                </Div>

                <Div className="mt-auto">
                  {String(status).toLowerCase() === "rejected" && coupon.rejectionReason ? (
                    <Div className="mb-4 bg-rose-50 rounded-xl p-3 border border-rose-100">
                      <P className="text-[10px] font-bold text-rose-700 uppercase tracking-wider mb-1">Admin Feedback</P>
                      <P className="text-xs text-rose-900 line-clamp-2" title={coupon.rejectionReason}>{coupon.rejectionReason}</P>
                    </Div>
                  ) : null}
                  <Div className="flex gap-3 border-t border-slate-100 pt-4">
                    <Button
                      type="button"
                      onClick={() => navigate(`/food/restaurant/coupon/${coupon._id || coupon.id}/edit`)}
                      className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-slate-50 p-2.5 text-sm font-semibold text-slate-700 transition-colors"
                      title="Edit Coupon"
                    >
                      <Edit2 className="h-4 w-4" />
                      Edit
                    </Button>
                    <Button
                      type="button"
                      onClick={() => handleDeleteCoupon(coupon)}
                      className="flex items-center justify-center rounded-xl bg-red-50 p-2.5 text-red-600 transition-colors"
                      title="Delete Coupon"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </Div>
                </Div>
              </motion.div>
            )
          })}
        </Div>
      )}
    </RestaurantPageShell>
  )
}
