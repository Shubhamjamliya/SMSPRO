// @native
import { Button, Div, H2, P, Span } from "@/dom/elements";
import { useState, useRef, useEffect, useMemo } from "react"
import { useLocation } from "@/dom/router"
import useRestaurantBackNavigation from "@/modules/Food/hooks/useRestaurantBackNavigation"
import { motion, AnimatePresence } from "@/dom/motion"
import { ChevronDown, ChevronUp, Download, Mail, Info } from "@/dom/lucide"
import { centerTab } from "@/modules/Food/utils/centerTab"
import { Modal } from "@/modules/Food/components/restaurant/Modal"
import RestaurantPageShell from "@/modules/Food/components/restaurant/RestaurantPageShell"

export default function FinanceDetailsPage() {
  const goBack = useRestaurantBackNavigation()
  const location = useLocation()
  const financeData = location.state?.financeData || null
  const restaurantData = location.state?.restaurantData || null

  const [activeTab, setActiveTab] = useState("summary")
  const [isTransitioning, setIsTransitioning] = useState(false)
  const [showDownloadPopup, setShowDownloadPopup] = useState(false)
  const [showEmailPopup, setShowEmailPopup] = useState(false)
  const [expandedSections, setExpandedSections] = useState({
    netOrderValue: true,
    additions: true,
    orderLevelDeductions: true,
    taxDeductions: true,
    investmentsInGrowth: true,
  })
  const topTabBarRef = useRef(null)

  const tabs = [
    { id: "summary", label: "Summary" },
    { id: "orders", label: "Orders" },
    { id: "expenses", label: "Expenses" },
  ]

  const tabNodes = useRef([])
  const scrollToTopTab = (index) => centerTab(topTabBarRef.current, tabNodes.current[index])

  useEffect(() => {
    const index = tabs.findIndex((tab) => tab.id === activeTab)
    if (index >= 0) {
      requestAnimationFrame(() => scrollToTopTab(index))
    }
  }, [activeTab])

  const handleDownload = () => {
    setShowDownloadPopup(true)
    // In a real app, this would trigger PDF download
    setTimeout(() => {
      setShowDownloadPopup(false)
    }, 2000)
  }

  const handleEmail = () => {
    setShowEmailPopup(true)
    // In a real app, this would send email
    setTimeout(() => {
      setShowEmailPopup(false)
    }, 2000)
  }

  // Settlement data with real values from financeData
  const settlementData = useMemo(() => {
    const cycle = financeData?.currentCycle || {};
    const summary = financeData?.invoiceSummary || {};

    return {
      totalOrders: cycle.totalOrders || 0,
      netOrderValue: {
        itemSubtotal: summary.subtotal || 0,
        totalGSTCollected: summary.taxes || 0,
        restaurantDiscountPromos: 0,
        restaurantDiscountOthers: 0,
        total: summary.subtotal || 0
      },
      additions: {
        tds194H: 0,
        tds194C: 0,
        total: 0
      },
      orderLevelDeductions: {
        total: 0
      },
      taxDeductions: {
        gstOnServiceFees: 0,
        tds194O: 0,
        gstPaidByZomato: 0,
        total: summary.taxes || 0
      },
      investmentsInGrowth: {
        onlineOrderingAds: 0,
        total: 0
      },
      estimatedPayout: cycle.estimatedPayout || 0,
      start: cycle.start?.day || "15",
      end: cycle.end?.day || "21",
      month: cycle.start?.month || "Dec",
      year: cycle.start?.year || "25"
    }
  }, [financeData])

  const estimatedPayout = settlementData.estimatedPayout;

  const toggleSection = (section) => {
    setExpandedSections(prev => ({
      ...prev,
      [section]: !prev[section]
    }))
  }

  const tabButtons = (
    <Div
      ref={topTabBarRef}
      className="flex gap-2 overflow-x-auto scrollbar-hide bg-transparent rounded-full py-2"
      style={{
        scrollbarWidth: 'none',
        msOverflowStyle: 'none',
        WebkitOverflowScrolling: 'touch'
      }}
    >

      {tabs.map((tab, index) => {
        const isActive = activeTab === tab.id
        return (
          <motion.button
            key={tab.id}
            ref={(node) => { tabNodes.current[index] = node }}
            onClick={() => {
              if (!isTransitioning) {
                setIsTransitioning(true)
                setActiveTab(tab.id)
                setTimeout(() => setIsTransitioning(false), 300)
              }
            }}
            className={`shrink-0 px-6 py-3.5 rounded-full font-medium text-sm whitespace-nowrap relative overflow-hidden ${
              isActive ? 'text-white' : 'bg-white text-gray-900'
            }`}
            animate={{
              scale: isActive ? 1.05 : 1,
              opacity: isActive ? 1 : 0.7,
            }}
            transition={{
              duration: 0.3,
              ease: [0.25, 0.1, 0.25, 1],
            }}
            whileTap={{ scale: 0.95 }}
          >
            {isActive && (
              <motion.div
                layoutId="financeTopTabActive"
                className="absolute inset-0 bg-orange-500 rounded-full -z-10"
                initial={false}
                transition={{
                  type: "spring",
                  stiffness: 500,
                  damping: 30,
                }}
              />
            )}
            <Span className="relative z-10">{tab.label}</Span>
          </motion.button>
        )
      })}
    </Div>
  )

  return (
    <RestaurantPageShell
      title={restaurantData?.name || "Your Restaurant"}
      subtitle={`ID: ${restaurantData?.restaurantId || "N/A"} • ${restaurantData?.address || "Location"}`}
      onBack={goBack}
      maxWidth="6xl"
      tabs={tabButtons}
      contentClassName="py-4"
    >
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.3 }}
          >
            {activeTab === "summary" && (
              <Div className="space-y-6">
                {/* Estimated Payout Card */}
                <Div className="bg-white rounded-2xl border border-gray-100 p-4">
                  <Div className="grid grid-cols-2 gap-4">
                    <Div>
                      <P className="text-xs text-gray-500 mb-1">Active Earnings</P>
                      <P className="text-2xl font-bold text-orange-500 mb-1">
                        ₹{estimatedPayout.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </P>
                      <P className="text-xs text-gray-500">from {settlementData.start} - {settlementData.end} {settlementData.month}'{settlementData.year}</P>
                      <P className="text-xs text-gray-500 mt-1">Payout date: -</P>
                    </Div>
                    <Div>
                      <P className="text-xs text-gray-500 mb-1">Payout for</P>
                      <P className="text-sm font-semibold text-gray-900">{settlementData.start} - {settlementData.end} {settlementData.month}'{settlementData.year}</P>
                    </Div>
                  </Div>
                </Div>

                {/* Settlement Summary */}
                <Div>
                  <Div className="flex items-center justify-between mb-3">
                    <H2 className="text-base font-bold text-gray-900">Settlement summary</H2>
                    <Div className="flex items-center gap-2">
                      <Button
                        onClick={handleDownload}
                        className="p-2 bg-white border border-gray-100 rounded-xl transition-colors"
                      >
                        <Download className="w-4 h-4 text-gray-700" />
                      </Button>
                      <Button
                        onClick={handleEmail}
                        className="p-2 bg-white border border-gray-100 rounded-xl transition-colors"
                      >
                        <Mail className="w-4 h-4 text-gray-700" />
                      </Button>
                    </Div>
                  </Div>
                  <Div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                    {/* Total Orders */}
                    <Div className="px-4 py-3 border-b border-gray-100">
                      <Div className="flex items-center justify-between">
                        <Span className="text-sm text-gray-900">Total orders</Span>
                        <Span className="text-sm font-semibold text-gray-900">{settlementData.totalOrders}</Span>
                      </Div>
                    </Div>

                    {/* Net order value (A) */}
                    <Div className="border-b border-gray-100">
                      <Button
                        onClick={() => toggleSection('netOrderValue')}
                        className="w-full px-4 py-3 flex items-center justify-between transition-colors"
                      >
                        <Div className="flex items-center gap-2">
                          <Span className="text-sm font-semibold text-gray-900">Net order value (A)</Span>
                        </Div>
                        <Div className="flex items-center gap-3">
                          <Span className="text-sm font-semibold text-gray-900">
                            ₹{(settlementData.netOrderValue?.total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </Span>
                          {expandedSections.netOrderValue ? (
                            <ChevronUp className="w-4 h-4 text-gray-500" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-gray-500" />
                          )}
                        </Div>
                      </Button>
                      <AnimatePresence>
                        {expandedSections.netOrderValue && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden"
                          >
                            <Div className="px-4 pb-3 space-y-2 border-t border-dashed border-gray-200">
                              <Div className="flex items-center justify-between py-2">
                                <Div className="flex items-center gap-1.5">
                                  <Span className="text-sm text-gray-700">Item subtotal</Span>
                                  <Info className="w-3.5 h-3.5 text-gray-400" />
                                </Div>
                                <Span className="text-sm font-medium text-gray-900">
                                  ₹{settlementData.netOrderValue.itemSubtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </Span>
                              </Div>
                              <Div className="flex items-center justify-between py-2 border-t border-dashed border-gray-200">
                                <Div className="flex items-center gap-1.5">
                                  <Span className="text-sm text-gray-700">Total GST collected from customers</Span>
                                  <Info className="w-3.5 h-3.5 text-gray-400" />
                                </Div>
                                <Span className="text-sm font-medium text-gray-900">
                                  ₹{(settlementData.netOrderValue?.totalGSTCollected || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </Span>
                              </Div>
                              <Div className="flex items-center justify-between py-2 border-t border-dashed border-gray-200">
                                <Div className="flex items-center gap-1.5">
                                  <Span className="text-sm text-gray-700">Restaurant discount (Promos)</Span>
                                  <Info className="w-3.5 h-3.5 text-gray-400" />
                                </Div>
                                <Span className="text-sm font-medium text-gray-900">
                                  ₹{settlementData.netOrderValue.restaurantDiscountPromos.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </Span>
                              </Div>
                              <Div className="flex items-center justify-between py-2 border-t border-dashed border-gray-200">
                                <Div className="flex items-center gap-1.5">
                                  <Span className="text-sm text-gray-700">Restaurant discount (Flat offs, Freebies, Gold, relisted orders and others)</Span>
                                  <Info className="w-3.5 h-3.5 text-gray-400" />
                                </Div>
                                <Span className="text-sm font-medium text-gray-900">
                                  ₹{(settlementData.netOrderValue?.restaurantDiscountOthers || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </Span>
                              </Div>
                            </Div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </Div>

                    {/* Additions (B) */}
                    <Div className="border-b border-gray-100">
                      <Button
                        onClick={() => toggleSection('additions')}
                        className="w-full px-4 py-3 flex items-center justify-between transition-colors"
                      >
                        <Div className="flex items-center gap-2">
                          <Span className="text-sm font-semibold text-gray-900">Additions (B)</Span>
                        </Div>
                        <Div className="flex items-center gap-3">
                          <Span className="text-sm font-semibold text-gray-900">
                            ₹{settlementData.additions.total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </Span>
                          {expandedSections.additions ? (
                            <ChevronUp className="w-4 h-4 text-gray-500" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-gray-500" />
                          )}
                        </Div>
                      </Button>
                      <AnimatePresence>
                        {expandedSections.additions && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden"
                          >
                            <Div className="px-4 pb-3 space-y-2 border-t border-dashed border-gray-200">
                              <Div className="flex items-center justify-between py-2">
                                <Div className="flex items-center gap-1.5">
                                  <Span className="text-sm text-gray-700">TDS 194H</Span>
                                  <Info className="w-3.5 h-3.5 text-gray-400" />
                                </Div>
                                <Span className="text-sm font-medium text-gray-900">
                                  ₹{(settlementData.additions?.tds194H || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </Span>
                              </Div>
                              <Div className="flex items-center justify-between py-2 border-t border-dashed border-gray-200">
                                <Div className="flex items-center gap-1.5">
                                  <Span className="text-sm text-gray-700">TDS 194C</Span>
                                  <Info className="w-3.5 h-3.5 text-gray-400" />
                                </Div>
                                <Span className="text-sm font-medium text-gray-900">
                                  ₹{settlementData.additions.tds194C.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </Span>
                              </Div>
                            </Div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </Div>

                    {/* Order level deductions (C) */}
                    <Div className="border-b border-gray-100">
                      <Button
                        onClick={() => toggleSection('orderLevelDeductions')}
                        className="w-full px-4 py-3 flex items-center justify-between transition-colors"
                      >
                        <Div className="flex items-center gap-2">
                          <Span className="text-sm font-semibold text-gray-900">Order level deductions (C)</Span>
                        </Div>
                        <Div className="flex items-center gap-3">
                          <Span className="text-sm font-semibold text-gray-900">
                            ₹{(settlementData.orderLevelDeductions?.total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </Span>
                          {expandedSections.orderLevelDeductions ? (
                            <ChevronUp className="w-4 h-4 text-gray-500" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-gray-500" />
                          )}
                        </Div>
                      </Button>
                    </Div>

                    {/* Tax deductions (D) */}
                    <Div className="border-b border-gray-100">
                      <Button
                        onClick={() => toggleSection('taxDeductions')}
                        className="w-full px-4 py-3 flex items-center justify-between transition-colors"
                      >
                        <Div className="flex items-center gap-2">
                          <Span className="text-sm font-semibold text-gray-900">Tax deductions (D)</Span>
                        </Div>
                        <Div className="flex items-center gap-3">
                          <Span className="text-sm font-semibold text-gray-900">
                            ₹{settlementData.taxDeductions.total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </Span>
                          {expandedSections.taxDeductions ? (
                            <ChevronUp className="w-4 h-4 text-gray-500" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-gray-500" />
                          )}
                        </Div>
                      </Button>
                      <AnimatePresence>
                        {expandedSections.taxDeductions && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden"
                          >
                            <Div className="px-4 pb-3 space-y-2 border-t border-dashed border-gray-200">
                              <Div className="flex items-center justify-between py-2">
                                <Div className="flex items-center gap-1.5">
                                  <Span className="text-sm text-gray-700">GST on service and payment mechanism fees @18%</Span>
                                  <Info className="w-3.5 h-3.5 text-gray-400" />
                                </Div>
                                <Span className="text-sm font-medium text-gray-900">
                                  ₹{(settlementData.taxDeductions?.gstOnServiceFees || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </Span>
                              </Div>
                              <Div className="flex items-center justify-between py-2 border-t border-dashed border-gray-200">
                                <Div className="flex items-center gap-1.5">
                                  <Span className="text-sm text-gray-700">TDS 194O</Span>
                                  <Info className="w-3.5 h-3.5 text-gray-400" />
                                </Div>
                                <Span className="text-sm font-medium text-gray-900">
                                  ₹{settlementData.taxDeductions.tds194O.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </Span>
                              </Div>
                              <Div className="flex items-center justify-between py-2 border-t border-dashed border-gray-200">
                                <Div className="flex items-center gap-1.5">
                                  <Span className="text-sm text-gray-700">GST paid by Zomato on behalf of the restaurant u/s 9(5) of GST</Span>
                                  <Info className="w-3.5 h-3.5 text-gray-400" />
                                </Div>
                                <Span className="text-sm font-medium text-gray-900">
                                  ₹{(settlementData.taxDeductions?.gstPaidByZomato || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </Span>
                              </Div>
                            </Div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </Div>

                    {/* Investments in growth (E) */}
                    <Div className="border-b border-gray-100">
                      <Button
                        onClick={() => toggleSection('investmentsInGrowth')}
                        className="w-full px-4 py-3 flex items-center justify-between transition-colors"
                      >
                        <Div className="flex items-center gap-2">
                          <Span className="text-sm font-semibold text-gray-900">Investments in growth (E)</Span>
                        </Div>
                        <Div className="flex items-center gap-3">
                          <Span className="text-sm font-semibold text-gray-900">
                            ₹{settlementData.investmentsInGrowth.total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </Span>
                          {expandedSections.investmentsInGrowth ? (
                            <ChevronUp className="w-4 h-4 text-gray-500" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-gray-500" />
                          )}
                        </Div>
                      </Button>
                      <AnimatePresence>
                        {expandedSections.investmentsInGrowth && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden"
                          >
                            <Div className="px-4 pb-3 space-y-2 border-t border-dashed border-gray-200">
                              <Div className="flex items-center justify-between py-2">
                                <Div className="flex items-center gap-1.5">
                                  <Span className="text-sm text-gray-700">Online ordering ads</Span>
                                  <Info className="w-3.5 h-3.5 text-gray-400" />
                                </Div>
                                <Span className="text-sm font-medium text-gray-900">
                                  ₹{(settlementData.investmentsInGrowth?.onlineOrderingAds || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </Span>
                              </Div>
                            </Div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </Div>

                    {/* Est. payout */}
                    <Div className="px-4 py-3 border-t-2 border-orange-500 bg-orange-500/5">
                      <Div className="flex items-center justify-between">
                        <Span className="text-sm font-bold text-gray-900">Est. payout (A + B - C - D - E)</Span>
                        <Span className="text-sm font-bold text-orange-500">
                          ₹{estimatedPayout.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </Span>
                      </Div>
                    </Div>
                  </Div>
                </Div>
              </Div>
            )}

            {activeTab === "orders" && (
              <Div className=" rounded-lg p-4">
                <P className="text-sm text-gray-800 text-center py-8">
                  Orders data will be displayed here
                </P>
              </Div>
            )}

            {activeTab === "expenses" && (
              <Div className=" rounded-lg p-4">
                <P className="text-sm text-gray-800 text-center py-8">
                  Expenses data will be displayed here
                </P>
              </Div>
            )}
          </motion.div>
        </AnimatePresence>

      {/* Download Popup */}
      <Modal
        open={showDownloadPopup}
        onClose={() => setShowDownloadPopup(false)}
        title="Download Report"
        icon={Download}
        size="sm"
      >
        <P className="text-sm text-gray-600 mb-4">
          Your settlement report is being downloaded as PDF...
        </P>
        <Button
          onClick={() => setShowDownloadPopup(false)}
          className="w-full py-3 bg-orange-500 text-white rounded-xl font-semibold transition-colors"
        >
          Close
        </Button>
      </Modal>

      {/* Email Popup */}
      <Modal
        open={showEmailPopup}
        onClose={() => setShowEmailPopup(false)}
        title="Email Report"
        icon={Mail}
        size="sm"
      >
        <P className="text-sm text-gray-600 mb-4">
          Your settlement report has been sent to your registered email address.
        </P>
        <Button
          onClick={() => setShowEmailPopup(false)}
          className="w-full py-3 bg-orange-500 text-white rounded-xl font-semibold transition-colors"
        >
          Close
        </Button>
      </Modal>
    </RestaurantPageShell>
  )
}
