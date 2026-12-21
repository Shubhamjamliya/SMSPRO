import { Blob, document, objectUrl, revokeUrl } from "@/dom/browser";
import { Button, Div, H2, H3, H4, Label, P, Span } from "@/dom/elements";
import { Form, Input } from "@/dom/forms";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/dom/table";
import { Img } from "@/dom/media";
import React, { useEffect, useState, useMemo } from 'react';
import SellerPageHeader from "@/modules/seller/components/SellerPageHeader";
import Card from "@/shared/components/ui/Card";
import Badge from "@/shared/components/ui/Badge";
import Modal from "@/shared/components/ui/Modal";
import { Link } from "@/dom/router";
import {
    Wallet,
    ArrowUpRight,
    Clock,
    CheckCircle2,
    XCircle,
    History,
    Undo2,
    Download,
    Building2,
    Info,
    Search,
    QrCode,
    Smartphone,
} from "@/dom/lucide";
import { cn } from "@/lib/utils";
import { BlurFade } from "@/components/ui/blur-fade";
import { sellerApi } from "@/modules/seller/services/sellerApi";
import { toast } from "@/dom/toast";
import { useSellerEarnings } from "@/modules/seller/context/SellerEarningsContext";
import Pagination from "@/shared/components/ui/Pagination";

const maskAccount = (value = "") => {
    const digits = String(value || "").replace(/\s/g, "");
    if (!digits) return "";
    if (digits.length <= 4) return `**** ${digits}`;
    return `**** ${digits.slice(-4)}`;
};

