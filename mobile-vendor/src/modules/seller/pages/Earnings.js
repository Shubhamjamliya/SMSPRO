import { alert } from "@/dom/browser";
import { Button as ElButton, Div, H2, H3, Label, P, Span } from "@/dom/elements";
import { SvgDefs, SvgLinearGradient, SvgStop } from "@/dom/media";
import { Input } from "@/dom/forms";
import React from "react";
import SellerPageHeader from "@/modules/seller/components/SellerPageHeader";
import Card from "@/shared/components/ui/Card";
import Button from "@/shared/components/ui/Button";
import {
  TrendingUp,
  BarChart3,
  IndianRupee,
  Download,
  Banknote,
  ArrowDownToLine,
  Building2,
  Package,
  Percent,
  ShoppingBag,
  Clock3,
  Tag,
  Undo2,
} from "@/dom/lucide";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "@/dom/charts";
import { motion, AnimatePresence } from "@/dom/motion";
import { BlurFade } from "@/components/ui/blur-fade";
import ShimmerButton from "@/components/ui/shimmer-button";
import { toast } from "@/dom/toast";
import { useNavigate } from "@/dom/router";
import { exportToCSV } from "@/lib/exportUtils";
import { useSellerEarnings } from "@/modules/seller/context/SellerEarningsContext";

const formatINR = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

