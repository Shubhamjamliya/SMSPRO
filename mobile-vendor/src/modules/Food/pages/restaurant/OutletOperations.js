import { CustomEvent, Event, localStorage, window } from "@/dom/browser";
import { Button, Div, H2, H3, Label, P, Span } from "@/dom/elements";
import { useState, useEffect, useRef } from "react"
import { useNavigate, useSearchParams } from "@/dom/router"
import { motion, AnimatePresence } from "@/dom/motion"
import { Clock, Zap, Truck, ChevronUp, ChevronDown, Users, PackageCheck, AlertCircle, CheckCircle } from "@/dom/lucide"
import { Switch } from "@/modules/Food/components/ui/switch"
import { MobileTimePicker } from "@/dom/time-picker"
import { LocalizationProvider } from "@/dom/time-picker"
import { AdapterDateFns } from "@/dom/time-picker"
import { Modal, ModalFooter } from "@/modules/Food/components/restaurant/Modal"
import { restaurantAPI } from "@/services/api"
import { useCompanyName } from "@/modules/Food/hooks/useCompanyName"
import RestaurantPageShell from "@/modules/Food/components/restaurant/RestaurantPageShell"

const debugLog = (...args) => {}
const debugError = (...args) => {}

/* ─── Shared time helpers ────────────────────────────────────────── */
const stringToTime = (s) => {
  if (!s || !s.includes(":")) return new Date(2000, 0, 1, 9, 0)
  const [h, m] = s.split(":").map(Number)
  return new Date(2000, 0, 1, Math.min(23, h || 9), Math.min(59, m || 0))
}
const timeToString = (d) => {
  if (!d || isNaN(d?.getTime())) return "09:00"
  return `${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}`
}
const fmt12 = (t) => {
  if (!t) return "09:00 AM"
  const [h, m] = t.split(":").map(Number)
  return `${h % 12 || 12}:${m.toString().padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`
}

const getDefaultDays = () => ({
  Monday:    { isOpen: true, openingTime: "09:00", closingTime: "22:00" },
  Tuesday:   { isOpen: true, openingTime: "09:00", closingTime: "22:00" },
  Wednesday: { isOpen: true, openingTime: "09:00", closingTime: "22:00" },
  Thursday:  { isOpen: true, openingTime: "09:00", closingTime: "22:00" },
  Friday:    { isOpen: true, openingTime: "09:00", closingTime: "22:00" },
  Saturday:  { isOpen: true, openingTime: "09:00", closingTime: "22:00" },
  Sunday:    { isOpen: true, openingTime: "09:00", closingTime: "22:00" },
})

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

const RUSH_OPTIONS = [
  { value: "30",  label: "30 minutes",        desc: "Quick rush" },
  { value: "60",  label: "1 hour",            desc: "Standard rush" },
  { value: "90",  label: "1 hr 30 min",       desc: "Extended rush" },
  { value: "120", label: "2 hours",            desc: "Long rush" },
]

const RUSH_BENEFITS = [
  { icon: Clock,        text: "Get more time to prepare food" },
  { icon: Users,        text: "Show correct delivery time to customers" },
  { icon: PackageCheck, text: "Avoid crowding of riders at your restaurant" },
]

const DELIVERY_STATUS_KEY = "restaurant_delivery_status"
const RESTAURANT_ONLINE_STATUS_KEY = "restaurant_online_status"

const TABS = [
  { id: "timings",  label: "Opening Timings",   icon: Clock  },
  { id: "rush",     label: "Rush Hour",          icon: Zap   },
  { id: "delivery", label: "Delivery Settings",  icon: Truck },
]

