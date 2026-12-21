import { Button, Div, H1, H2, P, Section, Span } from "@/dom/elements";
import { CustomEvent, localStorage, window } from "@/dom/browser";
import { useState, useEffect } from "react"
import { useNavigate } from "@/dom/router"
import {
  ShoppingBag, ClipboardList, UtensilsCrossed, Package, Tag,
  Store, Clock, Wallet, Star, ChefHat,
  LifeBuoy, CalendarCheck, Zap, MapPin, BarChart2, ArrowDownToLine,
  Gift, TrendingUp, ChevronRight, AlertCircle, CheckCircle2,
  XCircle, Loader2, RefreshCw, FileDown, Landmark,
} from "@/dom/lucide"
import { restaurantAPI } from "@/services/api"
import RestaurantPageShell from "@/modules/Food/components/restaurant/RestaurantPageShell"

const BASE = "/food/restaurant"

/* ─── Quick access, grouped to match the sidebar's own sections ────
   Each group carries ONE signature color, shared by every icon inside it —
   colorful and lively, but systematic (color = category) rather than each
   tile getting its own random hue. */
const QUICK_GROUPS = [
  {
    label: "Operations",
    color: "#9E7620", // gold, the panel brand (hex: alpha is appended below)
    items: [
      { label: "Live Orders", icon: ShoppingBag, path: "live-orders", badgeKey: "pending" },
      { label: "All Orders", icon: ClipboardList, path: "orders/all" },
      { label: "Reservations", icon: CalendarCheck, path: "reservations" },
      { label: "Rush Hour", icon: Zap, path: "rush-hour" },
    ],
  },
  {
    label: "Menu & catalog",
    color: "#171717",
    items: [
      { label: "Menu", icon: UtensilsCrossed, path: "menu-categories" },
      { label: "Inventory", icon: Package, path: "inventory" },
      { label: "Coupons", icon: Tag, path: "create-coupons" },
    ],
  },
  {
    label: "Outlet",
    color: "#9E7620",
    items: [
      { label: "Outlet Info", icon: Store, path: "outlet-info" },
      { label: "Timings", icon: Clock, path: "outlet-timings" },
      { label: "Zone Setup", icon: MapPin, path: "zone-setup" },
    ],
  },
  {
    label: "Finance & growth",
    color: "#171717",
    items: [
      { label: "Finance Hub", icon: Wallet, path: "hub-finance" },
      { label: "Withdrawals", icon: ArrowDownToLine, path: "withdrawal-history" },
      { label: "Refer & Earn", icon: Gift, path: "refer-earn" },
    ],
  },
  {
    label: "Feedback",
    color: "#9E7620",
    items: [
      { label: "Ratings", icon: Star, path: "ratings-reviews" },
      { label: "Dish Ratings", icon: ChefHat, path: "dish-ratings" },
      { label: "Support", icon: LifeBuoy, path: "help-centre/support" },
    ],
  },
]

/* ─── Order status chips ─────────────────────────────────── */
const STATUS_CONFIG = {
  pending: { label: "Pending", color: "text-amber-600", bg: "bg-amber-50", border: "border-amber-200" },
  confirmed: { label: "Confirmed", color: "text-blue-600", bg: "bg-blue-50", border: "border-blue-200" },
  preparing: { label: "Preparing", color: "text-sky-600", bg: "bg-sky-50", border: "border-sky-200" },
  ready: { label: "Ready", color: "text-emerald-600", bg: "bg-emerald-50", border: "border-emerald-200" },
  out_for_delivery: { label: "Out", color: "text-cyan-600", bg: "bg-cyan-50", border: "border-cyan-200" },
  delivered: { label: "Delivered", color: "text-green-600", bg: "bg-green-50", border: "border-green-200" },
  completed: { label: "Completed", color: "text-green-600", bg: "bg-green-50", border: "border-green-200" },
  cancelled: { label: "Cancelled", color: "text-red-600", bg: "bg-red-50", border: "border-red-200" },
}

