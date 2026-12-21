import { document, window } from "@/dom/browser";
import { Button, Div, H2, P, Span } from "@/dom/elements";
import { useEffect, useState } from "react"
import { AnimatePresence, motion } from "@/dom/motion"
import { ExternalLink, Loader2, X } from "@/dom/lucide"
import { useNavigate } from "@/dom/router"
import { restaurantAPI } from "@/services/api"
import { normalizeRestaurantOrder } from "@/modules/Food/components/restaurant/orderDetails/normalizeRestaurantOrder"
import {
  OrderOverviewSection,
  OrderTimelineSection,
  CustomerDetailsSection,
  OrderedItemsSection,
  AmountBreakdownSection,
  RestaurantEarningsSection,
  DeliveryInfoSection,
  CancellationDetailsSection,
  ActivityLogSection,
} from "@/modules/Food/components/restaurant/orderDetails/sections"
import { EmptyBlock } from "@/modules/Food/components/restaurant/orderDetails/ui"
import ResendNotificationButton from "@/modules/Food/components/restaurant/ResendNotificationButton"

/**
 * Full order details modal for Live Orders — same sections as Order Details page.
 */
export default function LiveOrderDetailsModal({
  open,
  orderId,
  mongoId,
  onClose,
}) {
  const navigate = useNavigate()
  const [model, setModel] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const lookupId = mongoId || orderId

  useEffect(() => {
    if (!open) {
      setModel(null)
      setError(null)
      setLoading(false)
      return undefined
    }
    if (!lookupId) return undefined

    let cancelled = false
    const load = async () => {
      try {
        setLoading(true)
        setError(null)
        const response = await restaurantAPI.getOrderById(lookupId)
        const order = response?.data?.data?.order || response?.data?.order
        if (cancelled) return
        if (!order) {
          setModel(null)
          setError("Order not found")
          return
        }
        setModel(normalizeRestaurantOrder(order))
      } catch (err) {
        if (cancelled) return
        setError(err?.response?.data?.message || err?.message || "Failed to load order")
        setModel(null)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [open, lookupId])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.()
    }
    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", onKey)
    return () => {
      document.body.style.overflow = ""
      window.removeEventListener("keydown", onKey)
    }
  }, [open, onClose])

  const openFullPage = () => {
    const id = model?.mongoId || mongoId || orderId
    onClose?.()
    navigate(`/food/restaurant/orders/${id}`)
  }

  return (
    <AnimatePresence>
      {open ? (
        <>
          <motion.div
            className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />

          {/* Mobile: bottom sheet. Desktop: centered modal */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Order details"
            className="fixed inset-x-0 bottom-0 z-[61] flex max-h-[92dvh] flex-col overflow-hidden rounded-t-3xl border border-gray-100 bg-white shadow-2xl"
            initial={{ y: "100%", opacity: 0.96 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "100%", opacity: 0 }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
          >
            <Div className="flex justify-center pt-3">
              <Div className="h-1 w-10 rounded-full bg-gray-200" />
            </Div>

            <Div className="flex items-start justify-between gap-3 border-b border-gray-100 px-4 py-3">
              <Div className="min-w-0">
                <H2 className="text-base font-bold text-gray-900 truncate">
                  {model ? `Order #${model.orderId}` : "Order details"}
                </H2>
                <P className="text-[11px] text-gray-400 mt-0.5">
                  Full order overview for the restaurant
                </P>
              </Div>
              <Div className="flex items-center gap-1.5 shrink-0">
                {model?.canResendNotification ? (
                  <ResendNotificationButton
                    orderId={model.orderId}
                    mongoId={model.mongoId}
                  />
                ) : null}
                <Button
                  type="button"
                  onClick={openFullPage}
                  className="inline-flex h-9 items-center gap-1 rounded-xl border border-gray-200 px-2.5 text-xs font-bold text-gray-600"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <Span className="hidden">Full page</Span>
                </Button>
                <Button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gray-100 text-gray-500"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </Button>
              </Div>
            </Div>

            <Div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
              {loading ? (
                <Div className="flex flex-col items-center justify-center gap-3 py-16 text-gray-400">
                  <Loader2 className="h-7 w-7 animate-spin text-orange-500" />
                  <P className="text-sm">Loading order…</P>
                </Div>
              ) : error ? (
                <EmptyBlock title="Couldn’t load order" subtitle={error} />
              ) : !model ? (
                <EmptyBlock title="Order not found" subtitle="Try again from the live list." />
              ) : (
                <Div className="grid gap-4">
                  <Div className="space-y-4">
                    <OrderOverviewSection model={model} />
                    <OrderedItemsSection items={model.items} />
                    <CustomerDetailsSection model={model} />
                    <DeliveryInfoSection delivery={model.delivery} />
                    <CancellationDetailsSection cancellation={model.cancellation} />
                  </Div>
                  <Div className="space-y-4">
                    <RestaurantEarningsSection earnings={model.earnings} />
                    <AmountBreakdownSection model={model} />
                    <OrderTimelineSection journey={model.journey} />
                    <ActivityLogSection activityLog={model.activityLog} />
                  </Div>
                </Div>
              )}
            </Div>
          </motion.div>
        </>
      ) : null}
    </AnimatePresence>
  )
}