const Earnings = () => {
  const navigate = useNavigate();
  const { earningsData: data, earningsLoading: loading } = useSellerEarnings();
  const [withdrawAmount, setWithdrawAmount] = React.useState("");
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = React.useState(false);
  const [isWithdrawing, setIsWithdrawing] = React.useState(false);

  const balances = data?.balances || {};
  const itemsSubtotal = Number(balances.itemsSubtotal ?? 0);
  const totalPacking = Number(balances.totalPacking ?? 0);
  const grossSales = Number(
    balances.grossSales ?? itemsSubtotal + totalPacking,
  );
  const totalCommission = Number(balances.totalCommission ?? 0);
  const sellerCouponDiscount = Number(balances.sellerCouponDiscount ?? 0);
  const totalNetEarnings = Number(balances.totalNetEarnings ?? 0);
  const settledBalance = Number(balances.settledBalance ?? 0);
  const totalWithdrawn = Number(balances.totalWithdrawn ?? 0);
  const pendingPayouts = Number(balances.pendingPayouts ?? 0);
  const returnRefundDeducted = Number(balances.returnRefundDeducted ?? 0);
  const returnRefundPending = Number(balances.returnRefundPending ?? 0);
  const returnedOrdersCount = Number(balances.returnedOrdersCount ?? 0);
  const pickupFeesPaidByAdmin = Number(balances.pickupFeesPaidByAdmin ?? 0);

  React.useEffect(() => {
    if (data?.balances != null && withdrawAmount === "") {
      setWithdrawAmount(settledBalance > 0 ? String(settledBalance) : "");
    }
  }, [data?.balances, settledBalance, withdrawAmount]);

  const handleWithdraw = () => {
    const amount = parseFloat(withdrawAmount);
    if (isNaN(amount) || amount <= 0 || amount > settledBalance) {
      alert(
        "Please enter a valid amount between ₹0.01 and ₹" +
          settledBalance.toLocaleString(),
      );
      return;
    }

    setIsWithdrawing(true);
    setTimeout(() => {
      setIsWithdrawing(false);
      setIsWithdrawModalOpen(false);
      alert(
        `Withdrawal request of ₹${amount.toLocaleString()} submitted successfully!`,
      );
    }, 1500);
  };

  if (loading) {
    return (
      <Div className="flex items-center justify-center h-screen font-black text-slate-600">
        LOADING EARNINGS...
      </Div>
    );
  }

  return (
    <Div className="space-y-4 pb-16">
      <BlurFade delay={0.1}>
        <SellerPageHeader
          title="Earnings Overview"
          description="Sales, packing, commission, and withdrawable balance"
          actions={
          <Div className="grid w-full grid-cols-2 gap-2">
            <Button
              onClick={() => {
                const ledger = Array.isArray(data?.ledger) ? data.ledger : [];
                if (ledger.length === 0) {
                  toast.info("No transactions to export.");
                  return;
                }
                const exportData = ledger.map((txn) => ({
                  id: txn.id ?? txn.ref ?? "",
                  type: txn.type ?? "",
                  amount: formatINR(txn.amount ?? 0),
                  status: txn.status ?? "",
                  date:
                    txn.date ??
                    (txn.createdAt
                      ? new Date(txn.createdAt).toLocaleDateString()
                      : ""),
                  customer: txn.customer ?? "",
                  ref: txn.ref ?? "",
                }));
                exportToCSV(exportData, "Seller_Earnings_Report", {
                  id: "Transaction ID",
                  type: "Type",
                  amount: "Amount",
                  status: "Status",
                  date: "Date",
                  customer: "Customer",
                  ref: "Reference",
                });
                toast.success("Earnings report downloaded successfully!");
              }}
              variant="outline"
              className="w-full border-gray-200 px-3 text-xs"
            >
              <Download className="mr-1.5 h-4 w-4" />
              <Span className="">Report</Span>
              <Span className="hidden">Download Report</Span>
            </Button>
            <ShimmerButton
              onClick={() => navigate("/seller/withdrawals")}
              className="w-full justify-center px-3 py-2 rounded-xl text-xs font-bold text-white shadow-lg"
            >
              <Span className="text-white">Withdraw Funds</Span>
            </ShimmerButton>
          </Div>
          }
        />
      </BlurFade>

      <Div className="grid grid-cols-1 gap-4">
        <BlurFade delay={0.15}>
          <Card className="bg-gradient-to-br from-orange-500 to-orange-600 text-white border-none shadow-lg h-full">
            <Div className="flex justify-between items-start gap-3">
              <Div className="min-w-0">
                <P className="text-sm text-orange-100 font-medium">Total Net Earnings</P>
                <H3 className="text-3xl font-bold mt-1 break-all">
                  {formatINR(totalNetEarnings)}
                </H3>
                <P className="text-xs text-orange-100/90 mt-2">
                  After commission
                  {sellerCouponDiscount > 0 ? " & seller coupons" : ""}
                </P>
              </Div>
              <Div className="shrink-0 p-2 bg-white/20 rounded-xl">
                <IndianRupee className="h-6 w-6 text-white" />
              </Div>
            </Div>
            <Div className="mt-5 flex flex-wrap items-center gap-2">
              <Span className="flex items-center text-orange-50 bg-white/10 px-2.5 py-1 rounded-full text-xs">
                <TrendingUp className="mr-1.5 h-3.5 w-3.5" />
                Delivered orders only
              </Span>
              {returnRefundDeducted > 0 ? (
                <Span className="flex items-center text-orange-50 bg-white/10 px-2.5 py-1 rounded-full text-xs">
                  <Undo2 className="mr-1.5 h-3.5 w-3.5" />
                  {formatINR(returnRefundDeducted)} returned
                </Span>
              ) : null}
            </Div>
          </Card>
        </BlurFade>

        <BlurFade delay={0.2}>
          <Card className="h-full border-none shadow-md bg-white">
            <P className="text-xs font-black text-slate-500 uppercase tracking-widest mb-4">
              Earnings Breakdown
            </P>
            <Div className="space-y-3">
              <Div className="flex justify-between items-center text-sm">
                <Span className="text-slate-500 font-medium flex items-center gap-2">
                  <ShoppingBag className="h-3.5 w-3.5" />
                  Items subtotal
                </Span>
                <Span className="text-slate-900 font-bold">
                  {formatINR(itemsSubtotal)}
                </Span>
              </Div>
              <Div className="flex justify-between items-center text-sm">
                <Span className="text-slate-500 font-medium flex items-center gap-2">
                  <Package className="h-3.5 w-3.5" />
                  Packing fees
                </Span>
                <Span className="text-emerald-600 font-bold">
                  + {formatINR(totalPacking)}
                </Span>
              </Div>
              <Div className="flex justify-between items-center text-sm pt-1 border-t border-slate-100">
                <Span className="text-slate-600 font-semibold">Gross sales</Span>
                <Span className="text-slate-900 font-bold">
                  {formatINR(grossSales)}
                </Span>
              </Div>
              <Div className="flex justify-between items-center text-sm">
                <Span className="text-slate-500 font-medium flex items-center gap-2">
                  <Percent className="h-3.5 w-3.5" />
                  Admin commission
                </Span>
                <Span className="text-rose-500 font-bold">
                  - {formatINR(totalCommission)}
                </Span>
              </Div>
              {sellerCouponDiscount > 0 ? (
                <Div className="flex justify-between items-center text-sm">
                  <Span className="text-slate-500 font-medium flex items-center gap-2">
                    <Tag className="h-3.5 w-3.5" />
                    Seller coupon
                  </Span>
                  <Span className="text-amber-600 font-bold">
                    - {formatINR(sellerCouponDiscount)}
                  </Span>
                </Div>
              ) : null}
              {returnRefundDeducted > 0 ? (
                <Div className="flex justify-between items-center text-sm">
                  <Span className="text-slate-500 font-medium flex items-center gap-2">
                    <Undo2 className="h-3.5 w-3.5" />
                    Return refunds
                    {returnedOrdersCount > 0 ? ` (${returnedOrdersCount})` : ""}
                  </Span>
                  <Span className="text-rose-500 font-bold">
                    - {formatINR(returnRefundDeducted)}
                  </Span>
                </Div>
              ) : null}
              <Div className="pt-2 border-t border-slate-100 flex justify-between items-center">
                <Span className="text-slate-900 font-black">Net payout</Span>
                <Span className="text-orange-500 font-black">
                  {formatINR(totalNetEarnings)}
                </Span>
              </Div>
              {returnRefundPending > 0 ? (
                <P className="text-xs font-semibold text-amber-600 pt-1">
                  {formatINR(returnRefundPending)} sits in returns still being
                  processed — it comes off once each refund clears.
                </P>
              ) : null}
              {pickupFeesPaidByAdmin > 0 ? (
                <P className="text-xs font-semibold text-emerald-600">
                  {formatINR(pickupFeesPaidByAdmin)} of return pickup charges was
                  covered by the platform, not you.
                </P>
              ) : null}
            </Div>
          </Card>
        </BlurFade>
      </Div>

      {/* Balance cards — 3 per row on mobile too, in a compact layout */}
      <Div className="grid grid-cols-3 gap-2">
        {[
          {
            label: "Available to Withdraw",
            value: settledBalance,
            icon: ArrowDownToLine,
            valueClass: "text-emerald-600",
            iconClass: "bg-emerald-50 text-emerald-600",
          },
          {
            label: "Total Withdrawn",
            value: totalWithdrawn,
            icon: Banknote,
            valueClass: "text-slate-900",
            iconClass: "bg-orange-50 text-orange-500",
          },
          {
            label: "Pending Payouts",
            value: pendingPayouts,
            icon: Clock3,
            valueClass: "text-amber-600",
            iconClass: "bg-amber-50 text-amber-500",
          },
        ].map((item, i) => (
          <BlurFade key={item.label} delay={0.25 + i * 0.05}>
            <Card className="h-full border-none shadow-md bg-white group transition-all duration-300 [&_.p-5]:p-2.5">
              <Div className="flex flex-col-reverse gap-2">
                <Div className="min-w-0">
                  <P className="text-[9px] leading-3 font-black text-slate-500 uppercase tracking-normal mb-1">
                    {item.label}
                  </P>
                  <H2 className={`text-sm font-black tracking-tight break-all ${item.valueClass}`}>
                    {formatINR(item.value)}
                  </H2>
                </Div>
                <Div className={`w-fit shrink-0 p-1.5 rounded-lg ${item.iconClass}`}>
                  <item.icon className="h-4 w-4" />
                </Div>
              </Div>
            </Card>
          </BlurFade>
        ))}
      </Div>

      <BlurFade delay={0.4}>
        <Card className="border-none shadow-md bg-white">
          <Div className="flex justify-between items-center mb-4">
            <H3 className="text-base font-black text-slate-900 flex items-center gap-2">
              <BarChart3 className="h-5 w-5 shrink-0 text-orange-500" />
              Monthly Revenue Performance
            </H3>
          </Div>
          <Div className="h-[220px] w-full min-h-[200px] flex items-center justify-center">
            {(Array.isArray(data?.monthlyChart) ? data.monthlyChart : [])
              .length === 0 ? (
              <P className="text-slate-600 text-sm font-medium">
                No monthly revenue data yet.
              </P>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.monthlyChart} margin={{ top: 5, right: 0, left: -10, bottom: 0 }}>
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
                    width={48}
                    tickFormatter={(value) =>
                      value >= 1000 ? `₹${Number((value / 1000).toFixed(1))}k` : `₹${value}`
                    }
                  />
                  <Tooltip
                    cursor={{ fill: "var(--color-orange-50)" }}
                    contentStyle={{
                      borderRadius: "12px",
                      border: "none",
                      boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)",
                      fontSize: "12px",
                      fontWeight: "700",
                    }}
                    formatter={(value) => [
                      `₹${Number(value).toLocaleString()}`,
                      "Revenue",
                    ]}
                  />
                  <Bar
                    dataKey="revenue"
                    fill="url(#colorRevenueOrange)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={40}
                  />
                  <SvgDefs>
                    <SvgLinearGradient
                      id="colorRevenueOrange"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <SvgStop offset="5%" style={{ stopColor: "var(--color-orange-500)" }} stopOpacity={1} />
                      <SvgStop offset="95%" style={{ stopColor: "var(--color-orange-400)" }} stopOpacity={1} />
                    </SvgLinearGradient>
                  </SvgDefs>
                </BarChart>
              </ResponsiveContainer>
            )}
          </Div>
        </Card>
      </BlurFade>

      <AnimatePresence>
        {isWithdrawModalOpen && (
          <Div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="w-full max-w-md relative z-10 bg-white rounded-lg shadow-2xl overflow-hidden p-5 text-center"
            >
              <Div className="h-16 w-16 bg-orange-50 rounded-full flex items-center justify-center mx-auto mb-6 shadow-sm">
                <Banknote className="h-8 w-8 text-orange-500" />
              </Div>

              <H2 className="text-2xl font-black text-slate-900 mb-2">
                Withdraw Funds
              </H2>
              <P className="text-sm text-slate-600 font-medium mb-8">
                Available Balance:{" "}
                <Span className="text-orange-500 font-bold">
                  {formatINR(settledBalance)}
                </Span>
              </P>

              <Div className="space-y-4 text-left">
                <Div>
                  <Label className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5 block">
                    Amount
                  </Label>
                  <Div className="relative">
                    <Span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600 font-bold">
                      ₹
                    </Span>
                    <Input
                      type="number"
                      className="w-full pl-8 pr-4 py-3 rounded-lg border-slate-200 bg-slate-50 font-bold text-slate-900 focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all outline-none"
                      placeholder="0.00"
                      value={withdrawAmount}
                      onChange={(e) => setWithdrawAmount(e.target.value)}
                    />
                  </Div>
                </Div>

                <Div>
                  <Label className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5 block">
                    Select Bank Account
                  </Label>
                  <Div className="p-4 border border-slate-200 rounded-lg flex items-center gap-4 cursor-pointer transition-all group">
                    <Div className="h-10 w-10 bg-slate-100 rounded-lg flex items-center justify-center text-slate-600 transition-colors">
                      <Building2 className="h-5 w-5" />
                    </Div>
                    <Div className="flex-1">
                      <P className="text-sm font-black text-slate-900">
                        HDFC Bank **** 4589
                      </P>
                      <P className="text-xs text-slate-600 font-bold">
                        Primary Account
                      </P>
                    </Div>
                    <Div className="h-5 w-5 rounded-full border-2 border-slate-200 transition-all" />
                  </Div>
                </Div>
              </Div>

              <Div className="grid grid-cols-2 gap-3 mt-8">
                <ElButton
                  onClick={() => setIsWithdrawModalOpen(false)}
                  className="py-3 rounded-lg font-black text-slate-600 transition-colors"
                >
                  CANCEL
                </ElButton>
                <ElButton
                  onClick={handleWithdraw}
                  disabled={isWithdrawing}
                  className="py-3 rounded-lg bg-orange-500 text-white font-black shadow-lg shadow-orange-200 transition-all disabled:opacity-60"
                >
                  {isWithdrawing ? "SUBMITTING..." : "CONFIRM"}
                </ElButton>
              </Div>
            </motion.div>
          </Div>
        )}
      </AnimatePresence>
    </Div>
  );
};

export default Earnings;
