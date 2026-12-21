import { Blob, document, objectUrl, revokeUrl } from "@/dom/browser";
import { Button as ElButton, Div, H3, H4, P, Span } from "@/dom/elements";
import { SvgDefs, SvgLinearGradient, SvgStop } from "@/dom/media";
import React, { useState, useEffect, useMemo, useRef } from "react";
import SellerPageHeader from "@/modules/seller/components/SellerPageHeader";
import { useNavigate } from "@/dom/router";
import Card from "@/shared/components/ui/Card";
import Badge from "@/shared/components/ui/Badge";
import Button from "@/shared/components/ui/Button";
import {
  HiOutlineChartBar,
  HiOutlineArrowUturnLeft,
  HiOutlineArrowTrendingUp,
  HiOutlineUsers,
  HiOutlineShoppingBag,
  HiOutlineArrowUpRight,
  HiOutlineArrowDownRight,
  HiOutlineCalendarDays,
  HiOutlineFunnel,
  HiOutlineArrowDownTray,
  HiOutlineMapPin,
  HiOutlineClock,
  HiOutlineDevicePhoneMobile,
} from "@/dom/react-icons";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Legend,
} from "@/dom/charts";
import { motion, AnimatePresence } from "@/dom/motion";
import { cn } from "@/lib/utils";
import { BlurFade } from "@/components/ui/blur-fade";
import { MagicCard } from "@/components/ui/magic-card";
import ShimmerButton from "@/components/ui/shimmer-button";
import Modal from "@/shared/components/ui/Modal";
import { sellerApi } from "@/modules/seller/services/sellerApi";
import { toast } from "@/dom/toast";