/* ═══════════════════════════════════════════════════════════════════
   TAB 1 — Opening Timings
═══════════════════════════════════════════════════════════════════ */
function OpeningTimingsTab({ companyName }) {
  const [expandedDay, setExpandedDay] = useState("Monday")
  const [days, setDays] = useState(getDefaultDays)
  const [loading, setLoading] = useState(true)
  const isInternalUpdate = useRef(false)
  const saveTimer = useRef(null)

  useEffect(() => {
    let mounted = true
    ;(async () => {
      try {
        setLoading(true)
        const res = await restaurantAPI.getOutletTimings()
        const data = res?.data?.data?.outletTimings || res?.data?.outletTimings
        if (mounted && data) setDays({ ...getDefaultDays(), ...data })
      } catch (e) { debugError(e) }
      finally { if (mounted) setLoading(false) }
    })()
    return () => { mounted = false }
  }, [])

  useEffect(() => {
    if (loading || !isInternalUpdate.current) return
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(async () => {
      try {
        await restaurantAPI.saveOutletTimings(days)
        window.dispatchEvent(new Event("outletTimingsUpdated"))
        isInternalUpdate.current = false
      } catch (e) { debugError(e) }
    }, 500)
    return () => clearTimeout(saveTimer.current)
  }, [days, loading])

  const toggleDay = (day) => setExpandedDay(d => d === day ? null : day)

  const toggleDayOpen = (day) => {
    isInternalUpdate.current = true
    setDays(prev => {
      const now = !prev[day].isOpen
      return { ...prev, [day]: { ...prev[day], isOpen: now, openingTime: now ? (prev[day].openingTime || "09:00") : "", closingTime: now ? (prev[day].closingTime || "22:00") : "" } }
    })
  }

  const handleTimeChange = (day, type, val) => {
    if (!val) return
    isInternalUpdate.current = true
    const str = timeToString(val)
    if (!str.includes(":")) return
    setDays(prev => ({ ...prev, [day]: { ...prev[day], [type]: str } }))
  }

  if (loading) {
    return (
      <Div className="py-16 flex items-center justify-center">
        <Div className="text-sm text-gray-400">Loading timings…</Div>
      </Div>
    )
  }

  return (
    <LocalizationProvider dateAdapter={AdapterDateFns}>
      <Div className="py-5 space-y-4">
        {/* Section divider */}
        <Div className="flex items-center gap-3 px-1">
          <Div className="flex-1 h-px bg-gray-200" />
          <Span className="text-[10px] font-bold text-orange-500 uppercase tracking-widest">{companyName} delivery hours</Span>
          <Div className="flex-1 h-px bg-gray-200" />
        </Div>

        {/* Day accordion */}
        <Div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          {DAY_NAMES.map((day, i) => {
            const d = days[day] || { isOpen: true, openingTime: "09:00", closingTime: "22:00" }
            const expanded = expandedDay === day
            const isLast = i === DAY_NAMES.length - 1
            return (
              <motion.div key={day} className={!isLast ? "border-b border-gray-50" : ""}>
                <Div className={`flex items-center justify-between px-4 py-3.5 transition-colors ${expanded ? "bg-gray-50" : ""}`}>
                  <Button onClick={() => toggleDay(day)} className="flex items-center gap-3 flex-1 text-left">
                    {expanded
                      ? <ChevronUp className="w-4 h-4 text-orange-500" />
                      : <ChevronDown className="w-4 h-4 text-gray-400" />}
                    <Span className={`text-sm font-semibold ${expanded ? "text-orange-500" : "text-gray-900"}`}>{day}</Span>
                  </Button>
                  <Div className="flex items-center gap-3">
                    <Span className={`text-xs font-semibold ${d.isOpen ? "text-green-600" : "text-gray-400"}`}>
                      {d.isOpen ? (d.openingTime && d.closingTime ? `${fmt12(d.openingTime)} – ${fmt12(d.closingTime)}` : "Open") : "Closed"}
                    </Span>
                    <Div onClick={e => e.stopPropagation()}>
                      <Switch
                        checked={d.isOpen}
                        onCheckedChange={() => toggleDayOpen(day)}
                        className="data-[state=checked]:bg-green-500 data-[state=unchecked]:bg-gray-300"
                      />
                    </Div>
                  </Div>
                </Div>

                <AnimatePresence>
                  {expanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <Div className="p-4 space-y-4 border-t border-gray-100">
                        {d.isOpen ? (
                          <>
                            {[["openingTime", "Opening time"], ["closingTime", "Closing time"]].map(([field, label]) => (
                              <Div key={field} className="space-y-1.5">
                                <Label className="text-xs font-semibold text-gray-500 flex items-center gap-1.5 uppercase tracking-wide">
                                  <Clock className="w-3.5 h-3.5" /> {label}
                                </Label>
                                <Div className="border border-gray-200 rounded-xl px-3 py-2 bg-gray-50">
                                  <MobileTimePicker
                                    value={stringToTime(d[field])}
                                    onChange={(v) => v && handleTimeChange(day, field, v)}
                                    onAccept={(v) => v && handleTimeChange(day, field, v)}
                                    format="hh:mm a"
                                    slotProps={{
                                      textField: {
                                        variant: "outlined", size: "small",
                                        sx: {
                                          "& .MuiOutlinedInput-root": { height: "36px", fontSize: "13px", backgroundColor: "transparent", "& fieldset": { borderColor: "transparent" }, "&:hover fieldset": { borderColor: "transparent" }, "&.Mui-focused fieldset": { borderColor: "var(--color-orange-500)", borderWidth: "1px" } },
                                          "& .MuiInputBase-input": { padding: "8px 4px", fontSize: "13px", fontWeight: 600 },
                                        }
                                      }
                                    }}
                                  />
                                </Div>
                                <P className="text-[11px] text-gray-400">Selected: <Span className="font-semibold text-gray-600">{fmt12(d[field])}</Span></P>
                              </Div>
                            ))}
                          </>
                        ) : (
                          <P className="text-sm text-gray-500 pl-2">This day is marked as closed.</P>
                        )}
                      </Div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )
          })}
        </Div>
      </Div>
    </LocalizationProvider>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   TAB 2 — Rush Hour
═══════════════════════════════════════════════════════════════════ */
function RushHourTab() {
  const [selectedTime, setSelectedTime] = useState("30")
  const [confirmed, setConfirmed] = useState(false)

  const handleConfirm = () => {
    debugLog("Rush hour set:", selectedTime, "min")
    setConfirmed(true)
    setTimeout(() => setConfirmed(false), 3000)
  }

  return (
    <Div className="py-5 space-y-4">
      {/* Info banner */}
      <Div className="bg-orange-500/5 border border-orange-500/20 rounded-2xl p-4 flex items-start gap-3">
        <Div className="w-10 h-10 bg-orange-500 rounded-xl flex items-center justify-center flex-shrink-0">
          <Zap className="w-5 h-5 text-white" strokeWidth={2.5} fill="white" />
        </Div>
        <P className="text-sm text-gray-700 leading-relaxed pt-1">
          Inform customers when your kitchen is busy and needs more time to manage orders.
        </P>
      </Div>

      {/* Benefits */}
      <Div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        <Div className="px-4 py-3 border-b border-gray-50">
          <P className="text-sm font-bold text-gray-900">How this helps you</P>
        </Div>
        <Div className="divide-y divide-gray-50">
          {RUSH_BENEFITS.map(({ icon: Icon, text }, i) => (
            <Div key={i} className="flex items-center gap-3 px-4 py-3">
              <Div className="w-8 h-8 rounded-lg bg-gray-50 flex items-center justify-center flex-shrink-0">
                <Icon className="w-4 h-4 text-orange-500" strokeWidth={2} />
              </Div>
              <P className="text-sm text-gray-700">{text}</P>
            </Div>
          ))}
        </Div>
      </Div>

      {/* Time selection */}
      <Div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        <Div className="px-4 py-3 border-b border-gray-50">
          <P className="text-sm font-bold text-gray-900">Increase preparation time for next</P>
        </Div>
        <Div className="p-3 grid grid-cols-2 gap-2">
          {RUSH_OPTIONS.map((opt) => {
            const active = selectedTime === opt.value
            return (
              <Button
                key={opt.value}
                onClick={() => setSelectedTime(opt.value)}
                className={`flex flex-col items-start p-3.5 rounded-xl border text-left transition-all duration-150 ${
                  active
                    ? "bg-orange-500/5 border-orange-500"
                    : "bg-gray-50 border-gray-100"
                }`}
              >
                <Span className={`text-sm font-bold ${active ? "text-orange-500" : "text-gray-900"}`}>{opt.label}</Span>
                <Span className="text-xs text-gray-400 mt-0.5">{opt.desc}</Span>
                {active && <Span className="mt-2 text-[10px] font-semibold text-orange-500 bg-orange-500/10 px-2 py-0.5 rounded-full">Selected</Span>}
              </Button>
            )
          })}
        </Div>
      </Div>

      {/* CTA */}
      <AnimatePresence mode="wait">
        {confirmed ? (
          <motion.div
            key="confirmed"
            initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
            className="flex items-center justify-center gap-2 py-3 rounded-2xl bg-green-50 border border-green-200"
          >
            <CheckCircle className="w-5 h-5 text-green-600" />
            <Span className="text-sm font-semibold text-green-700">Rush hour activated!</Span>
          </motion.div>
        ) : (
          <motion.button
            key="btn"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={handleConfirm}
            className="w-full h-12 bg-orange-500 text-white font-semibold text-sm rounded-2xl active:scale-[0.98] transition-all"
          >
            Confirm Rush Hour · {RUSH_OPTIONS.find(o => o.value === selectedTime)?.label}
          </motion.button>
        )}
      </AnimatePresence>
    </Div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   TAB 3 — Delivery Settings
═══════════════════════════════════════════════════════════════════ */
function DeliverySettingsTab() {
  const [deliveryStatus, setDeliveryStatus] = useState(false)
  const [showConfirmDialog, setShowConfirmDialog] = useState(false)
  const [pendingStatus, setPendingStatus] = useState(false)
  const [showWarning, setShowWarning] = useState(false)
  const [toastMsg, setToastMsg] = useState("")
  const [showToast, setShowToast] = useState(false)
  const [saving, setSaving] = useState(false)

  const syncLocal = (val) => {
    const v = Boolean(val)
    try {
      localStorage.setItem(DELIVERY_STATUS_KEY, JSON.stringify(v))
      localStorage.setItem(RESTAURANT_ONLINE_STATUS_KEY, JSON.stringify(v))
    } catch {}
    window.dispatchEvent(new CustomEvent("restaurantStatusChanged", { detail: { isOnline: v } }))
  }

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const res = await restaurantAPI.getCurrentRestaurant()
        const r = res?.data?.data?.restaurant || res?.data?.restaurant
        if (!cancelled && r) { setDeliveryStatus(r.isAcceptingOrders === true); syncLocal(r.isAcceptingOrders === true) }
      } catch {
        try { const s = localStorage.getItem(DELIVERY_STATUS_KEY); if (!cancelled && s) setDeliveryStatus(JSON.parse(s)) } catch {}
      }
    })()
    return () => { cancelled = true }
  }, [])

  const toast = (msg) => { setToastMsg(msg); setShowToast(true); setTimeout(() => setShowToast(false), 3000) }

  const applyStatus = (val) => {
    setDeliveryStatus(Boolean(val))
    syncLocal(val)
    toast(val ? "Delivery is now ON – You're receiving orders" : "Delivery is now OFF – Not receiving orders")
  }

  const saveToBackend = async (val) => {
    const prev = deliveryStatus
    try {
      setSaving(true); applyStatus(val)
      await restaurantAPI.updateAcceptingOrders(Boolean(val))
    } catch (e) {
      setDeliveryStatus(prev); syncLocal(prev)
      toast(e?.response?.data?.message || "Error updating delivery status")
    } finally { setSaving(false) }
  }

  const handleToggle = (checked) => {
    if (saving) return
    if (!checked && deliveryStatus) { setPendingStatus(checked); setShowConfirmDialog(true); return }
    void saveToBackend(checked)
  }

  const handleConfirm = () => {
    void saveToBackend(pendingStatus)
    setShowConfirmDialog(false)
    if (pendingStatus) { setShowWarning(true); setTimeout(() => setShowWarning(false), 5000) }
  }

  return (
    <Div className="py-5 space-y-4">
      {/* Status card */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <Div className="bg-white rounded-2xl border border-gray-100 p-4">
          <Div className="flex items-center gap-3 mb-5">
            <Div className="w-10 h-10 bg-orange-500/10 rounded-xl flex items-center justify-center">
              <Truck className="w-5 h-5 text-orange-500" />
            </Div>
            <Div>
              <H2 className="text-sm font-bold text-gray-900">Delivery Status</H2>
              <P className="text-xs text-gray-400">Control when you receive delivery orders</P>
            </Div>
          </Div>

          <Div className="flex items-center justify-between">
            <Div className="flex-1">
              <P className="text-sm font-bold text-gray-900 mb-1.5">Accept delivery orders</P>
              <Div className="flex items-center gap-2">
                <Div className={`w-2 h-2 rounded-full ${deliveryStatus ? "bg-green-500 animate-pulse" : "bg-gray-300"}`} />
                <P className="text-xs text-gray-500">{deliveryStatus ? "Receiving orders" : "Not receiving orders"}</P>
              </Div>
              <AnimatePresence>
                {showWarning && deliveryStatus && (
                  <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                    className="text-xs text-red-600 mt-2 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" /> Warning: Delivery enabled outside outlet timings!
                  </motion.p>
                )}
              </AnimatePresence>
            </Div>
            <Switch
              checked={deliveryStatus} onCheckedChange={handleToggle} disabled={saving}
              className="ml-4 data-[state=checked]:bg-green-500 data-[state=unchecked]:bg-gray-300"
            />
          </Div>
        </Div>
      </motion.div>

      {/* Info */}
      <Div className="bg-amber-50 border border-amber-100 rounded-2xl p-4">
        <P className="text-xs text-amber-800 leading-relaxed">
          When delivery is turned off, customers won't be able to place delivery orders. You can turn it back on anytime.
        </P>
      </Div>

      {/* Confirm dialog */}
      <Modal
        open={showConfirmDialog}
        onClose={() => setShowConfirmDialog(false)}
        size="sm"
        showClose={false}
        footer={
          <ModalFooter>
            <Button onClick={() => setShowConfirmDialog(false)} className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700">Cancel</Button>
            <Button onClick={handleConfirm} className={`flex-1 py-3 rounded-xl text-sm font-bold text-white ${pendingStatus ? "bg-green-500" : "bg-red-500"}`}>
              {pendingStatus ? "Enable" : "Disable"}
            </Button>
          </ModalFooter>
        }
      >
        <Div className="text-center pt-2">
          <Div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4 bg-amber-50">
            <AlertCircle className="w-8 h-8 text-amber-600" />
          </Div>
          <H3 className="text-lg font-bold text-gray-900 mb-2">
            {pendingStatus ? "Enable Delivery?" : "Disable Delivery?"}
          </H3>
          <P className="text-sm text-gray-500">
            {pendingStatus ? "You'll start receiving delivery orders." : "Customers won't be able to place delivery orders."}
          </P>
        </Div>
      </Modal>

      {/* Toast */}
      <AnimatePresence>
        {showToast && (
          <motion.div
            initial={{ opacity: 0, y: 50 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 50 }}
            transition={{ type: "spring", damping: 25, stiffness: 300 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[200] px-4 w-full max-w-md"
          >
            <Div className="bg-gray-900 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3">
              <CheckCircle className="w-5 h-5 text-green-400 shrink-0" />
              <P className="text-sm font-medium flex-1">{toastMsg}</P>
            </Div>
          </motion.div>
        )}
      </AnimatePresence>
    </Div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   Main combined page
═══════════════════════════════════════════════════════════════════ */
export default function OutletOperations() {
  const [searchParams, setSearchParams] = useSearchParams()
  const companyName = useCompanyName()

  // Allow ?tab=rush or ?tab=delivery to deep-link into a specific tab
  const paramTab = searchParams.get("tab")
  const validTabs = TABS.map(t => t.id)
  const [activeTab, setActiveTab] = useState(validTabs.includes(paramTab) ? paramTab : "timings")

  const switchTab = (id) => {
    setActiveTab(id)
    setSearchParams({ tab: id }, { replace: true })
  }

  const activeTabData = TABS.find(t => t.id === activeTab)

  const tabBar = (
    <Div className="flex gap-1 overflow-x-auto scrollbar-none -mb-px">
      {TABS.map(({ id, label, icon: Icon }) => {
        const active = activeTab === id
        return (
          <Button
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
          </Button>
        )
      })}
    </Div>
  )

  return (
    <RestaurantPageShell
      title="Outlet Operations"
      subtitle="Manage timings, rush hour & delivery"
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
            {activeTab === "timings"  && <OpeningTimingsTab companyName={companyName} />}
            {activeTab === "rush"     && <RushHourTab />}
            {activeTab === "delivery" && <DeliverySettingsTab />}
          </motion.div>
        </AnimatePresence>
    </RestaurantPageShell>
  )
}
