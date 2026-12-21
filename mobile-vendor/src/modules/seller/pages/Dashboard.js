import { A, Button, Div, H3, H4, P, Span } from "@/dom/elements";
import { Img, SvgDefs, SvgLinearGradient, SvgStop } from "@/dom/media";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/dom/table";
import React, { useState, useEffect } from "react";
import { useNavigate } from "@/dom/router";
import Card from "@/shared/components/ui/Card";
import SellerPageHeader from "@/modules/seller/components/SellerPageHeader";
import Badge from "@/shared/components/ui/Badge";
import StatCard from "@/shared/components/ui/StatCard";
import {
  getReturnStatusLabel,
  getReturnStatusVariant,
} from "@/shared/utils/orderStatus";
import {
  IndianRupee,
  Truck,
  Package,
  TrendingUp,
  ShoppingBag,
  Clock,
  ArrowUpRight,
  Plus,
  Eye,
  Undo2,
} from "@/dom/lucide";
import {
  HiOutlineTruck,
  HiOutlineXMark,
  HiOutlineMapPin,
  HiOutlinePhone,
  HiOutlineBanknotes,
  HiOutlineChevronDown,
} from "@/dom/react-icons";
import { motion, AnimatePresence } from "@/dom/motion";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "@/dom/charts";
import { cn } from "@/lib/utils";
import { sellerApi } from "@/modules/seller/services/sellerApi";
import { toast } from "@/dom/toast";
import { useSellerOrders } from "@/modules/seller/context/SellerOrdersContext";