function getGreeting() {
  const h = new Date().getHours()
  if (h < 12) return "Good morning"
  if (h < 17) return "Good afternoon"
  return "Good evening"
}

function fmtCurrency(n) {
  if (typeof n !== "number" || isNaN(n)) return "—"
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n)
}

function fmtRevenue(n) {
  if (typeof n !== "number" || isNaN(n)) return "—"
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n)
}

function fmtDate(iso) {
  if (!iso) return ""
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true })
}

/** Restaurant net revenue after commission (matches order-details earnings). */
function getOrderNetRevenue(order) {
  const pricing = order?.pricing || {}
  const subtotal = Number(pricing.subtotal ?? 0) || 0
  // Only restaurant-managed packaging is restaurant income; admin-managed stays
  // with the platform (mirrors computeEarnings in normalizeRestaurantOrder.js).
  const packagingFee =
    String(pricing.packagingMode ?? "") === "RESTAURANT"
      ? Number(pricing.packagingFee ?? 0) || 0
      : 0
  const restaurantDeliveryFee = Number(pricing.restaurantDeliveryFee ?? 0) || 0
  let commission = Number(pricing.restaurantCommission ?? 0) || 0
  if (!commission) {
    const pct = Number(pricing.restaurantCommissionPercentage ?? 0) || 0
    if (pct > 0) commission = Math.round(subtotal * (pct / 100) * 100) / 100
  }
  const computed = Math.max(
    0,
    subtotal + packagingFee - restaurantDeliveryFee - commission,
  )
  if (computed > 0) return computed

  // Fallback when pricing is incomplete but ledger payout exists
  const explicit = Number(
    order?.payout ??
    order?.restaurantEarning ??
    order?.restaurantShare ??
    pricing?.restaurantShare ??
    0,
  )
  return Number.isFinite(explicit) && explicit > 0 ? explicit : 0
}

function getMonthRange(reference = new Date()) {
  const start = new Date(reference.getFullYear(), reference.getMonth(), 1, 0, 0, 0, 0)
  const end = new Date(reference.getFullYear(), reference.getMonth() + 1, 0, 23, 59, 59, 999)
  return { start, end }
}

/* ─── Stat card — hero card in solid brand orange, the other three each
   get a full soft-color wash in their own signature color (not just a
   tinted icon chip), so the row reads as genuinely colorful at a glance. ── */
function StatCard({ label, value, sub, icon: Icon, loading, tone = "default", tint = "#9E7620" }) {
  const isHero = tone === "hero"
  return (
    <Div
      className={`relative overflow-hidden rounded-2xl border p-4 flex flex-col gap-3 transition-shadow duration-200 ${isHero
          ? "bg-orange-500 border-orange-500 shadow-[0_14px_28px_-14px_color-mix(in_srgb,var(--color-orange-500)_50%,transparent)]"
          : ""
        }`}
      style={!isHero ? { background: `linear-gradient(165deg, ${tint}20, ${tint}09)`, borderColor: `${tint}38` } : undefined}
    >
      <Div className="flex items-center justify-between gap-2">
        <Span
          className={`text-[10.5px] font-bold uppercase tracking-[0.12em] truncate ${isHero ? "text-white/75" : "text-gray-500"
            }`}
        >
          {label}
        </Span>
        <Span
          className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 shadow-sm"
          style={{ background: isHero ? "rgba(255,255,255,0.15)" : tint }}
        >
          <Icon className="w-4 h-4 text-white" strokeWidth={2} />
        </Span>
      </Div>
      {loading ? (
        <Div className={`h-7 w-20 rounded-md animate-pulse ${isHero ? "bg-white/20" : "bg-white/50"}`} />
      ) : (
        <P
          className={`text-[22px] font-bold leading-none tracking-tight tabular-nums ${isHero ? "text-white" : "text-gray-900"
            }`}
        >
          {value}
        </P>
      )}
      {sub && !loading && (
        <P className={`text-[11px] font-medium truncate ${isHero ? "text-white/70" : "text-gray-500"}`}>
          {sub}
        </P>
      )}
    </Div>
  )
}

