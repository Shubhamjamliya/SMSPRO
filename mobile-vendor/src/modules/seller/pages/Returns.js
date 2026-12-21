import { promptAsync, window } from "@/dom/browser";
import { Button as ElButton, Div, H3, H4, P, Span } from "@/dom/elements";
import React, { useEffect, useMemo, useState } from "react";
import SellerPageHeader from "@/modules/seller/components/SellerPageHeader";
import Card from "@/shared/components/ui/Card";
import Badge from "@/shared/components/ui/Badge";
import Button from "@/shared/components/ui/Button";
import { sellerApi } from "@/modules/seller/services/sellerApi";
import { useToast } from "@/shared/components/ui/Toast";
import {
    HiOutlineArrowPath,
    HiOutlineInboxStack,
    HiOutlineEye,
    HiOutlineCalendarDays,
} from "@/dom/react-icons";
import { BlurFade } from "@/components/ui/blur-fade";
import { MagicCard } from "@/components/ui/magic-card";
import { AnimatePresence, motion } from "@/dom/motion";
import { cn } from "@/lib/utils";
import { Loader2 } from "@/dom/lucide";
import ReturnPickupImageGallery from "@/shared/components/returns/ReturnPickupImageGallery";
import ReturnPayoutDetails from "@/shared/components/returns/ReturnPayoutDetails";
import ReturnItemsList from "@/shared/components/returns/ReturnItemsList";
import { resolveReturnLifecycleLabel, resolveReturnDispatchUILabel, isReturnDispatchFailed, isReturnWaitingForRider, isReturnRiderAccepted } from "@/shared/utils/returnStatus";

const formatReturnAddress = (address) => {
    if (!address) return "";
    return [address.address, address.city].filter(Boolean).join(", ").trim();
};

const shouldShowSellerOtp = (ret) => {
    const otp = String(ret?.sellerOtp || "").trim();
    if (!otp) return false;
    if (isReturnRiderAccepted(ret)) return true;
    if (["return_in_transit", "returned", "refund_completed"].includes(ret?.returnStatus)) {
        return true;
    }
    if (ret?.dispatch?.status === "accepted" || ret?.dispatch?.acceptedAt) {
        return true;
    }
    const deliveryStatus = String(ret?.deliveryState?.status || "").trim();
    return ["picked_up", "reached_drop", "reached_pickup", "accepted"].includes(deliveryStatus);
};

const formatRefundMethodLabel = (method) => {
    const normalized = String(method || "").trim().toLowerCase();
    if (normalized === "wallet") return "Wallet";
    if (normalized === "bank") return "Bank";
    if (normalized === "upi") return "UPI";
    return method ? String(method) : "Not selected";
};

const formatRefundStatusLabel = (status) => {
    const normalized = String(status || "none").trim().toLowerCase();
    if (normalized === "none") return "Not started";
    if (normalized === "pending") return "Pending";
    if (normalized === "processing") return "Processing";
    if (normalized === "completed") return "Completed";
    if (normalized === "failed") return "Failed";
    return normalized;
};

const mapReturnStatusLabel = (ret) => {
    const status = typeof ret === "string" ? ret : ret?.returnStatus;

    if (typeof ret === "object" && ret) {
        const dispatchLabel = resolveReturnDispatchUILabel(ret);
        if (dispatchLabel) return dispatchLabel;
        if (
            ret.returnStatus === "return_pickup_assigned" ||
            ret.returnStatus === "return_in_transit"
        ) {
            return isReturnRiderAccepted(ret)
                ? "Pickup In Progress"
                : "Waiting for Rider";
        }
    }

    switch (status) {
        case "return_requested":
            return "Pending";
        case "return_approved":
            return "Approved";
        case "return_rejected":
            return "Rejected";
        case "return_pickup_assigned":
        case "return_in_transit":
            return "Pickup In Progress";
        case "returned":
            return "Quality Check";
        case "refund_completed":
            return "Refunded";
        default:
            return status || "Unknown";
    }
};

