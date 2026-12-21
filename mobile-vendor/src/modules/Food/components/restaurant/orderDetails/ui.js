import { Button, Div, H2, P, Section, Span } from "@/dom/elements";
import { navigator } from "@/dom/browser";
import { memo } from "react"
import { Copy, CheckCircle2, Circle, XCircle, Clock3 } from "@/dom/lucide"
import { formatMoney } from "@/modules/Food/components/restaurant/orderDetails/normalizeRestaurantOrder"

export const SectionCard = memo(function SectionCard({
  title,
  subtitle,
  icon: Icon,
  action,
  children,
  className = "",
}) {
  return (
    <Section
      className={`rounded-2xl border border-gray-100 bg-white ${className}`}
    >
      {(title || action) && (
        <Div className="flex items-start justify-between gap-3 border-b border-gray-50 px-4 py-3">
          <Div className="min-w-0 flex items-start gap-2.5">
            {Icon ? (
              <Span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-500">
                <Icon className="h-4 w-4" />
              </Span>
            ) : null}
            <Div className="min-w-0">
              {title ? (
                <H2 className="text-sm font-bold text-gray-900">{title}</H2>
              ) : null}
              {subtitle ? (
                <P className="mt-0.5 text-[11px] text-gray-400">{subtitle}</P>
              ) : null}
            </Div>
          </Div>
          {action ? <Div className="shrink-0">{action}</Div> : null}
        </Div>
      )}
      <Div className="px-4 py-3.5">{children}</Div>
    </Section>
  )
})

export function MetaRow({ label, value, mono = false, emphasize = false }) {
  if (value == null || value === "") return null
  return (
    <Div className="flex items-start justify-between gap-4 py-1.5">
      <Span className="text-xs text-gray-500">{label}</Span>
      <Span
        className={`max-w-[65%] text-right text-xs ${
          emphasize
            ? "font-extrabold text-gray-900"
            : "font-semibold text-gray-800"
        } ${mono ? "font-mono" : ""} break-words`}
      >
        {value}
      </Span>
    </Div>
  )
}

export function MoneyRow({ label, value, muted = false, strong = false, negative = false }) {
  const amount = Number(value || 0)
  if (!strong && !amount && muted) return null
  return (
    <Div className="flex items-center justify-between gap-3 py-1.5">
      <Span className={`text-xs ${strong ? "font-bold text-gray-900" : "text-gray-500"}`}>
        {label}
      </Span>
      <Span
        className={`tabular-nums text-xs ${
          strong
            ? "font-extrabold text-gray-900"
            : negative || amount < 0
              ? "font-semibold text-emerald-600"
              : "font-semibold text-gray-800"
        }`}
      >
        {negative || amount < 0 ? `-${formatMoney(Math.abs(amount))}` : formatMoney(amount)}
      </Span>
    </Div>
  )
}

export function StatusPill({ label, className = "" }) {
  return (
    <Span
      className={`inline-flex max-w-full items-center truncate rounded-lg border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${className}`}
    >
      {label}
    </Span>
  )
}

export function CopyButton({ value, onCopied }) {
  return (
    <Button
      type="button"
      onClick={async (e) => {
        e.stopPropagation()
        try {
          await navigator.clipboard.writeText(String(value || ""))
          onCopied?.()
        } catch {
          // ignore
        }
      }}
      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-400"
      aria-label="Copy"
    >
      <Copy className="h-3.5 w-3.5" />
    </Button>
  )
}

export function TimelineIcon({ state }) {
  if (state === "done" || state === "current") {
    return <CheckCircle2 className={`h-4.5 w-4.5 ${state === "current" ? "text-orange-500" : "text-emerald-500"}`} />
  }
  if (state === "skipped") {
    return <XCircle className="h-4.5 w-4.5 text-gray-300" />
  }
  return <Circle className="h-4.5 w-4.5 text-gray-300" />
}

export function EmptyBlock({ icon: Icon = Clock3, title, subtitle }) {
  return (
    <Div className="flex flex-col items-center justify-center gap-2 px-4 py-8 text-center">
      <Div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gray-50 text-gray-400">
        <Icon className="h-5 w-5" />
      </Div>
      <P className="text-sm font-bold text-gray-700">{title}</P>
      {subtitle ? <P className="text-xs text-gray-400 max-w-xs">{subtitle}</P> : null}
    </Div>
  )
}
