import { Button, Div, P, Span } from "@/dom/elements";
import { useState, useMemo, useEffect } from "react"
import useRestaurantBackNavigation from "@/modules/Food/hooks/useRestaurantBackNavigation"
import { Mail, CheckCircle2, FileDown, Store } from "@/dom/lucide"
import { toast } from "@/dom/toast"
import RestaurantPageShell from "@/modules/Food/components/restaurant/RestaurantPageShell"

const REPORT_VIEWS = [
  { id: "detailed", label: "Detailed report",    desc: "Full breakdown of all orders and revenue" },
  { id: "item",     label: "Item sales report",  desc: "Sales count and revenue by menu item" },
]

const VIEW_TYPES = [
  { id: "DAILY",   label: "Daily" },
  { id: "WEEKLY",  label: "Weekly" },
  { id: "MONTHLY", label: "Monthly" },
]

export default function DownloadReport() {
  const goBack = useRestaurantBackNavigation()
  const [reportView, setReportView] = useState("detailed")
  const [viewType, setViewType]     = useState("DAILY")
  const [duration, setDuration]     = useState("7")
  const [sending, setSending]       = useState(false)

  const durations = useMemo(() => {
    if (viewType === "WEEKLY")  return [{ id: "4w", label: "Last 4 weeks" }, { id: "8w", label: "Last 8 weeks" }, { id: "12w", label: "Last 12 weeks" }, { id: "custom", label: "Custom" }]
    if (viewType === "MONTHLY") return [{ id: "3m", label: "Last 3 months" }, { id: "6m", label: "Last 6 months" }, { id: "12m", label: "Last 12 months" }, { id: "custom", label: "Custom" }]
    return [{ id: "7", label: "Last 7 days" }, { id: "14", label: "Last 14 days" }, { id: "30", label: "Last 30 days" }, { id: "custom", label: "Custom" }]
  }, [viewType])

  useEffect(() => {
    if (!durations.find(d => d.id === duration)) setDuration(durations[0].id)
  }, [viewType, durations, duration])

  const handleSend = async () => {
    setSending(true)
    await new Promise(r => setTimeout(r, 800))
    setSending(false)
    toast.success("Report queued — we'll email it to you shortly.")
  }

  return (
    <RestaurantPageShell
      title="Download Report"
      subtitle="Export order and sales data via email"
      onBack={goBack}
      maxWidth="lg"
      contentClassName="flex flex-col space-y-5"
    >
      {/* Outlet banner */}
      <Div className="-mx-4 -mt-4 bg-amber-50 border-b border-amber-100 px-4 py-2.5 flex items-center gap-2">
        <Store className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
        <P className="text-xs text-amber-800">
          Generating report for <Span className="font-semibold">All Outlets</Span>
        </P>
      </Div>

      <Div className="space-y-5">
        {/* Report view */}
        <Div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <P className="text-xs font-bold text-gray-400 uppercase tracking-widest px-4 pt-4 pb-3">Report type</P>
          <Div className="space-y-0 pb-2">
            {REPORT_VIEWS.map(opt => {
              const active = reportView === opt.id
              return (
                <Button
                  key={opt.id}
                  onClick={() => setReportView(opt.id)}
                  className="w-full flex items-center gap-3 px-4 py-3 transition-colors"
                >
                  <Div className={`w-4.5 h-4.5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
                    active ? "border-orange-500 bg-orange-500" : "border-gray-300"
                  }`} style={{ width: 18, height: 18 }}>
                    {active && <Div className="w-2 h-2 rounded-full bg-white" />}
                  </Div>
                  <Div className="text-left">
                    <P className={`text-sm font-semibold ${active ? "text-orange-500" : "text-gray-900"}`}>{opt.label}</P>
                    <P className="text-xs text-gray-400">{opt.desc}</P>
                  </Div>
                </Button>
              )
            })}
          </Div>
        </Div>

        {/* View type */}
        <Div className="bg-white rounded-2xl border border-gray-100 p-4">
          <P className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">View data by</P>
          <Div className="grid grid-cols-3 gap-2">
            {VIEW_TYPES.map(t => {
              const active = viewType === t.id
              return (
                <Button
                  key={t.id}
                  onClick={() => setViewType(t.id)}
                  className={`py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    active
                      ? "bg-orange-500 text-white"
                      : "bg-gray-100 text-gray-600"
                  }`}
                >
                  {t.label}
                </Button>
              )
            })}
          </Div>
        </Div>

        {/* Duration */}
        <Div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <P className="text-xs font-bold text-gray-400 uppercase tracking-widest px-4 pt-4 pb-3">Duration</P>
          <Div className="space-y-0 pb-2">
            {durations.map(opt => {
              const active = duration === opt.id
              return (
                <Button
                  key={opt.id}
                  onClick={() => setDuration(opt.id)}
                  className="w-full flex items-center gap-3 px-4 py-3 transition-colors"
                >
                  <Div className={`w-4.5 h-4.5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
                    active ? "border-orange-500 bg-orange-500" : "border-gray-300"
                  }`} style={{ width: 18, height: 18 }}>
                    {active && <Div className="w-2 h-2 rounded-full bg-white" />}
                  </Div>
                  <P className={`text-sm font-semibold ${active ? "text-orange-500" : "text-gray-900"}`}>{opt.label}</P>
                </Button>
              )
            })}
          </Div>
        </Div>
      </Div>

      <Div className="pt-4 mt-auto border-t border-gray-100">
        <Button
          onClick={handleSend}
          disabled={sending}
          className="w-full h-12 bg-orange-500 disabled:bg-gray-200 disabled:text-gray-400 text-white font-semibold text-sm rounded-2xl active:scale-[0.98] transition-all flex items-center justify-center gap-2"
        >
          {sending ? (
            <><Span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Sending…</>
          ) : (
            <><Mail className="w-4 h-4" strokeWidth={2} /> Send report via email</>
          )}
        </Button>
      </Div>
    </RestaurantPageShell>
  )
}
