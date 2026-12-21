// @native
import { Button as ElButton, Div, H2, H4, P, Span } from "@/dom/elements";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/dom/table";
import * as Print from "expo-print";
import { escapeHtml } from "@/dom/pdf";
import React, { useState, useMemo } from "react";
import SellerPageHeader from "@/modules/seller/components/SellerPageHeader";
import Card from "@/shared/components/ui/Card";
import Badge from "@/shared/components/ui/Badge";
import Input from "@/shared/components/ui/Input";
import Button from "@/shared/components/ui/Button";
import Modal from "@/shared/components/ui/Modal";
import {
  HiOutlineCreditCard,
  HiOutlineArrowDownTray,
  HiOutlineFunnel,
  HiOutlineMagnifyingGlass,
  HiOutlineDocumentText,
  HiOutlineBanknotes,
  HiOutlineClock,
  HiOutlineCheckCircle,
  HiOutlineXCircle,
  HiOutlineArrowUpRight,
  HiOutlineArrowDownLeft,
  HiOutlineCalendarDays,
  HiOutlineArrowUturnLeft,
} from "@/dom/react-icons";
import { motion, AnimatePresence } from "@/dom/motion";
import { cn } from "@/lib/utils";
import { BlurFade } from "@/components/ui/blur-fade";
import { MagicCard } from "@/components/ui/magic-card";
import { toast } from "@/dom/toast";
import { exportToCSV } from "@/lib/exportUtils";
import { useSellerEarnings } from "@/modules/seller/context/SellerEarningsContext";
import Pagination from "@/shared/components/ui/Pagination";

/** The web prints the open receipt with window.print(); here it goes to Android's print dialog. */
const printReceipt = async (txn) => {
  const amount = Number(txn.amount ?? 0);
  const when = txn.date && txn.time
    ? `${txn.date} at ${txn.time}`
    : txn.createdAt
      ? `${new Date(txn.createdAt).toLocaleDateString()} at ${new Date(txn.createdAt).toLocaleTimeString()}`
      : "—";
  const rows = [
    ["Total Amount", `${amount > 0 ? "+" : ""}₹${Math.abs(amount).toLocaleString()}`],
    ["Status", txn.status],
    ["Transaction ID", txn.id ?? txn.ref],
    ["Type", txn.type],
    ["Customer/Recipient", txn.customer],
    ["Reference", txn.ref],
    ["Date & Time", when],
  ].map(([label, value]) => `<tr><td>${escapeHtml(label)}</td><td style="text-align:right;font-weight:bold">${escapeHtml(value ?? "—")}</td></tr>`);
  try {
    await Print.printAsync({ html: `<html><head><meta charset="utf-8"><style>@page{margin:14mm}body{font-family:Arial,sans-serif}table{width:100%;border-collapse:collapse}td{padding:8pt 0;border-bottom:0.5pt solid #ddd}</style></head><body><h2>Transaction Receipt</h2><table>${rows.join("")}</table></body></html>` });
  } catch {
    toast.error("Could not open the print dialog");
  }
};

