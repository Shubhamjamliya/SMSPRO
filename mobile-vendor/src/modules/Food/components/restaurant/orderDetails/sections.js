import { A, Div, Li, Ol, P, Span, Ul } from "@/dom/elements";
import { memo } from "react"
import {
  Bike,
  ClipboardList,
  MapPin,
  Package,
  Phone,
  Receipt,
  ScrollText,
  UserRound,
  Wallet,
  Ban,
  History,
} from "@/dom/lucide"
import {
  SectionCard,
  MetaRow,
  MoneyRow,
  StatusPill,
  CopyButton,
  TimelineIcon,
  EmptyBlock,
} from "@/modules/Food/components/restaurant/orderDetails/ui"
import { formatMoney } from "@/modules/Food/components/restaurant/orderDetails/normalizeRestaurantOrder"

const paymentToneClass = {
  green: "bg-emerald-50 text-emerald-700 border-emerald-100",
  amber: "bg-amber-50 text-amber-800 border-amber-100",
  red: "bg-red-50 text-red-700 border-red-100",
  purple: "bg-violet-50 text-violet-700 border-violet-100",
}

export const OrderOverviewSection = memo(function OrderOverviewSection({
  model,
  onCopy,
}) {
  return (
    <SectionCard
      title="Order overview"
      subtitle="Key identifiers and status"
      icon={ClipboardList}
      action={
        <Div className="flex flex-wrap items-center justify-end gap-1.5">
          <StatusPill label={model.statusLabel} className={model.statusTone} />
          <StatusPill
            label={model.payment.statusMeta.label}
            className={paymentToneClass[model.payment.statusMeta.tone] || paymentToneClass.amber}
          />
        </Div>
      }
    >
      <Div className="grid gap-1">
        <Div className="flex items-center justify-between gap-2 py-1.5">
          <Span className="text-xs text-gray-500">Order ID</Span>
          <Div className="flex items-center gap-1">
            <Span className="font-mono text-sm font-bold text-gray-900">
              #{model.orderId}
            </Span>
            <CopyButton value={model.orderId} onCopied={onCopy} />
          </Div>
        </Div>
        <MetaRow label="Order status" value={model.statusLabel} />
        <MetaRow label="Payment status" value={model.payment.statusMeta.label} />
        <MetaRow label="Payment method" value={model.payment.methodLabel} />
        <MetaRow label="Placed on" value={model.createdAtLabel} />
        <MetaRow label="Accepted at" value={model.acceptedAtLabel || "—"} />
        <MetaRow
          label="Prep time"
          value={
            model.preparationTime != null
              ? `${model.preparationTime} min`
              : "—"
          }
        />
        <MetaRow label="Est. ready by" value={model.estimatedReadyAtLabel || "—"} />
        {model.cancelled && model.cancellation ? (
          <MetaRow label="Cancelled at" value={model.cancellation.cancelledAtLabel || "—"} />
        ) : null}
      </Div>
    </SectionCard>
  )
})

export const OrderTimelineSection = memo(function OrderTimelineSection({ journey }) {
  return (
    <SectionCard
      title="Order status timeline"
      subtitle="Complete journey with timestamps"
      icon={ScrollText}
    >
      {!journey?.length ? (
        <EmptyBlock title="No timeline yet" subtitle="Status updates will appear here." />
      ) : (
        <Ol className="space-y-0">
          {journey.map((step, index) => (
            <Li key={step.id} className="relative flex gap-3 pb-4 last:pb-0">
              {index < journey.length - 1 ? (
                <Span className="absolute left-[9px] top-5 bottom-0 w-px bg-gray-100" />
              ) : null}
              <Span className="relative z-[1] mt-0.5 shrink-0">
                <TimelineIcon state={step.state} />
              </Span>
              <Div className="min-w-0 flex-1 pt-0.5">
                <Div className="flex flex-wrap items-baseline justify-between gap-2">
                  <P
                    className={`text-sm font-bold ${
                      step.state === "upcoming" || step.state === "skipped"
                        ? "text-gray-400"
                        : "text-gray-900"
                    }`}
                  >
                    {step.label}
                  </P>
                  <P className="text-[11px] tabular-nums text-gray-400">
                    {step.atLabel || (step.state === "upcoming" ? "Pending" : "—")}
                  </P>
                </Div>
              </Div>
            </Li>
          ))}
        </Ol>
      )}
    </SectionCard>
  )
})

