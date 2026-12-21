import { document } from "@/dom/browser";
import { Button, Div, H2, H3, H4, Main, P, Span } from "@/dom/elements";
import { Img } from "@/dom/media";
import React, { useState, useEffect, useLayoutEffect } from 'react';
import { useNavigate } from "@/modules/homeService/lib/router";
import { FiBriefcase, FiStar, FiCheckCircle, FiChevronRight, FiInfo, FiActivity } from "@/dom/react-icons";
import { motion, AnimatePresence } from "@/dom/motion";
import { vendorTheme as themeColors } from "@/modules/homeService/theme";
import Header from "@/modules/homeService/modules/vendor/components/layout/Header";
import BottomNav from "@/modules/homeService/modules/vendor/components/layout/BottomNav";
import vendorService from "@/modules/homeService/modules/vendor/services/vendorService";
import { vendorAuthService } from "@/modules/homeService/services/authService";
import LogoLoader from "@/modules/homeService/components/common/LogoLoader";

import { hsLocal } from "@/modules/homeService/lib/storage";

const MyServices = () => {
  const navigate = useNavigate();
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('all');
  const [overallRating, setOverallRating] = useState(() => {
    const stored = JSON.parse(hsLocal.getItem('vendorData') || '{}');
    return stored.rating || 0;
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

  useEffect(() => {
    const loadServices = async () => {
      try {
        setLoading(true);
        const [servicesRes, profileRes] = await Promise.allSettled([
          vendorService.getMyServices(),
          vendorAuthService.getProfile()
        ]);

        if (servicesRes.status === 'fulfilled' && servicesRes.value?.success) {
          setServices(servicesRes.value.data || []);
        }

        if (profileRes.status === 'fulfilled' && profileRes.value?.success) {
          const ratingVal = profileRes.value.vendor?.rating ?? 0;
          setOverallRating(ratingVal);
        }
      } catch (error) {
        console.error('Error loading services:', error);
      } finally {
        setLoading(false);
      }
    };

    loadServices();
  }, []);

  return (
    <Div className="min-h-screen pb-24" style={{ background: themeColors.backgroundGradient }}>
      <Header title="My Services" showBack={true} />

      <Main className="px-3.5 py-4 max-w-lg mx-auto">
        {/* Stats Header */}
        <Div className="grid grid-cols-2 gap-2.5 mb-3">
          <Div className="bg-white rounded-md p-2.5 border border-gray-100 shadow-2xs">
            <P className="text-[9px] font-bold uppercase tracking-widest text-gray-400 mb-0.5">Total Expertise</P>
            <Div className="flex items-center gap-2">
              <Span className="text-lg font-bold text-gray-900">{services.length}</Span>
              <Span
                className="text-[9px] font-bold px-1.5 py-0.5 rounded-md"
                style={{
                  backgroundColor: `${themeColors.button}15`,
                  color: themeColors.button
                }}
              >
                Categories
              </Span>
            </Div>
          </Div>
          <Div
            onClick={() => navigate('/vendor/my-ratings')}
            className="bg-white rounded-md p-2.5 border border-gray-100 shadow-2xs cursor-pointer transition-all active:scale-95"
          >
            <P className="text-[9px] font-bold uppercase tracking-widest text-gray-400 mb-0.5">Overall Rating</P>
            <Div className="flex items-center gap-1.5">
              <Span className="text-lg font-bold text-gray-900">
                {Number(overallRating || 0).toFixed(1)}
              </Span>
              <FiStar className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
            </Div>
          </Div>
        </Div>

        {/* Section Title */}
        <Div className="flex items-center justify-between mb-3 px-1">
          <Div className="flex items-center gap-2">
            <Div className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-pulse"></Div>
            <H2 className="text-[9px] font-bold uppercase tracking-[0.2em] text-gray-400">Authorized Portfolios</H2>
          </Div>
        </Div>

        {/* Services List */}
        {loading ? (
          <Div className="flex flex-col items-center justify-center py-16">
            <Div className="w-10 h-10 border-4 border-t-transparent rounded-full animate-spin mb-3" style={{ borderColor: `${themeColors.button} transparent ${themeColors.button} ${themeColors.button}` }}></Div>
            <P className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Loading Portfolio...</P>
          </Div>
        ) : services.length === 0 ? (
          <Div className="bg-white rounded-md p-6 text-center border border-gray-100 shadow-2xs mb-4">
            <Div className="w-14 h-14 mx-auto mb-4 bg-gray-50 rounded-md flex items-center justify-center text-gray-300">
              <FiBriefcase className="w-8 h-8" />
            </Div>
            <H3 className="text-base font-bold text-gray-800 mb-1">No Services Yet</H3>
            <P className="text-[11px] text-gray-500 font-semibold">Contact admin to get assigned categories</P>
          </Div>
        ) : (
          <Div className="space-y-2.5">
            {services.map((service, index) => (
              <motion.div
                key={service.id || index}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.08 }}
                className="group relative bg-white rounded-md p-0.5 border border-gray-100 shadow-2xs transition-all duration-300"
              >
                <Div className="flex p-2.5 gap-2.5">
                  {/* Service Image/Icon */}
                  <Div className="relative w-14 h-14 rounded-md overflow-hidden shrink-0 shadow-2xs">
                    <Img
                      src={service.imageUrl || service.iconUrl || 'https://via.placeholder.com/150'}
                      alt={service.title}
                      className="w-full h-full object-cover"
                    />
                  </Div>

                  {/* Details */}
                  <Div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                    <Div>
                      <Div className="flex items-center justify-between gap-2">
                        <Div className="flex items-center gap-1.5 min-w-0">
                          <H3 className="text-xs font-bold text-gray-900 truncate tracking-tight">{service.title}</H3>
                          <Span className="shrink-0 text-[8px] font-bold uppercase tracking-wide text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-100">
                            {service.status}
                          </Span>
                        </Div>
                        <Div className="flex items-center gap-0.5 bg-amber-50 px-1.5 py-0.5 rounded-md shrink-0">
                          <Span className="text-[9px] font-bold text-amber-600">{service.stats.rating}</Span>
                          <FiStar className="w-2.5 h-2.5 text-amber-500 fill-amber-500" />
                        </Div>
                      </Div>
                      <P className="text-[10px] text-gray-400 line-clamp-1 mt-0.5 leading-normal font-medium">
                        {service.description || `High-quality ${service.title} services for your professional needs.`}
                      </P>
                    </Div>

                    <Div className="flex items-center justify-between mt-1.5">
                      <Div className="flex gap-2.5">
                        <Div className="flex items-baseline gap-1">
                          <Span className="text-[9px] font-bold text-gray-400 uppercase tracking-tighter">Jobs</Span>
                          <Span className="text-xs font-bold text-gray-800">{service.stats.totalJobs}</Span>
                        </Div>
                        <Div className="w-[1px] h-3.5 bg-gray-200 self-center" />
                        <Div className="flex items-baseline gap-1">
                          <Span className="text-[9px] font-bold text-gray-400 uppercase tracking-tighter">Done</Span>
                          <Span className="text-xs font-bold text-orange-600">{service.stats.completedJobs}</Span>
                        </Div>
                      </Div>

                      <Button
                        onClick={() => navigate(`/vendor/jobs?category=${service.title}`)}
                        className="w-6 h-6 rounded-md bg-gray-50 flex items-center justify-center text-gray-400 transition-all duration-200 active:scale-95 border border-gray-100"
                      >
                        <FiChevronRight className="w-3.5 h-3.5" />
                      </Button>
                    </Div>
                  </Div>
                </Div>
              </motion.div>
            ))}
          </Div>
        )}

        {/* Info Card */}
        <Div className="mt-5 p-4 bg-red-50/60 rounded-md border border-red-100 shadow-2xs">
          <Div className="flex gap-3 items-start">
            <Div className="w-8 h-8 rounded-md bg-red-100 flex items-center justify-center shrink-0 mt-0.5">
              <FiInfo className="w-4 h-4 text-red-600" />
            </Div>
            <Div>
              <H4 className="text-xs font-bold text-red-900">Need more categories?</H4>
              <P className="text-[10px] text-red-700 mt-1 font-medium leading-relaxed">
                Your service portfolio is managed by the administrator. To add new skills or service categories, please send a category request.
              </P>
              <Button
                onClick={() => navigate('/vendor/categories')}
                className="mt-2 text-[10px] font-bold uppercase tracking-widest text-red-700 underline"
              >
                Request a Category
              </Button>
            </Div>
          </Div>
        </Div>
      </Main>

      <BottomNav />
    </Div>
  );
};

export default MyServices;
