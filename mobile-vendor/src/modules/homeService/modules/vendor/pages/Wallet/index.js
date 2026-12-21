import { confirmAsync, document, promptAsync, window } from "@/dom/browser";
import { Button, Div, H2, H3, Main, P, Span } from "@/dom/elements";
import { Img, SvgLine, SvgPath, SvgPolyline, SvgRect, SvgRoot } from "@/dom/media";
import { creditsEnabled, creditsToUnit, unitRate, unitPrefix, unitSuffix, formatUnit } from "@/modules/homeService/lib/creditUnit";
import React, { useState, useEffect, useLayoutEffect } from 'react';
import { useNavigate } from "@/modules/homeService/lib/router";
import { FiArrowDown, FiArrowRight, FiCheckCircle, FiClock, FiPlusCircle, FiArrowUp, FiSend, FiAlertCircle, FiAward, FiChevronDown, FiChevronUp, FiUser, FiX, FiCheck, FiLock } from "@/dom/react-icons";
import { vendorTheme as themeColors } from "@/modules/homeService/theme";
import Header from "@/modules/homeService/modules/vendor/components/layout/Header";
import BottomNav from "@/modules/homeService/modules/vendor/components/layout/BottomNav";
import LogoLoader from "@/modules/homeService/components/common/LogoLoader";
import vendorWalletService from "@/modules/homeService/services/vendorWalletService";
import { getWorkerWithdrawals, approveWorkerWithdrawal, rejectWorkerWithdrawal } from "@/modules/homeService/modules/vendor/services/workerService";
import api from "@/modules/homeService/services/api";
import { toast } from "@/dom/toast";
import { motion } from "@/dom/motion";
import { FaRupeeSign } from "@/dom/react-icons";

import { hsLocal, hsSession } from "@/modules/homeService/lib/storage";

// The instant-render cache key MUST be scoped per-vendor — it was previously a single shared
// 'vendor_wallet_cache' key, so logging in as a different vendor on the same browser/tab (very
// common when testing/demoing several accounts, or an admin checking a vendor's first login
// right after creating them) rendered the PREVIOUS vendor's cached balance for one frame before
// the real fetch below corrected it — e.g. flashing "100 Credits" if that's what the last-cached
// vendor happened to have.
const getWalletCacheKey = () => {
  try {
    const vd = JSON.parse(hsLocal.getItem('vendorData') || '{}');
    const vendorId = vd.id || vd._id;
    return vendorId ? `vendor_wallet_cache_${vendorId}` : null;
  } catch {
    return null;
  }
};