const Transactions = () => {
  const { earningsData: data, earningsLoading: loading } = useSellerEarnings();
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState("All");
  const [selectedTxn, setSelectedTxn] = useState(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const stats = [
    {
      label: "Settled Balance",
      value: `₹${(data?.balances?.settledBalance || 0).toLocaleString()}`,
      icon: HiOutlineBanknotes,
      color: "text-emerald-600",
      bg: "bg-emerald-50",
    },
    {
      label: "Pending Payouts",
      value: `₹${(data?.balances?.pendingPayouts || 0).toLocaleString()}`,
      icon: HiOutlineClock,
      color: "text-amber-600",
      bg: "bg-amber-50",
    },
    {
      label: "Total Revenue",
      value: `₹${(data?.balances?.totalRevenue || 0).toLocaleString()}`,
      icon: HiOutlineCreditCard,
      color: "text-primary",
      bg: "bg-primary/5",
    },
    {
      label: "Return Refunds",
      value: `₹${(data?.balances?.returnRefundDeducted || 0).toLocaleString()}`,
      icon: HiOutlineArrowUturnLeft,
      color: "text-rose-600",
      bg: "bg-rose-50",
    },
  ];

  const ledger = Array.isArray(data?.ledger) ? data.ledger : [];
  const filteredTransactions = useMemo(() => {
    const term = searchTerm.toLowerCase();
    const result = ledger.filter((txn) => {
      if (!term && activeTab === "All") return true;
      const id = (txn.id ?? txn.ref ?? "").toString().toLowerCase();
      const customer = (txn.customer ?? "").toString().toLowerCase();
      const ref = (txn.ref ?? "").toString().toLowerCase();
      const status = (txn.status ?? "").toString().toLowerCase();
      const type = (txn.type ?? "").toString().toLowerCase();
      const amount = Math.abs(Number(txn.amount ?? 0)).toString();
      const matchesSearch =
        !term ||
        id.includes(term) ||
        customer.includes(term) ||
        ref.includes(term) ||
        status.includes(term) ||
        type.includes(term) ||
        amount.includes(term);
      const txnType = (txn.type ?? "").toString();
      const matchesType = activeTab === "All" || txnType === activeTab;
      return matchesSearch && matchesType;
    });
    const totalPages = Math.max(1, Math.ceil(result.length / pageSize));
    if (page > totalPages) {
      setPage(1);
    }
    return result;
  }, [searchTerm, activeTab, ledger, page, pageSize]);

  const paginatedTransactions = useMemo(() => {
    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    return filteredTransactions.slice(start, end);
  }, [filteredTransactions, page, pageSize]);

  const handleDownloadReceipt = (txn) => {
    try {
      const record = {
        id: txn.id ?? txn.ref ?? "",
        type: txn.type ?? "",
        amount: `₹${Math.abs(Number(txn.amount ?? 0)).toLocaleString()}`,
        status: txn.status ?? "",
        date:
          txn.date ??
          (txn.createdAt
            ? new Date(txn.createdAt).toLocaleDateString()
            : ""),
        time:
          txn.time ??
          (txn.createdAt
            ? new Date(txn.createdAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })
            : ""),
        customer: txn.customer ?? "",
        ref: txn.ref ?? "",
      };
      exportToCSV([record], `Transaction_${record.id || "receipt"}`, {
        id: "Transaction ID",
        type: "Type",
        amount: "Amount",
        status: "Status",
        date: "Date",
        time: "Time",
        customer: "Customer/Recipient",
        ref: "Reference",
      });
      toast.success("Receipt downloaded");
    } catch (error) {
      console.error("Receipt download error:", error);
      toast.error("Failed to download receipt");
    }
  };

  if (loading) {
    return <Div className="flex items-center justify-center h-screen font-black text-slate-600">LOADING TRANSACTIONS...</Div>;
  }

  return (
    <Div className="space-y-8 pb-16">
      <BlurFade delay={0.1}>
        <SellerPageHeader
          title="Transaction Ledger"
          badge={
            <Badge
              variant="primary"
              className="text-[10px] px-1.5 py-0 font-bold tracking-wider uppercase bg-primary/10 text-primary">
              Audit Trail
            </Badge>
          }
          description="Keep track of all financial movements, payouts, and settlements."
          actions={
          <Div className="flex items-center gap-3">
            <Button
              onClick={() => {
                setIsDownloading(true);
                try {
                  const exportData = filteredTransactions.map((txn) => ({
                    id: txn.id ?? txn.ref ?? "",
                    type: txn.type ?? "",
                    amount: `₹${Number(txn.amount ?? 0).toLocaleString()}`,
                    status: txn.status ?? "",
                    date: txn.date ?? (txn.createdAt ? new Date(txn.createdAt).toLocaleDateString() : ""),
                    time: txn.time ?? (txn.createdAt ? new Date(txn.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""),
                    customer: txn.customer ?? "",
                    ref: txn.ref ?? "",
                  }));

                  exportToCSV(exportData, "Seller_Transactions", {
                    id: "Transaction ID",
                    type: "Type",
                    amount: "Amount",
                    status: "Status",
                    date: "Date",
                    time: "Time",
                    customer: "Customer",
                    ref: "Reference"
                  });
                  toast.success("Statement downloaded successfully!");
                } catch (error) {
                  console.error("Download Error:", error);
                  toast.error("Failed to download statement");
                } finally {
                  setIsDownloading(false);
                }
              }}
              className="rounded-lg px-3 py-2 text-xs shadow-lg shadow-primary/20 disabled:opacity-50"
              disabled={isDownloading || filteredTransactions.length === 0}>
              <HiOutlineDocumentText className="h-4 w-4 mr-1.5" />
              <Span className="hidden">{isDownloading ? "DOWNLOADING..." : "DOWNLOAD STATEMENTS"}</Span>
              <Span className="">{isDownloading ? "..." : "Export"}</Span>
            </Button>
          </Div>
          }
        />
      </BlurFade>

      {/* Stats Cards */}
      <Div className="grid grid-cols-1 gap-4">
        {stats.map((stat, i) => (
          <BlurFade key={i} delay={0.1 + i * 0.05}>
            <MagicCard
              className="border-none shadow-md overflow-hidden bg-white p-0"
              gradientColor="#f8fafc">
              <Div className="p-6 relative z-10 flex items-center gap-4">
                <Div
                  className={cn(
                    "h-14 w-14 rounded-lg flex items-center justify-center shadow-lg shadow-black/5",
                    stat.bg,
                    stat.color,
                  )}>
                  <stat.icon className="h-7 w-7" />
                </Div>
                <Div>
                  <P className="text-xs font-black text-slate-600 uppercase tracking-widest">
                    {stat.label}
                  </P>
                  <H4 className="text-3xl font-black text-slate-900 tracking-tight">
                    {stat.value}
                  </H4>
                </Div>
              </Div>
            </MagicCard>
          </BlurFade>
        ))}
      </Div>

      <BlurFade delay={0.4}>
        <Card className="border-none shadow-xl shadow-slate-200/50 overflow-hidden rounded-lg p-0 bg-white">
          {/* Toolbar */}
          <Div className="p-4 border-b border-slate-50 flex flex-col gap-3 bg-white">
            <Div className="overflow-x-auto scrollbar-hide">
              <Div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200 shrink-0 min-w-max">
                {["All", "Order Payment", "Withdrawal", "Refund"].map((tab) => (
                  <ElButton
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={cn(
                      "px-3 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap",
                      activeTab === tab
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600",
                    )}>
                    {tab === "Order Payment" ? "Payments" : tab}
                  </ElButton>
                ))}
              </Div>
            </Div>
            <Div className="relative w-full">
              <HiOutlineMagnifyingGlass className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-600" />
              <Input
                placeholder="Search by customer..."
                className="pl-10 pr-4 py-2.5 rounded-lg border-none ring-1 ring-slate-100 bg-slate-50/50 focus:ring-2 focus:ring-primary/20 transition-all text-xs font-semibold"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </Div>
          </Div>

          {/* Mobile: one card per transaction */}
          <Div className="divide-y divide-slate-100">
            {filteredTransactions.length === 0 ? (
              <P className="px-4 py-12 text-center text-slate-600 text-sm font-medium">
                {ledger.length === 0 ? "No transactions yet." : "No matches for your search or filter."}
              </P>
            ) : paginatedTransactions.map((txn, idx) => {
              const amount = Number(txn.amount ?? 0);
              return (
                <Div
                  key={txn.id || txn.ref || txn.reference || `txn-m-${idx}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setSelectedTxn(txn);
                    setIsDetailModalOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      setSelectedTxn(txn);
                      setIsDetailModalOpen(true);
                    }
                  }}
                  className="flex items-start gap-3 px-4 py-3.5 active:bg-slate-50 cursor-pointer">
                  <Div
                    className={cn(
                      "h-10 w-10 shrink-0 rounded-lg flex items-center justify-center",
                      amount > 0 ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600",
                    )}>
                    {amount > 0 ? <HiOutlineArrowDownLeft className="h-5 w-5" /> : <HiOutlineArrowUpRight className="h-5 w-5" />}
                  </Div>
                  <Div className="min-w-0 flex-1">
                    <Div className="flex items-start justify-between gap-2">
                      <Div className="min-w-0">
                        <P className="truncate text-sm font-black text-slate-900">{txn.id ?? txn.ref ?? "—"}</P>
                        <P className="truncate text-xs font-semibold text-slate-600">
                          {txn.type ?? "—"}{txn.customer ? ` · ${txn.customer}` : ""}
                        </P>
                      </Div>
                      <P className={cn("shrink-0 text-sm font-black", amount > 0 ? "text-emerald-600" : "text-rose-600")}>
                        {amount > 0 ? "+" : ""}₹{Math.abs(amount).toLocaleString()}
                      </P>
                    </Div>
                    <Div className="mt-2 flex items-center justify-between gap-2">
                      <Div className="flex min-w-0 items-center gap-2">
                        <Badge
                          variant={
                            txn.status === "Settled"
                              ? "success"
                              : txn.status === "Pending" || txn.status === "Processing"
                                ? "warning"
                                : "default"
                          }
                          className="shrink-0 text-[10px] font-black px-2 py-0.5 rounded-lg">
                          {txn.status}
                        </Badge>
                        <Span className="truncate text-[11px] font-semibold text-slate-500">
                          {txn.date ?? (txn.createdAt ? new Date(txn.createdAt).toLocaleDateString() : "—")}
                        </Span>
                      </Div>
                      <ElButton
                        type="button"
                        aria-label="Download receipt"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDownloadReceipt(txn);
                        }}
                        className="h-9 w-9 shrink-0 rounded-lg flex items-center justify-center text-slate-600">
                        <HiOutlineArrowDownTray className="h-5 w-5" />
                      </ElButton>
                    </Div>
                  </Div>
                </Div>
              );
            })}
          </Div>

          {/* Table (tablet and up) */}
          <Div className="hidden overflow-x-auto">
            <Table className="w-full text-left min-w-[720px]">
              <Thead>
                <Tr className="bg-slate-50/50 border-b border-slate-100">
                  <Th className="px-6 py-4 text-xs font-black text-slate-600 uppercase tracking-widest">
                    Transaction Details
                  </Th>
                  <Th className="px-6 py-4 text-xs font-black text-slate-600 uppercase tracking-widest">
                    Reference
                  </Th>
                  <Th className="px-6 py-4 text-xs font-black text-slate-600 uppercase tracking-widest">
                    Amount
                  </Th>
                  <Th className="px-6 py-4 text-xs font-black text-slate-600 uppercase tracking-widest">
                    Status
                  </Th>
                  <Th className="px-6 py-4 text-xs font-black text-slate-600 uppercase tracking-widest text-right">
                    Actions
                  </Th>
                </Tr>
              </Thead>
              <Tbody className="divide-y divide-slate-50">
                <AnimatePresence>
                  {filteredTransactions.length === 0 ? (
                    <Tr>
                      <Td colSpan={5} className="px-6 py-12 text-center text-slate-600 text-sm font-medium">
                        {ledger.length === 0 ? "No transactions yet." : "No matches for your search or filter."}
                      </Td>
                    </Tr>
                  ) : paginatedTransactions.map((txn, idx) => (
                    <motion.tr
                      key={txn.id || txn.ref || txn.reference || `txn-${idx}`}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      onClick={() => {
                        setSelectedTxn(txn);
                        setIsDetailModalOpen(true);
                      }}
                      className="group transition-all cursor-pointer">
                      <Td className="px-6 py-5">
                        <Div className="flex items-center gap-4">
                          <Div
                            className={cn(
                              "h-10 w-10 rounded-lg flex items-center justify-center font-black transition-all",
                              txn.amount > 0
                                ? "bg-emerald-50 text-emerald-600"
                                : "bg-rose-50 text-rose-600",
                            )}>
                            {txn.amount > 0 ? (
                              <HiOutlineArrowDownLeft className="h-5 w-5" />
                            ) : (
                              <HiOutlineArrowUpRight className="h-5 w-5" />
                            )}
                          </Div>
                          <Div>
                            <P className="text-sm font-black text-slate-900 transition-colors">
                              {txn.id ?? txn.ref ?? "—"}
                            </P>
                            <P className="text-[10px] font-bold text-slate-600 uppercase tracking-widest">
                              {txn.type ?? "—"}
                            </P>
                          </Div>
                        </Div>
                      </Td>
                      <Td className="px-6 py-5">
                        <P className="text-xs font-bold text-slate-900">
                          {txn.customer ?? "—"}
                        </P>
                        <Div className="flex items-center gap-1.5 mt-1">
                          <Badge className="text-[10px] px-1 py-0 bg-slate-100 text-slate-600 font-bold border-none">
                            {txn.ref ?? "—"}
                          </Badge>
                          <Span className="text-[10px] text-slate-600 font-bold uppercase tracking-tighter">
                            {txn.date ?? (txn.createdAt ? new Date(txn.createdAt).toLocaleDateString() : "—")} • {txn.time ?? (txn.createdAt ? new Date(txn.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—")}
                          </Span>
                        </Div>
                      </Td>
                      <Td className="px-6 py-5">
                        <P
                          className={cn(
                            "text-sm font-black tracking-tight",
                            Number(txn.amount ?? 0) > 0
                              ? "text-emerald-600"
                              : "text-rose-600",
                          )}>
                          {Number(txn.amount ?? 0) > 0 ? "+" : ""}₹
                          {Math.abs(Number(txn.amount ?? 0)).toLocaleString()}
                        </P>
                        <P className="text-[10px] font-bold text-slate-600 mt-0.5">
                          {txn.type === "Refund"
                            ? txn.orderId
                              ? `Return on #${txn.orderId}`
                              : "Return refund"
                            : `Settlement: ${(txn.status ?? "") === "Settled" ? "Complete" : "T+2"}`}
                        </P>
                      </Td>
                      <Td className="px-6 py-5">
                        <Badge
                          variant={
                            txn.status === "Settled"
                              ? "success"
                              : txn.status === "Pending" || txn.status === "Processing"
                                ? "warning"
                                : "default"
                          }
                          className="text-[10px] font-black uppercase tracking-widest px-2-5 py-0.5 rounded-lg">
                          {txn.status === "Settled" ? (
                            <HiOutlineCheckCircle className="mr-1 h-3 w-3" />
                          ) : (
                            <HiOutlineClock className="mr-1 h-3 w-3" />
                          )}
                          {txn.status}
                        </Badge>
                      </Td>
                      <Td className="px-6 py-5 text-right">
                        <ElButton
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownloadReceipt(txn);
                          }}
                          className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-600 transition-all ml-auto">
                          <HiOutlineArrowDownTray className="h-5 w-5" />
                        </ElButton>
                      </Td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </Tbody>
            </Table>
          </Div>

          {filteredTransactions.length > 0 && (
            <Div className="p-4 border-t border-slate-50 bg-slate-50/40">
              <Pagination
                page={page}
                totalPages={Math.max(1, Math.ceil(filteredTransactions.length / pageSize))}
                total={filteredTransactions.length}
                pageSize={pageSize}
                onPageChange={(newPage) => setPage(newPage)}
                onPageSizeChange={(newSize) => {
                  setPageSize(newSize);
                  setPage(1);
                }}
                loading={loading}
              />
            </Div>
          )}
        </Card>
      </BlurFade>

      {/* Transaction Detail Modal */}
      <Modal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        title="Transaction Receipt">
        {selectedTxn && (
          <Div className="space-y-6">
            <Div className="text-center p-6 bg-slate-50 rounded-lg border border-slate-100">
              <P className="text-xs font-black text-slate-600 uppercase tracking-widest mb-1">
                Total Amount
              </P>
              <H2
                className={cn(
                  "text-4xl font-black tracking-tight",
                  Number(selectedTxn.amount ?? 0) > 0 ? "text-emerald-600" : "text-rose-600",
                )}>
                {Number(selectedTxn.amount ?? 0) > 0 ? "+" : ""}₹
                {Math.abs(Number(selectedTxn.amount ?? 0)).toLocaleString()}
              </H2>
              <Badge className="mt-4 uppercase font-black text-[10px] px-3 py-1">
                {selectedTxn.status ?? "—"}
              </Badge>
            </Div>

            <Div className="space-y-4">
              <Div className="flex justify-between items-center text-sm">
                <Span className="text-slate-600 font-bold">Transaction ID</Span>
                <Span className="text-slate-900 font-black">
                  {selectedTxn.id ?? selectedTxn.ref ?? "—"}
                </Span>
              </Div>
              <Div className="flex justify-between items-center text-sm">
                <Span className="text-slate-600 font-bold">Type</Span>
                <Span className="text-slate-900 font-black">
                  {selectedTxn.type ?? "—"}
                </Span>
              </Div>
              <Div className="flex justify-between items-center text-sm">
                <Span className="text-slate-600 font-bold">
                  Customer/Recipient
                </Span>
                <Span className="text-slate-900 font-black">
                  {selectedTxn.customer ?? "—"}
                </Span>
              </Div>
              <Div className="flex justify-between items-center text-sm">
                <Span className="text-slate-600 font-bold">Reference</Span>
                <Span className="text-slate-900 font-black">
                  {selectedTxn.ref ?? "—"}
                </Span>
              </Div>
              <Div className="flex justify-between items-center text-sm">
                <Span className="text-slate-600 font-bold">Date & Time</Span>
                <Span className="text-slate-900 font-black">
                  {selectedTxn.date && selectedTxn.time
                    ? `${selectedTxn.date} at ${selectedTxn.time}`
                    : selectedTxn.createdAt
                      ? `${new Date(selectedTxn.createdAt).toLocaleDateString()} at ${new Date(selectedTxn.createdAt).toLocaleTimeString()}`
                      : "—"}
                </Span>
              </Div>
            </Div>

            <Div className="p-4 bg-amber-50 rounded-lg border border-amber-100 flex gap-3">
              <HiOutlineClock className="h-5 w-5 text-amber-600 shrink-0" />
              <P className="text-[10px] text-amber-800 font-bold leading-relaxed">
                This transaction is scheduled for settlement in your bank
                account via T+2 rolling cycle. Settlements usually occur before
                6:00 PM.
              </P>
            </Div>

            <Div className="grid grid-cols-2 gap-3 pt-2">
              <Button
                variant="outline"
                onClick={() => printReceipt(selectedTxn)}
                className="rounded-lg py-4 font-black bg-white">
                PRINT RECEIPT
              </Button>
              <Button
                onClick={() => setIsDetailModalOpen(false)}
                className="rounded-lg py-4 font-black shadow-xl shadow-primary/20">
                CLOSE
              </Button>
            </Div>
          </Div>
        )}
      </Modal>
    </Div>
  );
};

export default Transactions;