export const CustomerDetailsSection = memo(function CustomerDetailsSection({ model }) {
  return (
    <SectionCard title="Customer details" icon={UserRound}>
      <Div className="space-y-3">
        <Div className="flex items-start gap-3">
          <Div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gray-50 text-gray-500">
            <UserRound className="h-4.5 w-4.5" />
          </Div>
          <Div className="min-w-0">
            <P className="text-sm font-bold text-gray-900">{model.customer.name}</P>
            {model.customer.phone ? (
              <A
                href={`tel:${model.customer.phone}`}
                className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-semibold text-orange-500"
              >
                <Phone className="h-3.5 w-3.5" />
                {model.customer.phone}
              </A>
            ) : (
              <P className="mt-0.5 text-xs text-gray-400">Phone not available</P>
            )}
          </Div>
        </Div>

        <Div className="rounded-xl bg-gray-50/80 p-3">
          <Div className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
            <Div className="min-w-0">
              <P className="text-[11px] font-bold uppercase tracking-wide text-gray-400">
                Delivery address
              </P>
              <P className="mt-1 text-sm font-medium text-gray-800 break-words">
                {model.address.full}
              </P>
              {model.address.instructions ? (
                <P className="mt-2 text-xs text-gray-500">
                  <Span className="font-semibold text-gray-600">Instructions: </Span>
                  {model.address.instructions}
                </P>
              ) : null}
            </Div>
          </Div>
        </Div>

        {model.notes ? (
          <Div className="rounded-xl border border-amber-100 bg-amber-50/60 px-3 py-2.5 text-xs text-amber-900">
            <Span className="font-bold">Order notes: </Span>
            {model.notes}
          </Div>
        ) : null}

        {model.cutlery ? (
          <P className="text-[11px] font-semibold text-gray-500">Cutlery requested</P>
        ) : null}
      </Div>
    </SectionCard>
  )
})