const Wallet = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(() => {
    const key = getWalletCacheKey();
    return !(key && hsSession.getItem(key));
  });
  const [wallet, setWallet] = useState({
    credits: 0,
    availableBalance: 0,
    creditRate: 10,
    dues: 0,
    totalCashCollected: 0,
    totalSettled: 0,
    totalWithdrawn: 0,
    isBlocked: false,
    blockReason: '',
  });
  const [transactions, setTransactions] = useState([]);
  const [filter, setFilter] = useState('all');
  const [expandedTxn, setExpandedTxn] = useState(null);

  const [barChartData, setBarChartData] = useState([]);

  // Worker payout requests — a worker's withdrawal request routes here first, before admin.
  const [workerWithdrawals, setWorkerWithdrawals] = useState([]);
  const [processingWithdrawalId, setProcessingWithdrawalId] = useState(null);

  useLayoutEffect(() => {
    const bgStyle = themeColors.backgroundGradient;
    document.documentElement.style.background = bgStyle;
    document.body.style.background = bgStyle;
    return () => {
      document.documentElement.style.background = '';
      document.body.style.background = '';
    };
  }, []);

  useEffect(() => {
    // Load cached data instantly for 0ms render
    try {
      const key = getWalletCacheKey();
      const cached = key && hsSession.getItem(key);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed.wallet) setWallet(parsed.wallet);
        if (parsed.barChartData) setBarChartData(parsed.barChartData);
        setLoading(false);
      }
    } catch (e) {}
    loadWalletData();
    loadWorkerWithdrawals();
  }, []);

  useEffect(() => {
    fetchTransactions();
  }, [filter]);

  const loadWorkerWithdrawals = async () => {
    try {
      const res = await getWorkerWithdrawals({ status: 'pending' });
      if (res.success) setWorkerWithdrawals(res.data || []);
    } catch (error) {
      console.error('Failed to load worker withdrawals', error);
    }
  };

  const handleApproveWithdrawal = async (id) => {
    if (!(await confirmAsync('Approve this payout? The amount will be deducted from the worker\'s wallet.'))) return;
    try {
      setProcessingWithdrawalId(id);
      const res = await approveWorkerWithdrawal(id);
      toast.success(res.message || 'Withdrawal approved');
      loadWorkerWithdrawals();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to approve withdrawal');
    } finally {
      setProcessingWithdrawalId(null);
    }
  };

  const handleRejectWithdrawal = async (id) => {
    const reason = (await promptAsync('Reason for rejecting this payout (optional):'));
    if (reason === null) return;
    try {
      setProcessingWithdrawalId(id);
      await rejectWorkerWithdrawal(id, reason);
      toast.success('Withdrawal rejected');
      loadWorkerWithdrawals();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to reject withdrawal');
    } finally {
      setProcessingWithdrawalId(null);
    }
  };

  const fetchTransactions = async () => {
    try {
      const typeParam = filter === 'all' ? undefined : filter;

      const promises = [];
      if (filter !== 'credits_history') {
        promises.push(vendorWalletService.getTransactions({ type: typeParam }).catch(() => ({ success: false, data: [] })));
      } else {
        promises.push(Promise.resolve({ success: true, data: [] }));
      }

      if (filter === 'all' || filter === 'credits_history') {
        promises.push(api.get('/vendors/credits/history').catch(() => ({ data: { success: false, data: [] } })));
      } else {
        promises.push(Promise.resolve({ data: { success: true, data: [] } }));
      }

      const [res, creditRes] = await Promise.all(promises);

      let allTxns = [];
      if (res.success && res.data) {
        allTxns = [...allTxns, ...res.data];
      }

      if (creditRes?.data?.success && creditRes?.data?.data) {
        const formattedCredits = creditRes.data.data.map(c => ({
          _id: c._id,
          type: c.type === 'purchase' ? 'credit_purchase' : (c.type === 'lead_deduct' ? 'credit_deduct' : (c.type === 'refund' ? 'credit_refund' : 'credit_txn')),
          amount: c.amount,
          status: 'completed',
          createdAt: c.createdAt,
          description: c.description
        }));
        allTxns = [...allTxns, ...formattedCredits];
      }

      // Sort combined by date descending
      allTxns.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      setTransactions(allTxns);
    } catch (error) {
      console.error('Failed to fetch transactions', error);
    }
  };

  const loadWalletData = async () => {
    try {
      const cacheKey = getWalletCacheKey();
      const hasCache = !!(cacheKey && hsSession.getItem(cacheKey));
      if (!hasCache) setLoading(true);
      const [walletRes, analyticsRes] = await Promise.all([
        vendorWalletService.getWallet(),
        vendorWalletService.getEarningsAnalytics({ period: 'daily', filter: 'week' }).catch((err) => {
          console.error('Analytics Error:', err);
          return null;
        })
      ]);

      if (walletRes.success) {
        setWallet({
          credits: walletRes.data.credits !== undefined ? walletRes.data.credits : (walletRes.data.vendor?.wallet?.credits || 0),
          availableBalance: walletRes.data.availableBalance,
          creditRate: walletRes.data.creditRate,
          dues: walletRes.data.dues || 0,
          earnings: walletRes.data.earnings || 0,
          totalCashCollected: walletRes.data.totalCashCollected || 0,
          totalSettled: walletRes.data.totalSettled || 0,
          totalWithdrawn: walletRes.data.totalWithdrawn || 0,
          isBlocked: walletRes.data.vendor?.wallet?.isBlocked || false,
          blockReason: walletRes.data.vendor?.wallet?.blockReason || ''
        });
      }

      let finalChartData;

      if (analyticsRes?.success) {
        const rawChartData = analyticsRes.data.chartData || [];
        // Real ₹ earnings, not ÷10 "credits" — matches the balance card below, which now also
        // shows wallet.earnings directly instead of wallet.credits (a separate lead-unlock
        // currency that can diverge from real earnings whenever credits are bought or spent).
        const maxAmount = Math.max(...rawChartData.map(d => d.amount), 1);

        const last7Days = [];
        for (let i = 6; i >= 0; i--) {
          const d = new Date();
          d.setDate(d.getDate() - i);
          // format to local YYYY-MM-DD
          const dateStr = [
            d.getFullYear(),
            String(d.getMonth() + 1).padStart(2, '0'),
            String(d.getDate()).padStart(2, '0')
          ].join('-');

          const found = rawChartData.find(item => item.date === dateStr);
          const amountInRupees = found ? found.amount : 0;
          const dayInitial = d.toLocaleDateString('en-US', { weekday: 'short' }).charAt(0);

          last7Days.push({
            day: dayInitial,
            amount: amountInRupees,
            height: amountInRupees > 0 ? `${Math.max((amountInRupees / maxAmount) * 100, 5)}%` : '0%'
          });
        }
        setBarChartData(last7Days);
        finalChartData = last7Days;
      } else {
        // Fallback empty week
        const emptyWeek = Array(7).fill(0).map((_, i) => {
          const d = new Date();
          d.setDate(d.getDate() - (6 - i));
          return {
            day: d.toLocaleDateString('en-US', { weekday: 'short' }).charAt(0),
            amount: 0,
            height: '0%'
          };
        });
        setBarChartData(emptyWeek);
        finalChartData = emptyWeek;
      }
      // Save to session cache for instant next visit
      if (cacheKey) {
        hsSession.setItem(cacheKey, JSON.stringify({
          wallet: {
            credits: walletRes.data.credits !== undefined ? walletRes.data.credits : (walletRes.data.vendor?.wallet?.credits || 0),
            availableBalance: walletRes.data.availableBalance,
            creditRate: walletRes.data.creditRate,
            dues: walletRes.data.dues || 0,
            earnings: walletRes.data.earnings || 0,
            totalCashCollected: walletRes.data.totalCashCollected || 0,
            totalSettled: walletRes.data.totalSettled || 0,
            totalWithdrawn: walletRes.data.totalWithdrawn || 0,
            isBlocked: walletRes.data.vendor?.wallet?.isBlocked || false,
            blockReason: walletRes.data.vendor?.wallet?.blockReason || ''
          },
          barChartData: finalChartData
        }));
      }
    } catch (error) {
      console.error('loadWalletData error:', error);
      toast.error('Failed to load wallet data');
    } finally {
      setLoading(false);
    }
  };

  // Main balance — ONE unified, spendable "Available Balance": job commission, admin incentives,
  // and credit-package top-ups all land in wallet.credits (see commissionService.js and
  // giveVendorIncentive on the backend). Shown here purely in Credits (the vendor's actual wallet
  // unit) — no ₹ equivalent alongside, so there's only ever one number to reconcile. This is also
  // exactly what booking-acceptance fees deduct from, so what's shown here always matches what a
  // vendor can actually afford to spend on accepting jobs.
  // wallet.earnings still exists on the backend (real job income + incentives only, never
  // purchases) purely to cap bank withdrawals — see requestWithdrawal — so a vendor can't buy
  // credits and immediately cash them out; it's intentionally not surfaced as a second balance here.
  // The real ₹-per-Credit rate; `creditRate` below is what ₹ figures are divided by for display
  // (the real rate in Credits mode, 1 when the admin has switched the wallet to plain ₹).
  const realCreditRate = wallet.creditRate || 10;
  const rawCredits = creditsToUnit(wallet.credits || 0, realCreditRate);
  const displayCredits = Number.isInteger(rawCredits) ? rawCredits : parseFloat(rawCredits).toFixed(2);
  // Net amount owed back to admin (Admin Commission + Taxes from Cash collection)
  const netDue = wallet.dues || 0;

  // Every ₹ figure on this page reads in Credits instead — one currency unit throughout the
  // wallet, matching the Available Balance card above (which has never shown a ₹ equivalent).
  // Same admin-configurable ₹-per-Credit rate as everywhere else (wallet.creditRate, from
  // Settings.walletCreditValue — see walletCreditHelper.js on the backend).
  const creditRate = unitRate(realCreditRate);
  // Shown to 2 decimals, per the product decision. (wallet.credits itself is stored to 3, so an
  // amount like ₹75.18 = 7.518 Credits displays as 7.52.)
  const toCredits = (rupees) => {
    const c = (Number(rupees) || 0) / creditRate;
    return Number.isInteger(c) ? c : parseFloat(c.toFixed(2));
  };

  // Shared with the two other places that classify a row as money-in/money-out (the row's icon
  // color and its "+/-" amount) — kept as one list so a running balance and what's actually shown
  // on the row can never disagree about which direction a transaction moved.
  const DEBIT_TYPES = ['cash_collected', 'cash_collection', 'tds_deduction', 'withdrawal', 'platform_fee', 'commission', 'debit', 'penalty', 'credit_deduct'];
  const isTxnDebit = (txn) => DEBIT_TYPES.includes(txn.type) || (typeof txn.amount === 'number' && txn.amount < 0);

  // Cash earnings collected directly in hand were kept by the vendor and not added to wallet.credits
  const isCashUncreditedEarning = (txn) => {
    if (!txn || txn.type !== 'earnings_credit') return false;
    if (txn.metadata?.addedToWallet === false) return true;
    if (txn.metadata?.isCash === true && txn.metadata?.creditedTo !== 'worker') return true;
    const desc = (txn.description || '').toLowerCase();
    return desc.includes('not added to wallet') || desc.includes('collected in cash');
  };

  // Signed effect on wallet.credits, in Credits — same magnitude the row's amount column shows
  // (credit_* types are already in Credits; everything else is ₹, converted via toCredits).
  // Note: Direct cash earnings kept in hand, dues transactions (cash_collection, settlement),
  // and TDS ledger breakdowns do NOT change wallet.credits balance.
  const txnCreditDelta = (txn) => {
    if (!txn) return 0;
    if (isCashUncreditedEarning(txn)) return 0;
    if (['cash_collected', 'cash_collection', 'settlement', 'tds_deduction', 'booking_acceptance'].includes(txn.type)) {
      return 0;
    }
    const magnitude = txn.type.startsWith('credit_') ? creditsToUnit(Math.abs(txn.amount), realCreditRate) : toCredits(Math.abs(txn.amount));
    return isTxnDebit(txn) ? -magnitude : magnitude;
  };

  // Running Credits balance around each transaction. `transactions` is already sorted newest→oldest
  // and its newest entry is (at most) as new as the vendor's CURRENT wallet.credits, so walking it
  // backward from that real balance reconstructs an accurate balance-before/after for every loaded
  // row — even though the list itself may not go back to the very first transaction ever made.
  const txnBalances = React.useMemo(() => {
    const map = {};
    let running = creditsToUnit(Number(wallet.credits) || 0, realCreditRate);
    for (const txn of transactions) {
      const after = running;
      const before = after - txnCreditDelta(txn);
      map[txn._id] = { before, after };
      running = before;
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions, wallet.credits, creditRate]);

  const formatCredits = (n) => {
    const v = Number(n) || 0;
    return (Number.isInteger(v) ? v : parseFloat(v.toFixed(2))).toLocaleString();
  };

  const getTransactionIcon = (txn) => {
    if (isCashUncreditedEarning(txn)) {
      return <FiCheckCircle className="w-5 h-5 text-amber-600" />;
    }
    const isDebit = isTxnDebit(txn);
    const isIncentive = txn.type === 'credit';
    if (isIncentive) {
      return <FiAward className="w-5 h-5 text-green-600" />;
    }
    switch (txn.type) {
      case 'cash_collected':
      case 'cash_collection':
        return <FiArrowDown className="w-5 h-5 text-red-500" />;
      case 'earnings_credit':
      case 'refund':
      case 'credit_refund':
        return <FiArrowUp className="w-5 h-5 text-green-500" />;
      case 'settlement':
        return <FiArrowUp className="w-5 h-5 text-green-500" />;
      case 'withdrawal':
        return <FiArrowDown className="w-5 h-5 text-purple-500" />;
      case 'tds_deduction':
        return <FiAlertCircle className="w-5 h-5 text-amber-500" />;
      case 'platform_fee':
      case 'commission':
      case 'penalty':
      case 'debit':
        return <FiArrowDown className="w-5 h-5 text-red-500" />;
      case 'credit_purchase':
        return <FiPlusCircle className="w-5 h-5" style={{ color: themeColors.button }} />;
      case 'credit_deduct':
        return <FiClock className="w-5 h-5 text-orange-500" />;
      default:
        return isDebit ? <FiArrowDown className="w-5 h-5 text-red-500" /> : <FiArrowUp className="w-5 h-5 text-green-500" />;
    }
  };

  const getTransactionLabel = (txn) => {
    const isIncentive = txn.type === 'credit';
    if (isIncentive) {
      return 'Incentive / Bonus';
    }
    if (isCashUncreditedEarning(txn)) {
      return 'Cash Earnings (In Hand)';
    }
    switch (txn.type) {
      case 'cash_collected':
      case 'cash_collection':
        return 'COD Admin Due';
      case 'earnings_credit':
        return 'Earnings Credited';
      case 'settlement':
        return 'Settlement Received';
      case 'withdrawal':
        return 'Withdrawal Payout';
      case 'tds_deduction':
        return 'TDS Deduction';
      case 'platform_fee':
      case 'commission':
        return 'Platform Commission';
      case 'penalty':
        return 'Penalty Charged';
      case 'debit':
        return 'Amount Debited';
      case 'refund':
      case 'credit_refund':
        return 'Refund Credited';
      case 'credit_purchase':
        return 'Credits Purchased';
      case 'credit_deduct':
        return 'Lead Deduction';
      default:
        return txn.type;
    }
  };

  const formatDate = (dateStr) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  };

  return (
    <Div className="min-h-screen pb-24" style={{ background: themeColors.backgroundGradient }}>
      <Header title="Wallet" />

      <Main className="px-4 py-6 space-y-6">

        {loading ? (
          <Div className="space-y-4 animate-pulse">
            {/* Balance card skeleton */}
            <Div className="bg-white rounded-md p-4 shadow-2xs border border-gray-100">
              <Div className="h-3 w-32 bg-slate-100 rounded mb-3"></Div>
              <Div className="h-8 w-48 bg-slate-100 rounded mb-2"></Div>
              <Div className="flex gap-2 mt-4">
                <Div className="h-10 flex-1 bg-slate-100 rounded-md"></Div>
                <Div className="h-10 flex-1 bg-slate-100 rounded-md"></Div>
              </Div>
            </Div>
            {/* Chart skeleton */}
            <Div className="bg-white rounded-md p-4 shadow-2xs border border-gray-100">
              <Div className="h-3 w-40 bg-slate-100 rounded mb-4"></Div>
              <Div className="flex items-end justify-between h-28 px-2 gap-2">
                {[60, 80, 40, 90, 55, 70, 45].map((h, i) => (
                  <Div key={i} className="flex flex-col items-center gap-1 flex-1">
                    <Div className="w-full bg-slate-100 rounded-t-md" style={{ height: `${h}%` }}></Div>
                    <Div className="h-2 w-4 bg-slate-100 rounded"></Div>
                  </Div>
                ))}
              </Div>
            </Div>
            {/* Transaction list skeleton */}
            <Div className="bg-white rounded-md p-4 shadow-2xs border border-gray-100 space-y-3">
              <Div className="h-3 w-36 bg-slate-100 rounded mb-2"></Div>
              {[1, 2, 3].map(i => (
                <Div key={i} className="flex items-center gap-3 py-2">
                  <Div className="w-9 h-9 bg-slate-100 rounded-full"></Div>
                  <Div className="flex-1 space-y-2">
                    <Div className="h-3 w-28 bg-slate-100 rounded"></Div>
                    <Div className="h-2 w-20 bg-slate-100 rounded"></Div>
                  </Div>
                  <Div className="h-4 w-16 bg-slate-100 rounded"></Div>
                </Div>
              ))}
            </Div>
          </Div>
        ) : (<>

        {/* Earnings Chart Section */}
        <Div className="bg-white rounded-lg p-4 shadow-sm border border-gray-100">
          <Div className="flex justify-between items-start mb-4">
            <Div>
              <H2 className="text-gray-800 font-bold text-sm">This Week</H2>
              <P className="text-gray-400 text-[11px] mt-0.5">Earnings overview</P>
            </Div>
            <Div className="w-8 h-8 rounded-xl bg-gray-50 flex items-center justify-center text-gray-500 border border-gray-100">
              <SvgRoot className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <SvgRect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <SvgLine x1="16" y1="2" x2="16" y2="6" />
                <SvgLine x1="8" y1="2" x2="8" y2="6" />
                <SvgLine x1="3" y1="10" x2="21" y2="10" />
              </SvgRoot>
            </Div>
          </Div>

          {/* Weekly Bar Chart matching mockup */}
          <Div className="flex items-end justify-between h-28 mt-4 px-2">
            {barChartData.map((data, idx) => (
              <Div key={idx} className="flex flex-col items-center gap-1.5 h-full flex-1">
                <Div className="w-2.5 bg-gray-100 rounded-full relative group flex flex-col justify-end h-full">
                  <Div
                    className="w-full rounded-full transition-all duration-500"
                    style={{ height: data.height || '20%', backgroundColor: '#FF6A00' }}
                  ></Div>
                  {/* Tooltip */}
                  <Div className="opacity-0 absolute -top-8 left-1/2 -translate-x-1/2 bg-gray-800 text-white text-[10px] py-1 px-2 rounded font-bold transition-opacity whitespace-nowrap z-30">
                    {unitPrefix()}{toCredits(data.amount).toLocaleString()} {unitSuffix()}
                  </Div>
                </Div>
                <Span className="text-[10px] font-semibold text-gray-400 mt-1">{data.day}</Span>
              </Div>
            ))}
          </Div>
        </Div>

        {/* Frozen banner — only ever shown while an admin has actually frozen the wallet
            (wallet.isBlocked), so it disappears the moment they unfreeze it. */}
        {wallet.isBlocked && (
          <Div className="bg-red-50 border border-red-200 rounded-lg p-3.5 flex items-start gap-3">
            <Div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center shrink-0">
              <FiLock className="text-red-600 w-4 h-4" />
            </Div>
            <Div>
              <P className="text-red-700 font-bold text-xs">Wallet Frozen</P>
              <P className="text-red-600 text-[11px] mt-0.5 leading-snug">
                {wallet.blockReason || 'An admin has frozen your wallet.'} Withdrawals are disabled until it's unfrozen.
              </P>
            </Div>
          </Div>
        )}

        {/* Available Balance Card — real ₹ earnings from jobs (wallet.earnings) */}
        <Div className="bg-[#01245d] rounded-lg p-5 shadow-sm text-white relative overflow-hidden">
          {/* Faint Background Wave Decoration */}
          <Div className="absolute right-0 bottom-0 opacity-10 pointer-events-none">
            <SvgRoot className="w-32 h-32 text-white" viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="1">
              <SvgPath d="M0,50 Q25,70 50,50 T100,50" />
              <SvgPath d="M0,60 Q25,80 50,60 T100,60" />
            </SvgRoot>
          </Div>

          {/* Frozen lock overlay — a solid visual "this wallet is locked" cue right on the balance
              itself, not just a banner elsewhere on the page. */}
          {wallet.isBlocked && (
            <Div className="absolute inset-0 z-20 bg-[#01245d]/80 backdrop-blur-[1px] flex flex-col items-center justify-center gap-1.5">
              <Div className="w-11 h-11 rounded-full bg-white/10 flex items-center justify-center">
                <FiLock className="text-white w-5 h-5" />
              </Div>
              <P className="text-white font-bold text-xs">Wallet Locked</P>
            </Div>
          )}

          <Div className="flex justify-between items-center relative z-10 gap-3">
            <Div>
              <P className="text-gray-300 font-medium text-xs flex items-center gap-1.5">
                Available Balance
                {wallet.isBlocked && <FiLock className="w-3 h-3 text-red-300" />}
              </P>
              <Div className="flex items-baseline gap-1.5 mt-1.5">
                <H2 className="text-3xl font-black">{unitPrefix()}{displayCredits}</H2>
                <Span className="text-gray-300 font-medium text-sm">{unitSuffix()}</Span>
              </Div>
            </Div>
            <Img src="/assets/wallet_3d_icon.jpg" alt="Wallet" className="w-20 h-20 object-contain shrink-0" />
          </Div>

          <Div className="mt-5 flex gap-3 relative z-10">
            <Button
              onClick={() => navigate('/vendor/wallet/credit-history')}
              className={`${creditsEnabled() ? '' : 'hidden '}flex-1 text-white py-2.5 rounded-lg font-bold text-xs transition-transform active:scale-95 shadow-sm`}
              style={{ backgroundColor: '#FF6A00' }}
            >
              History
            </Button>
            <Button
              onClick={() => {
                if (wallet.isBlocked) {
                  toast.error('Your wallet is frozen — withdrawals are disabled until an admin unfreezes it.');
                  return;
                }
                navigate('/vendor/wallet/withdraw');
              }}
              disabled={wallet.isBlocked}
              className={`flex-1 text-white py-2.5 rounded-lg font-bold text-xs transition-transform shadow-sm flex items-center justify-center gap-1.5 ${
                wallet.isBlocked ? 'opacity-50 cursor-not-allowed' : 'active:scale-95'
              }`}
              style={{ backgroundColor: wallet.isBlocked ? '#8a8a8a' : '#FF6A00' }}
            >
              {wallet.isBlocked && <FiLock className="w-3 h-3" />}
              Withdrawal
            </Button>
          </Div>
        </Div>

        {/* Pending to Admin Card */}
        <Div className="bg-white rounded-lg p-4 shadow-sm border border-gray-100">
          <H2 className="text-gray-800 font-bold text-sm mb-3">Pending to Admin</H2>

          <Div className="bg-white rounded-lg p-3.5 border border-gray-100 flex items-center justify-between">
            <Div>
              <P className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">COD Dues</P>
              <Div className="flex items-baseline gap-1.5 mt-1">
                <H3 className="text-xl font-bold text-gray-800">{unitPrefix()}{toCredits(netDue).toLocaleString()}</H3>
                <Span className="text-xs font-semibold text-gray-500">{unitSuffix()}</Span>
              </Div>
            </Div>

            {netDue > 0 ? (
              <Button
                onClick={() => navigate('/vendor/wallet/settle')}
                className="px-4 py-2 text-white rounded-lg font-bold text-xs transition-transform active:scale-95"
                style={{ backgroundColor: '#FF6A00' }}
              >
                Pay Dues Now
              </Button>
            ) : (
              <Div className="flex items-center gap-1.5 text-emerald-600 bg-emerald-50/50 border border-emerald-100/50 px-3 py-1.5 rounded-lg text-xs font-semibold">
                <SvgRoot className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <SvgPath d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                  <SvgPolyline points="22 4 12 14.01 9 11.01" />
                </SvgRoot>
                No pending dues
              </Div>
            )}
          </Div>
        </Div>

        {/* Worker Payout Requests */}
        {workerWithdrawals.length > 0 && (
          <Div className="bg-white rounded-lg p-4 shadow-sm border border-gray-100">
            <H2 className="text-gray-800 font-bold text-sm mb-3 flex items-center gap-1.5">
              <FiUser className="text-indigo-500" /> Worker Payout Requests
            </H2>
            <Div className="space-y-2.5">
              {workerWithdrawals.map((w) => (
                <Div key={w._id} className="border border-gray-100 rounded-lg p-3">
                  <Div className="flex items-center justify-between mb-2">
                    <Div>
                      <P className="font-bold text-gray-900 text-sm">{w.workerId?.name || 'Worker'}</P>
                      <P className="text-[10px] text-gray-400">{formatDate(w.createdAt)}</P>
                    </Div>
                    <P className="text-lg font-black text-gray-900">₹{w.amount?.toLocaleString('en-IN')}</P>
                  </Div>
                  {w.bankDetails?.upiId && (
                    <P className="text-[10px] text-gray-500 mb-2">UPI: <Span className="font-semibold text-gray-700">{w.bankDetails.upiId}</Span></P>
                  )}
                  <Div className="flex gap-2">
                    <Button
                      onClick={() => handleApproveWithdrawal(w._id)}
                      disabled={processingWithdrawalId === w._id}
                      className="flex-1 py-2 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg font-bold text-xs flex items-center justify-center gap-1 transition-colors disabled:opacity-50"
                    >
                      <FiCheck className="w-3.5 h-3.5" /> Approve
                    </Button>
                    <Button
                      onClick={() => handleRejectWithdrawal(w._id)}
                      disabled={processingWithdrawalId === w._id}
                      className="flex-1 py-2 bg-red-50 border border-red-200 text-red-600 rounded-lg font-bold text-xs flex items-center justify-center gap-1 transition-colors disabled:opacity-50"
                    >
                      <FiX className="w-3.5 h-3.5" /> Reject
                    </Button>
                  </Div>
                </Div>
              ))}
            </Div>
          </Div>
        )}

        {/* Filter Buttons */}
        <Div className="flex gap-2 mb-3 overflow-x-auto pb-2 scrollbar-none">
          {[
            { id: 'all', label: 'All' },
            { id: 'cash_collected', label: 'Cash Collected' },
            { id: 'settlement', label: 'Settlements' },
            { id: 'withdrawal', label: 'Withdrawals' },
            { id: 'credits_history', label: creditsEnabled() ? 'Credits' : 'Credit log' },
          ].map((filterOption) => (
            <Button
              key={filterOption.id}
              onClick={() => setFilter(filterOption.id)}
              className={`px-4 py-1.5 rounded-lg font-bold text-xs whitespace-nowrap transition-all ${filter === filterOption.id
                ? 'text-white'
                : 'bg-white text-gray-700 border border-gray-100'
                }`}
              style={
                filter === filterOption.id
                  ? {
                    backgroundColor: '#01245d',
                    boxShadow: '0 2px 6px rgba(1, 36, 93, 0.3)',
                  }
                  : {
                    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.02)',
                  }
              }
            >
              {filterOption.label}
            </Button>
          ))}
        </Div>

        {/* Transactions/Ledger */}
        <Div>
          <H3 className="font-bold text-gray-800 text-sm mb-3">Transaction History</H3>
          {transactions.length === 0 ? (
            <Div className="bg-white rounded-md p-6 text-center shadow-2xs border border-gray-100">
              <FaRupeeSign className="w-12 h-12 mx-auto mb-3 text-gray-300" />
              <P className="text-gray-700 font-bold text-sm mb-1">No transactions yet</P>
              <P className="text-xs text-gray-500">Your ledger will appear here</P>
            </Div>
          ) : (
            <Div className="space-y-2.5">
              {transactions.map((txn) => {
                const isDebit = isTxnDebit(txn);
                const isIncentive = txn.type === 'credit';
                return (
                  <Div
                    key={txn._id}
                    onClick={() => setExpandedTxn(expandedTxn === txn._id ? null : txn._id)}
                    className="bg-white rounded-md p-3.5 shadow-2xs border-l-4 cursor-pointer transition-colors"
                    style={{
                      borderLeftColor:
                        isCashUncreditedEarning(txn) ? '#F59E0B' :
                          isDebit ? '#DC2626' :
                            isIncentive ? '#10B981' :
                              txn.type === 'settlement' ? '#10B981' :
                                txn.type === 'withdrawal' ? '#8B5CF6' :
                                  txn.type === 'tds_deduction' ? '#F59E0B' : '#10B981'
                    }}
                  >
                    <Div className="flex items-center gap-3">
                      <Div
                        className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 border"
                        style={{
                          backgroundColor:
                            isCashUncreditedEarning(txn) ? '#FEF3C7' :
                              ['cash_collected', 'cash_collection', 'debit', 'penalty'].includes(txn.type) ? '#FEE2E2' :
                                isIncentive || txn.type === 'settlement' || txn.type === 'earnings_credit' || txn.type === 'refund' || txn.type === 'credit_refund' ? '#D1FAE5' :
                                  txn.type === 'withdrawal' ? '#EDE9FE' :
                                    txn.type === 'tds_deduction' ? '#FEF3C7' :
                                      txn.type === 'platform_fee' || txn.type === 'commission' ? '#FFF1F2' :
                                        txn.type === 'credit_purchase' ? `${themeColors.button}14` : '#FFEDD5',
                          borderColor:
                            isCashUncreditedEarning(txn) ? '#FDE68A' :
                              txn.type === 'credit_purchase' ? `${themeColors.button}30` : 'transparent'
                        }}
                      >
                        {getTransactionIcon(txn)}
                      </Div>

                      <Div className="flex-1 min-w-0">
                        <Div className="flex items-center justify-between mb-0.5">
                          <P className="font-bold text-gray-900 text-xs">
                            {getTransactionLabel(txn)}
                          </P>
                          {isCashUncreditedEarning(txn) ? (
                            <Div className="text-right flex-shrink-0 ml-2">
                              <P className="text-sm font-bold text-amber-700 whitespace-nowrap">
                                {unitPrefix()}{toCredits(Math.abs(txn.amount)).toLocaleString()} <Span className="text-[10px]">{unitSuffix()}</Span>
                              </P>
                              <Span className="text-[10px] text-amber-600 font-medium block leading-tight">Cash (In Hand)</Span>
                            </Div>
                          ) : (
                            <P className={`text-base font-bold whitespace-nowrap flex-shrink-0 ml-2 text-right ${isDebit ? 'text-red-600' : 'text-green-600'}`}>
                              {isDebit ? '-' : '+'}
                              {txn.type.startsWith('credit_')
                                ? <>{unitPrefix()}{creditsToUnit(Math.abs(txn.amount), realCreditRate).toLocaleString()} <Span className="text-[10px]">{unitSuffix()}</Span></>
                                : <>{unitPrefix()}{toCredits(Math.abs(txn.amount)).toLocaleString()} <Span className="text-[10px]">{unitSuffix()}</Span></>}
                            </P>
                          )}
                        </Div>

                        <P className="text-[11px] text-gray-600 truncate mb-1">{txn.description}</P>

                        {txn.workerId && (
                          <P className="text-[10px] text-indigo-600 font-semibold mb-1 flex items-center gap-1">
                            <FiUser className="w-3 h-3" /> {txn.workerId.name || 'Worker'}
                          </P>
                        )}

                        <Div className="flex items-center gap-2">
                          <Span className="text-[10px] text-gray-400">{formatDate(txn.createdAt)}</Span>
                          <Span className={`text-[10px] font-bold px-1.5 py-0.2 rounded-md ${txn.status === 'completed' ? 'bg-green-100 text-green-700' :
                            txn.status === 'pending' ? 'bg-orange-100 text-orange-700' : 'bg-gray-100 text-gray-600'
                            }`}>
                            {txn.status}
                          </Span>
                        </Div>
                      </Div>
                      <Div className="text-gray-400">
                        {expandedTxn === txn._id ? <FiChevronUp /> : <FiChevronDown />}
                      </Div>
                    </Div>

                    {/* Expanded Content */}
                    {expandedTxn === txn._id && (
                      <Div className="mt-3 pt-3 border-t border-gray-100 space-y-2">
                        {/* Wallet balance around this entry — reconstructed client-side by walking the
                            loaded, newest-first transaction list backward from the vendor's real current
                            balance (see txnBalances above). Answers "how much did I have before/after
                            this" for every row, not just ones with a booking attached. */}
                        {txnBalances[txn._id] && (
                          <Div className="bg-gray-50 rounded-md p-2.5 space-y-1.5 text-xs">
                            <Div className="flex items-center justify-between">
                              <Div>
                                <Span className="text-gray-500">Balance Before</Span>
                                <P className="font-bold text-gray-900">{unitPrefix()}{formatCredits(txnBalances[txn._id].before)} {unitSuffix()}</P>
                              </Div>
                              <FiArrowRight className="w-3.5 h-3.5 text-gray-300 shrink-0" />
                              <Div className="text-right">
                                <Span className="text-gray-500">Balance After</Span>
                                <P className="font-bold text-gray-900">{unitPrefix()}{formatCredits(txnBalances[txn._id].after)} {unitSuffix()}</P>
                              </Div>
                            </Div>
                            {isCashUncreditedEarning(txn) && (
                              <P className="text-[10px] text-amber-700 font-medium text-center pt-1 border-t border-gray-200">
                                Direct cash collection — kept in hand, wallet balance remained unchanged.
                              </P>
                            )}
                          </Div>
                        )}
                        {/* Cash Collection Split — this is exactly the number vendors keep asking
                            "how much did I actually get from this cash?" about. The backend already
                            stores this breakdown in metadata (see commissionService.js#
                            processBookingCompletion's cash_collection Transaction.create) but it was
                            never rendered here, so a vendor could only see the raw ₹298 they
                            physically collected with no visible link to their own ₹153.3 share or
                            admin's ₹144.7 (GST-inclusive) share of it. adminDue is computed as
                            amount - vendorShare (never from metadata.adminMarginGross directly) so it
                            always reconciles exactly with the "Earnings Credited" row above it,
                            regardless of how admin's own margin/GST/commission internally split. */}
                        {(txn.type === 'cash_collected' || txn.type === 'cash_collection') && (txn.metadata?.vendorShare !== undefined || txn.metadata?.totalCashCollected !== undefined) && (
                          <>
                            <P className="text-[10px] font-bold text-gray-800 uppercase tracking-wider mb-1">Cash Collection Split</P>
                            <Div className="bg-gray-50 rounded-md p-2.5 space-y-1.5">
                              <Div className="flex justify-between text-xs">
                                <Span className="text-gray-500">Total Cash Collected</Span>
                                <Span className="font-bold text-gray-900">
                                  {unitPrefix()}{toCredits(Number(txn.metadata?.totalCashCollected || (txn.metadata?.adminDue ? Number(txn.metadata.adminDue) + Number(txn.metadata?.vendorShare || 0) : Math.abs(txn.amount)))).toLocaleString()} {unitSuffix()}
                                </Span>
                              </Div>
                              <Div className="flex justify-between text-xs">
                                <Span className="text-gray-500">Your Earning (kept)</Span>
                                <Span className="font-bold text-green-600">{unitPrefix()}{toCredits(Number(txn.metadata?.vendorShare || 0)).toLocaleString()} {unitSuffix()}</Span>
                              </Div>
                              <Div className="flex justify-between text-xs pt-1.5 border-t border-gray-200">
                                <Span className="text-gray-500">Admin Due (incl. GST)</Span>
                                <Span className="font-bold text-red-600">
                                  {unitPrefix()}{toCredits(Number(txn.metadata?.adminDue !== undefined ? txn.metadata.adminDue : (txn.metadata?.totalCashCollected ? Math.abs(txn.amount) : Math.max(0, Math.abs(txn.amount) - Number(txn.metadata?.vendorShare || 0))))).toLocaleString()} {unitSuffix()}
                                </Span>
                              </Div>
                              {txn.metadata?.adminMarginGst !== undefined && (
                                <P className="text-[10px] text-gray-400">Includes {unitPrefix()}{toCredits(Number(txn.metadata.adminMarginGst)).toLocaleString()} {unitSuffix()} GST on admin's margin.</P>
                              )}
                            </Div>
                          </>
                        )}
                        {txn.bookingId ? (
                          <>
                            <P className="text-[10px] font-bold text-gray-800 uppercase tracking-wider mb-1">Booking Details</P>
                            <Div className="bg-gray-50 rounded-md p-2.5 space-y-1">
                              <P className="text-xs"><Span className="text-gray-500">Booking ID:</Span> <Span className="font-semibold text-gray-900">{txn.bookingId.bookingNumber}</Span></P>
                              <P className="text-xs"><Span className="text-gray-500">Service:</Span> <Span className="font-semibold text-gray-900">{txn.bookingId.serviceName}</Span></P>
                              {txn.bookingId.scheduledDate && (
                                <P className="text-xs"><Span className="text-gray-500">Scheduled Date:</Span> <Span className="font-semibold text-gray-900">{formatDate(txn.bookingId.scheduledDate)}</Span></P>
                              )}
                              {txn.workerId && (
                                <P className="text-xs"><Span className="text-gray-500">Done by Worker:</Span> <Span className="font-semibold text-indigo-700">{txn.workerId.name || 'Worker'}</Span></P>
                              )}
                            </Div>
                          </>
                        ) : (
                          <>
                            <P className="text-[10px] font-bold text-gray-800 uppercase tracking-wider mb-1">Transaction Details</P>
                            <Div className="bg-gray-50 rounded-md p-2.5 space-y-1">
                              <P className="text-xs"><Span className="text-gray-500">Type:</Span> <Span className="font-semibold text-gray-900">{getTransactionLabel(txn)}</Span></P>
                              <P className="text-xs"><Span className="text-gray-500">Amount:</Span> <Span className="font-semibold text-gray-900">{formatUnit(txn.type.startsWith('credit_') ? creditsToUnit(Math.abs(txn.amount), realCreditRate) : toCredits(Math.abs(txn.amount)))}</Span></P>
                              {txn.description && <P className="text-xs"><Span className="text-gray-500">Description:</Span> <Span className="font-semibold text-gray-900">{txn.description}</Span></P>}
                              <P className="text-xs"><Span className="text-gray-500">Date:</Span> <Span className="font-semibold text-gray-900">{formatDate(txn.createdAt)}</Span></P>
                              <P className="text-xs"><Span className="text-gray-500">Status:</Span> <Span className={`font-semibold ${txn.status === 'completed' ? 'text-green-700' : txn.status === 'pending' ? 'text-orange-700' : 'text-gray-700'}`}>{txn.status}</Span></P>
                            </Div>
                          </>
                        )}
                      </Div>
                    )}
                  </Div>
                );
              })}
            </Div>
          )}
        </Div>

        </>)}

      </Main>
      <BottomNav />
    </Div>
  );
};

export default Wallet;
