// @native
import { savePdf } from "@/dom/pdf";
import { alert, document } from "@/dom/browser";
import { Button, Div, H2, H3, Label, P, Span } from "@/dom/elements";
import { Input } from "@/dom/forms";
import { useState, useMemo, useRef, useEffect } from "react"
import { useNavigate, useSearchParams } from "@/dom/router"
import { motion, AnimatePresence } from "@/dom/motion"
import { Bell, Menu, ChevronDown, Calendar, Download, ArrowRight, FileText, Wallet, X, Gift } from "@/dom/lucide"
import RestaurantPageShell from "@/modules/Food/components/restaurant/RestaurantPageShell"
import { restaurantAPI } from "@/services/api"
const debugLog = (...args) => {}
const debugWarn = (...args) => {}
const debugError = (...args) => {}

export default function HubFinance() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [activeTab, setActiveTab] = useState(() => {
    const tabParam = searchParams.get("tab")
    return tabParam === "invoices" ? "invoices" : "payouts"
  })
  const [selectedDateRange, setSelectedDateRange] = useState("Last 30 days")
  const [showDownloadMenu, setShowDownloadMenu] = useState(false)
  const [showDateRangePicker, setShowDateRangePicker] = useState(false)
  const downloadMenuRef = useRef(null)
  const dateRangePickerRef = useRef(null)
  const [financeData, setFinanceData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [pastCyclesData, setPastCyclesData] = useState(null)
  const [loadingPastCycles, setLoadingPastCycles] = useState(false)
  const [restaurantData, setRestaurantData] = useState(null)
  const [loadingRestaurant, setLoadingRestaurant] = useState(true)
  const [showWithdrawalModal, setShowWithdrawalModal] = useState(false)
  const [withdrawalAmount, setWithdrawalAmount] = useState('')
  const [submittingWithdrawal, setSubmittingWithdrawal] = useState(false)
  const [withdrawalRequests, setWithdrawalRequests] = useState([])
  const [loadingWithdrawals, setLoadingWithdrawals] = useState(false)
  const [referralStats, setReferralStats] = useState(null)

  // Fetch finance data on mount
  useEffect(() => {
    const fetchFinanceData = async () => {
      try {
        setLoading(true)
        const response = await restaurantAPI.getFinance()
        if (response.data?.success && response.data?.data) {
          const data = response.data.data
          setFinanceData(data)
          debugLog('? Finance data fetched:', data)
        }
      } catch (error) {
        // Suppress 401 errors as they're handled by axios interceptor (token refresh/redirect)
        if (error.response?.status !== 401) {
          debugError('? Error fetching finance data:', error)
        }
      } finally {
        setLoading(false)
      }
    }

    const fetchReferralStats = async () => {
      try {
        const response = await restaurantAPI.getReferralStats()
        if (response.data?.success) {
          setReferralStats(response.data.data)
        }
      } catch (error) {
        debugError('Error fetching referral stats:', error)
      }
    }

    fetchFinanceData()
    fetchReferralStats()
  }, [])

  useEffect(() => {
    const fetchWithdrawals = async () => {
      try {
        setLoadingWithdrawals(true)
        const response = await restaurantAPI.getWithdrawalHistory()
        const payload = response?.data?.data
        const list = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.withdrawals)
            ? payload.withdrawals
            : []
        setWithdrawalRequests(list)
      } catch (error) {
        if (error?.response?.status !== 401) {
          debugError('Error fetching withdrawal history:', error)
        }
        setWithdrawalRequests([])
      } finally {
        setLoadingWithdrawals(false)
      }
    }

    fetchWithdrawals()
  }, [])

  // Fetch restaurant data for header display
  useEffect(() => {
    // Use restaurant data from financeData if available, otherwise fetch separately
    if (financeData?.restaurant) {
      setRestaurantData(financeData.restaurant)
    } else {
      const fetchRestaurantData = async () => {
        try {
          const response = await restaurantAPI.getRestaurantByOwner()
          const data = response?.data?.data?.restaurant || response?.data?.restaurant || response?.data?.data
          if (data) {
            setRestaurantData({
              name: data.name,
              restaurantId: data.restaurantId || data._id,
              address: data.location?.address || data.location?.formattedAddress || data.address || ''
            })
          }
        } catch (error) {
          // Suppress 401 errors as they're handled by axios interceptor
          if (error.response?.status !== 401) {
            debugError('? Error fetching restaurant data:', error)
          }
        }
      }
      fetchRestaurantData()
    }
  }, [financeData])

  // Format restaurant ID to REST###### format (e.g., REST000001)
  const formatRestaurantId = (restaurant) => {
    // If the whole object is passed, check for restaurantId field
    if (restaurant?.restaurantId) return `#${restaurant.restaurantId}`

    // If just the ID string is passed or fallback
    const restaurantId = typeof restaurant === 'string' ? restaurant : (restaurant?._id || restaurant?.id)
    if (!restaurantId) return ''

    // Extract numeric part from the end (e.g., "REST-1768762345335-5678" -> "5678")
    const strId = String(restaurantId)
    const numericMatch = strId.match(/(\d+)$/)

    if (numericMatch) {
      const numericPart = numericMatch[1]
      // Take last 6 digits and pad with zeros if needed
      const lastDigits = numericPart.slice(-6).padStart(6, '0')
      return `REST${lastDigits}`
    }

    // Fallback: if no numeric part found, use original
    return strId
  }

  // Get current cycle dates from API response or use default
  const currentCycleDates = useMemo(() => {
    if (financeData?.currentCycle) {
      return {
        start: financeData.currentCycle.start.day,
        end: financeData.currentCycle.end.day,
        month: financeData.currentCycle.start.month,
        year: financeData.currentCycle.start.year
      }
    }
    return {
      start: "15",
      end: "21",
      month: "Dec",
      year: "25"
    }
  }, [financeData])

  const invoiceOrders = useMemo(() => {
    const allOrdersMap = new Map()

    // Add current cycle orders first
    const current = financeData?.currentCycle?.orders || []
    current.forEach(order => {
      const id = order.orderId || order._id || order.id
      if (id) {
        allOrdersMap.set(id, order)
      }
    })

    // Add past cycles orders, avoiding duplicates already in current map
    const past = pastCyclesData?.orders || []
    past.forEach(order => {
      const id = order.orderId || order._id || order.id
      if (id && !allOrdersMap.has(id)) {
        allOrdersMap.set(id, order)
      }
    })

    return Array.from(allOrdersMap.values())
  }, [financeData, pastCyclesData])

  const invoiceSummary = useMemo(() => {
    const earnings = invoiceOrders.reduce((sum, order) => sum + (order.payout || order.restaurantEarning || 0), 0)
    const gross = invoiceOrders.reduce((sum, order) => sum + (order.totalAmount || order.orderTotal || 0), 0)
    return { earnings, gross, count: invoiceOrders.length }
  }, [invoiceOrders])

  const handleViewDetails = () => {
    navigate("/restaurant/finance-details", { state: { financeData, restaurantData } })
  }

  const getWithdrawalStatusClass = (statusRaw) => {
    const status = String(statusRaw || '').trim().toLowerCase()
    if (status === 'approved') return 'bg-green-100 text-green-700'
    if (status === 'rejected') return 'bg-red-100 text-red-700'
    return 'bg-amber-100 text-amber-700'
  }

  const formatWithdrawalStatus = (statusRaw) => {
    const status = String(statusRaw || '').trim().toLowerCase()
    if (!status) return 'Pending'
    return status.charAt(0).toUpperCase() + status.slice(1)
  }

  const formatDateTime = (dateValue) => {
    if (!dateValue) return 'N/A'
    const date = new Date(dateValue)
    if (Number.isNaN(date.getTime())) return 'N/A'
    return date.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    })
  }

  // Parse date range string to extract start and end dates
  const parseDateRange = (dateRangeStr) => {
    try {
      if (!dateRangeStr || typeof dateRangeStr !== 'string') return null;

      // Handle relative ranges
      const today = new Date();
      if (dateRangeStr === "Last 7 days") {
        const start = new Date();
        start.setDate(today.getDate() - 7);
        return { startDate: start.toISOString(), endDate: today.toISOString() };
      }
      if (dateRangeStr === "Last 30 days" || dateRangeStr === "Last 1 month") {
        const start = new Date();
        start.setDate(today.getDate() - 30);
        return { startDate: start.toISOString(), endDate: today.toISOString() };
      }
      if (dateRangeStr === "This week") {
        const start = new Date();
        const day = today.getDay();
        start.setDate(today.getDate() - day);
        return { startDate: start.toISOString(), endDate: today.toISOString() };
      }
      if (dateRangeStr === "This month") {
        const start = new Date(today.getFullYear(), today.getMonth(), 1);
        return { startDate: start.toISOString(), endDate: today.toISOString() };
      }

      const parts = dateRangeStr.split(' - ')
      if (parts.length !== 2) return null

      const startStr = parts[0].trim() // "14 Nov"
      const endStr = parts[1].trim().replace("'", " ") // "14 Dec 25"

      const currentYear = new Date().getFullYear()
      const startParts = startStr.split(' ')
      const endParts = endStr.split(' ')

      if (startParts.length < 2 || endParts.length < 2) return null

      const monthMap = {
        'Jan': 0, 'Feb': 1, 'Mar': 2, 'Apr': 3, 'May': 4, 'Jun': 5,
        'Jul': 6, 'Aug': 7, 'Sep': 8, 'Oct': 9, 'Nov': 10, 'Dec': 11
      }

      const startDay = parseInt(startParts[0])
      const startMonth = monthMap[startParts[1]]
      const endDay = parseInt(endParts[0])
      const endMonth = monthMap[endParts[1]]
      const year = endParts.length > 2 ? parseInt('20' + endParts[2]) : currentYear

      if (startMonth === undefined || endMonth === undefined || isNaN(startDay) || isNaN(endDay)) {
        return null
      }

      const start = new Date(year, startMonth, startDay)
      const end = new Date(year, endMonth, endDay)

      return {
        startDate: start.toISOString(),
        endDate: end.toISOString()
      }
    } catch (error) {
      debugError('Error parsing date range:', error)
      return null
    }
  }

  // Fetch past cycles data when date range changes
  const fetchPastCyclesData = async (startDate, endDate) => {
    if (!startDate || !endDate) {
      setPastCyclesData(null)
      return
    }

    try {
      setLoadingPastCycles(true)
      // Validate dates and format as ISO strings
      const startDateObj = startDate instanceof Date ? startDate : new Date(startDate)
      const endDateObj = endDate instanceof Date ? endDate : new Date(endDate)

      // Check if dates are valid
      if (isNaN(startDateObj.getTime()) || isNaN(endDateObj.getTime())) {
        debugError('Invalid date values:', { startDate, endDate })
        setPastCyclesData(null)
        return
      }

      const startDateISO = startDateObj.toISOString().split('T')[0]
      const endDateISO = endDateObj.toISOString().split('T')[0]

      const response = await restaurantAPI.getFinance({
        startDate: startDateISO,
        endDate: endDateISO
      })
      if (response.data?.success && response.data?.data?.pastCycles) {
        setPastCyclesData(response.data.data.pastCycles)
        debugLog('? Past cycles data fetched:', response.data.data.pastCycles)
        debugLog('?? Orders array:', response.data.data.pastCycles?.orders)
        debugLog('?? Total orders:', response.data.data.pastCycles?.totalOrders)
      } else {
        setPastCyclesData(null)
      }
    } catch (error) {
      // Suppress 401 errors as they're handled by axios interceptor (token refresh/redirect)
      if (error.response?.status !== 401) {
        debugError('? Error fetching past cycles data:', error)
      }
      setPastCyclesData(null)
    } finally {
      setLoadingPastCycles(false)
    }
  }

  // Fetch past cycles data on mount and when date range changes
  useEffect(() => {
    const dateRange = parseDateRange(selectedDateRange)
    if (dateRange && dateRange.startDate && dateRange.endDate) {
      fetchPastCyclesData(dateRange.startDate, dateRange.endDate)
    } else {
      // If date range is invalid, don't fetch
      setPastCyclesData(null)
    }
  }, [selectedDateRange])

  // Prepare report data from real finance data
  const getReportData = () => {
    const restaurantName = financeData?.restaurant?.name || "Restaurant"
    const restaurantId = financeData?.restaurant?.restaurantId || "N/A"
    const currentCycle = financeData?.currentCycle || {}

    // Get all orders (current cycle + past cycles) - DEDUPLICATED
    const allOrdersMap = new Map()

    // Add current cycle orders first
    if (financeData?.currentCycle?.orders && Array.isArray(financeData.currentCycle.orders)) {
      financeData.currentCycle.orders.forEach(order => {
        if (order.orderId) {
          allOrdersMap.set(order.orderId, {
            ...order,
            cycle: 'Current Cycle'
          })
        }
      })
    }

    // Add past cycles orders (ignoring duplicates already in current map)
    if (pastCyclesData?.orders && Array.isArray(pastCyclesData.orders)) {
      pastCyclesData.orders.forEach(order => {
        if (order.orderId && !allOrdersMap.has(order.orderId)) {
          allOrdersMap.set(order.orderId, {
            ...order,
            cycle: 'Past Cycle'
          })
        }
      })
    }

    const allOrders = Array.from(allOrdersMap.values())

    return {
      restaurantName,
      restaurantId,
      dateRange: selectedDateRange,
      currentCycle: {
        start: currentCycleDates.start,
        end: currentCycleDates.end,
        month: currentCycleDates.month,
        year: currentCycleDates.year,
        estimatedPayout: `₹${(currentCycle.estimatedPayout || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        orders: currentCycle.totalOrders || 0,
        payoutDate: currentCycle.payoutDate ? new Date(currentCycle.payoutDate).toLocaleDateString('en-IN') : "-"
      },
      pastCycles: pastCyclesData,
      allOrders: allOrders
    }
  }

  // Generate HTML content for the report
  const generateHTMLContent = (reportData) => {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Finance Report - ${reportData.dateRange}</title>
        <meta charset="UTF-8">
        <style>
          body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            margin: 0;
            padding: 40px;
            color: #333;
            background-color: #fff;
            width: 794px; /* A4 width at 96dpi */
            box-sizing: border-box;
          }
          .header {
            text-align: center;
            margin-bottom: 30px;
            border-bottom: 2px solid #333;
            padding-bottom: 20px;
          }
          .header h1 {
            margin: 0;
            font-size: 28px;
            color: #000;
            text-transform: uppercase;
            letter-spacing: 1px;
          }
          .header p {
            margin: 5px 0;
            font-size: 14px;
            color: #444;
          }
          .section {
            margin-bottom: 30px;
            clear: both;
          }
          .section-title {
            font-size: 20px;
            font-weight: bold;
            margin-bottom: 15px;
            color: #000;
            border-left: 4px solid #000;
            padding-left: 10px;
          }
          .info-row {
            display: flex;
            justify-content: space-between;
            padding: 12px 0;
            border-bottom: 1px dashed #ddd;
          }
          .current-cycle {
            background-color: #fcfcfc;
            padding: 25px;
            border: 1px solid #eee;
            border-radius: 12px;
            margin-bottom: 25px;
          }
          .payout-amount {
            font-size: 36px;
            font-weight: 800;
            color: #000;
            margin: 10px 0;
          }
          .orders-table {
            width: 100%;
            border-collapse: collapse;
            table-layout: fixed;
            margin-top: 20px;
            border: 1px solid #000;
          }
          .orders-table th {
            background-color: #f2f2f2;
            padding: 12px 8px;
            text-align: left;
            border: 1px solid #000;
            font-weight: bold;
            font-size: 11px;
            text-transform: uppercase;
          }
          .orders-table td {
            padding: 10px 8px;
            border: 1px solid #000;
            font-size: 11px;
            word-wrap: break-word;
            vertical-align: top;
          }
          .footer {
            margin-top: 50px;
            padding-top: 25px;
            border-top: 1px solid #000;
            text-align: center;
            font-size: 12px;
            color: #555;
          }
          @media print {
            body { padding: 20px; width: auto; }
            .current-cycle { page-break-inside: avoid; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>Finance Report</h1>
          <p>${reportData.restaurantName}</p>
          <p>ID: ${reportData.restaurantId}</p>
          <p>Generated on: ${new Date().toLocaleString('en-IN')}</p>
        </div>

        <div class="section">
          <div class="section-title">Current Cycle</div>
          <div class="current-cycle">
            <p style="font-size: 12px; color: #666; margin: 0 0 5px 0;">
              Est. payout (${reportData.currentCycle.start} - ${reportData.currentCycle.end} ${reportData.currentCycle.month})
            </p>
            <div class="payout-amount">${reportData.currentCycle.estimatedPayout}</div>
            <p style="font-size: 14px; color: #666; margin: 5px 0;">${reportData.currentCycle.orders} orders</p>
            <div class="info-row">
              <div>
                <p class="info-label" style="font-size: 11px; margin: 5px 0;">Payout for</p>
                <p style="margin: 0; font-weight: 600;">${reportData.currentCycle.start} - ${reportData.currentCycle.end} ${reportData.currentCycle.month}'${reportData.currentCycle.year}</p>
              </div>
              <div style="text-align: right;">
                <p class="info-label" style="font-size: 11px; margin: 5px 0;">Payout date</p>
                <p style="margin: 0; font-weight: 600;">${reportData.currentCycle.payoutDate}</p>
              </div>
            </div>
          </div>
        </div>

        <div class="section">
          <div class="section-title">Detailed Order Wise Report</div>
          ${reportData.allOrders && reportData.allOrders.length > 0 ? `
            <table class="orders-table">
              <thead>
                <tr>
                  <th style="width: 14%;">Cycle</th>
                  <th style="width: 15%;">Order ID</th>
                  <th style="width: 12%;">Date</th>
                  <th style="width: 28%;">Items</th>
                  <th style="width: 8%;">Qty</th>
                  <th style="width: 11%;">Amount</th>
                  <th style="width: 12%;">Earning</th>
                </tr>
              </thead>
              <tbody>
                ${reportData.allOrders.map(order => {
                  const orderDate = order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-IN') : (order.deliveredAt ? new Date(order.deliveredAt).toLocaleDateString('en-IN') : 'N/A')
                  const foodItems = order.foodNames || (order.items && order.items.map(item => item.name).join(', ')) || 'N/A'
                  const itemQuantities = order.items ? order.items.map(item => (item.quantity || 1).toString()).join(', ') : 'N/A'
                  const orderAmount = order.totalAmount || order.orderTotal || order.amount || 0
                  const earning = order.payout || order.restaurantEarning || 0

                  return `
                    <tr>
                      <td>${order.cycle || 'N/A'}</td>
                      <td>${order.orderId || 'N/A'}</td>
                      <td>${orderDate}</td>
                      <td>${foodItems}</td>
                      <td>${itemQuantities}</td>
                      <td>₹${orderAmount.toFixed(2)}</td>
                      <td>₹${earning.toFixed(2)}</td>
                    </tr>
                  `
                }).join('')}
              </tbody>
              <tfoot>
                <tr style="background-color: #e8f5e9; font-weight: bold;">
                  <td colspan="5" style="text-align: right;">Total Earnings:</td>
                  <td colspan="2">₹${reportData.allOrders.reduce((sum, order) => sum + (order.payout || order.restaurantEarning || 0), 0).toFixed(2)}</td>
                </tr>
              </tfoot>
            </table>
          ` : `
          <div class="info-row">
            <span class="info-label">Status:</span>
              <span class="info-value">No orders available</span>
          </div>
          `}
        </div>

        <div class="footer">
          <p>This is an auto-generated report. For detailed information, please visit the Finance section.</p>
          <p>Total Orders: ${reportData.allOrders?.length || 0} | Total Earnings: ₹${reportData.allOrders?.reduce((sum, order) => sum + (order.payout || order.restaurantEarning || 0), 0).toFixed(2) || '0.00'}</p>
        </div>
      </body>
      </html>
    `
  }

  // Download PDF report - Direct download without print dialog
  const downloadPDF = async () => {
    try {
      setShowDownloadMenu(false)

    const reportData = getReportData()
    const htmlContent = generateHTMLContent(reportData)

      const fileName = `finance-report-${reportData.dateRange.replace(/\s+/g, '-').replace(/'/g, '')}_${new Date().toISOString().split("T")[0]}.pdf`
      await savePdf(htmlContent, fileName)
    } catch (error) {
      debugError('? Error downloading PDF:', error)
      debugError('Error details:', error.stack)
      alert(`Failed to download PDF: ${error.message}. Please check console for details.`)
    setShowDownloadMenu(false)
    }
  }

  // Close download menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (downloadMenuRef.current && !downloadMenuRef.current.contains(event.target)) {
        setShowDownloadMenu(false)
      }
    }

    if (showDownloadMenu) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [showDownloadMenu])

  return (
    <RestaurantPageShell
      title="Hub Finance"
      subtitle={restaurantData?.name || financeData?.restaurant?.name || "Finance overview"}
      flush
      maxWidth="full"
      actions={(
        <>
          <Button className="p-2 rounded-full transition-colors" onClick={() => navigate("/food/restaurant/withdrawal-history")} title="Withdrawal History">
            <Wallet className="w-5 h-5 text-gray-600" />
          </Button>
          <Button className="p-2 rounded-full transition-colors" onClick={() => navigate("/food/restaurant/notifications")}>
            <Bell className="w-5 h-5 text-gray-600" />
          </Button>
        </>
      )}
      tabs={(
      <Div className="flex gap-2 pb-3">
          <Button
            onClick={() => setActiveTab("payouts")}
            className={`flex-1 py-2.5 px-4 rounded-xl font-semibold text-sm transition-colors ${
              activeTab === "payouts"
                ? "bg-orange-500 text-white"
                : "bg-gray-100 text-gray-500"
            }`}
          >Payouts</Button>
          <Button
            onClick={() => setActiveTab("invoices")}
            className={`flex-1 py-2.5 px-4 rounded-xl font-semibold text-sm transition-colors ${
              activeTab === "invoices"
                ? "bg-orange-500 text-white"
                : "bg-gray-100 text-gray-500"
            }`}
          >Invoices & Taxes</Button>
        </Div>
      )}
      contentClassName="flex flex-col min-h-0"
    >
      <Div className="flex-1 overflow-y-auto px-4 pt-6 pb-6">
        {activeTab === "payouts" && (
          <Div className="space-y-5">
            {/* Withdrawable Balance */}
            <Div className="bg-gradient-to-br from-orange-500 to-orange-600 rounded-2xl p-5 text-white">
              {loading ? (
                <Div className="py-8 text-center text-orange-200">Loading…</Div>
              ) : (
                <>
                  <P className="text-xs text-orange-200 font-medium mb-1">Available for withdrawal</P>
                  <P className="text-3xl font-black mb-5 break-words">
                    ₹{(financeData?.earnings?.availableBalance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </P>
                  <Button
                    onClick={() => setShowWithdrawalModal(true)}
                    disabled={!(financeData?.earnings?.availableBalance > 0)}
                    className={`w-full py-3.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all ${
                      financeData?.earnings?.availableBalance > 0
                        ? "bg-white text-orange-500 active:scale-[0.98]"
                        : "bg-white/20 text-white/50 cursor-not-allowed"
                    }`}
                  >
                    <Wallet className="h-4 w-4" />
                    Withdraw Funds
                  </Button>
                </>
              )}
            </Div>

            {/* Earnings Breakdown Grid */}
            <Div className="grid grid-cols-2 gap-3">
              <Div className="bg-white rounded-2xl border border-gray-100 p-4">
                <P className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Current Cycle</P>
                <P className="text-xl font-bold text-gray-900">
                  ₹{(financeData?.currentCycle?.totalEarnings || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </P>
                <P className="text-[10px] text-gray-400 mt-1">{financeData?.currentCycle?.totalOrders || 0} orders</P>
              </Div>
              <Div className="bg-white rounded-2xl border border-gray-100 p-4">
                <P className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Pending Payout</P>
                <P className="text-xl font-bold text-gray-900">
                  ₹{(financeData?.earnings?.pendingPayout || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </P>
                <P className="text-[10px] text-gray-400 mt-1">Unsettled share</P>
              </Div>
            </Div>

            {/* Referral Earnings */}
            <Div className="bg-white rounded-2xl border border-gray-100 p-4">
              <Div className="flex items-center justify-between mb-3">
                <P className="text-sm font-bold text-gray-900">Referral earnings</P>
                <Button onClick={() => navigate("/restaurant/refer-earn")} className="text-xs font-semibold text-orange-500">Refer more</Button>
              </Div>
              <Div className="flex items-center justify-between">
                <Div>
                  <P className="text-2xl font-bold text-gray-900">
                    ₹{(financeData?.earnings?.referralEarnings || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </P>
                  <P className="text-xs text-gray-400 mt-1">From {referralStats?.referralCount || 0} approved referrals</P>
                </Div>
                <Div className="w-12 h-12 bg-orange-500/10 rounded-2xl flex items-center justify-center">
                  <Gift className="w-6 h-6 text-orange-500" />
                </Div>
              </Div>
              <P className="text-[11px] text-gray-400 mt-3 pt-3 border-t border-gray-50">
                Referral earnings are automatically added to your withdrawable balance.
              </P>
            </Div>

            {/* Withdrawal Requests */}
            <Div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
              <Div className="px-4 py-3 border-b border-gray-50 flex items-center justify-between">
                <P className="text-sm font-bold text-gray-900">Withdrawal requests</P>
                <Button onClick={() => navigate("/restaurant/withdrawal-history")} className="text-xs font-semibold text-orange-500">View all</Button>
              </Div>
              <Div className="p-4">
                {loadingWithdrawals ? (
                  <Div className="py-6 text-center text-sm text-gray-400">Loading…</Div>
                ) : withdrawalRequests.length === 0 ? (
                  <Div className="py-6 text-center text-sm text-gray-400">No withdrawal requests found.</Div>
                ) : (
                  <Div className="space-y-2">
                    {withdrawalRequests.slice(0, 5).map((request, index) => {
                      const status = formatWithdrawalStatus(request?.status)
                      return (
                        <Div key={request?._id || request?.id || index} className="flex items-center justify-between py-2.5 border-b border-gray-50 last:border-0">
                          <Div>
                            <P className="text-sm font-bold text-gray-900">
                              ₹{Number(request?.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </P>
                            <P className="text-xs text-gray-400 mt-0.5">{formatDateTime(request?.createdAt || request?.requestedAt)}</P>
                          </Div>
                          <Span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${getWithdrawalStatusClass(request?.status)}`}>{status}</Span>
                        </Div>
                      )
                    })}
                  </Div>
                )}
              </Div>
            </Div>

            {/* Past cycles */}
            <Div>
              <H2 className="text-base font-bold text-gray-900 mb-3">Past cycles</H2>
              <Div className="space-y-3">
                <Div className="flex gap-2">
                  <Div className="flex-1 relative" ref={dateRangePickerRef}>
                    <Button
                      onClick={() => setShowDateRangePicker(!showDateRangePicker)}
                      className="w-full bg-white rounded-lg px-4 py-3 flex items-center justify-between border border-gray-200 transition-colors cursor-pointer"
                    >
                    <Div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-gray-600" />
                      <Span className="text-sm font-medium text-gray-900">{selectedDateRange}</Span>
                    </Div>
                      <ChevronDown className={`w-4 h-4 text-gray-600 transition-transform ${showDateRangePicker ? 'rotate-180' : ''}`} />
                    </Button>

                    {/* Date Range Picker Dropdown */}
                    <AnimatePresence>
                      {showDateRangePicker && (
                        <motion.div
                          initial={{ opacity: 0, y: -10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -10 }}
                          className="absolute top-full left-0 right-0 mt-2 bg-white rounded-lg shadow-lg border border-gray-200 z-50"
                        >
                          <Div className="p-4">
                            <H3 className="text-sm font-semibold text-gray-900 mb-3">Select Date Range</H3>
                            <Div className="space-y-2">
                              {(() => {
                                const getDateRanges = () => {
                                  const today = new Date()
                                  today.setHours(23, 59, 59, 999)

                                  // Last 7 days
                                  const last7DaysStart = new Date(today)
                                  last7DaysStart.setDate(today.getDate() - 7)
                                  last7DaysStart.setHours(0, 0, 0, 0)

                                  // Last 30 days
                                  const last30DaysStart = new Date(today)
                                  last30DaysStart.setDate(today.getDate() - 30)
                                  last30DaysStart.setHours(0, 0, 0, 0)

                                  // This week (Monday to Sunday)
                                  const currentDay = today.getDay()
                                  const daysFromMonday = currentDay === 0 ? 6 : currentDay - 1
                                  const thisWeekStart = new Date(today)
                                  thisWeekStart.setDate(today.getDate() - daysFromMonday)
                                  thisWeekStart.setHours(0, 0, 0, 0)
                                  const thisWeekEnd = new Date(thisWeekStart)
                                  thisWeekEnd.setDate(thisWeekStart.getDate() + 6)
                                  thisWeekEnd.setHours(23, 59, 59, 999)

                                  // Last week
                                  const lastWeekStart = new Date(thisWeekStart)
                                  lastWeekStart.setDate(thisWeekStart.getDate() - 7)
                                  const lastWeekEnd = new Date(thisWeekEnd)
                                  lastWeekEnd.setDate(thisWeekEnd.getDate() - 7)

                                  // This month
                                  const thisMonthStart = new Date(today.getFullYear(), today.getMonth(), 1)
                                  const thisMonthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0, 23, 59, 59, 999)

                                  // Last month
                                  const lastMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1)
                                  const lastMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0, 23, 59, 59, 999)

                                  return {
                                    today,
                                    last7DaysStart,
                                    last30DaysStart,
                                    thisWeekStart,
                                    thisWeekEnd,
                                    lastWeekStart,
                                    lastWeekEnd,
                                    thisMonthStart,
                                    thisMonthEnd,
                                    lastMonthStart,
                                    lastMonthEnd
                                  }
                                }

                                const formatDateForDisplay = (date) => {
                                  const day = date.getDate()
                                  const month = date.toLocaleString('en-US', { month: 'short' })
                                  const year = date.getFullYear().toString().slice(-2)
                                  return `${day} ${month}'${year}`
                                }

                                const formatDateRange = (start, end) => {
                                  return `${formatDateForDisplay(start)} - ${formatDateForDisplay(end)}`
                                }

                                const ranges = getDateRanges()
                                const dateOptions = [
                                  {
                                    label: "Last 7 days",
                                    range: formatDateRange(ranges.last7DaysStart, ranges.today),
                                    startDate: ranges.last7DaysStart,
                                    endDate: ranges.today
                                  },
                                  {
                                    label: "Last 30 days",
                                    range: formatDateRange(ranges.last30DaysStart, ranges.today),
                                    startDate: ranges.last30DaysStart,
                                    endDate: ranges.today
                                  },
                                  {
                                    label: "This week",
                                    range: formatDateRange(ranges.thisWeekStart, ranges.thisWeekEnd),
                                    startDate: ranges.thisWeekStart,
                                    endDate: ranges.thisWeekEnd
                                  },
                                  {
                                    label: "Last week",
                                    range: formatDateRange(ranges.lastWeekStart, ranges.lastWeekEnd),
                                    startDate: ranges.lastWeekStart,
                                    endDate: ranges.lastWeekEnd
                                  },
                                  {
                                    label: "This month",
                                    range: formatDateRange(ranges.thisMonthStart, ranges.thisMonthEnd),
                                    startDate: ranges.thisMonthStart,
                                    endDate: ranges.thisMonthEnd
                                  },
                                  {
                                    label: "Last month",
                                    range: formatDateRange(ranges.lastMonthStart, ranges.lastMonthEnd),
                                    startDate: ranges.lastMonthStart,
                                    endDate: ranges.lastMonthEnd
                                  }
                                ]

                                return dateOptions.map((option, index) => (
                                  <Button
                                    key={index}
                                    onClick={() => {
                                      setSelectedDateRange(option.range)
                                      setShowDateRangePicker(false)
                                      // Fetch data for selected range
                                      fetchPastCyclesData(option.startDate, option.endDate)
                                    }}
                                    className="w-full text-left px-3 py-2 rounded-md transition-colors text-sm"
                                  >
                                    <Div className="font-medium text-gray-900">{option.label}</Div>
                                    <Div className="text-xs text-gray-500">{option.range}</Div>
                  </Button>
                                ))
                              })()}
                            </Div>
                          </Div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </Div>
                  <Div className="relative" ref={downloadMenuRef}>
                    <Button
                      onClick={() => setShowDownloadMenu(!showDownloadMenu)}
                      className="bg-black text-white rounded-lg px-4 py-3 flex items-center justify-center gap-2 transition-colors"
                    >
                      <Download className="w-4 h-4" />
                      <Span className="text-sm font-medium">Get report</Span>
                      <ChevronDown className="w-4 h-4" />
                    </Button>

                    <AnimatePresence>
                      {showDownloadMenu && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.95, y: -10 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.95, y: -10 }}
                          transition={{ duration: 0.2, ease: "easeOut" }}
                          className="absolute top-full right-0 mt-2 bg-white rounded-xl shadow-2xl border border-gray-200 py-2 z-50 min-w-[180px]"
                        >
                          <Button
                            onClick={downloadPDF}
                            className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 transition-colors"
                          >
                            <Div className="w-6 h-6 rounded-md bg-red-50 flex items-center justify-center">
                              <FileText className="w-4 h-4 text-red-600" />
                            </Div>
                            <Span>Download PDF</Span>
                          </Button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </Div>
                </Div>
                {loadingPastCycles ? (
                  <Div className="bg-white rounded-lg p-4">
                    <P className="text-sm text-gray-600 text-center">Loading past cycles...</P>
                  </Div>
                ) : (
                  <>
                    {/* Show past cycles orders if available */}
                    {pastCyclesData && pastCyclesData.orders && pastCyclesData.orders.length > 0 ? (
                      <Div className="bg-white rounded-lg p-4 space-y-3">
                        {pastCyclesData.orders.map((order, index) => (
                          <Div key={order.orderId || index} className="border-b border-gray-200 pb-3 last:border-b-0 last:pb-0">
                            <Div className="flex justify-between items-start">
                              <Div className="flex-1">
                                <P className="text-sm font-semibold text-gray-900 mb-1">
                                  Order ID: {order.orderId || 'N/A'}
                                </P>
                                <P className="text-xs text-gray-600">
                                  {order.foodNames || (order.items && order.items.map(item => item.name).join(', ')) || 'N/A'}
                                </P>
                              </Div>
                              <Div className="text-right ml-4">
                                <P className="text-sm font-bold text-gray-900">
                                  ₹{(order.payout || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </P>
                                <P className="text-xs text-gray-500">
                                  Earning
                                </P>
                              </Div>
                            </Div>
                          </Div>
                        ))}
                      </Div>
                    ) : (pastCyclesData && pastCyclesData.orders && pastCyclesData.orders.length === 0) ? (
                      <Div className="bg-white rounded-lg p-5 text-center border border-dashed border-gray-300">
                        <P className="text-sm text-gray-500 italic">No orders found for this selected range.</P>
                      </Div>
                    ) : null}

                    {/* Show current cycle orders if past cycles data is not requested or not being viewed */}
                    {(!pastCyclesData || !pastCyclesData.orders) && !loadingPastCycles && financeData?.currentCycle?.orders && financeData.currentCycle.orders.length > 0 && (
                      <Div className="bg-white rounded-lg p-4 space-y-3">
                        {financeData.currentCycle.orders.map((order, index) => (
                          <Div key={order.orderId || index} className="border-b border-gray-200 pb-3 last:border-b-0 last:pb-0">
                            <Div className="flex justify-between items-start">
                              <Div className="flex-1">
                                <P className="text-sm font-semibold text-gray-900 mb-1">
                                  Order ID: {order.orderId || 'N/A'}
                                </P>
                                <P className="text-xs text-gray-600">
                                  {order.foodNames || (order.items && order.items.map(item => item.name).join(', ')) || 'N/A'}
                                </P>
                              </Div>
                              <Div className="text-right ml-4">
                                <P className="text-sm font-bold text-gray-900">
                                  ₹{(order.payout || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </P>
                                <P className="text-xs text-gray-500">
                                  Earning
                                </P>
                              </Div>
                            </Div>
                          </Div>
                        ))}
                      </Div>
                    )}

                    {(!pastCyclesData || (!pastCyclesData.orders || pastCyclesData.orders.length === 0)) &&
                     (!financeData?.currentCycle?.orders || financeData.currentCycle.orders.length === 0) &&
                     !loadingPastCycles && !loading && (
                      <Div className="bg-white rounded-lg p-6 text-center border border-gray-200">
                        <P className="text-gray-400 mb-2">No transaction history available</P>
                        <P className="text-xs text-gray-500">Your earnings and order payouts will appear here.</P>
                      </Div>
                    )}
                  </>
                )}
              </Div>
            </Div>
          </Div>
        )}

        {activeTab === "invoices" && (
          <Div className="space-y-4">
            <Div className="bg-white rounded-lg p-4 border border-gray-200">
              <H3 className="text-sm font-semibold text-gray-900 mb-3">Invoices & Taxes Summary</H3>
              <Div className="grid grid-cols-1 gap-3">
                <Div className="rounded-md bg-gray-50 p-3">
                  <P className="text-xs text-gray-600">Orders</P>
                  <P className="text-base font-semibold text-gray-900">{invoiceSummary.count}</P>
                </Div>
                <Div className="rounded-md bg-gray-50 p-3">
                  <P className="text-xs text-gray-600">Earnings</P>
                  <P className="text-base font-semibold text-gray-900">₹{invoiceSummary.earnings.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</P>
                </Div>
                <Div className="rounded-md bg-gray-50 p-3">
                  <P className="text-xs text-gray-600">Orders</P>
                  <P className="text-base font-semibold text-gray-900">{invoiceSummary.count}</P>
                </Div>
                <Div className="rounded-md bg-gray-50 p-3">
                  <P className="text-xs text-gray-600">Gross amount</P>
                  <P className="text-base font-semibold text-gray-900">₹{invoiceSummary.gross.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</P>
                </Div>
              </Div>
            </Div>

            <Div className="bg-white rounded-lg p-4 border border-gray-200">
              <H3 className="text-sm font-semibold text-gray-900 mb-3">Order invoice details</H3>
              {loading ? (
                <P className="text-sm text-gray-500">Loading invoice data...</P>
              ) : invoiceOrders.length === 0 ? (
                <P className="text-sm text-gray-500">No invoice data available for selected range.</P>
              ) : (
                <Div className="space-y-2">
                  {invoiceOrders.map((order, index) => (
                    <Div key={`${order.orderId || index}-invoice`} className="border border-gray-100 rounded-md p-3">
                      <Div className="flex items-start justify-between gap-3">
                        <Div>
                          <P className="text-sm font-medium text-gray-900">Order: {order.orderId || "N/A"}</P>
                          <P className="text-xs text-gray-600 mt-0.5">
                            {order.paymentMethod || "N/A"} | {order.orderStatus || "N/A"}
                          </P>
                        </Div>
                        <Div className="text-right">
                          <P className="text-sm font-semibold text-gray-900">
                            ₹{(order.totalAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </P>
                          <P className="text-xs text-gray-500">Total</P>
                        </Div>
                      </Div>
                    </Div>
                  ))}
                </Div>
              )}
            </Div>
          </Div>
        )}
      </Div>

      {/* Withdrawal Modal */}
      <AnimatePresence>
        {showWithdrawalModal && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/50 z-50"
              onClick={() => setShowWithdrawalModal(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              onClick={(e) => e.stopPropagation()}
            >
              <Div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
                <Div className="flex items-center justify-between mb-4">
                  <H2 className="text-xl font-bold text-gray-900">Withdraw Amount</H2>
                  <Button
                    onClick={() => {
                      setShowWithdrawalModal(false)
                      setWithdrawalAmount('')
                    }}
                    className="p-1 rounded-full transition-colors"
                  >
                    <X className="w-5 h-5 text-gray-600" />
                  </Button>
                </Div>

                <Div className="mb-4">
                  <P className="text-sm text-gray-600 mb-2">
                    Available Balance: <Span className="font-semibold text-gray-900">₹{(financeData?.earnings?.availableBalance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Span>
                  </P>
                  <Label className="block text-sm font-medium text-gray-700 mb-2">
                    Enter Amount to Withdraw
                  </Label>
                  <Input
                    type="number"
                    min="0.01"
                    max={financeData?.earnings?.availableBalance || 0}
                    step="0.01"
                    value={withdrawalAmount}
                    onChange={(e) => setWithdrawalAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-transparent outline-none"
                  />
                  {withdrawalAmount && parseFloat(withdrawalAmount) > (financeData?.earnings?.availableBalance || 0) && (
                    <P className="text-sm text-red-600 mt-1">Amount cannot exceed available balance</P>
                  )}
                </Div>

                <Div className="flex gap-3">
                  <Button
                    onClick={() => {
                      setShowWithdrawalModal(false)
                      setWithdrawalAmount('')
                    }}
                    className="flex-1 px-4 py-3 border border-gray-300 rounded-lg font-medium text-gray-700 transition-colors"
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={async () => {
                      const amount = parseFloat(withdrawalAmount)
                      if (!amount || amount <= 0) {
                        alert('Please enter a valid amount')
                        return
                      }
                      if (amount > (financeData?.earnings?.availableBalance || 0)) {
                        alert('Amount cannot exceed available balance')
                        return
                      }

                      try {
                        setSubmittingWithdrawal(true)
                        const response = await restaurantAPI.createWithdrawalRequest(amount)
                        if (response.data?.success) {
                          alert('Withdrawal request submitted successfully!')
                          setShowWithdrawalModal(false)
                          setWithdrawalAmount('')
                          // Refresh finance data
                          const financeResponse = await restaurantAPI.getFinance()
                          if (financeResponse.data?.success && financeResponse.data?.data) {
                            setFinanceData(financeResponse.data.data)
                          }
                          const withdrawalResponse = await restaurantAPI.getWithdrawalHistory()
                          const withdrawalPayload = withdrawalResponse?.data?.data
                          const withdrawalList = Array.isArray(withdrawalPayload)
                            ? withdrawalPayload
                            : Array.isArray(withdrawalPayload?.withdrawals)
                              ? withdrawalPayload.withdrawals
                              : []
                          setWithdrawalRequests(withdrawalList)
                        } else {
                          alert(response.data?.message || 'Failed to submit withdrawal request')
                        }
                      } catch (error) {
                        debugError('Error submitting withdrawal request:', error)
                        alert(error.response?.data?.message || 'Failed to submit withdrawal request. Please try again.')
                      } finally {
                        setSubmittingWithdrawal(false)
                      }
                    }}
                    disabled={submittingWithdrawal || !withdrawalAmount || parseFloat(withdrawalAmount) <= 0 || parseFloat(withdrawalAmount) > (financeData?.earnings?.availableBalance || 0)}
                    className="flex-1 px-4 py-3 bg-black text-white rounded-lg font-medium transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed"
                  >
                    {submittingWithdrawal ? 'Submitting...' : 'Submit Request'}
                  </Button>
                </Div>
              </Div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </RestaurantPageShell>
  )
}

