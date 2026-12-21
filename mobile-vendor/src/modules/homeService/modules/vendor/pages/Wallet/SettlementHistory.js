import { document } from "@/dom/browser";
import { Button, Div, Main, P, Span, Strong } from "@/dom/elements";
import { creditsEnabled, unitPrefix, unitSuffix } from "@/modules/homeService/lib/creditUnit";
import React, { useState, useEffect, useLayoutEffect } from 'react';
import { useNavigate } from "@/modules/homeService/lib/router";
import { FiClock, FiCheck, FiX, FiChevronRight, FiFileText } from "@/dom/react-icons";
import { vendorTheme as themeColors } from "@/modules/homeService/theme";
import Header from "@/modules/homeService/modules/vendor/components/layout/Header";
import BottomNav from "@/modules/homeService/modules/vendor/components/layout/BottomNav";
import vendorWalletService from "@/modules/homeService/services/vendorWalletService";
import { toast } from "@/dom/toast";

const SettlementHistory = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [settlements, setSettlements] = useState([]);
  const [creditRate, setCreditRate] = useState(10);
  const [filter, setFilter] = useState('all');

  useLayoutEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const root = document.getElementById('root');
    const bgStyle = themeColors.backgroundGradient;

    if (html) html.style.background = bgStyle;
    if (body) body.style.background = bgStyle;
    if (root) root.style.background = bgStyle;

    return () => {
      if (html) html.style.background = '';
      if (body) body.style.background = '';
      if (root) root.style.background = '';
    };
  }, []);

  useEffect(() => {
    vendorWalletService.getWallet().then(wRes => {
      if (wRes?.success && wRes.data?.creditRate) {
        setCreditRate(wRes.data.creditRate);
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    loadSettlements();
  }, [filter]);

  const loadSettlements = async () => {
    try {
      setLoading(true);
      const params = filter !== 'all' ? { status: filter } : {};
      const res = await vendorWalletService.getSettlements(params);
      if (res.success) {
        setSettlements(res.data || []);
      }
    } catch (error) {
      toast.error('Failed to load settlements');
    } finally {
      setLoading(false);
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'pending':
        return <FiClock className="w-5 h-5 text-orange-500" />;
      case 'approved':
        return <FiCheck className="w-5 h-5 text-green-500" />;
      case 'rejected':
        return <FiX className="w-5 h-5 text-red-500" />;
      default:
        return <FiFileText className="w-5 h-5 text-gray-500" />;
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'pending':
        return { bg: 'bg-orange-100', text: 'text-orange-700', border: 'border-orange-200' };
      case 'approved':
        return { bg: 'bg-green-100', text: 'text-green-700', border: 'border-green-200' };
      case 'rejected':
        return { bg: 'bg-red-100', text: 'text-red-700', border: 'border-red-200' };
      default:
        return { bg: 'bg-gray-100', text: 'text-gray-700', border: 'border-gray-200' };
    }
  };

  const formatDate = (dateStr) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <Div className="min-h-screen pb-24" style={{ background: themeColors.backgroundGradient }}>
      <Header
        title="Settlement History"
        showBack={true}
        onBack={() => navigate('/vendor/wallet')}
      />

      <Main className="px-4 py-6">
        {/* Filter Tabs */}
        <Div className="flex gap-2 mb-6 overflow-x-auto pb-2 scrollbar-hide">
          {[
            { id: 'all', label: 'All' },
            { id: 'pending', label: 'Pending' },
            { id: 'approved', label: 'Approved' },
            { id: 'rejected', label: 'Rejected' },
          ].map(option => (
            <Button
              key={option.id}
              onClick={() => setFilter(option.id)}
              className={`px-4 py-2 rounded-full font-semibold text-sm whitespace-nowrap transition-all ${filter === option.id
                ? 'text-white'
                : 'bg-white text-gray-700'
                }`}
              style={
                filter === option.id
                  ? {
                    background: themeColors.button,
                    boxShadow: `0 2px 8px ${themeColors.button}40`,
                  }
                  : {
                    boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)',
                  }
              }
            >
              {option.label}
            </Button>
          ))}
        </Div>

        {/* Settlements List */}
        {loading ? (
          <Div className="flex justify-center py-12">
            <Div className="w-10 h-10 border-4 border-t-transparent rounded-full animate-spin" style={{ borderColor: `${themeColors.button} transparent ${themeColors.button} ${themeColors.button}` }}></Div>
          </Div>
        ) : settlements.length === 0 ? (
          <Div className="bg-white rounded-2xl p-8 text-center shadow-md">
            <FiFileText className="w-16 h-16 mx-auto mb-4 text-gray-300" />
            <P className="text-gray-600 font-semibold mb-2">No settlements found</P>
            <P className="text-sm text-gray-500">Your settlement history will appear here</P>
          </Div>
        ) : (
          <Div className="space-y-4">
            {settlements.map((settlement) => {
              const statusColors = getStatusColor(settlement.status);
              const creditsVal = !creditsEnabled()
                ? Number(settlement.amount) || 0
                : (settlement.credits !== undefined && settlement.credits !== null && settlement.credits > 0
                  ? settlement.credits
                  : (settlement.amount / creditRate));
              const displayCredits = Number.isInteger(creditsVal) ? creditsVal : parseFloat(creditsVal.toFixed(2));
              return (
                <Div
                  key={settlement._id}
                  className={`bg-white rounded-2xl p-4 shadow-md border-l-4`}
                  style={{
                    borderLeftColor: settlement.status === 'pending' ? '#F97316' :
                      settlement.status === 'approved' ? '#10B981' : '#EF4444'
                  }}
                >
                  <Div className="flex items-start gap-3">
                    {/* Icon */}
                    <Div className={`w-12 h-12 rounded-xl flex items-center justify-center ${statusColors.bg}`}>
                      {getStatusIcon(settlement.status)}
                    </Div>

                    {/* Content */}
                    <Div className="flex-1 min-w-0">
                      <Div className="flex items-center justify-between mb-1">
                        <Div className="flex items-baseline gap-1.5">
                          <P className="font-bold text-gray-900 text-base">
                            {unitPrefix()}{displayCredits.toLocaleString()}
                          </P>
                          <Span className="text-xs font-semibold text-gray-500">{unitSuffix()}</Span>
                          <Span className={`text-xs text-gray-400 font-normal ${creditsEnabled() ? '' : 'hidden'}`}>
                            (₹{settlement.amount?.toLocaleString()})
                          </Span>
                        </Div>
                        <Span className={`text-xs font-bold px-2 py-1 rounded-full ${statusColors.bg} ${statusColors.text}`}>
                          {settlement.status.toUpperCase()}
                        </Span>
                      </Div>

                      <P className="text-xs text-gray-600 mb-1">
                        Via {settlement.paymentMethod === 'upi' ? 'UPI' : 'Bank Transfer'}
                        {settlement.paymentReference && ` • Ref: ${settlement.paymentReference}`}
                      </P>

                      <P className="text-xs text-gray-400">{formatDate(settlement.createdAt)}</P>

                      {settlement.status === 'rejected' && settlement.rejectionReason && (
                        <Div className="mt-2 p-2 bg-red-50 rounded-lg">
                          <P className="text-xs text-red-600">
                            <Strong>Reason:</Strong> {settlement.rejectionReason}
                          </P>
                        </Div>
                      )}

                      {settlement.adminNotes && (
                        <Div className="mt-2 p-2 bg-gray-50 rounded-lg">
                          <P className="text-xs text-gray-600">
                            <Strong>Admin Note:</Strong> {settlement.adminNotes}
                          </P>
                        </Div>
                      )}
                    </Div>
                  </Div>
                </Div>
              );
            })}
          </Div>
        )}
      </Main>

      <BottomNav />
    </Div>
  );
};

export default SettlementHistory;
