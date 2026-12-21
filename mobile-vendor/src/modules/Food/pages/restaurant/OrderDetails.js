import { Button, Div, H3, P, Span } from "@/dom/elements";
import { Input } from "@/dom/forms";
import { useCallback, useEffect, useMemo, useState } from "react"
import { useParams } from "@/dom/router"
import { toast } from "@/dom/toast"
import {
  Check,
  Clock3,
  Loader2,
  Printer,
  RefreshCw,
  X,
} from "@/dom/lucide"
import { jsPDF } from "@/dom/pdf"
import autoTable from "@/dom/pdf-table"
import { restaurantAPI } from "@/services/api"
import useRestaurantBackNavigation from "@/modules/Food/hooks/useRestaurantBackNavigation"
import RestaurantPageShell from "@/modules/Food/components/restaurant/RestaurantPageShell"
import ResendNotificationButton from "@/modules/Food/components/restaurant/ResendNotificationButton"
import { normalizeRestaurantOrder, formatMoney } from "@/modules/Food/components/restaurant/orderDetails/normalizeRestaurantOrder"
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

const REJECT_REASONS = [
  "Restaurant is too busy",
  "Item not available",
  "Outside delivery area",
  "Kitchen closing soon",
  "Technical issue",
  "Other reason",
]

const PREP_PRESETS = [15, 20, 25, 30, 40, 45]

