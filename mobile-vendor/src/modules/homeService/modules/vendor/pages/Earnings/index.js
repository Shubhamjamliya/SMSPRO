import { document } from "@/dom/browser";
import { Button, Div, H3, Main, P } from "@/dom/elements";
import { SvgDefs, SvgLinearGradient, SvgStop } from "@/dom/media";
import { Option, Select } from "@/dom/forms";
import React, { useState, useEffect, useLayoutEffect } from 'react';
import { useNavigate } from "@/modules/homeService/lib/router";
import { FiTrendingUp, FiCalendar, FiArrowRight, FiGift, FiAlertCircle, FiPieChart } from "@/dom/react-icons";
import { FaWallet, FaRupeeSign } from "@/dom/react-icons";
import { vendorTheme as themeColors } from "@/modules/homeService/theme";
import Header from "@/modules/homeService/modules/vendor/components/layout/Header";
import BottomNav from "@/modules/homeService/modules/vendor/components/layout/BottomNav";
import { getEarningsOverview } from "@/modules/homeService/modules/vendor/services/earningsService";
import LogoLoader from "@/modules/homeService/components/common/LogoLoader";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "@/dom/charts";

const Earnings = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [period, setPeriod] = useState('monthly'); // for chart: daily, weekly, monthly
  const [filter, setFilter] = useState('all'); // for history and breakdown: all, today, week, month

  const [earningsData, setEarningsData] = useState({
    totals: { total: 0, today: 0, week: 0, month: 0 },
    breakdown: { totalEarnings: 0, totalDeductions: 0, totalBonuses: 0 },
    chartData: [],
    history: []
  });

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

  const fetchEarnings = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await getEarningsOverview({ period, filter });
      if (res.success) {
        setEarningsData(res.data);
      } else {
        setError(res.message || 'Failed to load earnings data');
      }
    } catch (err) {
      console.error('Fetch earnings error:', err);
      setError('An error occurred while fetching earnings data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEarnings();
  }, [period, filter]);

  // Format date for chart X-axis
  const formatXAxis = (tickItem) => {
    if (!tickItem) return '';
    const parts = tickItem.split('-');
    if (period === 'daily' && parts.length === 3) {
      return `${parts[2]}/${parts[1]}`; // DD/MM
    }
    if (period === 'weekly') {
      return `W${parts[1]}`;
    }
    if (period === 'monthly' && parts.length >= 2) {
      const date = new Date(parts[0], parseInt(parts[1]) - 1, 1);
      return date.toLocaleString('default', { month: 'short' });
    }
    return tickItem;
  };

  if (loading && !earningsData.chartData.length) {
    return <LogoLoader />;
  }

  const { totals, breakdown, chartData, history } = earningsData;

  return (
    <Div className="min-h-screen pb-24" style={{ background: themeColors.backgroundGradient }}>
      <Header title="Earnings Analytics" />

      <Main className="px-3.5 py-4 space-y-4">

        {error && (
          <Div className="bg-red-50 border border-red-200 text-red-600 px-3.5 py-2.5 rounded-md text-xs font-bold">
            {error}
          </Div>
        )}

        {/* Top Totals Grid */}
        <Div className="grid grid-cols-2 gap-2.5">
          <Div className="bg-white/90 backdrop-blur-md rounded-md p-2.5 border border-gray-100 shadow-2xs relative overflow-hidden group">
            <Div className="absolute top-0 right-0 w-16 h-16 bg-teal-500 rounded-full mix-blend-multiply filter blur-2xl opacity-10 transition-opacity"></Div>
            <Div className="flex items-center gap-1.5 mb-1">
              <Div className="p-1 bg-teal-50 rounded-md text-teal-600">
                <FiCalendar className="w-3.5 h-3.5" />
              </Div>
              <P className="text-[9px] font-bold uppercase tracking-wider text-gray-500">Today</P>
            </Div>
            <P className="text-base font-bold text-gray-900">₹{totals.today.toLocaleString()}</P>
          </Div>

          <Div className="bg-white/90 backdrop-blur-md rounded-md p-2.5 border border-gray-100 shadow-2xs relative overflow-hidden group">
             <Div className="absolute top-0 right-0 w-16 h-16 bg-orange-500 rounded-full mix-blend-multiply filter blur-2xl opacity-10 transition-opacity"></Div>
            <Div className="flex items-center gap-1.5 mb-1">
              <Div className="p-1 bg-orange-50 rounded-md text-orange-600">
                <FiTrendingUp className="w-3.5 h-3.5" />
              </Div>
              <P className="text-[9px] font-bold uppercase tracking-wider text-gray-500">This Week</P>
            </Div>
            <P className="text-base font-bold text-gray-900">₹{totals.week.toLocaleString()}</P>
          </Div>

          <Div className="bg-white/90 backdrop-blur-md rounded-md p-2.5 border border-gray-100 shadow-2xs relative overflow-hidden group">
             <Div className="absolute top-0 right-0 w-16 h-16 bg-purple-500 rounded-full mix-blend-multiply filter blur-2xl opacity-10 transition-opacity"></Div>
            <Div className="flex items-center gap-1.5 mb-1">
              <Div className="p-1 bg-purple-50 rounded-md text-purple-600">
                <FiPieChart className="w-3.5 h-3.5" />
              </Div>
              <P className="text-[9px] font-bold uppercase tracking-wider text-gray-500">This Month</P>
            </Div>
            <P className="text-base font-bold text-gray-900">₹{totals.month.toLocaleString()}</P>
          </Div>

          <Div className="bg-white/90 backdrop-blur-md rounded-md p-2.5 border border-gray-100 shadow-2xs relative overflow-hidden group">
            <Div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500 rounded-full mix-blend-multiply filter blur-2xl opacity-10 transition-opacity"></Div>
            <Div className="flex items-center gap-1.5 mb-1">
              <Div className="p-1 bg-indigo-50 rounded-md text-indigo-600">
                <FaWallet className="w-3.5 h-3.5" />
              </Div>
              <P className="text-[9px] font-bold uppercase tracking-wider text-gray-500">All Time</P>
            </Div>
            <P className="text-base font-bold text-gray-900">₹{totals.total.toLocaleString()}</P>
          </Div>
        </Div>

        {/* Charts Section */}
        <Div className="bg-white rounded-md p-4 shadow-2xs border border-gray-100">
          <Div className="flex items-center justify-between mb-3 gap-2">
            <H3 className="text-xs font-bold text-gray-800 uppercase tracking-wider">Revenue Growth</H3>
            <Div className="flex bg-gray-100 rounded-md p-0.5 shrink-0">
              {['daily', 'weekly', 'monthly'].map(p => (
                <Button
                  key={p}
                  onClick={() => setPeriod(p)}
                  className={`px-2 py-1 text-[8.5px] font-bold uppercase rounded-md transition-all ${
                    period === p ? 'bg-white text-[#00a6a6] shadow-2xs' : 'text-gray-500'
                  }`}
                >
                  {p}
                </Button>
              ))}
            </Div>
          </Div>

          <Div className="h-44 w-full">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 5, right: 0, left: -20, bottom: 0 }}>
                  <SvgDefs>
                    <SvgLinearGradient id="colorAmount" x1="0" y1="0" x2="0" y2="1">
                      <SvgStop offset="5%" stopColor="#00a6a6" stopOpacity={0.3}/>
                      <SvgStop offset="95%" stopColor="#00a6a6" stopOpacity={0}/>
                    </SvgLinearGradient>
                  </SvgDefs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                  <XAxis dataKey="date" tickFormatter={formatXAxis} axisLine={false} tickLine={false} tick={{ fontSize: 9, fill: '#6B7280' }} dy={8} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 9, fill: '#6B7280' }} />
                  <Tooltip
                    contentStyle={{ borderRadius: '6px', border: 'none', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}
                    itemStyle={{ color: '#00a6a6', fontWeight: 'bold' }}
                    labelStyle={{ color: '#6B7280', fontSize: '11px', marginBottom: '2px' }}
                    formatter={(value) => [`₹${value}`, 'Revenue']}
                  />
                  <Area type="monotone" dataKey="amount" stroke="#00a6a6" strokeWidth={2.5} fillOpacity={1} fill="url(#colorAmount)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
               <Div className="h-full flex items-center justify-center text-gray-400 text-xs font-medium">
                 No chart data available
               </Div>
            )}
          </Div>
        </Div>

        {/* Breakdown Section */}
        <Div>
          <Div className="flex items-center justify-between mb-3">
            <H3 className="text-xs font-bold text-gray-800 uppercase tracking-widest px-1">Breakdown</H3>
            <Select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="bg-transparent text-xs font-bold text-teal-600 outline-none cursor-pointer"
            >
              <Option value="all">All Time</Option>
              <Option value="today">Today</Option>
              <Option value="week">This Week</Option>
              <Option value="month">This Month</Option>
            </Select>
          </Div>

          <Div className="grid grid-cols-1 gap-2.5">
            <Div className="bg-green-50 rounded-md p-3 flex items-center justify-between border border-green-100 shadow-2xs">
              <Div className="flex items-center gap-2.5">
                <Div className="w-8 h-8 rounded-md bg-green-100 flex items-center justify-center text-green-600">
                  <FaRupeeSign className="w-4 h-4" />
                </Div>
                <Div>
                  <P className="text-[9px] font-bold uppercase text-green-700 opacity-70">Earnings</P>
                  <P className="text-base font-bold text-green-700">+₹{breakdown.totalEarnings.toLocaleString()}</P>
                </Div>
              </Div>
            </Div>

            <Div className="bg-amber-50 rounded-md p-3 flex items-center justify-between border border-amber-100 shadow-2xs">
              <Div className="flex items-center gap-2.5">
                <Div className="w-8 h-8 rounded-md bg-amber-100 flex items-center justify-center text-amber-600">
                  <FiGift className="w-4 h-4" />
                </Div>
                <Div>
                  <P className="text-[9px] font-bold uppercase text-amber-700 opacity-70">Bonuses</P>
                  <P className="text-base font-bold text-amber-700">+₹{breakdown.totalBonuses.toLocaleString()}</P>
                </Div>
              </Div>
            </Div>

            <Div className="bg-red-50 rounded-md p-3 flex items-center justify-between border border-red-100 shadow-2xs">
              <Div className="flex items-center gap-2.5">
                <Div className="w-8 h-8 rounded-md bg-red-100 flex items-center justify-center text-red-600">
                  <FiAlertCircle className="w-4 h-4" />
                </Div>
                <Div>
                  <P className="text-[9px] font-bold uppercase text-red-700 opacity-70">Deductions</P>
                  <P className="text-base font-bold text-red-700">-₹{breakdown.totalDeductions.toLocaleString()}</P>
                </Div>
              </Div>
            </Div>
          </Div>
        </Div>

        {/* Recent Transactions List */}
        <Div>
           <Div className="flex items-center justify-between mb-3 px-1">
            <H3 className="text-xs font-bold text-gray-800 uppercase tracking-widest">Recent Activity</H3>
            <Button onClick={() => navigate('/vendor/wallet')} className="text-xs font-bold text-teal-600">View Wallet</Button>
          </Div>

          <Div className="space-y-2.5">
            {history.length === 0 ? (
              <Div className="bg-white rounded-md p-6 text-center border border-gray-100 shadow-2xs">
                <P className="text-xs font-medium text-gray-500">No recent transactions found.</P>
              </Div>
            ) : (
              history.slice(0, 5).map((item) => (
                <Div key={item.id} className="bg-white rounded-md p-3 shadow-2xs border border-gray-100 flex items-center justify-between">
                  <Div className="flex items-center gap-2.5">
                    <Div className={`w-8 h-8 rounded-full flex items-center justify-center ${item.isDeduction ? 'bg-red-50 text-red-500' : 'bg-green-50 text-green-500'}`}>
                      {item.isDeduction ? <FiTrendingUp className="w-3.5 h-3.5 rotate-180" /> : <FiTrendingUp className="w-3.5 h-3.5" />}
                    </Div>
                    <Div>
                      <P className="text-xs font-bold text-gray-800 capitalize">{item.description || item.type.replace('_', ' ')}</P>
                      <P className="text-[9px] font-medium text-gray-400">
                        {new Date(item.date).toLocaleDateString()} • {new Date(item.date).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                      </P>
                    </Div>
                  </Div>
                  <Div className="text-right">
                    <P className={`text-sm font-bold ${item.isDeduction ? 'text-red-500' : 'text-green-500'}`}>
                      {item.isDeduction ? '-' : '+'}₹{item.amount.toLocaleString()}
                    </P>
                  </Div>
                </Div>
              ))
            )}
          </Div>
        </Div>
      </Main>

      <BottomNav />
    </Div>
  );
};

export default Earnings;