const Analytics = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [statsData, setStatsData] = useState(null);
  const [timeRange, setTimeRange] = useState("Last 7 Days");
  const [activeTab, setActiveTab] = useState("Overview");
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [chartRange, setChartRange] = useState("Daily");
  const hasFetchedOnce = useRef(false);

  useEffect(() => {
    const fetchAnalytics = async () => {
      const isInitialLoad = !hasFetchedOnce.current;
      if (isInitialLoad) {
        setLoading(true);
      }
      try {
        const response = await sellerApi.getStats(chartRange.toLowerCase());
        const raw = response?.data?.result ?? response?.data?.data ?? null;
        if (response?.data?.success && raw && typeof raw === "object") {
          setStatsData({
            overview: raw.overview ?? {},
            salesTrend: Array.isArray(raw.salesTrend) ? raw.salesTrend : [],
            categoryMix: Array.isArray(raw.categoryMix) ? raw.categoryMix : [],
            topProducts: Array.isArray(raw.topProducts) ? raw.topProducts : [],
            trafficSources: Array.isArray(raw.trafficSources) ? raw.trafficSources : [],
            insights: raw.insights ?? {},
          });
        } else if (response?.data?.success && raw) {
          setStatsData(raw);
        }
      } catch (error) {
        console.error("Analytics Fetch Error:", error);
        toast.error("Failed to load analytics data");
        setStatsData((prev) => prev ?? {
          overview: {},
          salesTrend: [],
          categoryMix: [],
          topProducts: [],
          trafficSources: [],
          insights: {},
        });
      } finally {
        if (isInitialLoad) {
          hasFetchedOnce.current = true;
        }
        setLoading(false);
      }
    };
    fetchAnalytics();
  }, [chartRange]);

  const stats = [
    {
      label: "Total Sales",
      value: statsData?.overview?.totalSales || "₹0",
      trend: statsData?.overview?.salesTrend || "0%",
      icon: HiOutlineArrowTrendingUp,
      color: "text-emerald-600",
      bg: "bg-emerald-50",
    },
    {
      label: "Total Orders",
      value: statsData?.overview?.totalOrders || "0",
      trend: statsData?.overview?.ordersTrend || "0%",
      icon: HiOutlineShoppingBag,
      color: "text-primary",
      bg: "bg-primary/5",
    },
    {
      label: "Avg Order Value",
      value: statsData?.overview?.avgOrderValue || "₹0",
      trend: "0%", // Trend for AOV can be added later
      icon: HiOutlineUsers,
      color: "text-amber-600",
      bg: "bg-amber-50",
    },
    {
      label: "Conversion Rate",
      value: statsData?.overview?.conversionRate || "0%",
      trend: "0%",
      icon: HiOutlineChartBar,
      color: "text-rose-600",
      bg: "bg-rose-50",
    },
    {
      label: "Return Rate",
      value: statsData?.overview?.returnRate || "0%",
      trend: `${statsData?.returns?.totalReturns ?? 0} returns`,
      icon: HiOutlineArrowUturnLeft,
      color: "text-rose-600",
      bg: "bg-rose-50",
    },
  ];

  const returnsOverview = statsData?.returns || null;

  const salesTrendArr = statsData?.salesTrend ?? [];
  const hasNoData = !Number(statsData?.overview?.totalOrders) && (!salesTrendArr.length || salesTrendArr.every((d) => !d.sales));

  const handleDownloadReport = () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const escapeCsv = (v) => {
        const s = String(v ?? "").replace(/"/g, '""');
        return /[",\n\r]/.test(s) ? `"${s}"` : s;
      };
      const lines = [];
      lines.push("Analytics Report");
      lines.push(`Generated,${new Date().toISOString()}`);
      lines.push("");

      const ov = statsData?.overview ?? {};
      lines.push("Overview");
      lines.push("Metric,Value");
      ["Total Sales", "Total Orders", "Avg Order Value", "Conversion Rate"].forEach((label, i) => {
        const key = ["totalSales", "totalOrders", "avgOrderValue", "conversionRate"][i];
        lines.push(`${escapeCsv(label)},${escapeCsv(ov[key] ?? "—")}`);
      });
      lines.push("");

      const trend = statsData?.salesTrend ?? [];
      if (trend.length) {
        lines.push("Sales Trend");
        lines.push("Period,Sales,Returns,Traffic");
        trend.forEach((d) => {
          lines.push(
            `${escapeCsv(d.name)},${escapeCsv(d.sales)},${escapeCsv(d.returns ?? 0)},${escapeCsv(d.traffic)}`,
          );
        });
        lines.push("");
      }

      const returnsSummary = statsData?.returns;
      if (returnsSummary) {
        lines.push("Returns & Refunds");
        lines.push("Metric,Value");
        lines.push(`Total returns,${escapeCsv(returnsSummary.totalReturns ?? 0)}`);
        lines.push(`Awaiting approval,${escapeCsv(returnsSummary.pendingApproval ?? 0)}`);
        lines.push(`In progress,${escapeCsv(returnsSummary.activeReturns ?? 0)}`);
        lines.push(`Completed,${escapeCsv(returnsSummary.completedReturns ?? 0)}`);
        lines.push(`Rejected,${escapeCsv(returnsSummary.rejectedReturns ?? 0)}`);
        lines.push(`Refunded to customers,${escapeCsv(returnsSummary.refundedToCustomers ?? 0)}`);
        lines.push(`Deducted from earnings,${escapeCsv(returnsSummary.deductedFromEarnings ?? 0)}`);
        lines.push(`Return rate %,${escapeCsv(returnsSummary.returnRate ?? 0)}`);
        lines.push("");
      }

      const top = statsData?.topProducts ?? [];
      if (top.length) {
        lines.push("Top Products");
        lines.push("Product,Sales,Revenue,Trend %");
        top.forEach((p) => {
          lines.push(`${escapeCsv(p.name)},${escapeCsv(p.sales)},${escapeCsv(p.revenue)},${escapeCsv(p.trend)}`);
        });
        lines.push("");
      }

      const cat = statsData?.categoryMix ?? [];
      if (cat.length) {
        lines.push("Category Mix");
        lines.push("Category,Volume");
        cat.forEach((c) => {
          lines.push(`${escapeCsv(c.subject)},${escapeCsv(c.A)}`);
        });
        lines.push("");
      }

      const traffic = statsData?.trafficSources ?? [];
      if (traffic.length) {
        lines.push("Traffic Sources");
        lines.push("Source,Value");
        traffic.forEach((t) => {
          lines.push(`${escapeCsv(t.name)},${escapeCsv(t.value)}`);
        });
      }

      const csvContent = lines.join("\n");
      const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
      const url = objectUrl(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `analytics-report-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      revokeUrl(url);
      toast.success("Report downloaded successfully!");
    } catch (e) {
      console.error(e);
      toast.error("Failed to download report");
    } finally {
      setIsExporting(false);
    }
  };

  if (loading) {
    return <Div className="flex items-center justify-center h-screen font-black text-slate-600">LOADING ANALYTICS...</Div>;
  }

  return (
    <Div className="space-y-6 pb-20">
      <BlurFade delay={0.1}>
        <SellerPageHeader
          title="Advanced Analytics"
          badge={
            <Badge
              variant="success"
              className="text-[9px] px-1.5 py-0 font-bold tracking-wider uppercase bg-emerald-100 text-emerald-700">
              Real-time Insights
            </Badge>
          }
          description="Detailed breakdown of your business performance and customer behavior."
          actions={
          <Div className="flex w-full flex-col gap-3">
            <Div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200 w-full overflow-x-auto scrollbar-hide min-w-0">
              {["Overview", "Sales", "Customers"].map((tab) => (
                <ElButton
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={cn(
                    "px-3 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0",
                    activeTab === tab
                      ? "bg-white text-slate-900 shadow-sm border border-slate-200"
                      : "text-slate-600",
                  )}>
                  {tab}
                </ElButton>
              ))}
            </Div>
            <ShimmerButton
              onClick={handleDownloadReport}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold text-white shadow-lg disabled:opacity-50 shrink-0"
              background="var(--primary)"
              disabled={isExporting}>
              <HiOutlineArrowDownTray className="h-4 w-4 shrink-0" />
              <Span>{isExporting ? "DOWNLOADING..." : "DOWNLOAD REPORT"}</Span>
            </ShimmerButton>
          </Div>
          }
        />
      </BlurFade>

      {/* Quick Stats Grid - show for all tabs */}
      <Div className="grid grid-cols-1 gap-6">
        {stats
          .filter((_, i) => {
            if (activeTab === "Customers") return i === 0 || i === 1; // Total Sales, Total Orders only
            return true;
          })
          .map((stat, i) => (
          <BlurFade key={stat.label} delay={0.1 + i * 0.05}>
            <MagicCard
              className="border-none shadow-md overflow-hidden group bg-white p-0"
              gradientColor={
                stat.bg.includes("emerald")
                  ? "#ecfdf5"
                  : stat.bg.includes("orange")
                    ? "#FBF7EC"
                    : stat.bg.includes("amber")
                      ? "#FBF7EC"
                      : "#fff1f2"
              }>
              <Div className="p-6 relative z-10 flex items-start justify-between">
                <Div>
                  <P className="text-xs font-black text-slate-600 uppercase tracking-widest">
                    {stat.label}
                  </P>
                  <H4 className="text-2xl font-black text-slate-900 mt-1 tracking-tight">
                    {stat.value}
                  </H4>
                  <Div
                    className={cn(
                      "flex items-center mt-3 text-xs font-black px-2 py-0.5 rounded-full w-fit",
                      stat.trend.startsWith("+")
                        ? "text-emerald-600 bg-emerald-50"
                        : "text-rose-600 bg-rose-50",
                    )}>
                    {stat.trend.startsWith("+") ? (
                      <HiOutlineArrowUpRight className="mr-0.5" />
                    ) : (
                      <HiOutlineArrowDownRight className="mr-0.5" />
                    )}
                    {stat.trend}
                    <Span className="text-slate-600 ml-1 font-medium">
                      vs prev 7d
                    </Span>
                  </Div>
                </Div>
                <Div
                  className={cn(
                    "h-12 w-12 rounded-lg flex items-center justify-center shadow-inner",
                    stat.bg,
                    stat.color,
                  )}>
                  <stat.icon className="h-6 w-6 transition-transform duration-300" />
                </Div>
              </Div>
            </MagicCard>
          </BlurFade>
        ))}
      </Div>

      {hasNoData && (activeTab === "Overview" || activeTab === "Sales") && (
        <Div className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-4 flex items-center gap-3">
          <HiOutlineChartBar className="h-6 w-6 text-slate-600 shrink-0" />
          <P className="text-sm font-semibold text-slate-600">
            Sales report is connected. Data will appear here once you have orders.
          </P>
        </Div>
      )}

      {returnsOverview?.totalReturns > 0 &&
      (activeTab === "Overview" || activeTab === "Sales") ? (
        <BlurFade delay={0.35}>
          <Card className="border-none shadow-xl shadow-slate-200/50 rounded-3xl p-6 bg-white">
            <Div className="mb-5">
              <H3 className="text-lg font-black text-slate-900">
                Returns &amp; Refunds
              </H3>
              <P className="text-xs text-slate-600 font-bold uppercase tracking-widest">
                What came back and what it cost you
              </P>
            </Div>
            <Div className="grid grid-cols-2 gap-4">
              {[
                { label: "Total returns", value: returnsOverview.totalReturns, tone: "text-slate-900" },
                { label: "Awaiting approval", value: returnsOverview.pendingApproval, tone: "text-amber-600" },
                { label: "In progress", value: returnsOverview.activeReturns, tone: "text-blue-600" },
                { label: "Completed", value: returnsOverview.completedReturns, tone: "text-emerald-600" },
                {
                  label: "Refunded to customers",
                  value: `₹${Number(returnsOverview.refundedToCustomers || 0).toLocaleString("en-IN")}`,
                  tone: "text-slate-900",
                },
                {
                  label: "Deducted from earnings",
                  value: `₹${Number(returnsOverview.deductedFromEarnings || 0).toLocaleString("en-IN")}`,
                  tone: "text-rose-600",
                },
              ].map((item) => (
                <Div
                  key={item.label}
                  className="rounded-2xl border border-slate-100 bg-slate-50/60 p-3">
                  <P className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                    {item.label}
                  </P>
                  <P className={cn("mt-1 text-lg font-black", item.tone)}>
                    {item.value}
                  </P>
                </Div>
              ))}
            </Div>
          </Card>
        </BlurFade>
      ) : null}

      {(activeTab === "Overview" || activeTab === "Sales") && (
      <Div className="grid grid-cols-1 gap-8">
        {/* Sales Performance Chart */}
        <BlurFade delay={0.4} className="">
          <Card className="border-none shadow-xl shadow-slate-200/50 rounded-3xl p-6 bg-white overflow-hidden group h-full">
            <Div className="flex items-center justify-between mb-8">
              <Div>
                <H3 className="text-lg font-black text-slate-900">
                  Revenue & Trends
                </H3>
                <P className="text-xs text-slate-600 font-bold uppercase tracking-widest">
                  Performance Insights
                </P>
              </Div>
              <Div className="flex bg-slate-50 p-1 rounded-xl border border-slate-100">
                {["Daily", "Weekly", "Monthly"].map((range) => (
                  <ElButton
                    key={range}
                    onClick={() => setChartRange(range)}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
                      chartRange === range
                        ? "bg-white text-primary shadow-sm"
                        : "text-slate-600",
                    )}>
                    {range}
                  </ElButton>
                ))}
              </Div>
            </Div>
            <Div className="h-[400px] w-full mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={statsData?.salesTrend || []}
                  margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <SvgDefs>
                    <SvgLinearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                      <SvgStop offset="5%" stopColor="var(--primary)" stopOpacity={0.2} />
                      <SvgStop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
                    </SvgLinearGradient>
                    <SvgLinearGradient
                      id="colorTraffic"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1">
                      <SvgStop offset="5%" stopColor="var(--color-orange-tint)" stopOpacity={0.1} />
                      <SvgStop offset="95%" stopColor="var(--color-orange-tint)" stopOpacity={0} />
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
                    tick={{ fill: "#94a3b8", fontSize: 10, fontWeight: 700 }}
                    dy={10}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#94a3b8", fontSize: 10, fontWeight: 700 }}
                    dx={-10}
                    tickFormatter={(value) => `₹${value}`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#fff",
                      borderRadius: "20px",
                      border: "none",
                      boxShadow:
                        "0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)",
                    }}
                    itemStyle={{ fontSize: "11px", fontWeight: 900 }}
                    cursor={{
                      stroke: "var(--primary)",
                      strokeWidth: 1,
                      strokeDasharray: "4 4",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="sales"
                    stroke="var(--primary)"
                    strokeWidth={4}
                    fillOpacity={1}
                    fill="url(#colorSales)"
                  />
                  <Area
                    type="monotone"
                    dataKey="traffic"
                    stroke="#f97316"
                    strokeWidth={2}
                    strokeDasharray="5 5"
                    fillOpacity={1}
                    fill="url(#colorTraffic)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </Div>
          </Card>
        </BlurFade>

        {/* Category Mix (Radar Chart) */}
        <BlurFade delay={0.5} className="">
          <Card className="border-none shadow-xl shadow-slate-200/50 rounded-lg p-6 bg-white flex flex-col items-center justify-center group h-full">
            <Div className="w-full text-center mb-6">
              <H3 className="text-lg font-black text-slate-900">
                Category Mix
              </H3>
              <P className="text-[10px] text-slate-600 font-bold uppercase tracking-widest">
                Inventory Distribution
              </P>
            </Div>
            <Div className="h-[350px] w-full flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart
                  cx="50%"
                  cy="50%"
                  outerRadius="70%"
                  data={statsData?.categoryMix || []}>
                  <PolarGrid stroke="#e2e8f0" />
                  <PolarAngleAxis
                    dataKey="subject"
                    tick={{ fill: "#64748b", fontSize: 10, fontWeight: 800 }}
                  />
                  <PolarRadiusAxis
                    angle={30}
                    domain={[0, 150]}
                    tick={false}
                    axisLine={false}
                  />
                  <Radar
                    name="Volume"
                    dataKey="A"
                    stroke="var(--primary)"
                    strokeWidth={3}
                    fill="var(--primary)"
                    fillOpacity={0.15}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </Div>
            <Div className="grid grid-cols-3 gap-2 w-full mt-4">
              {(statsData?.categoryMix || []).slice(0, 3).map((cat, idx) => (
                <Div
                  key={idx}
                  className="bg-slate-50 p-3 rounded-lg flex flex-col items-center border border-slate-100/50">
                  <P className="text-[10px] font-black text-slate-900">
                    {cat.A}
                  </P>
                  <P className="text-[10px] font-bold text-slate-600 uppercase">
                    {cat.subject}
                  </P>
                </Div>
              ))}
            </Div>
          </Card>
        </BlurFade>
      </Div>
      )}

      <Div className="grid grid-cols-1 gap-8">
        {/* Top Selling Products - Overview & Sales */}
        {(activeTab === "Overview" || activeTab === "Sales") && (
        <BlurFade delay={0.6}>
          <Card className="border-none shadow-xl shadow-slate-200/50 rounded-lg p-0 overflow-hidden bg-white">
            <Div className="p-6 border-b border-slate-50">
              <H3 className="text-lg font-black text-slate-900">
                Top Performing Products
              </H3>
              <P className="text-xs text-slate-600 font-medium">
                Bestsellers by sales volume and revenue generation.
              </P>
            </Div>
            <Div className="divide-y divide-slate-50">
              {(statsData?.topProducts || []).map((product, i) => (
                <Div
                  key={i}
                  onClick={() => {
                    setSelectedProduct(product);
                    setIsProductModalOpen(true);
                  }}
                  className="px-6 py-5 flex items-center justify-between transition-colors group cursor-pointer">
                  <Div className="flex items-center gap-4">
                    <Div className="h-10 w-10 bg-slate-100 rounded-lg flex items-center justify-center text-slate-600 font-black text-xs transition-all">
                      {i + 1}
                    </Div>
                    <Div>
                      <H4 className="text-sm font-black text-slate-900">
                        {product.name}
                      </H4>
                      <P className="text-xs text-slate-600 font-bold">
                        {product.sales} units sold
                      </P>
                    </Div>
                  </Div>
                  <Div className="text-right">
                    <P className="text-sm font-black text-slate-900">
                      {product.revenue}
                    </P>
                    <Div
                      className={cn(
                        "flex items-center justify-end text-[10px] font-black mt-0.5",
                        product.trend > 0
                          ? "text-emerald-600"
                          : "text-rose-600",
                      )}>
                      {product.trend > 0 ? (
                        <HiOutlineArrowUpRight className="h-3 w-3 mr-0.5" />
                      ) : (
                        <HiOutlineArrowDownRight className="h-3 w-3 mr-0.5" />
                      )}
                      {Math.abs(product.trend)}%
                    </Div>
                  </Div>
                </Div>
              ))}
            </Div>
            <Div className="p-4 bg-slate-50/50 border-t border-slate-50 text-center">
              <ElButton
                onClick={() => navigate("/seller/products")}
                className="text-xs font-black text-primary uppercase tracking-widest">
                View All Products Analytics
              </ElButton>
            </Div>
          </Card>
        </BlurFade>
        )}

        {/* Traffic Sources & Customer Insights - Overview & Customers */}
        {(activeTab === "Overview" || activeTab === "Customers") && (
        <BlurFade delay={0.7}>
          <Card className="border-none shadow-xl shadow-slate-200/50 rounded-3xl p-6 bg-white overflow-hidden group h-full">
            <Div className="mb-8">
              <H3 className="text-lg font-black text-slate-900">
                New Customers
              </H3>
              <P className="text-xs text-slate-600 font-bold uppercase tracking-widest">
                Traffic Origin Analysis
              </P>
            </Div>

            <Div className="flex flex-col items-center gap-8">
              <Div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statsData?.trafficSources || []}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={8}
                      dataKey="value">
                      {(statsData?.trafficSources || []).map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={entry.color}
                          strokeWidth={0}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: "15px",
                        border: "none",
                        boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)",
                      }}
                      itemStyle={{ fontSize: "10px", fontWeight: 900 }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </Div>
              <Div className="w-full space-y-4">
                {(statsData?.trafficSources || []).map((source, i) => (
                  <Div key={i} className="flex items-center justify-between">
                    <Div className="flex items-center gap-2">
                      <Div
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: source.color }}
                      />
                      <Span className="text-xs font-bold text-slate-600">
                        {source.name}
                      </Span>
                    </Div>
                    <Span className="text-xs font-black text-slate-900">
                      {((source.value / (statsData?.trafficSources?.reduce((a, b) => a + b.value, 0) || 1)) * 100).toFixed(0)}%
                    </Span>
                  </Div>
                ))}
              </Div>
            </Div>

            <Div className="mt-8 grid grid-cols-3 gap-4 border-t border-slate-50 pt-8">
              <Div className="text-center">
                <Div className="h-10 w-10 bg-primary/5 text-primary rounded-xl flex items-center justify-center mx-auto mb-2">
                  <HiOutlineMapPin className="h-5 w-5" />
                </Div>
                <P className="text-[10px] font-black text-slate-900 tracking-tight">
                  {statsData?.insights?.topCity || "N/A"}
                </P>
                <P className="text-[10px] font-bold text-slate-600 uppercase tracking-widest">
                  Top City
                </P>
              </Div>
              <Div className="text-center">
                <Div className="h-10 w-10 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center mx-auto mb-2">
                  <HiOutlineClock className="h-5 w-5" />
                </Div>
                <P className="text-[10px] font-black text-slate-900 tracking-tight">
                  {statsData?.insights?.peakTime || "N/A"}
                </P>
                <P className="text-[10px] font-bold text-slate-600 uppercase tracking-widest">
                  Peak Time
                </P>
              </Div>
              <Div className="text-center">
                <Div className="h-10 w-10 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center mx-auto mb-2">
                  <HiOutlineDevicePhoneMobile className="h-5 w-5" />
                </Div>
                <P className="text-[10px] font-black text-slate-900 tracking-tight">
                  {statsData?.insights?.topDevice || "N/A"}
                </P>
                <P className="text-[10px] font-bold text-slate-600 uppercase tracking-widest">
                  Top Device
                </P>
              </Div>
            </Div>
          </Card>
        </BlurFade>
        )}
      </Div>
      {/* Product Detail Modal */}
      <Modal
        isOpen={isProductModalOpen}
        onClose={() => setIsProductModalOpen(false)}
        title="Product Insights">
        {selectedProduct && (
          <Div className="space-y-6">
            <Div className="flex items-center gap-4 p-4 bg-slate-50 rounded-2xl">
              <Div className="h-16 w-16 bg-white rounded-xl shadow-sm border border-slate-100 flex items-center justify-center text-slate-600">
                <HiOutlineShoppingBag className="h-8 w-8" />
              </Div>
              <Div>
                <H3 className="font-black text-slate-900">
                  {selectedProduct.name}
                </H3>
                <P className="text-xs text-slate-600 font-bold uppercase tracking-widest mt-1">
                  Product ID: {selectedProduct._id || "N/A"}
                </P>
              </Div>
            </Div>

            <Div className="grid grid-cols-2 gap-4">
              <Div className="p-4 bg-emerald-50 rounded-2xl">
                <P className="text-[10px] font-black text-emerald-700 uppercase tracking-widest">
                  Revenue
                </P>
                <P className="text-xl font-black text-emerald-900">
                  {selectedProduct.revenue}
                </P>
              </Div>
              <Div className="p-4 bg-primary/5 rounded-2xl">
                <P className="text-[10px] font-black text-primary uppercase tracking-widest">
                  Units Sold
                </P>
                <P className="text-xl font-black text-slate-900">
                  {selectedProduct.sales}
                </P>
              </Div>
            </Div>

            <Div className="space-y-2">
              <P className="text-xs font-black text-slate-900 uppercase tracking-widest pl-1">
                Sales velocity
              </P>
              <Div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                <Div className="h-full bg-primary w-[75%]" />
              </Div>
              <P className="text-[10px] text-slate-600 font-bold text-right pt-1">
                +{selectedProduct.trend}% faster than last week
              </P>
            </Div>

            <Button
              onClick={() => setIsProductModalOpen(false)}
              className="w-full py-4 rounded-2xl font-black shadow-xl shadow-primary/20">
              CLOSE DETAILS
            </Button>
          </Div>
        )}
      </Modal>
    </Div>
  );
};

export default Analytics;