function OrderActionsBar({
  model,
  busyAction,
  prepMinutes,
  setPrepMinutes,
  onAccept,
  onRejectOpen,
  onMarkReady,
  onUpdatePrep,
}) {
  if (!model) return null
  const { actions } = model
  if (!actions.canAccept && !actions.canReject && !actions.canMarkReady && !actions.canUpdatePrep) {
    return null
  }

  return (
    <Div className="rounded-2xl border border-gray-100 bg-white p-3">
      <Div className="flex flex-col gap-3">
        {(actions.canAccept || actions.canUpdatePrep) && (
          <Div className="min-w-0 flex-1">
            <P className="mb-2 text-[11px] font-bold uppercase tracking-wide text-gray-400">
              Preparation time
            </P>
            <Div className="flex flex-wrap gap-2">
              {PREP_PRESETS.map((mins) => (
                <Button
                  key={mins}
                  type="button"
                  onClick={() => setPrepMinutes(mins)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                    Number(prepMinutes) === mins
                      ? "border-orange-500 bg-orange-500 text-white"
                      : "border-gray-200 bg-white text-gray-600"
                  }`}
                >
                  {mins}m
                </Button>
              ))}
              <Div className="inline-flex items-center gap-1 rounded-xl border border-gray-200 px-2">
                <Clock3 className="h-3.5 w-3.5 text-gray-400" />
                <Input
                  type="number"
                  min={1}
                  max={180}
                  value={prepMinutes}
                  onChange={(e) => setPrepMinutes(Math.min(180, Math.max(1, Number(e.target.value) || 1)))}
                  className="w-14 bg-transparent py-1.5 text-xs font-bold text-gray-800 outline-none"
                />
                <Span className="text-[11px] text-gray-400">min</Span>
              </Div>
            </Div>
          </Div>
        )}

        <Div className="flex flex-wrap items-center gap-2">
          {actions.canReject ? (
            <Button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={onRejectOpen}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-bold text-red-600 disabled:opacity-50"
            >
              <X className="h-4 w-4" />
              Reject
            </Button>
          ) : null}

          {actions.canUpdatePrep && !actions.canAccept ? (
            <Button
              type="button"
              disabled={busyAction === "prep"}
              onClick={onUpdatePrep}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm font-bold text-gray-700 disabled:opacity-50"
            >
              {busyAction === "prep" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Update prep
            </Button>
          ) : null}

          {actions.canMarkReady ? (
            <Button
              type="button"
              disabled={busyAction === "ready"}
              onClick={onMarkReady}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-sm font-bold text-white disabled:opacity-50"
            >
              {busyAction === "ready" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Mark ready
            </Button>
          ) : null}

          {actions.canAccept ? (
            <Button
              type="button"
              disabled={busyAction === "accept"}
              onClick={onAccept}
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
            >
              {busyAction === "accept" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Accept order
            </Button>
          ) : null}
        </Div>
      </Div>
    </Div>
  )
}

function RejectModal({ open, reason, setReason, busy, onClose, onConfirm }) {
  if (!open) return null
  return (
    <Div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0">
      <Button type="button" className="absolute inset-0" aria-label="Close" onClick={onClose} />
      <Div className="relative z-[1] w-full max-w-md rounded-t-3xl border border-gray-100 bg-white p-4 shadow-2xl">
        <Div className="mb-3 flex items-center justify-between">
          <H3 className="text-base font-bold text-gray-900">Reject order</H3>
          <Button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full"
          >
            <X className="h-4 w-4 text-gray-500" />
          </Button>
        </Div>
        <P className="mb-3 text-xs text-gray-500">Select a reason for rejection.</P>
        <Div className="max-h-[40vh] space-y-2 overflow-y-auto">
          {REJECT_REASONS.map((item) => (
            <Button
              key={item}
              type="button"
              onClick={() => setReason(item)}
              className={`w-full rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition-colors ${
                reason === item
                  ? "border-orange-500 bg-orange-500/5 text-orange-500"
                  : "border-gray-100 text-gray-700"
              }`}
            >
              {item}
            </Button>
          ))}
        </Div>
        <Div className="mt-4 flex gap-2">
          <Button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-gray-200 py-2.5 text-sm font-bold text-gray-700"
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!reason || busy}
            onClick={onConfirm}
            className="flex-1 rounded-xl bg-red-600 py-2.5 text-sm font-bold text-white disabled:opacity-50"
          >
            {busy ? "Rejecting…" : "Confirm reject"}
          </Button>
        </Div>
      </Div>
    </Div>
  )
}

export default function OrderDetails() {
  const { orderId } = useParams()
  const goBack = useRestaurantBackNavigation()

  const [model, setModel] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [busyAction, setBusyAction] = useState("")
  const [prepMinutes, setPrepMinutes] = useState(20)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [rejectReason, setRejectReason] = useState("")
  const [printing, setPrinting] = useState(false)

  const loadOrder = useCallback(async () => {
    if (!orderId) return
    try {
      setLoading(true)
      setError(null)
      const response = await restaurantAPI.getOrderById(orderId)
      const order = response?.data?.data?.order || response?.data?.order
      if (!order) {
        setModel(null)
        setError("Order not found")
        return
      }
      const next = normalizeRestaurantOrder(order)
      setModel(next)
      if (next?.preparationTime) setPrepMinutes(next.preparationTime)
    } catch (err) {
      if (err?.response?.status !== 401) {
        setError(err?.response?.data?.message || err?.message || "Failed to load order")
      }
      setModel(null)
    } finally {
      setLoading(false)
    }
  }, [orderId])

  useEffect(() => {
    loadOrder()
  }, [loadOrder])

  const actionId = useMemo(
    () => model?.mongoId || model?.orderId || orderId,
    [model, orderId],
  )

  const handleAccept = async () => {
    try {
      setBusyAction("accept")
      await restaurantAPI.acceptOrder(actionId, prepMinutes)
      toast.success("Order accepted")
      await loadOrder()
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to accept order")
    } finally {
      setBusyAction("")
    }
  }

  const handleMarkReady = async () => {
    try {
      setBusyAction("ready")
      await restaurantAPI.markOrderReady(actionId)
      toast.success("Order marked ready")
      await loadOrder()
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to mark ready")
    } finally {
      setBusyAction("")
    }
  }

  const handleUpdatePrep = async () => {
    try {
      setBusyAction("prep")
      await restaurantAPI.updatePreparationTime(actionId, prepMinutes)
      toast.success("Preparation time updated")
      await loadOrder()
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to update prep time")
    } finally {
      setBusyAction("")
    }
  }

  const handleReject = async () => {
    try {
      setBusyAction("reject")
      await restaurantAPI.rejectOrder(actionId, rejectReason)
      toast.success("Order rejected")
      setRejectOpen(false)
      setRejectReason("")
      await loadOrder()
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to reject order")
    } finally {
      setBusyAction("")
    }
  }

  const handlePrintReceipt = async () => {
    if (!model) return
    try {
      setPrinting(true)
      const doc = new jsPDF()
      doc.setFontSize(14)
      doc.text("Order Receipt", 14, 18)
      doc.setFontSize(10)
      doc.text(`Order #${model.orderId}`, 14, 26)
      doc.text(`Status: ${model.statusLabel}`, 14, 32)
      doc.text(`Customer: ${model.customer.name}`, 14, 38)
      doc.text(`Placed: ${model.createdAtLabel}`, 14, 44)

      autoTable(doc, {
        startY: 50,
        head: [["Item", "Qty", "Amount"]],
        body: model.items.map((item) => [
          item.name + (item.variant ? ` (${item.variant})` : ""),
          String(item.quantity),
          formatMoney(item.lineTotal),
        ]),
      })

      const finalY = doc.lastAutoTable?.finalY || 60
      doc.text(`Grand total: ${formatMoney(model.bill.grandTotal)}`, 14, finalY + 10)
      doc.text(`Net earnings: ${formatMoney(model.earnings.netEarnings)}`, 14, finalY + 16)
      doc.save(`order-${model.orderId}.pdf`)
      toast.success("Receipt downloaded")
    } catch {
      toast.error("Could not generate receipt")
    } finally {
      setPrinting(false)
    }
  }

  return (
    <RestaurantPageShell
      title="Order details"
      subtitle={model ? `#${model.orderId}` : "Loading order"}
      onBack={goBack}
      maxWidth="6xl"
      contentClassName="py-4 space-y-4"
      actions={
        model ? (
          <Div className="flex items-center gap-2">
            {model.canResendNotification ? (
              <ResendNotificationButton
                orderId={model.orderId}
                mongoId={model.mongoId}
                onSuccess={loadOrder}
              />
            ) : null}
            <Button
              type="button"
              onClick={handlePrintReceipt}
              disabled={printing}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 text-xs font-bold text-gray-700 disabled:opacity-50"
            >
              {printing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
              <Span className="hidden">Receipt</Span>
            </Button>
          </Div>
        ) : null
      }
    >
      {loading ? (
        <Div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Div
              key={i}
              className="h-28 animate-pulse rounded-2xl border border-gray-100 bg-gray-100/80"
            />
          ))}
        </Div>
      ) : error ? (
        <Div className="rounded-2xl border border-red-100 bg-white px-6 py-14 text-center">
          <EmptyBlock title="Couldn’t load order" subtitle={error} />
          <Button
            type="button"
            onClick={loadOrder}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-bold text-white"
          >
            <RefreshCw className="h-4 w-4" />
            Try again
          </Button>
        </Div>
      ) : !model ? (
        <Div className="rounded-2xl border border-gray-100 bg-white">
          <EmptyBlock title="Order not found" subtitle="This order may have been removed or you don’t have access." />
        </Div>
      ) : (
        <>
          <OrderActionsBar
            model={model}
            busyAction={busyAction}
            prepMinutes={prepMinutes}
            setPrepMinutes={setPrepMinutes}
            onAccept={handleAccept}
            onRejectOpen={() => setRejectOpen(true)}
            onMarkReady={handleMarkReady}
            onUpdatePrep={handleUpdatePrep}
          />

          <Div className="grid gap-4">
            <Div className="space-y-4">
              <OrderOverviewSection
                model={model}
                onCopy={() => toast.success("Order ID copied")}
              />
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
        </>
      )}

      <RejectModal
        open={rejectOpen}
        reason={rejectReason}
        setReason={setRejectReason}
        busy={busyAction === "reject"}
        onClose={() => {
          if (busyAction === "reject") return
          setRejectOpen(false)
        }}
        onConfirm={handleReject}
      />
    </RestaurantPageShell>
  )
}