const Dashboard = () => {
  const navigate = useNavigate();
  const {
    orders: ordersFromContext,
    ordersLoading,
    refreshOrders,
  } = useSellerOrders();
  const [loading, setLoading] = useState(true);
  const [statsData, setStatsData] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const fetchStats = async () => {
      try {
        setLoading(true);
        const statsRes = await sellerApi.getStats();
        if (cancelled) return;
        if (statsRes.data.success) setStatsData(statsRes.data.result);
      } catch (error) {
        if (!cancelled) {
          console.error("Dashboard Fetch Error:", error);
          toast.error("Failed to load dashboard data");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchStats();
    return () => {
      cancelled = true;
    };
  }, []);

  const safeOrders = Array.isArray(ordersFromContext) ? ordersFromContext : [];
  const loadingOrStats = loading || ordersLoading;

  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const revenueChartData = React.useMemo(() => {
    const raw = statsData?.salesTrend ?? statsData?.chartData ?? [];
    const arr = Array.isArray(raw) ? raw : [];
    if (arr.length > 0) {
      return arr.map((d) => ({
        name: d.name ?? d.date ?? "—",
        sales: Number(d.sales ?? d.revenue ?? d.total ?? 0) || 0,
      }));
    }
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      return { name: dayNames[d.getDay()], sales: 0 };
    });
  }, [statsData?.salesTrend, statsData?.chartData]);
  const revenueMax = Math.max(1, ...revenueChartData.map((d) => d.sales));

  const stats = [
    {
      label: "Total Revenue",
      value: statsData?.overview?.totalSales || "₹0",
      change: "+12.5%",
      changeType: "increase",
      icon: IndianRupee,
      iconBg: "bg-emerald-50",
      iconColor: "text-emerald-600",
      description: "vs last month",
    },
    {
      label: "Total Orders",
      value: statsData?.overview?.totalOrders || "0",
      change: "+8.2%",
      changeType: "increase",
      icon: ShoppingBag,
      iconBg: "bg-primary/5",
      iconColor: "text-primary",
      description: "vs last month",
    },
    {
      label: "Avg Order Value",
      value: statsData?.overview?.avgOrderValue || "₹0",
      change: "+2",
      changeType: "increase",
      icon: Package,
      iconBg: "bg-purple-50",
      iconColor: "text-purple-600",
      description: "per order",
    },
    {
      label: "Pending Orders",
      value: safeOrders.filter((o) => o.status === "pending").length.toString(),
      change: "-3",
      changeType: "decrease",
      icon: Clock,
      iconBg: "bg-primary/5",
      iconColor: "text-primary",
      description: "need attention",
    },
    {
      label: "Returns",
      value: String(statsData?.returns?.totalReturns ?? 0),
      change: statsData?.overview?.returnRate || "0%",
      changeType: "decrease",
      icon: Undo2,
      iconBg: "bg-rose-50",
      iconColor: "text-rose-600",
      description:
        Number(statsData?.returns?.pendingApproval ?? 0) > 0
          ? `${statsData.returns.pendingApproval} awaiting your approval`
          : "return rate",
    },
  ];

  const returnsOverview = statsData?.returns || null;

  const quickActions = [
    {
      title: "Add New Product",
      description: "List a new item in your store",
      icon: Plus,
      path: "/seller/products/add",
      variant: "primary", // dark bg, white text
    },
    {
      title: "Process Orders",
      description: "View and manage pending orders",
      icon: Truck,
      path: "/seller/orders",
      variant: "outline", // white bg, border, primary accent
    },
    {
      title: "View Earnings",
      description: "Check your revenue and payouts",
      icon: IndianRupee,
      path: "/seller/earnings",
      variant: "outline-emerald", // white bg, border, emerald accent
    },
  ];

  const getStatusColor = (status) => {
    const s = (status || "").toLowerCase();
    switch (s) {
      case "pending":
        return "warning";
      case "processing":
      case "confirmed":
        return "info";
      case "packed":
        return "primary";
      case "shipped":
      case "out_for_delivery":
        return "secondary";
      case "delivered":
        return "success";
      case "cancelled":
        return "error";
      default:
        return "secondary";
    }
  };

  const resolveSellerReceivable = (order) => {
    const status = String(order?.status || "").toLowerCase();
    const packing = Number(order?.pricing?.packingAmount || 0);
    if (status.includes("cancel")) {
      const receivable = Number(order?.pricing?.receivable);
      return Number.isFinite(receivable) ? Math.max(0, receivable) : 0;
    }
    const receivable = Number(order?.pricing?.receivable);
    if (Number.isFinite(receivable)) return receivable;

    const subtotal = Number(order?.pricing?.subtotal);
    const commission = Number(order?.pricing?.commission);
    if (Number.isFinite(subtotal) && Number.isFinite(commission)) {
      return Math.max(0, subtotal - commission + (Number.isFinite(packing) ? packing : 0));
    }

    const fallback = Number(order?.total ?? order?.pricing?.total);
    return Number.isFinite(fallback) ? fallback : 0;
  };

  const formatSellerAddress = (address) => {
    if (!address) return "—";
    if (typeof address === "string") return address.trim() || "—";
    return [
      address.address || address.street || address.line1,
      address.landmark || address.additionalDetails || address.line2,
      address.city,
      address.state,
      address.zipCode || address.pincode,
    ]
      .filter(Boolean)
      .join(", ") || "—";
  };

  const normalizeOrderForModal = (order) => {
    if (!order) return null;
    const addressStr = formatSellerAddress(order.address);
    const items = (order.items || []).map((item) => ({
      name: item.name || item.productName || "Item",
      price:
        item.price ??
        (item.quantity
          ? Number(item.totalPrice ?? 0) / Number(item.quantity)
          : 0),
      qty: item.quantity ?? 1,
      image: item.image || "",
      variantName: item.variantName || item.notes || "",
      packingAmount: Number(item.packingAmount || 0),
    }));
    return {
      id: order.orderId,
      customer: {
        name: order.customer?.name || "Customer",
        phone: order.customer?.phone || order.address?.phone || "",
      },
      address: addressStr || "—",
      items,
      total: resolveSellerReceivable(order),
      pricing: {
        subtotal: Number(order.pricing?.subtotal || 0),
        packingAmount: Number(order.pricing?.packingAmount || 0),
        commission: Number(order.pricing?.commission || 0),
        couponDiscount: Number(order.pricing?.couponDiscount || 0),
        couponSource: String(order.pricing?.couponSource || "").toLowerCase(),
        total: Number(order.pricing?.total || 0),
        receivable: resolveSellerReceivable(order),
      },
      status: order.status || "pending",
      statusHistory: Array.isArray(order.statusHistory) ? order.statusHistory : [],
      cancellationReason: order.cancellationReason || "",
      payment:
        order.payment?.method === "cash" || order.payment?.method === "cod"
          ? "Cash on Delivery"
          : "Online Paid",
    };
  };

  const handleStatusUpdate = async (orderId, newStatus) => {
    try {
      await sellerApi.updateOrderStatus(orderId, {
        status: newStatus.toLowerCase(),
      });
      toast.success(`Order status updated to ${newStatus}`);
      setSelectedOrder((prev) =>
        prev && prev.id === orderId ? { ...prev, status: newStatus } : prev,
      );
      if (typeof refreshOrders === "function") refreshOrders();
    } catch (error) {
      console.error("Failed to update status:", error);
      toast.error("Failed to update status");
    }
  };

  if (loadingOrStats) {
    return (
      <Div className="flex items-center justify-center h-screen font-bold text-slate-600">
        Updating Dashboard...
      </Div>
    );
  }

  return (
    <Div className="ds-section-spacing relative">
      <SellerPageHeader
        title="Dashboard"
        description="Welcome back! Here's what's happening with your store today."
      />

      {/* Stats Grid — 3 per row on mobile; trend/description hidden there to fit */}
      <Div className="ds-grid-stats max-sm:grid-cols-3! max-sm:gap-2!">
        {stats.map((stat) => (
          <StatCard
            key={stat.label}
            className="max-sm:p-2! max-sm:[&_.ds-stat-card-trend]:hidden! max-sm:[&_.ds-description]:hidden! max-sm:[&_.ds-stat-card-icon]:p-1.5! max-sm:[&_.ds-caption]:text-[9px]! max-sm:[&_.ds-caption]:leading-3! max-sm:[&_.ds-caption]:tracking-normal! max-sm:[&_.ds-stat-large]:text-sm! max-sm:[&_.ds-stat-large]:leading-5! max-sm:[&_.ds-stat-large]:break-all"
            label={stat.label}
            value={stat.value}
            icon={stat.icon}
            trend={stat.change}
            trendDirection={stat.changeType === "increase" ? "up" : "down"}
            description={stat.description}
            color={stat.iconColor}
            bg={stat.iconBg}
          />
        ))}
      </Div>

      {/* Quick Actions */}
      <Div className="grid grid-cols-3 gap-2">
        {quickActions.map((action) => {
          const isPrimary = action.variant === "primary";
          const isEmerald = action.variant === "outline-emerald";
          return (
            <Button
              key={action.title}
              onClick={() => navigate(action.path)}
              className={cn(
                "p-3 rounded-xl text-left transition-all duration-200 shadow-sm border-2",
                isPrimary &&
                "bg-primary border-primary text-white",
                action.variant === "outline" &&
                "bg-white border-slate-200 text-slate-900",
                isEmerald &&
                "bg-white border-slate-200 text-slate-900",
              )}>
              <Div className="flex flex-col items-start gap-2">
                <Div
                  className={cn(
                    "p-1.5 rounded-lg",
                    isPrimary
                      ? "bg-white/20"
                      : isEmerald
                        ? "bg-emerald-50"
                        : "bg-slate-100",
                  )}>
                  <action.icon
                    className={cn(
                      "h-5 w-5",
                      isPrimary
                        ? "text-white"
                        : isEmerald
                          ? "text-emerald-600"
                          : "text-slate-700",
                    )}
                  />
                </Div>
                <Div className="flex-1 min-w-0">
                  <H3
                    className={cn(
                      "font-semibold text-xs leading-tight",
                      isPrimary ? "text-white" : "text-slate-900",
                    )}>
                    {action.title}
                  </H3>
                  <P
                    className={cn(
                      "hidden text-xs mt-1",
                      isPrimary ? "text-white/90" : "text-slate-600",
                    )}>
                    {action.description}
                  </P>
                </Div>
                <ArrowUpRight
                  className={cn(
                    "hidden h-4 w-4 shrink-0",
                    isPrimary ? "text-white/70" : "text-slate-600",
                  )}
                />
              </Div>
            </Button>
          );
        })}
      </Div>

      <Div className="grid grid-cols-1 gap-6">
        {/* Revenue Chart */}
        <Card
          title="Revenue Overview"
          subtitle="Last 7 days performance"
          className="">
          <Div className="h-[300px] min-h-[280px] w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={revenueChartData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <SvgDefs>
                  <SvgLinearGradient
                    id="revenueGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1">
                    <SvgStop offset="5%" stopColor="var(--primary)" stopOpacity={0.4} />
                    <SvgStop offset="95%" stopColor="var(--primary)" stopOpacity={0.05} />
                  </SvgLinearGradient>
                </SvgDefs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#f1f5f9"
                />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#475569", fontSize: 12, fontWeight: 600 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#475569", fontSize: 12, fontWeight: 600 }}
                  tickFormatter={(value) =>
                    `₹${Number(value).toLocaleString()}`
                  }
                  domain={[0, revenueMax]}
                  allowDataOverflow
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "white",
                    border: "1px solid #e2e8f0",
                    borderRadius: "8px",
                    boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
                    color: "#334155",
                  }}
                  formatter={(value) => [
                    `₹${Number(value).toLocaleString()}`,
                    "Revenue",
                  ]}
                  labelFormatter={(label) => `Day: ${label}`}
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  stroke="var(--primary)"
                  strokeWidth={2}
                  fill="url(#revenueGradient)"
                  isAnimationActive={true}
                />
              </AreaChart>
            </ResponsiveContainer>
          </Div>
        </Card>

        {/* Product Performance */}
        <Card title="Top Categories" subtitle="Sales by category">
          <Div className="h-[300px] min-h-[280px] w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statsData?.categoryMix || []} layout="vertical">
                <CartesianGrid
                  strokeDasharray="3 3"
                  horizontal={false}
                  stroke="#f1f5f9"
                />
                <XAxis
                  type="number"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#475569", fontSize: 12 }}
                />
                <YAxis
                  type="category"
                  dataKey="subject"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#475569", fontSize: 12 }}
                  width={80}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "white",
                    border: "1px solid #e2e8f0",
                    borderRadius: "8px",
                    boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
                    color: "#334155",
                  }}
                />
                <Bar dataKey="A" fill="var(--primary)" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Div>
        </Card>
      </Div>

      {returnsOverview?.totalReturns > 0 ? (
        <Card
          title="Returns & refunds"
          subtitle="Returned orders and how they changed your earnings"
          actions={
            <Button
              onClick={() => navigate("/seller/returns")}
              className="text-sm font-medium text-primary flex items-center gap-1">
              Manage returns
              <ArrowUpRight className="h-4 w-4" />
            </Button>
          }>
          <Div className="grid grid-cols-3 gap-2">
            {[
              {
                label: "Awaiting approval",
                value: returnsOverview.pendingApproval,
                tone: "text-amber-600",
              },
              {
                label: "In progress",
                value: returnsOverview.activeReturns,
                tone: "text-blue-600",
              },
              {
                label: "Refunded to customers",
                value: `₹${Number(returnsOverview.refundedToCustomers || 0).toFixed(2)}`,
                tone: "text-slate-900",
              },
              {
                label: "Deducted from earnings",
                value: `₹${Number(returnsOverview.deductedFromEarnings || 0).toFixed(2)}`,
                tone: "text-rose-600",
              },
            ].map((item) => (
              <Div
                key={item.label}
                className="rounded-xl border border-slate-100 bg-slate-50/60 p-2">
                <P className="text-[10px] font-semibold leading-tight text-slate-500">
                  {item.label}
                </P>
                <P className={`mt-1 text-sm font-bold break-all ${item.tone}`}>
                  {item.value}
                </P>
              </Div>
            ))}
          </Div>
        </Card>
      ) : null}

      {/* Recent Orders */}
      <Card
        title="Recent Orders"
        subtitle="Latest transactions from your store"
        actions={
          <Button
            onClick={() => navigate("/seller/orders")}
            className="text-sm font-medium text-primary flex items-center gap-1">
            View All
            <ArrowUpRight className="h-4 w-4" />
          </Button>
        }>
        {/* Mobile: tap an order to open it */}
        <Div className="divide-y divide-slate-100">
          {safeOrders.slice(0, 5).map((order) => (
            <Button
              key={order.orderId}
              type="button"
              onClick={() => {
                setSelectedOrder(normalizeOrderForModal(order));
                setIsOrderModalOpen(true);
              }}
              className="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-slate-50">
              <Div className="h-9 w-9 shrink-0 rounded-full bg-slate-100 flex items-center justify-center text-xs font-semibold text-slate-600">
                {order.customer?.name
                  ?.split(" ")
                  .map((n) => n[0])
                  .join("") || "C"}
              </Div>
              <Div className="min-w-0 flex-1">
                <Div className="flex items-center justify-between gap-2">
                  <P className="truncate text-sm font-semibold text-slate-900">{order.customer?.name || "Customer"}</P>
                  <P className="shrink-0 text-sm font-semibold text-slate-900">₹{resolveSellerReceivable(order).toFixed(2)}</P>
                </Div>
                <Div className="mt-1 flex items-center justify-between gap-2">
                  <P className="truncate text-xs text-slate-500">
                    {order.orderId} · {new Date(order.createdAt).toLocaleDateString()}
                  </P>
                  <Badge variant={getStatusColor(order.status)} className="shrink-0 capitalize">
                    {order.status}
                  </Badge>
                </Div>
                {Number(order.returnSummary?.sellerDeductedAmount || 0) > 0 ? (
                  <P className="mt-1 text-xs font-bold text-rose-600">
                    -₹{Number(order.returnSummary.sellerDeductedAmount).toFixed(2)} refunded
                  </P>
                ) : null}
              </Div>
            </Button>
          ))}
        </Div>

        <Div className="hidden overflow-x-auto">
          <Table className="ds-table">
            <Thead className="ds-table-header">
              <Tr>
                <Th className="ds-table-header-cell text-left">
                  Order ID
                </Th>
                <Th className="ds-table-header-cell text-left">
                  Customer
                </Th>
                <Th className="ds-table-header-cell text-left">
                  Date
                </Th>
                <Th className="ds-table-header-cell text-left">
                  Amount
                </Th>
                <Th className="ds-table-header-cell text-left">
                  Status
                </Th>
                <Th className="ds-table-header-cell text-center">
                  Action
                </Th>
              </Tr>
            </Thead>
            <Tbody>
              {safeOrders.slice(0, 5).map((order) => (
                <Tr
                  key={order.orderId}
                  className="ds-table-row">
                  <Td className="ds-table-cell font-semibold">
                    {order.orderId}
                  </Td>
                  <Td className="ds-table-cell">
                    <Div className="flex items-center gap-3">
                      <Div className="h-8 w-8 rounded-full bg-slate-100 flex items-center justify-center text-xs font-semibold text-slate-600">
                        {order.customer?.name
                          ?.split(" ")
                          .map((n) => n[0])
                          .join("") || "C"}
                      </Div>
                      <Span className="font-semibold text-slate-700">
                        {order.customer?.name || "Customer"}
                      </Span>
                    </Div>
                  </Td>
                  <Td className="ds-table-cell">
                    {new Date(order.createdAt).toLocaleDateString()}
                  </Td>
                  <Td className="ds-table-cell font-semibold">
                    ₹{resolveSellerReceivable(order).toFixed(2)}
                    {Number(order.returnSummary?.sellerDeductedAmount || 0) > 0 ? (
                      <Span className="block text-xs font-bold text-rose-600">
                        -₹
                        {Number(order.returnSummary.sellerDeductedAmount).toFixed(2)}{" "}
                        refunded
                      </Span>
                    ) : null}
                  </Td>
                  <Td className="ds-table-cell">
                    <Div className="flex flex-col items-start gap-1">
                      <Badge
                        variant={getStatusColor(order.status)}
                        className="capitalize">
                        {order.status}
                      </Badge>
                      {order.returnSummary?.hasReturn ? (
                        <Badge
                          variant={getReturnStatusVariant(
                            order.returnSummary.returnStatus,
                          )}
                          className="text-[10px] capitalize">
                          {getReturnStatusLabel(order.returnSummary.returnStatus)}
                        </Badge>
                      ) : null}
                    </Div>
                  </Td>
                  <Td className="ds-table-cell text-center">
                    <Button
                      onClick={() => {
                        setSelectedOrder(normalizeOrderForModal(order));
                        setIsOrderModalOpen(true);
                      }}
                      className="text-slate-600 transition-colors p-1">
                      <Eye className="h-4 w-4" />
                    </Button>
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        </Div>
      </Card>

      <AnimatePresence>
        {isOrderModalOpen && selectedOrder && (
          <Div className="fixed inset-0 z-[100] flex items-stretch justify-center p-3">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-md"
              onClick={() => setIsOrderModalOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="w-full max-w-lg relative z-10 bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
              {/* Modal Header - same as Orders */}
              <Div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                <Div className="flex items-center space-x-3">
                  <Div className="h-10 w-10 bg-slate-900 text-white rounded-xl flex items-center justify-center shadow-lg">
                    <HiOutlineTruck className="h-5 w-5" />
                  </Div>
                  <Div>
                    <H3 className="text-base font-black text-slate-900">
                      Order Details
                    </H3>
                    <Div className="flex items-center space-x-2 mt-0.5">
                      <Badge
                        variant={getStatusColor(selectedOrder.status)}
                        className="text-[10px] font-black uppercase tracking-widest px-1.5 py-0">
                        {selectedOrder.status}
                      </Badge>
                      <Span className="text-[10px] font-bold text-slate-600 uppercase tracking-widest">
                        #{selectedOrder.id}
                      </Span>
                    </Div>
                  </Div>
                </Div>
                <Button
                  onClick={() => setIsOrderModalOpen(false)}
                  className="p-2 rounded-full transition-colors text-slate-600">
                  <HiOutlineXMark className="h-5 w-5" />
                </Button>
              </Div>

              <Div className="px-4 py-4 overflow-y-auto scrollbar-hide flex-1">
                <Div className="grid grid-cols-1 gap-4 mb-6">
                  <Div className="space-y-3">
                    <Div>
                      <H4 className="text-xs font-black text-slate-600 uppercase tracking-widest mb-2 flex items-center gap-2">
                        <HiOutlineMapPin className="h-3 w-3 text-primary" />{" "}
                        Delivery Address
                      </H4>
                      <P className="text-xs font-bold text-slate-800 leading-relaxed bg-slate-50 p-3 rounded-2xl border border-slate-100 shadow-sm">
                        {selectedOrder.address}
                      </P>
                    </Div>
                    <Div>
                      <H4 className="text-xs font-black text-slate-600 uppercase tracking-widest mb-2 flex items-center gap-2">
                        <HiOutlinePhone className="h-3 w-3 text-emerald-500" />{" "}
                        Customer Info
                      </H4>
                      <Div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 shadow-sm">
                        <P className="text-xs font-bold text-slate-800">
                          {selectedOrder.customer.name}
                        </P>
                        {selectedOrder.customer?.phone ? (
                          <Div className="flex items-center gap-2 mt-1.5">
                            <P className="text-xs font-semibold text-slate-700">
                              {selectedOrder.customer.phone}
                            </P>
                            <A
                              href={`tel:${selectedOrder.customer.phone}`}
                              className="text-[11px] text-primary font-bold"
                            >
                              Call
                            </A>
                          </Div>
                        ) : (
                          <P className="text-[11px] font-semibold text-slate-400 mt-1">
                            Phone not available
                          </P>
                        )}
                      </Div>
                    </Div>
                  </Div>
                  <Div className="space-y-3">
                    <Div className="bg-primary/5 p-3 rounded-3xl border border-primary/10">
                      <H4 className="text-[10px] font-black text-primary uppercase tracking-widest mb-3">
                        Order Summary
                      </H4>
                      <Div className="space-y-2">
                        <Div className="flex justify-between text-xs">
                          <Span className="font-bold text-slate-600">
                            Items subtotal
                          </Span>
                          <Span className="font-black text-slate-900">
                            ₹{(selectedOrder.pricing?.subtotal || 0).toFixed(2)}
                          </Span>
                        </Div>
                        <Div className="flex justify-between text-xs">
                          <Span className="font-bold text-slate-600">
                            Packing fee
                          </Span>
                          <Span className="font-black text-emerald-600">
                            ₹{(selectedOrder.pricing?.packingAmount || 0).toFixed(2)}
                          </Span>
                        </Div>
                        <Div className="flex justify-between text-xs">
                          <Span className="font-bold text-slate-600">
                            Commission
                          </Span>
                          <Span className="font-black text-rose-600">
                            -₹{(selectedOrder.pricing?.commission || 0).toFixed(2)}
                          </Span>
                        </Div>
                        {String(selectedOrder.pricing?.couponSource || "").toLowerCase() === "seller" &&
                        Number(selectedOrder.pricing?.couponDiscount || 0) > 0 ? (
                          <Div className="flex justify-between text-xs">
                            <Span className="font-bold text-slate-600">
                              Seller coupon
                            </Span>
                            <Span className="font-black text-amber-600">
                              -₹{Number(selectedOrder.pricing?.couponDiscount || 0).toFixed(2)}
                            </Span>
                          </Div>
                        ) : null}
                        <Div className="h-px bg-primary/10 my-2" />
                        <Div className="flex justify-between text-sm items-start gap-3">
                          <Div>
                            <Span className="font-black text-slate-900 block">
                              Seller receivable
                            </Span>
                            <Span className="text-[10px] font-semibold text-slate-500">
                              {String(selectedOrder.status || "").toLowerCase().includes("cancel")
                                ? Number(selectedOrder.pricing?.receivable || selectedOrder.total || 0) > 0
                                  ? "You'll receive packing fee only (prepaid cancel)"
                                  : "Cancelled — nothing to receive"
                                : "Amount you'll receive for this order"}
                            </Span>
                          </Div>
                          <Span className="font-black text-primary whitespace-nowrap">
                            ₹{Number(
                              selectedOrder.pricing?.receivable ?? selectedOrder.total ?? 0,
                            ).toFixed(2)}
                          </Span>
                        </Div>
                      </Div>
                    </Div>
                    <Div className="bg-slate-900 p-3 rounded-3xl text-white shadow-xl shadow-primary/20">
                      <H4 className="text-xs font-black text-slate-600 uppercase tracking-widest mb-2">
                        Payment Status
                      </H4>
                      <Div className="flex items-center gap-2">
                        <HiOutlineBanknotes className="h-5 w-5 text-emerald-400" />
                        <Span className="text-xs font-bold tracking-tight">
                          {selectedOrder.payment}
                        </Span>
                      </Div>
                    </Div>
                  </Div>
                </Div>

                <H4 className="text-xs font-black text-slate-600 uppercase tracking-widest mb-3">
                  Items Ordered ({selectedOrder.items.length})
                </H4>
                <Div className="space-y-3 max-h-52 overflow-y-auto pr-1">
                  {selectedOrder.items.map((item, idx) => (
                    <Div
                      key={idx}
                      className="flex items-center justify-between p-3 bg-white ring-1 ring-slate-100 rounded-2xl group transition-all">
                      <Div className="flex items-center gap-4">
                        <Div className="h-12 w-12 rounded-xl overflow-hidden bg-slate-50 ring-1 ring-slate-200">
                          {item.image ? (
                            <Img
                              src={item.image}
                              alt={item.name}
                              className="h-full w-full object-cover transition-transform duration-500"
                            />
                          ) : (
                            <Div className="h-full w-full flex items-center justify-center text-slate-600 text-xs font-bold">
                              —
                            </Div>
                          )}
                        </Div>
                        <Div>
                          <P className="text-xs font-bold text-slate-900">
                            {item.name}
                          </P>
                          {item.variantName ? (
                            <P className="text-[10px] font-semibold text-primary mt-0.5">
                              {item.variantName}
                            </P>
                          ) : null}
                          <P className="text-[10px] font-semibold text-slate-600 mt-0.5">
                            ₹{Number(item.price).toFixed(2)} × {item.qty}
                            {Number(item.packingAmount) > 0
                              ? ` · Packing ₹${Number(item.packingAmount).toFixed(2)}`
                              : ""}
                          </P>
                        </Div>
                      </Div>
                      <Div className="text-right">
                        <P className="text-xs font-black text-slate-900">
                          ₹{(item.price * item.qty).toFixed(2)}
                        </P>
                      </Div>
                    </Div>
                  ))}
                </Div>

                {Array.isArray(selectedOrder.statusHistory) && selectedOrder.statusHistory.length > 0 ? (
                  <>
                    <H4 className="text-xs font-black text-slate-600 uppercase tracking-widest mb-3 mt-6">
                      Status History
                    </H4>
                    <Div className="space-y-3 max-h-40 overflow-y-auto pr-1">
                      {[...selectedOrder.statusHistory].reverse().map((entry, idx) => (
                        <Div key={idx} className="rounded-2xl border border-slate-100 bg-slate-50 p-3">
                          <Div className="flex items-center justify-between gap-2">
                            <P className="text-xs font-black text-slate-900 uppercase">
                              {String(entry?.to || entry?.status || "update").replace(/_/g, " ")}
                            </P>
                            <Span className="text-[10px] font-bold text-slate-400">
                              {entry?.at ? new Date(entry.at).toLocaleString("en-IN") : ""}
                            </Span>
                          </Div>
                          <P className="text-[11px] font-semibold text-slate-500 mt-1">
                            {entry?.note || `By ${entry?.byRole || "SYSTEM"}`}
                          </P>
                        </Div>
                      ))}
                    </Div>
                  </>
                ) : null}
              </Div>

              {/* Modal Footer - same as Orders */}
              <Div className="px-4 py-3 border-t border-slate-100 bg-slate-50 flex flex-col gap-3 justify-end">
                <Div className="flex gap-2 items-center">
                  <Button
                    onClick={() => setIsOrderModalOpen(false)}
                    className="px-6 py-2.5 rounded-xl text-xs font-bold text-slate-600 transition-all">
                    CLOSE
                  </Button>
                </Div>
              </Div>
            </motion.div>
          </Div>
        )}
      </AnimatePresence>
    </Div>
  );
};

export default Dashboard;
