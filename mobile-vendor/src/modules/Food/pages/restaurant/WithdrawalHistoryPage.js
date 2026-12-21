import { Button, Div, P, Span } from "@/dom/elements";
import { useState, useEffect } from "react"
import useRestaurantBackNavigation from "@/modules/Food/hooks/useRestaurantBackNavigation"
import { ArrowDownToLine, Loader2, CheckCircle2, Clock, XCircle } from "@/dom/lucide"
import { restaurantAPI } from "@/services/api"
import RestaurantPageShell from "@/modules/Food/components/restaurant/RestaurantPageShell"

const debugError = (...args) => {}

function fmt(amount) {
  return `₹${Number(amount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function fmtDate(iso) {
  if (!iso) return "N/A"
  return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
}

const STATUS_CFG = {
  Pending:   { label: "Pending",   icon: Clock,         bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-200" },
  Approved:  { label: "Approved",  icon: CheckCircle2,  bg: "bg-green-50",  text: "text-green-700",  border: "border-green-200" },
  Processed: { label: "Processed", icon: CheckCircle2,  bg: "bg-green-50",  text: "text-green-700",  border: "border-green-200" },
  Rejected:  { label: "Rejected",  icon: XCircle,       bg: "bg-red-50",      text: "text-red-700",      border: "border-red-200" },
}

export default function WithdrawalHistoryPage() {
  const goBack = useRestaurantBackNavigation()
  const [tab, setTab] = useState("pending")
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true)
        const res = await restaurantAPI.getWithdrawalHistory()
        const history = res?.data?.data || []
        setRequests(history.map(h => ({
          id: h._id,
          amount: h.amount,
          status: h.status === "approved" ? "Approved" : h.status === "rejected" ? "Rejected" : "Pending",
          requestedAt: h.createdAt,
          processedAt: h.processedAt,
        })))
      } catch (e) {
        if (e.response?.status !== 401) debugError("Error:", e)
      } finally { setLoading(false) }
    }
    load()
  }, [])

  const pending   = requests.filter(r => r.status === "Pending")
  const completed = requests.filter(r => r.status === "Approved" || r.status === "Processed" || r.status === "Rejected")

  const list = tab === "pending" ? pending : completed

  const Empty = ({ label }) => (
    <Div className="flex flex-col items-center justify-center py-16 text-center">
      <Div className="w-14 h-14 bg-gray-100 rounded-2xl flex items-center justify-center mb-4">
        <ArrowDownToLine className="w-7 h-7 text-gray-300" strokeWidth={1.5} />
      </Div>
      <P className="text-sm font-semibold text-gray-500">{label}</P>
    </Div>
  )

  const tabButtons = (
    <Div className="flex gap-4">
      {[
        { id: "pending",   label: "Pending", count: pending.length },
        { id: "completed", label: "Completed", count: completed.length },
      ].map(t => (
        <Button
          key={t.id}
          onClick={() => setTab(t.id)}
          className={`relative pb-3 text-sm font-semibold transition-colors flex items-center gap-2 ${
            tab === t.id
              ? "text-orange-500"
              : "text-gray-400"
          }`}
        >
          {t.label}
          {t.count > 0 && (
            <Span className={`text-[10px] font-bold min-w-[18px] h-[18px] flex items-center justify-center rounded-full px-1 ${
              tab === t.id ? "bg-orange-500 text-white" : "bg-gray-100 text-gray-500"
            }`}>{t.count}</Span>
          )}
          {tab === t.id && (
            <Span className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-500 rounded-t-full" />
          )}
        </Button>
      ))}
    </Div>
  )

  return (
    <RestaurantPageShell
      title="Withdrawal History"
      subtitle="Track your withdrawal requests"
      onBack={goBack}
      maxWidth="2xl"
      tabs={tabButtons}
    >
        {loading ? (
          <Div className="flex items-center justify-center py-16">
            <Loader2 className="w-7 h-7 text-gray-300 animate-spin" />
          </Div>
        ) : list.length === 0 ? (
          <Empty label={tab === "pending" ? "No pending withdrawals" : "No completed withdrawals"} />
        ) : (
          <Div className="space-y-3">
            {list.map(req => {
              const cfg = STATUS_CFG[req.status] || STATUS_CFG.Pending
              const Icon = cfg.icon
              return (
                <Div key={req.id} className="bg-white rounded-2xl border border-gray-100 p-4">
                  <Div className="flex items-start justify-between gap-3">
                    <Div>
                      <P className="text-xl font-bold text-gray-900">{fmt(req.amount)}</P>
                      <P className="text-xs text-gray-400 mt-1">
                        {tab === "pending"
                          ? `Requested: ${fmtDate(req.requestedAt)}`
                          : `Processed: ${fmtDate(req.processedAt || req.requestedAt)}`
                        }
                      </P>
                    </Div>
                    <Div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold ${cfg.bg} ${cfg.text} ${cfg.border}`}>
                      <Icon className="w-3.5 h-3.5" strokeWidth={2} />
                      {cfg.label}
                    </Div>
                  </Div>
                </Div>
              )
            })}
          </Div>
        )}
    </RestaurantPageShell>
  )
}