/* ─── Recent order row ───────────────────────────────────── */
function OrderRow({ order, onClick }) {
  const status = (order.status || order.orderStatus || "pending").toLowerCase().replace(/ /g, "_")
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.pending
  const name = order.customer?.name || order.user?.name || "Customer"
  const id = String(order.orderId || order._id || "").slice(-6).toUpperCase()
  const amount = order.totalAmount ?? order.total ?? 0
  return (
    <Button
      onClick={onClick}
      className="w-full flex items-center gap-3 px-4 py-3 transition-colors text-left"
    >
      <Div className="w-8 h-8 rounded-full bg-orange-500/10 flex items-center justify-center text-xs font-bold text-orange-500 flex-shrink-0">
        {name.charAt(0).toUpperCase()}
      </Div>
      <Div className="flex-1 min-w-0">
        <P className="text-sm font-semibold text-gray-900 truncate">{name}</P>
        <P className="text-xs text-gray-400 tabular-nums">#{id} · {fmtDate(order.createdAt)}</P>
      </Div>
      <Div className="flex flex-col items-end gap-1 flex-shrink-0">
        <P className="text-sm font-bold text-gray-900 tabular-nums">{fmtCurrency(amount)}</P>
        <Span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${cfg.bg} ${cfg.color} ${cfg.border}`}>
          {cfg.label}
        </Span>
      </Div>
    </Button>
  )
}

/* ─── Main component ─────────────────────────────────────── */
export default function Dashboard() {
  const navigate = useNavigate()

  const [restaurantData, setRestaurantData] = useState(null)
  const [stats, setStats] = useState({
    monthlyOrders: null,
    monthlyRevenue: null,
    pending: null,
    completed: null,
  })
  const [recentOrders, setRecentOrders] = useState([])
  const [statsLoading, setStatsLoading] = useState(true)
  const [ordersLoading, setOrdersLoading] = useState(true)
  const [status, setStatus] = useState("Offline")
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    const update = () => {
      try {
        const saved = localStorage.getItem("restaurant_online_status")
        setStatus(saved !== null ? (JSON.parse(saved) ? "Online" : "Offline") : "Offline")
      } catch { setStatus("Offline") }
    }
    update()
    const handler = (e) => setStatus(e.detail?.isOnline ? "Online" : "Offline")
    window.addEventListener("restaurantStatusChanged", handler)
    return () => window.removeEventListener("restaurantStatusChanged", handler)
  }, [])

  const loadData = async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true)

    try {
      const res = await restaurantAPI.getCurrentRestaurant()
      const data =
        res?.data?.data?.restaurant || res?.data?.restaurant ||
        res?.data?.data?.user || res?.data?.user || res?.data?.data
      if (data) {
        setRestaurantData(data)
        if (data.isAcceptingOrders !== undefined) {
          const isOnline = Boolean(data.isAcceptingOrders)
          setStatus(isOnline ? "Online" : "Offline")
          try {
            localStorage.setItem("restaurant_online_status", JSON.stringify(isOnline))
            window.dispatchEvent(new CustomEvent("restaurantStatusChanged", { detail: { isOnline } }))
          } catch { }
        }
      }
    } catch { }

    setStatsLoading(true)
    setOrdersLoading(true)

    try {
      const { start, end } = getMonthRange()
      const startOfMonth = start.toISOString()
      const endOfMonth = end.toISOString()
      const monthLabel = start.toLocaleDateString("en-IN", {
        month: "short",
        year: "numeric",
      })

      const [monthAllRes, monthCompletedRes, pendingRes, recentRes] =
        await Promise.allSettled([
          restaurantAPI.getOrders({
            startDate: startOfMonth,
            endDate: endOfMonth,
            limit: 1,
            page: 1,
          }),
          restaurantAPI.getOrders({
            status: "delivered,completed",
            startDate: startOfMonth,
            endDate: endOfMonth,
            limit: 500,
            page: 1,
          }),
          restaurantAPI.getOrders({
            status: "pending,confirmed,preparing,ready",
            limit: 1,
            page: 1,
          }),
          restaurantAPI.getOrders({
            limit: 8,
            sortBy: "createdAt",
            sortOrder: "desc",
          }),
        ])

      const monthAllMeta =
        monthAllRes.value?.data?.data?.meta || monthAllRes.value?.data?.meta
      const monthCompletedMeta =
        monthCompletedRes.value?.data?.data?.meta ||
        monthCompletedRes.value?.data?.meta
      const pendingMeta =
        pendingRes.value?.data?.data?.meta || pendingRes.value?.data?.meta
      const recentData =
        recentRes.value?.data?.data?.orders ||
        recentRes.value?.data?.orders ||
        []

      const completedOrders =
        monthCompletedRes.value?.data?.data?.orders ||
        monthCompletedRes.value?.data?.orders ||
        []
      const netRevenue = completedOrders.reduce(
        (sum, order) => sum + getOrderNetRevenue(order),
        0,
      )

      setStats({
        monthlyOrders: monthAllMeta?.total ?? null,
        monthlyRevenue: netRevenue,
        pending: pendingMeta?.total ?? null,
        completed: monthCompletedMeta?.total ?? completedOrders.length ?? null,
        monthLabel,
      })
      setRecentOrders(recentData.slice(0, 8))
    } catch { } finally {
      setStatsLoading(false)
      setOrdersLoading(false)
      if (showRefresh) setRefreshing(false)
    }
  }

  useEffect(() => { loadData() }, [])

  const restaurantName = restaurantData?.name || "My Restaurant"
  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })

  return (
    <RestaurantPageShell hideHeader maxWidth="6xl" contentClassName="!py-0 !px-0">
      <Div className="bg-white border-b border-gray-100 px-4 pt-6 pb-7">
        <Div className="max-w-6xl mx-auto">
          <Div className="flex items-start justify-between gap-4">
            <Div>
              <P className="text-[11px] font-bold text-gray-400 uppercase tracking-[0.14em] mb-1.5">
                {today}
              </P>
              <H1 className="text-2xl font-bold text-gray-900 leading-none tracking-tight">
                {getGreeting()}
              </H1>
              <P className="text-sm text-gray-500 mt-1.5 flex items-center gap-1.5 min-w-0">
                <Store className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" strokeWidth={1.8} />
                <Span className="truncate max-w-[200px] font-medium text-gray-600">
                  {restaurantName}
                </Span>
              </P>
            </Div>

            <Div className="flex items-center gap-2 flex-shrink-0">
              {/* Status pill */}
              <Button
                onClick={() => navigate(`${BASE}/status`)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${status === "Online"
                    ? "bg-green-50 text-green-700 border-green-200"
                    : "bg-gray-100 text-gray-600 border-gray-200"
                  }`}
              >
                <Span className={`w-1.5 h-1.5 rounded-full ${status === "Online" ? "bg-green-500 animate-pulse" : "bg-gray-400"}`} />
                {status}
              </Button>

              {/* Refresh */}
              <Button
                onClick={() => loadData(true)}
                disabled={refreshing}
                className="w-8 h-8 flex items-center justify-center rounded-full bg-gray-100 text-gray-500 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} strokeWidth={2} />
              </Button>
            </Div>
          </Div>

          {/* Stat cards — one hero metric, three supporting ones, one accent color */}
          <Div className="grid grid-cols-2 gap-3 mt-6">
            <StatCard
              tone="hero"
              label="Revenue" icon={TrendingUp}
              value={
                stats.monthlyRevenue !== null && stats.monthlyRevenue !== undefined
                  ? fmtRevenue(stats.monthlyRevenue)
                  : "—"
              }
              sub="After commission"
              loading={statsLoading}
            />
            <StatCard
              label="Orders" icon={ShoppingBag} tint="#171717"
              value={stats.monthlyOrders ?? "—"}
              sub={stats.monthLabel || "This month"}
              loading={statsLoading}
            />
            <StatCard
              label="Pending" icon={AlertCircle} tint="#9E7620"
              value={stats.pending ?? "—"}
              sub="Need action"
              loading={statsLoading}
            />
            <StatCard
              label="Completed" icon={CheckCircle2} tint="#171717"
              value={stats.completed ?? "—"}
              sub={stats.monthLabel ? `Delivered · ${stats.monthLabel}` : "Delivered this month"}
              loading={statsLoading}
            />
          </Div>
        </Div>
      </Div>

      <Div className="max-w-6xl mx-auto px-4 py-6 space-y-7">

        {/* ── Two-col layout for desktop — recent orders leads the page ── */}
        <Div className="grid grid-cols-1 gap-6">

          {/* Recent orders — takes 2 cols */}
          <Section className="">
            <Div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
              <Div className="flex items-center justify-between px-4 py-3.5 border-b border-gray-100">
                <H2 className="text-sm font-bold text-gray-900">Recent orders</H2>
                <Button
                  onClick={() => navigate(`${BASE}/orders/all`)}
                  className="flex items-center gap-1 text-xs font-semibold text-orange-500"
                >
                  View all <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </Div>

              {ordersLoading ? (
                <Div className="flex items-center justify-center py-12">
                  <Loader2 className="w-6 h-6 text-gray-300 animate-spin" />
                </Div>
              ) : recentOrders.length === 0 ? (
                <Div className="flex flex-col items-center justify-center py-12 text-gray-400">
                  <ShoppingBag className="w-10 h-10 mb-2 opacity-30" strokeWidth={1.5} />
                  <P className="text-sm">No orders yet today</P>
                </Div>
              ) : (
                <Div className="divide-y divide-gray-50">
                  {recentOrders.map((order) => (
                    <OrderRow
                      key={order._id || order.orderId}
                      order={order}
                      onClick={() => navigate(`${BASE}/orders/${order._id || order.orderId}`)}
                    />
                  ))}
                </Div>
              )}
            </Div>
          </Section>

          {/* Right column */}
          <Section className="space-y-4">

            {/* Go live CTA */}
            <Div
              className={`rounded-2xl p-4 border ${status === "Online"
                  ? "bg-green-50 border-green-200"
                  : "bg-orange-500/5 border-orange-500/20"
                }`}
            >
              <Div className="flex items-center gap-3 mb-3">
                <Div className={`w-9 h-9 rounded-xl flex items-center justify-center ${status === "Online" ? "bg-green-100" : "bg-orange-500/10"
                  }`}>
                  {status === "Online"
                    ? <CheckCircle2 className="w-5 h-5 text-green-600" />
                    : <XCircle className="w-5 h-5 text-orange-500" />
                  }
                </Div>
                <Div>
                  <P className="text-sm font-bold text-gray-900">
                    {status === "Online" ? "You're live" : "You're offline"}
                  </P>
                  <P className="text-xs text-gray-500">
                    {status === "Online" ? "Accepting new orders" : "Not accepting orders"}
                  </P>
                </Div>
              </Div>
              <Button
                onClick={() => navigate(`${BASE}/status`)}
                className={`w-full h-9 rounded-xl text-sm font-semibold transition-colors ${status === "Online"
                    ? "bg-green-600 text-white"
                    : "bg-orange-500 text-white"
                  }`}
              >
                {status === "Online" ? "Manage status" : "Go online"}
              </Button>
            </Div>

            {/* Quick navigation links */}
            <Div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
              <P className="text-[11px] font-bold text-gray-400 uppercase tracking-[0.14em] px-4 pt-4 pb-2">
                Quick links
              </P>
              {[
                { label: "Live Orders", icon: ShoppingBag, path: "live-orders", badge: stats.pending },
                { label: "Outlet Timings", icon: Clock, path: "outlet-timings" },
                { label: "Rush Hour", icon: Zap, path: "rush-hour" },
                { label: "Withdrawal", icon: ArrowDownToLine, path: "withdrawal-history" },
                { label: "Refer & Earn", icon: Gift, path: "refer-earn" },
              ].map(({ label, icon: Icon, path, badge }) => (
                <Button
                  key={path}
                  onClick={() => navigate(`${BASE}/${path}`)}
                  className="w-full flex items-center gap-3 px-4 py-3 transition-colors"
                >
                  <Icon className="w-4 h-4 text-gray-400 flex-shrink-0" strokeWidth={1.8} />
                  <Span className="flex-1 text-sm font-medium text-gray-700 text-left">{label}</Span>
                  {badge > 0 && (
                    <Span className="text-[10px] font-bold bg-orange-500 text-white rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1">
                      {badge}
                    </Span>
                  )}
                  <ChevronRight className="w-3.5 h-3.5 text-gray-300 flex-shrink-0" />
                </Button>
              ))}
            </Div>

            {/* Finance summary card */}
            <Div className="bg-white rounded-2xl border border-gray-100 p-4">
              <Div className="flex items-center justify-between mb-3">
                <P className="text-sm font-bold text-gray-900">Finance</P>
                <Button
                  onClick={() => navigate(`${BASE}/hub-finance`)}
                  className="text-xs font-semibold text-orange-500"
                >
                  View
                </Button>
              </Div>
              {[
                { label: "Finance Details", icon: BarChart2, path: "finance-details" },
                { label: "Download Report", icon: FileDown, path: "download-report" },
                { label: "Bank Details", icon: Landmark, path: "update-bank-details" },
              ].map(({ label, icon: Icon, path }) => (
                <Button
                  key={path}
                  onClick={() => navigate(`${BASE}/${path}`)}
                  className="w-full flex items-center gap-3 py-2 transition-opacity"
                >
                  <Icon className="w-4 h-4 text-orange-500 flex-shrink-0" strokeWidth={1.8} />
                  <Span className="text-sm text-gray-600 text-left flex-1">{label}</Span>
                  <ChevronRight className="w-3.5 h-3.5 text-gray-300" />
                </Button>
              ))}
            </Div>
          </Section>
        </Div>

        {/* ── Quick Access — grouped like the sidebar, one color per group ── */}
        <Section>
          <H2 className="text-[11px] font-bold text-gray-400 uppercase tracking-[0.14em] mb-4">
            Quick access
          </H2>
          <Div className="space-y-5">
            {QUICK_GROUPS.map((group) => (
              <Div key={group.label}>
                <P className="text-[11px] font-semibold text-gray-400 mb-2 px-0.5">
                  {group.label}
                </P>
                {/* Same 3 columns on every phone (320px and up), more as the screen widens */}
                <Div className="grid grid-cols-3 gap-2">
                  {group.items.map((tile) => {
                    const Icon = tile.icon
                    const badgeValue = tile.badgeKey ? stats[tile.badgeKey] : null
                    return (
                      <Button
                        key={tile.path}
                        onClick={() => navigate(`${BASE}/${tile.path}`)}
                        className="group flex h-full min-w-0 flex-col items-center justify-start gap-2 rounded-2xl border bg-white px-1.5 pb-2.5 pt-3 active:scale-95 transition-all duration-150"
                        style={{ borderColor: `${group.color}26` }}
                      >
                        <Span
                          className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-150"
                          style={{ background: `${group.color}17` }}
                        >
                          <Icon className="h-5 w-5" style={{ color: group.color }} strokeWidth={1.9} />
                          {badgeValue > 0 && (
                            <Span className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-red-500 px-1 text-[9px] font-bold leading-none text-white">
                              {badgeValue > 9 ? "9+" : badgeValue}
                            </Span>
                          )}
                        </Span>
                        <Span className="line-clamp-2 w-full break-words text-center text-[11px] font-semibold leading-tight text-gray-600">
                          {tile.label}
                        </Span>
                      </Button>
                    )
                  })}
                </Div>
              </Div>
            ))}
          </Div>
        </Section>
      </Div>
    </RestaurantPageShell>
  )
}