export const OrderedItemsSection = memo(function OrderedItemsSection({ items }) {
  return (
    <SectionCard
      title="Ordered items"
      subtitle={`${items.length} line item${items.length === 1 ? "" : "s"}`}
      icon={Package}
    >
      {!items.length ? (
        <EmptyBlock title="No items" subtitle="This order has no item lines." />
      ) : (
        <Ul className="divide-y divide-gray-50">
          {items.map((item) => (
            <Li key={item.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
              <Div
                className={`mt-1 h-3 w-3 shrink-0 rounded-sm border-2 ${
                  item.isVeg ? "border-emerald-600" : "border-red-600"
                }`}
                aria-hidden
              />
              <Div className="min-w-0 flex-1">
                <Div className="flex items-start justify-between gap-3">
                  <Div className="min-w-0">
                    <P className="text-sm font-bold text-gray-900">
                      {item.quantity}× {item.name}
                    </P>
                    {item.variant ? (
                      <P className="mt-0.5 text-[11px] text-gray-500">Variant: {item.variant}</P>
                    ) : null}
                  </Div>
                  <Div className="shrink-0 text-right">
                    <P className="text-sm font-extrabold tabular-nums text-gray-900">
                      {formatMoney(item.lineTotal)}
                    </P>
                    <P className="text-[11px] text-gray-400 tabular-nums">
                      {formatMoney(item.unitPrice)} each
                    </P>
                  </Div>
                </Div>

                {item.addons?.length ? (
                  <Ul className="mt-2 space-y-1 rounded-lg bg-gray-50 px-2.5 py-2">
                    {item.addons.map((addon, idx) => (
                      <Li
                        key={`${addon.name}-${idx}`}
                        className="flex items-center justify-between gap-2 text-[11px] text-gray-600"
                      >
                        <Span>
                          + {addon.quantity > 1 ? `${addon.quantity}× ` : ""}
                          {addon.name}
                        </Span>
                        <Span className="tabular-nums font-semibold">
                          {formatMoney(addon.total)}
                        </Span>
                      </Li>
                    ))}
                  </Ul>
                ) : null}

                {item.notes ? (
                  <P className="mt-2 text-[11px] text-amber-700">
                    Note: {item.notes}
                  </P>
                ) : null}
              </Div>
            </Li>
          ))}
        </Ul>
      )}
    </SectionCard>
  )
})

export const AmountBreakdownSection = memo(function AmountBreakdownSection({ model }) {
  const { bill, payment } = model
  return (
    <SectionCard title="Amount breakdown" icon={Receipt}>
      <Div className="space-y-0.5">
        <MoneyRow label="Item subtotal" value={bill.itemSubtotal} />
        <MoneyRow label="Add-on charges" value={bill.addonCharges} muted />
        <MoneyRow label="Packaging charges" value={bill.packagingFee} muted />
        <MoneyRow label="Delivery charges" value={bill.deliveryCharges} muted />
        <MoneyRow label="Delivery speed fee" value={bill.deliverySpeedFee} muted />
        <MoneyRow label="Taxes / GST" value={bill.taxes} muted />
        <MoneyRow label="Platform charges" value={bill.platformCharges} muted />
        {bill.couponDiscount > 0 ? (
          <MoneyRow
            label={bill.couponCode ? `Coupon (${bill.couponCode})` : "Coupon discount"}
            value={-bill.couponDiscount}
            negative
          />
        ) : null}
        <MoneyRow label="Item discount" value={-bill.itemDiscount} muted negative />
        <MoneyRow label="Wallet discount" value={-bill.walletDiscount} muted negative />
        <MoneyRow label="Other discount" value={-bill.otherDiscount} muted negative />

        <Div className="my-2 border-t border-dashed border-gray-100" />
        <MoneyRow label="Grand total" value={bill.grandTotal} strong />
        <MoneyRow label="Amount paid" value={payment.amountPaid} />
        <MoneyRow
          label="Amount pending"
          value={payment.statusMeta.key === "paid" || payment.statusMeta.key === "refunded" ? 0 : payment.amountPending}
          muted={payment.statusMeta.key === "paid"}
        />
      </Div>
    </SectionCard>
  )
})

export const RestaurantEarningsSection = memo(function RestaurantEarningsSection({ earnings }) {
  return (
    <SectionCard
      title="Restaurant earnings"
      subtitle="How your payout is calculated for this order"
      icon={Wallet}
      className="border-orange-500/20"
    >
      <Div className="mb-3 rounded-xl bg-gradient-to-br from-orange-500 to-orange-400 p-4 text-white">
        <P className="text-[11px] font-bold uppercase tracking-wide text-white/80">
          Net restaurant earnings
        </P>
        <P className="mt-1 text-2xl font-black tabular-nums tracking-tight">
          {formatMoney(earnings.netEarnings)}
        </P>
        <P className="mt-1 text-[11px] text-white/80">{earnings.settlementStatus}</P>
      </Div>

      <Div className="space-y-0.5">
        <MoneyRow label="Order value (items + packaging)" value={earnings.orderValue} />
        <MetaRow
          label="Commission %"
          value={`${Number(earnings.commissionPct || 0).toLocaleString("en-IN", {
            maximumFractionDigits: 2,
          })}%`}
        />
        <MoneyRow label="Commission amount" value={earnings.commissionAmt} />
        {earnings.restaurantDeliveryFee > 0 ? (
          <MoneyRow label="Restaurant delivery fee (deducted)" value={earnings.restaurantDeliveryFee} />
        ) : null}
        {earnings.taxOnCommission > 0 ? (
          <MoneyRow label="Tax on commission" value={earnings.taxOnCommission} />
        ) : null}
        <Div className="my-2 border-t border-dashed border-gray-100" />
        <MoneyRow label="Net restaurant earnings" value={earnings.netEarnings} strong />
        <MetaRow label="Settlement status" value={earnings.settlementStatus} />
        {earnings.settlementDateLabel ? (
          <MetaRow label="Settlement date" value={earnings.settlementDateLabel} />
        ) : null}
      </Div>
      <P className="mt-3 text-[11px] leading-relaxed text-gray-400">
        Net earnings = order value − restaurant delivery fee − commission. Final settlement
        appears in Hub Finance after the settlement cycle.
      </P>
    </SectionCard>
  )
})

export const DeliveryInfoSection = memo(function DeliveryInfoSection({ delivery }) {
  const hasPartner = Boolean(delivery.partnerName || delivery.partnerPhone)
  return (
    <SectionCard title="Delivery information" icon={Bike}>
      <Div className="space-y-3">
        {hasPartner ? (
          <Div className="flex items-start gap-3 rounded-xl bg-gray-50/80 p-3">
            <Div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-orange-500 shadow-sm">
              <Bike className="h-4.5 w-4.5" />
            </Div>
            <Div className="min-w-0">
              <P className="text-sm font-bold text-gray-900">
                {delivery.partnerName || "Delivery partner"}
              </P>
              {delivery.partnerPhone ? (
                <A
                  href={`tel:${delivery.partnerPhone}`}
                  className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-orange-500"
                >
                  <Phone className="h-3.5 w-3.5" />
                  {delivery.partnerPhone}
                </A>
              ) : null}
              {delivery.partnerRating != null ? (
                <P className="mt-1 text-[11px] text-gray-500">
                  Rating {Number(delivery.partnerRating).toFixed(1)}★
                </P>
              ) : null}
            </Div>
          </Div>
        ) : (
          <P className="text-xs text-gray-400">Delivery partner not assigned yet.</P>
        )}

        <Div className="grid gap-1">
          <MetaRow label="Dispatch status" value={delivery.dispatchStatus || "—"} />
          <MetaRow label="Distance" value={delivery.distanceLabel || "—"} />
          <MetaRow label="Pickup time" value={delivery.pickupAtLabel || "—"} />
          <MetaRow label="Delivery time" value={delivery.deliveredAtLabel || "—"} />
          <MetaRow label="Estimated ready / delivery" value={delivery.estimatedDeliveryLabel || "—"} />
          <MetaRow label="Actual delivery" value={delivery.actualDeliveryLabel || "—"} />
        </Div>
      </Div>
    </SectionCard>
  )
})

export const CancellationDetailsSection = memo(function CancellationDetailsSection({
  cancellation,
}) {
  if (!cancellation) return null
  return (
    <SectionCard title="Cancellation details" icon={Ban} className="border-red-100">
      <Div className="mb-3 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-700">
        {cancellation.summary || "This order was cancelled."}
      </Div>
      <Div className="space-y-1">
        <MetaRow label="Reason" value={cancellation.reason} emphasize />
        <MetaRow label="Cancelled by" value={cancellation.cancelledBy} />
        <MetaRow label="Cancellation time" value={cancellation.cancelledAtLabel || "—"} />
        <MetaRow label="Refund status" value={cancellation.refundStatus || "—"} />
        {cancellation.refundAmount > 0 ? (
          <MoneyRow label="Refund amount" value={cancellation.refundAmount} />
        ) : null}
        {cancellation.historyNote && cancellation.historyNote !== cancellation.reason ? (
          <MetaRow label="System note" value={cancellation.historyNote} />
        ) : null}
      </Div>
    </SectionCard>
  )
})

export const ActivityLogSection = memo(function ActivityLogSection({ activityLog }) {
  return (
    <SectionCard
      title="Activity log"
      subtitle="Chronological audit of order events"
      icon={History}
    >
      {!activityLog?.length ? (
        <EmptyBlock
          title="No activity yet"
          subtitle="Status changes will be logged here automatically."
        />
      ) : (
        <Ul className="space-y-2.5">
          {activityLog.map((entry) => (
            <Li
              key={entry.id}
              className="rounded-xl border border-gray-100 px-3 py-2.5"
            >
              <Div className="flex flex-wrap items-baseline justify-between gap-2">
                <P className="text-sm font-bold text-gray-900">
                  {entry.from} → {entry.to}
                </P>
                <P className="text-[11px] tabular-nums text-gray-400">{entry.atLabel}</P>
              </Div>
              <P className="mt-1 text-[11px] text-gray-500">By {entry.byRole}</P>
              {entry.note ? (
                <P className="mt-1 text-xs text-gray-600">{entry.note}</P>
              ) : null}
            </Li>
          ))}
        </Ul>
      )}
    </SectionCard>
  )
})