const Returns = () => {
    const { showToast } = useToast();
    const [returns, setReturns] = useState([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState("All");
    const [selectedReturn, setSelectedReturn] = useState(null);
    const [isDetailsOpen, setIsDetailsOpen] = useState(false);
    const [pickupLoading, setPickupLoading] = useState(false);
    const [approveLoading, setApproveLoading] = useState(false);
    const [ledgerBalance, setLedgerBalance] = useState(null);

    const tabs = [
        "All",
        "Pending",
        "Approved",
        "Dispatch Failed",
        "Waiting for Rider",
        "Pickup In Progress",
        "Quality Check",
        "Refunded",
        "Rejected",
    ];

    const getStatusVariant = (ret) => {
        const status = typeof ret === "string" ? ret : ret?.returnStatus;
        if (typeof ret === "object" && isReturnWaitingForRider(ret)) return "warning";

        switch (status) {
            case "return_requested":
                return "warning";
            case "return_approved":
                return "info";
            case "return_rejected":
                return "error";
            case "return_pickup_assigned":
            case "return_in_transit":
                return "secondary";
            case "returned":
                return "warning";
            case "refund_completed":
                return "success";
            default:
                return "secondary";
        }
    };

    const fetchReturns = async (options = {}) => {
        const silent = options.silent === true;
        try {
            if (!silent) setLoading(true);
            const res = await sellerApi.getReturns();
            const payload = res.data.result || {};
            const items = Array.isArray(payload.items)
                ? payload.items
                : res.data.results || [];
            setReturns(items || []);
            return items || [];
        } catch (error) {
            console.error("Failed to fetch returns", error);
            if (!silent) showToast("Failed to fetch return requests", "error");
            return [];
        } finally {
            if (!silent) setLoading(false);
        }
    };

    const syncSelectedReturn = (items = []) => {
        if (!selectedReturn || !items.length) return;
        const fresh = items.find(
            (row) =>
                row.orderId === selectedReturn.orderId ||
                row._id === selectedReturn._id ||
                row.id === selectedReturn.id ||
                row.returnId === selectedReturn.returnId,
        );
        if (fresh) setSelectedReturn(fresh);
    };

    useEffect(() => {
        fetchReturns();
        sellerApi
            .getEarnings()
            .then((res) => {
                const balance = res?.data?.result?.balances?.settledBalance;
                if (balance != null) setLedgerBalance(Number(balance));
            })
            .catch(() => {});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        syncSelectedReturn(returns);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [returns]);

    useEffect(() => {
        if (!isDetailsOpen || !selectedReturn) return undefined;

        const shouldPoll = ["return_pickup_assigned", "return_approved", "return_in_transit"].includes(
            selectedReturn.returnStatus,
        );
        if (!shouldPoll) return undefined;

        const intervalId = window.setInterval(async () => {
            const items = await fetchReturns({ silent: true });
            syncSelectedReturn(items);
        }, 8000);

        return () => window.clearInterval(intervalId);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isDetailsOpen, selectedReturn?.orderId, selectedReturn?.returnStatus]);

    const filteredReturns = useMemo(() => {
        if (activeTab === "All") return returns;
        return returns.filter((r) => {
            const label = mapReturnStatusLabel(r);
            return label === activeTab;
        });
    }, [returns, activeTab]);

    const openDetails = (ret) => {
        setSelectedReturn(ret);
        setIsDetailsOpen(true);
    };

    const handleApprove = async (orderId) => {
        try {
            setApproveLoading(true);
            const res = await sellerApi.approveReturn(orderId, {});
            const pickupDispatch = res.data?.result?.pickupDispatch;
            if (pickupDispatch?.success === false) {
                showToast(
                    pickupDispatch.message ||
                        "Return approved but dispatch failed — no nearby delivery partner found",
                    "warning"
                );
            } else if (pickupDispatch?.pending) {
                showToast("Return approved — pickup dispatch started", "success");
            } else if ((pickupDispatch?.notifiedCount ?? 0) > 0) {
                showToast(
                    `Return approved — ${pickupDispatch.notifiedCount} rider(s) notified for pickup`,
                    "success"
                );
            } else {
                showToast("Return approved — pickup dispatch started", "success");
            }
            const items = await fetchReturns();
            const fresh = items.find((row) => row.orderId === orderId);
            if (fresh) {
                setSelectedReturn(fresh);
                if (pickupDispatch?.success !== false) {
                    setIsDetailsOpen(true);
                } else {
                    setIsDetailsOpen(false);
                }
            } else {
                setIsDetailsOpen(false);
            }
        } catch (error) {
            const status = error.response?.status;
            const data = error.response?.data;
            if (status === 422 && data?.result) {
                showToast(
                    data.message ||
                        "Return approved but dispatch failed — no nearby delivery partner found",
                    "warning"
                );
                const items = await fetchReturns();
                const fresh =
                    items.find((row) => row.orderId === orderId) || data.result;
                setSelectedReturn(fresh);
                setIsDetailsOpen(true);
                return;
            }
            console.error("Failed to approve return", error);
            showToast(
                data?.message || "Failed to approve return",
                "error"
            );
        } finally {
            setApproveLoading(false);
        }
    };

    const handleRequestPickup = async (orderId) => {
        try {
            setPickupLoading(true);
            const res = await sellerApi.requestReturnPickup(orderId);
            const result = res.data?.result || {};
            const notified = result.notifiedCount ?? result.renotifiedCount ?? 0;

            if (result.success === false) {
                showToast(
                    result.message ||
                        "Dispatch failed — no nearby delivery partner found",
                    "error"
                );
            } else if (notified > 0) {
                showToast(
                    result.message || `Pickup requested — ${notified} rider(s) notified`,
                    "success"
                );
            } else {
                showToast(
                    result.message ||
                        "No online riders found nearby. Ensure a delivery partner is online and retry.",
                    "warning"
                );
            }
            const items = await fetchReturns();
            syncSelectedReturn(items);
        } catch (error) {
            const data = error.response?.data;
            const dispatchAudit = data?.dispatchAudit || data?.pickupDispatch;
            console.error("Failed to request pickup", error);
            showToast(
                data?.message ||
                    dispatchAudit?.message ||
                    "Dispatch failed — no nearby delivery partner found",
                "error"
            );
            const items = await fetchReturns();
            syncSelectedReturn(items);
        } finally {
            setPickupLoading(false);
        }
    };

    const handleReject = async (orderId) => {
        const reason = (await promptAsync(
            "Please enter reason for rejecting the return request:"
        ));
        if (!reason) return;
        try {
            await sellerApi.rejectReturn(orderId, { reason });
            showToast("Return rejected", "success");
            await fetchReturns();
        } catch (error) {
            console.error("Failed to reject return", error);
            showToast(
                error.response?.data?.message || "Failed to reject return",
                "error"
            );
        }
    };

    return (
        <Div className="space-y-4 pb-20">
            <BlurFade delay={0.1}>
                <SellerPageHeader
                    title="Return Requests"
                    badge={
                        <Badge
                            variant="secondary"
                            className="text-[10px] px-1.5 py-0 font-bold tracking-widest uppercase"
                        >
                            New
                        </Badge>
                    }
                    description="Review and manage customer return requests."
                    actions={
                    <Div className="flex gap-2 flex-shrink-0">
                        <Button
                            onClick={fetchReturns}
                            variant="outline"
                            className="flex items-center space-x-1.5 px-3 py-2 rounded-lg text-xs font-bold text-slate-600 bg-white border-slate-200"
                        >
                            <HiOutlineArrowPath className="h-3.5 w-3.5" />
                            <Span className="hidden">REFRESH</Span>
                        </Button>
                    </Div>
                    }
                />
            </BlurFade>

            {loading ? (
                <Div className="min-h-[320px] flex flex-col items-center justify-center bg-white rounded-3xl border border-slate-100 shadow-sm">
                    <Loader2 className="h-10 w-10 text-primary animate-spin" />
                    <P className="text-slate-600 font-bold mt-4 uppercase tracking-widest text-xs">
                        Loading Return Requests...
                    </P>
                </Div>
            ) : (
                <>
                    <Div className="grid grid-cols-2 gap-3">
                        {["Pending", "Approved", "Waiting for Rider", "Pickup In Progress"].map(
                            (label, i) => {
                                const count = returns.filter(
                                    (r) => mapReturnStatusLabel(r) === label
                                ).length;
                                return (
                                    <BlurFade key={label} delay={0.1 + i * 0.05}>
                                        <MagicCard
                                            className="border-none shadow-sm ring-1 ring-slate-100 p-0 overflow-hidden group bg-white"
                                            gradientColor="#FBF7EC"
                                        >
                                            <Div className="flex items-center gap-2 p-3 relative z-10">
                                                <Div className="h-10 w-10 rounded-lg flex items-center justify-center bg-slate-900 text-white shadow-sm shrink-0">
                                                    <HiOutlineInboxStack className="h-5 w-5" />
                                                </Div>
                                                <Div className="min-w-0">
                                                    <P className="text-[10px] font-bold text-slate-600 uppercase tracking-widest truncate">
                                                        {label}
                                                    </P>
                                                    <H4 className="text-lg font-black text-slate-900 tracking-tight">
                                                        {count}
                                                    </H4>
                                                </Div>
                                            </Div>
                                        </MagicCard>
                                    </BlurFade>
                                );
                            }
                        )}
                    </Div>

                    <BlurFade delay={0.2}>
                        <Card className="border-none shadow-xl ring-1 ring-slate-100 rounded-lg bg-white overflow-hidden">
                            <Div className="border-b border-slate-100 bg-slate-50/30 overflow-x-auto scrollbar-hide">
                                <Div className="flex px-3 items-center min-w-max">
                                    {tabs.map((tab) => (
                                        <ElButton
                                            key={tab}
                                            onClick={() => setActiveTab(tab)}
                                            className={cn(
                                                "relative py-3 px-2.5 text-xs font-bold whitespace-nowrap transition-all duration-300",
                                                activeTab === tab
                                                    ? "text-primary scale-105"
                                                    : "text-slate-600"
                                            )}
                                        >
                                            {tab}
                                            {activeTab === tab && (
                                                <motion.div
                                                    layoutId="returns-tab-underline"
                                                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-full mx-2"
                                                />
                                            )}
                                        </ElButton>
                                    ))}
                                </Div>
                            </Div>

                            <Div className="p-3">
                                {filteredReturns.length === 0 ? (
                                    <Div className="flex flex-col items-center justify-center py-16 px-4">
                                        <Div className="h-14 w-14 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-300 mb-3">
                                            <HiOutlineInboxStack className="h-7 w-7" />
                                        </Div>
                                        <H3 className="text-sm font-bold text-slate-900">
                                            No return requests found
                                        </H3>
                                        <P className="text-xs text-slate-600 font-medium text-center mt-1">
                                            You will see customer return requests here.
                                        </P>
                                    </Div>
                                ) : (
                                    <Div className="space-y-3">
                                        {filteredReturns.map((ret) => (
                                            <Div
                                                key={ret._id}
                                                className="bg-white border border-slate-100 rounded-xl p-4 shadow-sm transition-colors flex items-start justify-between gap-3"
                                            >
                                                <Div
                                                    className="min-w-0 flex-1 cursor-pointer"
                                                    onClick={() => openDetails(ret)}
                                                >
                                                    <P className="text-xs font-black text-slate-900 truncate">
                                                        #{ret.orderId}
                                                    </P>
                                                    <P className="text-xs font-semibold text-slate-600 mt-0.5 flex items-center gap-1">
                                                        <HiOutlineCalendarDays className="h-3 w-3 shrink-0" />
                                                        {ret.returnRequestedAt
                                                            ? new Date(
                                                                  ret.returnRequestedAt
                                                              ).toLocaleString("en-IN", {
                                                                  day: "2-digit",
                                                                  month: "short",
                                                                  hour: "2-digit",
                                                                  minute: "2-digit",
                                                              })
                                                            : "N/A"}
                                                    </P>
                                                    <P className="text-xs font-bold text-slate-800 mt-1">
                                                        {ret.customer?.name || "Customer"}
                                                    </P>
                                                    <P className="text-xs text-slate-500 mt-1 line-clamp-2">
                                                        {(ret.returnItems || [])
                                                            .map((item) => {
                                                                const variant = String(
                                                                    item.variantName || item.notes || "",
                                                                ).trim();
                                                                const qty = Number(
                                                                    item.returnedQty ?? item.quantity ?? 0,
                                                                );
                                                                return `${item.name || "Item"}${
                                                                    variant ? ` (${variant})` : ""
                                                                }${qty ? ` ×${qty}` : ""}`;
                                                            })
                                                            .filter(Boolean)
                                                            .join(", ") ||
                                                            ret.returnReason ||
                                                            "No reason provided"}
                                                    </P>
                                                </Div>
                                                <Div className="flex flex-col items-end gap-2 shrink-0">
                                                    <Badge
                                                        variant={getStatusVariant(ret)}
                                                        className="text-[10px] font-black uppercase px-2 py-0"
                                                    >
                                                        {mapReturnStatusLabel(ret)}
                                                    </Badge>
                                                    <P className="text-xs font-black text-slate-900">
                                                        ₹
                                                        {ret.returnRefundAmount ||
                                                            ret.pricing?.subtotal ||
                                                            0}
                                                    </P>
                                                    <ElButton
                                                        onClick={() => openDetails(ret)}
                                                        className="p-2 rounded-lg text-slate-600"
                                                    >
                                                        <HiOutlineEye className="h-4 w-4" />
                                                    </ElButton>
                                                </Div>
                                            </Div>
                                        ))}
                                    </Div>
                                )}
                            </Div>
                        </Card>
                    </BlurFade>
                </>
            )}

            <AnimatePresence>
                {isDetailsOpen && selectedReturn && (
                    <Div className="fixed inset-0 z-[100] flex items-stretch justify-center p-3">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="fixed inset-0 bg-slate-900/40 backdrop-blur-md"
                            onClick={() => setIsDetailsOpen(false)}
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 10 }}
                            className="w-full max-w-lg relative z-10 bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
                        >
                            <Div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                                <Div>
                                    <H3 className="text-base font-black text-slate-900">
                                        Return for Order #{selectedReturn.orderId}
                                    </H3>
                                    <Div className="flex items-center space-x-2 mt-0.5">
                                        <Badge
                                            variant={getStatusVariant(selectedReturn)}
                                            className="text-[10px] font-black uppercase tracking-widest px-1.5 py-0"
                                        >
                                            {mapReturnStatusLabel(selectedReturn)}
                                        </Badge>
                                    </Div>
                                </Div>
                                <ElButton
                                    onClick={() => setIsDetailsOpen(false)}
                                    className="p-2 rounded-full transition-colors text-slate-600"
                                >
                                    ✕
                                </ElButton>
                            </Div>

                            <Div className="px-4 py-4 overflow-y-auto scrollbar-hide flex-1 space-y-4">
                                <Div className="space-y-2">
                                    <P className="text-xs font-bold text-slate-600 uppercase tracking-widest">
                                        Customer
                                    </P>
                                    <P className="text-sm font-bold text-slate-900">
                                        {selectedReturn.customer?.name || "Customer"}
                                    </P>
                                    <P className="text-xs text-slate-500">
                                        {selectedReturn.customer?.phone || ""}
                                    </P>
                                    {formatReturnAddress(selectedReturn.address) ? (
                                        <P className="text-xs text-slate-600 bg-slate-50 rounded-2xl p-3 border border-slate-100">
                                            {formatReturnAddress(selectedReturn.address)}
                                        </P>
                                    ) : (
                                        <P className="text-xs text-slate-400 italic">
                                            Delivery address not available
                                        </P>
                                    )}
                                </Div>

                                <Div className="space-y-2">
                                    <P className="text-xs font-bold text-slate-600 uppercase tracking-widest">
                                        Return Reason
                                    </P>
                                    <P className="text-sm text-slate-800 bg-slate-50 rounded-2xl p-3 border border-slate-100">
                                        {selectedReturn.returnReason ||
                                            "No reason provided by customer."}
                                    </P>
                                    {selectedReturn.returnRejectedReason && (
                                        <P className="text-xs text-rose-600 font-semibold">
                                            Rejection reason:{" "}
                                            {selectedReturn.returnRejectedReason}
                                        </P>
                                    )}
                                </Div>

                                <Div className="space-y-2">
                                    <P className="text-xs font-bold text-slate-600 uppercase tracking-widest">
                                        Refund
                                    </P>
                                    <Div className="rounded-2xl border border-slate-100 bg-slate-50 p-3 space-y-1 text-xs text-slate-700">
                                        <P>
                                            Refund method:{" "}
                                            <Span className="font-black text-slate-900">
                                                {selectedReturn.refundMethodLabel ||
                                                    formatRefundMethodLabel(selectedReturn.refundMethod)}
                                            </Span>
                                        </P>
                                        <P>
                                            Refund status:{" "}
                                            <Span className="font-black text-slate-900 capitalize">
                                                {selectedReturn.lifecycleLabel ||
                                                    resolveReturnLifecycleLabel(selectedReturn) ||
                                                    selectedReturn.refundStatusLabel ||
                                                    formatRefundStatusLabel(selectedReturn.refundStatus)}
                                            </Span>
                                        </P>
                                    </Div>
                                    <ReturnPayoutDetails
                                        payoutDetails={selectedReturn.payoutDetails}
                                        refundMethod={selectedReturn.refundMethod}
                                    />
                                </Div>

                                <Div className="space-y-2">
                                    <P className="text-xs font-bold text-slate-600 uppercase tracking-widest">
                                        OTP & Pickup
                                    </P>
                                    {isReturnRiderAccepted(selectedReturn) && selectedReturn.deliveryPartner?.name ? (
                                        <Div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-3 space-y-1">
                                            <P className="text-xs font-bold text-emerald-800">
                                                Rider assigned:{" "}
                                                {selectedReturn.deliveryPartner.name}
                                            </P>
                                            {selectedReturn.deliveryPartner.phone && (
                                                <P className="text-xs text-emerald-700">
                                                    {selectedReturn.deliveryPartner.phone}
                                                </P>
                                            )}
                                        </Div>
                                    ) : isReturnRiderAccepted(selectedReturn) ? (
                                        <Div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-3">
                                            <P className="text-xs font-bold text-emerald-800">
                                                Rider assigned for return pickup
                                            </P>
                                        </Div>
                                    ) : String(selectedReturn.dispatch?.status || "").toLowerCase() === "assigned" ? (
                                        <Div className="rounded-2xl border border-sky-100 bg-sky-50 p-3">
                                            <P className="text-xs font-bold text-sky-800">
                                                Pickup assigned — waiting for rider acceptance
                                            </P>
                                        </Div>
                                    ) : isReturnWaitingForRider(selectedReturn) ? (
                                        <Div className="rounded-2xl border border-amber-100 bg-amber-50 p-3">
                                            <P className="text-xs font-bold text-amber-800">
                                                Waiting for a delivery partner to accept pickup
                                            </P>
                                            <P className="text-xs text-amber-700 mt-1">
                                                Nearby online riders are notified automatically.
                                                If none accept, use Retry Dispatch below.
                                            </P>
                                        </Div>
                                    ) : isReturnDispatchFailed(selectedReturn) ? (
                                        <Div
                                            role="alert"
                                            className="rounded-2xl border border-rose-200 bg-rose-50 p-3 space-y-2"
                                        >
                                            <P className="text-xs font-bold text-rose-800">
                                                Dispatch Failed
                                            </P>
                                            <P className="text-xs text-rose-700">
                                                No nearby delivery partner found. Ensure riders
                                                are online and tap Retry below.
                                            </P>
                                        </Div>
                                    ) : null}
                                    {shouldShowSellerOtp(selectedReturn) && (
                                        <P className="text-sm text-slate-800">
                                            Seller handover OTP:{" "}
                                            <Span className="font-black tracking-widest text-lg">
                                                {selectedReturn.sellerOtp}
                                            </Span>
                                        </P>
                                    )}
                                    {selectedReturn.dispatch?.deliveryPartnerId &&
                                        !isReturnRiderAccepted(selectedReturn) && (
                                        <P className="text-xs text-slate-600">
                                            Rider notified for return pickup
                                        </P>
                                    )}
                                    {selectedReturn.qualityCheck?.status && (
                                        <P className="text-xs text-slate-600 capitalize">
                                            Quality check: {selectedReturn.qualityCheck.status}
                                        </P>
                                    )}
                                </Div>

                                <ReturnPickupImageGallery entries={selectedReturn.pickupImageEntries} />

                                <Div className="space-y-2">
                                    <P className="text-xs font-bold text-slate-600 uppercase tracking-widest">
                                        Returned items
                                    </P>
                                    <ReturnItemsList items={selectedReturn.returnItems} />
                                </Div>

                                <Div className="space-y-1">
                                    <P className="text-xs font-bold text-slate-600 uppercase tracking-widest">
                                        Seller Finance
                                    </P>
                                    <Div className="rounded-2xl border border-slate-100 bg-slate-50 p-3 space-y-1 text-xs text-slate-700">
                                        <P>
                                            Refund deduction:{" "}
                                            <Span className="font-black">
                                                ₹
                                                {Number(
                                                    (selectedReturn.finance?.preSettlementDeducted || 0) +
                                                        (selectedReturn.finance?.postSettlementDebited || 0)
                                                ).toFixed(2)}
                                            </Span>
                                        </P>
                                        <P>
                                            Pickup fee deduction:{" "}
                                            <Span className="font-black">
                                                ₹{Number(selectedReturn.finance?.pickupFeeDebited || 0).toFixed(2)}
                                            </Span>
                                            {Number(selectedReturn.finance?.pickupFeeDebited || 0) === 0 && (
                                                <Span className="ml-1 text-emerald-600 font-semibold">
                                                    (paid by admin)
                                                </Span>
                                            )}
                                        </P>
                                        {selectedReturn.finance?.settlementMode && (
                                            <P>
                                                Settlement impact:{" "}
                                                <Span className="font-black capitalize">
                                                    {selectedReturn.finance.settlementMode.replace(/_/g, " ")}
                                                </Span>
                                            </P>
                                        )}
                                        <P>
                                            Ledger applied:{" "}
                                            <Span className="font-black">
                                                {selectedReturn.finance?.sellerLedgerApplied ? "Yes" : "No"}
                                            </Span>
                                        </P>
                                        {ledgerBalance != null && (
                                            <P className="pt-1 font-bold text-slate-900">
                                                Current ledger balance:{" "}
                                                <Span className="font-black">
                                                    ₹{Number(ledgerBalance).toFixed(2)}
                                                </Span>
                                            </P>
                                        )}
                                    </Div>
                                </Div>

                                <Div className="space-y-1">
                                    <P className="text-xs font-bold text-slate-600 uppercase tracking-widest">
                                        Payment Breakdown
                                    </P>
                                    <Div className="rounded-2xl border border-slate-100 bg-slate-50 p-3 space-y-1 text-xs text-slate-700">
                                        <P>
                                            Item price:{" "}
                                            <Span className="font-black">
                                                ₹
                                                {Number(
                                                    selectedReturn.refundPricing?.subtotal ??
                                                        selectedReturn.pricing?.subtotal ??
                                                        0
                                                ).toFixed(2)}
                                            </Span>
                                        </P>
                                        {Number(
                                            selectedReturn.refundPricing?.couponShare ??
                                                selectedReturn.pricing?.couponShare ??
                                                0
                                        ) > 0 && (
                                            <P>
                                                Coupon adjustment:{" "}
                                                <Span className="font-black">
                                                    -₹
                                                    {Number(
                                                        selectedReturn.refundPricing?.couponShare ??
                                                            selectedReturn.pricing?.couponShare ??
                                                            0
                                                    ).toFixed(2)}
                                                </Span>
                                            </P>
                                        )}
                                        {Number(
                                            selectedReturn.refundPricing?.taxShare ??
                                                selectedReturn.pricing?.taxShare ??
                                                0
                                        ) > 0 && (
                                            <P>
                                                GST (included in refund):{" "}
                                                <Span className="font-black">
                                                    +₹
                                                    {Number(
                                                        selectedReturn.refundPricing?.taxShare ??
                                                            selectedReturn.pricing?.taxShare ??
                                                            0
                                                    ).toFixed(2)}
                                                </Span>
                                            </P>
                                        )}
                                        <P className="pt-1 font-bold text-slate-900">
                                            Product refund:{" "}
                                            <Span className="font-black">
                                                ₹
                                                {Number(
                                                    selectedReturn.returnRefundAmount ??
                                                        selectedReturn.refundPricing?.finalRefundAmount ??
                                                        selectedReturn.pricing?.finalRefundAmount ??
                                                        0
                                                ).toFixed(2)}
                                            </Span>
                                        </P>
                                        <P>
                                            Return pickup charge (calculated):{" "}
                                            <Span className="font-black">
                                                ₹
                                                {Number(
                                                    selectedReturn.calculatedPickupCharge ??
                                                        selectedReturn.returnPickupCharge ??
                                                        selectedReturn.pricing?.pickupFee ??
                                                        selectedReturn.returnDeliveryCommission ??
                                                        0
                                                ).toFixed(2)}
                                            </Span>
                                        </P>
                                    </Div>
                                </Div>
                            </Div>

                            <Div className="px-4 py-3 border-t border-slate-100 bg-slate-50 flex flex-col gap-3 justify-end">
                                <Div className="flex gap-2 items-center">
                                    <ElButton
                                        onClick={() => setIsDetailsOpen(false)}
                                        className="px-6 py-2.5 rounded-xl text-sm font-bold text-slate-600 transition-all"
                                    >
                                        Close
                                    </ElButton>
                                    {selectedReturn.returnStatus ===
                                        "return_approved" && (
                                        <Button
                                            className="text-xs font-bold"
                                            disabled={pickupLoading}
                                            onClick={() =>
                                                handleRequestPickup(
                                                    selectedReturn.orderId
                                                )
                                            }
                                        >
                                            {pickupLoading
                                                ? "Requesting..."
                                                : "Request Pickup"}
                                        </Button>
                                    )}
                                    {(isReturnDispatchFailed(selectedReturn) ||
                                        isReturnWaitingForRider(selectedReturn)) && (
                                        <Button
                                            className="text-xs font-bold"
                                            disabled={pickupLoading}
                                            onClick={() =>
                                                handleRequestPickup(
                                                    selectedReturn.orderId
                                                )
                                            }
                                        >
                                            {pickupLoading
                                                ? "Retrying..."
                                                : isReturnDispatchFailed(selectedReturn)
                                                  ? "Retry"
                                                  : "Retry Dispatch"}
                                        </Button>
                                    )}
                                    {selectedReturn.returnStatus ===
                                        "return_requested" && (
                                        <>
                                            <Button
                                                variant="outline"
                                                className="text-xs font-bold"
                                                disabled={approveLoading}
                                                onClick={() =>
                                                    handleReject(
                                                        selectedReturn.orderId
                                                    )
                                                }
                                            >
                                                Reject
                                            </Button>
                                            <Button
                                                className="text-xs font-bold"
                                                disabled={approveLoading}
                                                onClick={() =>
                                                    handleApprove(
                                                        selectedReturn.orderId
                                                    )
                                                }
                                            >
                                                {approveLoading ? (
                                                    <>
                                                        <Loader2 className="w-3 h-3 animate-spin mr-1 inline" />
                                                        Approving...
                                                    </>
                                                ) : (
                                                    "Approve"
                                                )}
                                            </Button>
                                        </>
                                    )}
                                </Div>
                            </Div>
                        </motion.div>
                    </Div>
                )}
            </AnimatePresence>
        </Div>
    );
};

export default Returns;