const Withdrawals = () => {
    const { earningsData: data, earningsLoading: loading, refreshEarnings } = useSellerEarnings();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [amount, setAmount] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [bankInfo, setBankInfo] = useState(null);
    const [payoutMethod, setPayoutMethod] = useState('');

    useEffect(() => {
        let cancelled = false;
        sellerApi.getProfile()
            .then((res) => {
                if (cancelled) return;
                const info = res?.data?.result?.bankInfo || res?.data?.bankInfo || {};
                setBankInfo(info);
            })
            .catch(() => {
                if (!cancelled) setBankInfo({});
            });
        return () => { cancelled = true; };
    }, []);

    const hasUpi = Boolean(String(bankInfo?.upiId || '').trim());
    const hasBank = Boolean(
        String(bankInfo?.bankName || '').trim() &&
        String(bankInfo?.accountHolderName || '').trim() &&
        String(bankInfo?.accountNumber || '').trim() &&
        String(bankInfo?.ifscCode || '').trim(),
    );
    const hasQr = Boolean(String(bankInfo?.upiQrImage || '').trim());
    const hasPayoutDetails = hasUpi || hasBank;

    useEffect(() => {
        if (!bankInfo) return;
        setPayoutMethod((prev) => {
            if (prev === 'upi' && hasUpi) return 'upi';
            if (prev === 'bank_transfer' && hasBank) return 'bank_transfer';
            if (hasBank) return 'bank_transfer';
            if (hasUpi) return 'upi';
            return '';
        });
    }, [bankInfo, hasBank, hasUpi]);

    const ledger = Array.isArray(data?.ledger) ? data.ledger : [];
    const withdrawalHistory = ledger.filter((t) => (t.type || '').toString() === 'Withdrawal');
    const withdrawalLimits = data?.withdrawalLimits || {};
    const minWithdrawalAmount = Math.max(0, Number(withdrawalLimits.minWithdrawalAmount ?? withdrawalLimits.minAmount ?? 100) || 0);
    const maxWithdrawalAmount = Math.max(0, Number(withdrawalLimits.maxWithdrawalAmount ?? withdrawalLimits.maxAmount ?? 0) || 0);
    const hasMaxLimit = maxWithdrawalAmount > 0;

    const filteredHistory = useMemo(() => {
        const term = searchTerm.toLowerCase();
        const result = withdrawalHistory.filter((item) => {
            const id = (item.id ?? item.ref ?? '').toString().toLowerCase();
            const status = (item.status ?? '').toString().toLowerCase();
            const method = (item.method ?? item.customer ?? '').toString().toLowerCase();
            const amount = Math.abs(Number(item.amount ?? 0)).toString();
            return (
                !term ||
                id.includes(term) ||
                status.includes(term) ||
                method.includes(term) ||
                amount.includes(term)
            );
        });
        // Reset page if out of range
        const totalPages = Math.max(1, Math.ceil(result.length / pageSize));
        if (page > totalPages) {
            setPage(1);
        }
        return result;
    }, [withdrawalHistory, searchTerm, page, pageSize]);

    const paginatedHistory = useMemo(() => {
        const start = (page - 1) * pageSize;
        const end = start + pageSize;
        return filteredHistory.slice(start, end);
    }, [filteredHistory, page, pageSize]);

    const handleDownloadReceipt = (item) => {
        const id = item.id || item.ref || item.reference || 'withdrawal';
        const lines = [];
        lines.push('Withdrawal Receipt');
        lines.push(`ID,${id}`);
        lines.push(`Status,${item.status ?? ''}`);
        lines.push(`Date,${item.date ?? ''}`);
        lines.push(`Time,${item.time ?? ''}`);
        lines.push(`Amount,₹${Math.abs(item.amount ?? 0).toLocaleString()}`);
        lines.push(`Method,${item.customer ?? 'Bank Transfer'}`);
        if (item.reason) {
            lines.push(`Reason,${item.reason}`);
        }
        const csvContent = lines.join('\n');
        const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = objectUrl(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `withdrawal-receipt-${id}.csv`;
        a.click();
        revokeUrl(url);
        toast.success('Receipt downloaded');
    };

    const handleSubmitRequest = async (e) => {
        e.preventDefault();
        const settled = Number(data?.balances?.settledBalance ?? 0);
        const available = Math.max(0, settled);
        const parsedAmount = parseFloat(amount);

        if (!amount || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
            toast.error('Please enter a valid withdrawal amount.');
            return;
        }

        if (parsedAmount < minWithdrawalAmount) {
            toast.error(`Minimum withdrawal amount is ₹${minWithdrawalAmount.toLocaleString()}.`);
            return;
        }

        if (hasMaxLimit && parsedAmount > maxWithdrawalAmount) {
            toast.error(`Maximum withdrawal amount is ₹${maxWithdrawalAmount.toLocaleString()}.`);
            return;
        }

        if (parsedAmount > available) {
            toast.error(`Please enter a valid amount within your available balance (₹${available.toLocaleString()}).`);
            return;
        }

        if (!hasPayoutDetails || !payoutMethod) {
            toast.error('Add bank or UPI details in your profile before requesting a withdrawal.');
            return;
        }

        try {
            setIsSubmitting(true);
            const response = await sellerApi.requestWithdrawal({
                amount: parsedAmount,
                paymentMethod: payoutMethod,
            });
            if (response.data.success) {
                toast.success('Withdrawal request submitted successfully!');
                setIsModalOpen(false);
                setAmount('');
                refreshEarnings();
            }
        } catch (error) {
            toast.error(error.response?.data?.message || "Failed to submit request");
        } finally {
            setIsSubmitting(false);
        }
    };

    if (loading) {
        return <Div className="flex items-center justify-center h-screen font-black text-slate-600">LOADING WITHDRAWALS...</Div>;
    }

    const balances = {
        available: Math.max(0, Number(data.balances?.settledBalance ?? 0)),
        pending: Math.abs(Number(data.balances?.pendingPayouts ?? 0)),
        lastWithdrawal: Math.abs(withdrawalHistory.find((item) => item.status === 'Settled')?.amount ?? 0),
    };
    const returnRefundDeducted = Math.abs(Number(data.balances?.returnRefundDeducted ?? 0));
    const returnRefundPending = Math.abs(Number(data.balances?.returnRefundPending ?? 0));
    const effectiveMaxWithdrawal = hasMaxLimit
        ? Math.min(balances.available, maxWithdrawalAmount)
        : balances.available;
    const canRequestWithdrawal = balances.available >= minWithdrawalAmount && effectiveMaxWithdrawal >= minWithdrawalAmount;

    return (
        <Div className="space-y-8 pb-16 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <BlurFade delay={0.1}>
                <SellerPageHeader
                    title="Money Requests"
                    icon={Wallet}
                    description="Request payouts and track your withdrawal history."
                    actions={
                    <Button
                        onClick={() => setIsModalOpen(true)}
                        disabled={!canRequestWithdrawal}
                        className="px-6 py-3 bg-primary text-white rounded-2xl text-xs font-black uppercase tracking-widest transition-all shadow-xl active:scale-95 flex items-center gap-2 group disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <ArrowUpRight className="h-4 w-4 transition-transform" />
                        New Request
                    </Button>
                    }
                />
            </BlurFade>

            <BlurFade delay={0.15}>
                <Card className="p-5 border-none shadow-sm ring-1 ring-primary/10 bg-primary/5">
                    <Div className="flex flex-col justify-between gap-3">
                        <Div>
                            <P className="text-[10px] font-black uppercase tracking-widest text-primary">Withdrawal limits</P>
                            <P className="text-sm font-bold text-slate-700 mt-1">
                                You can request between ₹{minWithdrawalAmount.toLocaleString()}
                                {hasMaxLimit ? ` and ₹${maxWithdrawalAmount.toLocaleString()}` : ' and your available balance'}
                                {hasMaxLimit ? '' : ' (no upper cap set by admin)'}.
                            </P>
                        </Div>
                        {!canRequestWithdrawal && (
                            <P className="text-xs font-semibold text-amber-700">
                                Available balance is below the minimum withdrawal amount.
                            </P>
                        )}
                    </Div>
                </Card>
            </BlurFade>

            {returnRefundDeducted > 0 || returnRefundPending > 0 ? (
                <BlurFade delay={0.15}>
                    <Card className="p-4 border-none shadow-sm ring-1 ring-rose-100 bg-rose-50/50">
                        <P className="text-xs font-black text-rose-700 uppercase tracking-widest">
                            Return refunds affecting your balance
                        </P>
                        <P className="text-sm font-semibold text-slate-700 mt-1.5">
                            {returnRefundDeducted > 0
                                ? `₹${returnRefundDeducted.toLocaleString()} has already been recovered from your earnings for completed returns.`
                                : 'No return refund has been recovered yet.'}
                            {returnRefundPending > 0
                                ? ` Another ₹${returnRefundPending.toLocaleString()} is tied up in returns still in progress and will be deducted once those refunds clear.`
                                : ''}
                        </P>
                    </Card>
                </BlurFade>
            ) : null}

            {/* Stats Grid */}
            <Div className="grid grid-cols-1 gap-4">
                {[
                    { label: 'Available Balance', value: `₹${balances.available.toLocaleString()}`, icon: Wallet, color: 'emerald', sub: 'Ready to withdraw' },
                    { label: 'Pending Requests', value: `₹${balances.pending.toLocaleString()}`, icon: Clock, color: 'amber', sub: 'Awaiting approval' },
                    { label: 'Return Refunds', value: `₹${returnRefundDeducted.toLocaleString()}`, icon: Undo2, color: 'red', sub: 'Deducted from earnings' },
                    { label: 'Last Withdrawal', value: `₹${balances.lastWithdrawal.toLocaleString()}`, icon: CheckCircle2, color: 'red', sub: 'Sent to bank' },
                ].map((stat, i) => (
                    <BlurFade key={i} delay={0.2 + i * 0.1}>
                        <Card className="p-6 border-none shadow-sm ring-1 ring-slate-100 transition-all bg-white group relative overflow-hidden">
                            <Div className="relative z-10">
                                <Div className={cn(
                                    "h-10 w-10 rounded-xl flex items-center justify-center mb-4 transition-transform",
                                    stat.color === 'emerald' ? 'bg-emerald-50 text-emerald-600' :
                                        stat.color === 'amber' ? 'bg-amber-50 text-amber-600' : 'bg-primary/5 text-primary'
                                )}>
                                    <stat.icon className="h-5 w-5" />
                                </Div>
                                <P className="text-xs font-black text-slate-600 uppercase tracking-widest mb-1">{stat.label}</P>
                                <H3 className="text-3xl font-black text-slate-900 tracking-tight">{stat.value}</H3>
                                <P className="text-xs font-bold text-slate-600 mt-2 flex items-center gap-1.5 uppercase">
                                    <Span className="w-1 h-3 rounded-full bg-slate-100" />
                                    {stat.sub}
                                </P>
                            </Div>
                            <Div className="absolute -bottom-4 -right-4 opacity-[0.03] transition-opacity">
                                <stat.icon className="h-24 w-24" />
                            </Div>
                        </Card>
                    </BlurFade>
                ))}
            </Div>

            {/* History Table */}
            <BlurFade delay={0.5}>
                <Card className="border-none shadow-xl ring-1 ring-slate-100 overflow-hidden bg-white rounded-3xl">
                    <Div className="p-4 border-b border-slate-50 flex flex-col justify-between items-center gap-3">
                        <H2 className="text-base font-black text-slate-900 flex items-center gap-2">
                            <History className="h-5 w-5 text-primary" />
                            Withdrawal History
                        </H2>
                        <Div className="relative w-full group">
                            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-600 group-focus-within:text-primary transition-colors" />
                            <Input
                                type="text"
                                placeholder="Search ID or Status..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border-none rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-primary/10 transition-all"
                            />
                        </Div>
                    </Div>
                    {/* Mobile: one card per request */}
                    <Div className="divide-y divide-slate-100">
                        {filteredHistory.length === 0 ? (
                            <P className="px-4 py-12 text-center text-slate-600 text-sm font-medium">
                                {withdrawalHistory.length === 0 ? "No withdrawal requests yet." : "No matches for your search."}
                            </P>
                        ) : paginatedHistory.map((item, idx) => (
                            <Div key={item.id || item.ref || item.reference || `wd-m-${idx}`} className="px-4 py-3.5">
                                <Div className="flex items-start justify-between gap-3">
                                    <Div className="min-w-0">
                                        <P className="truncate text-sm font-black text-slate-900">{item.id}</P>
                                        <P className="text-xs font-semibold text-slate-600 mt-0.5">{item.date} • {item.time}</P>
                                    </Div>
                                    <P className="shrink-0 text-base font-black text-slate-900">₹{Math.abs(item.amount).toLocaleString()}</P>
                                </Div>
                                <Div className="mt-2.5 flex items-center justify-between gap-3">
                                    <Div className="flex min-w-0 items-center gap-2">
                                        <Badge
                                            variant={item.status === 'Settled' ? 'success' : (item.status === 'Pending' || item.status === 'Processing') ? 'warning' : 'danger'}
                                            className="shrink-0 text-[10px] font-black px-2 py-0.5 rounded-lg"
                                        >
                                            {item.status}
                                        </Badge>
                                        {item.customer && <Span className="truncate text-xs font-semibold text-slate-500">{item.customer}</Span>}
                                    </Div>
                                    <Button
                                        type="button"
                                        onClick={() => handleDownloadReceipt(item)}
                                        className="shrink-0 h-9 px-3 rounded-lg text-xs font-bold text-primary bg-primary/5 flex items-center gap-1.5"
                                    >
                                        Receipt <Download className="h-3.5 w-3.5" />
                                    </Button>
                                </Div>
                                {item.reason && <P className="mt-2 text-xs font-semibold text-rose-600">{item.reason}</P>}
                            </Div>
                        ))}
                    </Div>

                    {/* Table (tablet and up) */}
                    <Div className="hidden overflow-x-auto">
                        <Table className="w-full text-left min-w-[640px]">
                            <Thead>
                                <Tr className="bg-slate-50/50">
                                    <Th className="px-6 py-4 text-xs font-black text-slate-600 uppercase tracking-widest">Request Details</Th>
                                    <Th className="px-6 py-4 text-xs font-black text-slate-600 uppercase tracking-widest">Amount</Th>
                                    <Th className="px-6 py-4 text-xs font-black text-slate-600 uppercase tracking-widest text-center">Status</Th>
                                    <Th className="px-6 py-4 text-xs font-black text-slate-600 uppercase tracking-widest text-right">Method</Th>
                                </Tr>
                            </Thead>
                            <Tbody className="divide-y divide-slate-50">
                                {filteredHistory.length === 0 ? (
                                    <Tr>
                                        <Td colSpan={4} className="px-6 py-12 text-center text-slate-600 text-sm font-medium">
                                            {withdrawalHistory.length === 0 ? "No withdrawal requests yet." : "No matches for your search."}
                                        </Td>
                                    </Tr>
                                ) : paginatedHistory.map((item, idx) => (
                                    <Tr key={item.id || item.ref || item.reference || `wd-${idx}`} className="group transition-all">
                                        <Td className="px-6 py-5">
                                            <P className="text-sm font-black text-slate-900">{item.id}</P>
                                            <P className="text-xs font-bold text-slate-600 mt-0.5 uppercase tracking-tighter">{item.date} • {item.time}</P>
                                        </Td>
                                        <Td className="px-6 py-5">
                                            <P className="text-sm font-black text-slate-900">₹{Math.abs(item.amount).toLocaleString()}</P>
                                        </Td>
                                        <Td className="px-6 py-5 text-center">
                                            <Badge
                                                variant={item.status === 'Settled' ? 'success' : (item.status === 'Pending' || item.status === 'Processing') ? 'warning' : 'danger'}
                                                className="text-[8px] font-black px-2.5 py-0.5 uppercase tracking-widest rounded-lg"
                                            >
                                                {item.status === 'Settled' ? <CheckCircle2 className="h-3 w-3 mr-1" /> : (item.status === 'Pending' || item.status === 'Processing') ? <Clock className="h-3 w-3 mr-1" /> : <XCircle className="h-3 w-3 mr-1" />}
                                                {item.status}
                                            </Badge>
                                            {item.reason && <P className="text-[9px] text-rose-500 font-bold mt-1 uppercase italic">{item.reason}</P>}
                                        </Td>
                                        <Td className="px-6 py-5 text-right">
                                            <P className="text-xs font-bold text-slate-600">{item.customer}</P>
                                            <Button
                                                type="button"
                                                onClick={() => handleDownloadReceipt(item)}
                                                className="text-[10px] font-black text-primary mt-1 uppercase tracking-widest flex items-center gap-1 justify-end ml-auto"
                                            >
                                                Receipt <Download className="h-3 w-3" />
                                            </Button>
                                        </Td>
                                    </Tr>
                                ))}
                            </Tbody>
                        </Table>
                    </Div>

                    {filteredHistory.length > 0 && (
                        <Div className="p-4 border-t border-slate-50 bg-slate-50/40">
                            <Pagination
                                page={page}
                                totalPages={Math.max(1, Math.ceil(filteredHistory.length / pageSize))}
                                total={filteredHistory.length}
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

            {/* Request Modal */}
            <Modal
                isOpen={isModalOpen}
                onClose={() => !isSubmitting && setIsModalOpen(false)}
                title="Request Withdrawal"
            >
                <Form onSubmit={handleSubmitRequest} className="space-y-6 py-4">
                    <Div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 flex items-center justify-between">
                        <Div>
                            <P className="text-xs font-black text-slate-600 uppercase tracking-widest mb-1">Available to Withdraw</P>
                            <H4 className="text-2xl font-black text-emerald-600">₹{balances.available.toLocaleString()}</H4>
                        </Div>
                        <Div className="h-12 w-12 bg-white rounded-xl flex items-center justify-center shadow-sm">
                            <Info className="h-6 w-6 text-slate-300" />
                        </Div>
                    </Div>

                    <Div className="space-y-4">
                        <Div>
                            <Label className="text-xs font-black text-slate-600 uppercase tracking-widest mb-2 block ml-1">Enter Amount</Label>
                            <Div className="relative group">
                                <Span className="absolute left-5 top-1/2 -translate-y-1/2 text-2xl font-black text-slate-300 group-focus-within:text-primary transition-colors">₹</Span>
                                <Input
                                    type="number"
                                    value={amount}
                                    onChange={(e) => setAmount(e.target.value)}
                                    placeholder="0.00"
                                    min={minWithdrawalAmount}
                                    max={hasMaxLimit ? Math.min(effectiveMaxWithdrawal, maxWithdrawalAmount) : effectiveMaxWithdrawal || undefined}
                                    className="w-full pl-12 pr-6 py-4 bg-white ring-1 ring-slate-200 focus:ring-2 focus:ring-primary/20 focus:border-primary rounded-2xl text-xl font-black outline-none transition-all placeholder:text-slate-200"
                                />
                            </Div>
                            <P className="text-[11px] font-semibold text-slate-500 mt-2 ml-1">
                                Allowed range: ₹{minWithdrawalAmount.toLocaleString()} – ₹{(hasMaxLimit ? Math.min(effectiveMaxWithdrawal, maxWithdrawalAmount) : effectiveMaxWithdrawal).toLocaleString()}
                            </P>
                        </Div>

                        {!hasPayoutDetails ? (
                            <Div className="p-4 bg-amber-50 rounded-2xl border border-amber-100 space-y-2">
                                <P className="text-xs font-black text-amber-800 uppercase tracking-widest">Payout details missing</P>
                                <P className="text-xs font-semibold text-amber-700">
                                    Add your bank account, UPI ID, and QR in profile before requesting a withdrawal.
                                </P>
                                <Link
                                    to="/seller/profile"
                                    className="inline-flex text-[11px] font-black text-primary uppercase tracking-widest"
                                >
                                    Update payout details →
                                </Link>
                            </Div>
                        ) : (
                            <Div className="space-y-3">
                                {(hasBank && hasUpi) && (
                                    <Div className="grid grid-cols-2 gap-2">
                                        <Button
                                            type="button"
                                            onClick={() => setPayoutMethod('bank_transfer')}
                                            className={cn(
                                                "rounded-2xl border px-3 py-3 text-left transition",
                                                payoutMethod === 'bank_transfer'
                                                    ? "border-primary bg-primary/5"
                                                    : "border-slate-200 bg-white",
                                            )}
                                        >
                                            <P className="text-[10px] font-black uppercase tracking-widest text-slate-500">Bank</P>
                                            <P className="text-xs font-black text-slate-900 mt-1">Bank transfer</P>
                                        </Button>
                                        <Button
                                            type="button"
                                            onClick={() => setPayoutMethod('upi')}
                                            className={cn(
                                                "rounded-2xl border px-3 py-3 text-left transition",
                                                payoutMethod === 'upi'
                                                    ? "border-primary bg-primary/5"
                                                    : "border-slate-200 bg-white",
                                            )}
                                        >
                                            <P className="text-[10px] font-black uppercase tracking-widest text-slate-500">UPI</P>
                                            <P className="text-xs font-black text-slate-900 mt-1">UPI / QR</P>
                                        </Button>
                                    </Div>
                                )}

                                {payoutMethod === 'bank_transfer' && hasBank && (
                                    <Div className="p-4 bg-primary/5 rounded-2xl border border-primary/20 space-y-3">
                                        <P className="text-[10px] font-black text-primary uppercase tracking-widest">Bank destination</P>
                                        <Div className="flex items-start gap-4">
                                            <Div className="h-10 w-10 bg-white rounded-xl flex items-center justify-center shadow-sm shrink-0">
                                                <Building2 className="h-5 w-5 text-primary/70" />
                                            </Div>
                                            <Div className="min-w-0 space-y-1">
                                                <P className="text-xs font-black text-slate-900 uppercase">{bankInfo.bankName}</P>
                                                <P className="text-[11px] font-bold text-slate-600">{bankInfo.accountHolderName}</P>
                                                <P className="text-[11px] font-bold text-slate-500">
                                                    {maskAccount(bankInfo.accountNumber)} · {bankInfo.ifscCode}
                                                </P>
                                                {bankInfo.accountType ? (
                                                    <P className="text-[10px] font-bold uppercase text-slate-400">{bankInfo.accountType}</P>
                                                ) : null}
                                            </Div>
                                        </Div>
                                    </Div>
                                )}

                                {payoutMethod === 'upi' && hasUpi && (
                                    <Div className="p-4 bg-primary/5 rounded-2xl border border-primary/20 space-y-3">
                                        <P className="text-[10px] font-black text-primary uppercase tracking-widest">UPI destination</P>
                                        <Div className="flex items-start gap-4">
                                            <Div className="h-10 w-10 bg-white rounded-xl flex items-center justify-center shadow-sm shrink-0">
                                                <Smartphone className="h-5 w-5 text-primary/70" />
                                            </Div>
                                            <Div className="min-w-0">
                                                <P className="text-xs font-black text-slate-900 break-all">{bankInfo.upiId}</P>
                                                <P className="text-[10px] font-bold text-slate-500 uppercase mt-1">Admin will pay to this UPI</P>
                                            </Div>
                                        </Div>
                                        {hasQr ? (
                                            <Div className="rounded-2xl bg-white border border-slate-100 p-3 flex items-center gap-3">
                                                <Img
                                                    src={bankInfo.upiQrImage}
                                                    alt="UPI QR"
                                                    className="h-24 w-24 rounded-xl object-contain bg-slate-50"
                                                />
                                                <Div>
                                                    <P className="text-[10px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-1">
                                                        <QrCode className="h-3.5 w-3.5" /> UPI QR
                                                    </P>
                                                    <P className="text-[11px] font-semibold text-slate-600 mt-1">
                                                        This QR will be sent with the request.
                                                    </P>
                                                </Div>
                                            </Div>
                                        ) : (
                                            <P className="text-[11px] font-semibold text-amber-700">
                                                UPI QR is not uploaded. Admin will still receive your UPI ID.
                                            </P>
                                        )}
                                    </Div>
                                )}
                            </Div>
                        )}
                    </Div>

                    <Div className="flex flex-col gap-3 pt-4">
                        <Button
                            type="submit"
                            disabled={isSubmitting || !hasPayoutDetails || !payoutMethod}
                            className="w-full py-4 bg-primary text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl flex items-center justify-center gap-2 disabled:opacity-50 transition-all active:scale-95"
                        >
                            {isSubmitting ? <Div className="h-4 w-4 border-2 border-white/20 border-t-white rounded-full animate-spin" /> : 'SUBMIT REQUEST'}
                        </Button>
                        <Button
                            type="button"
                            onClick={() => setIsModalOpen(false)}
                            className="w-full py-2 text-xs font-black text-slate-600 uppercase tracking-widest transition-colors"
                        >
                            Nevermind, keep funds
                        </Button>
                    </Div>
                </Form>
            </Modal>
        </Div>
    );
};

export default Withdrawals;
