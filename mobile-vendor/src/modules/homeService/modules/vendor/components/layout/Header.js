import { CustomEvent, window } from "@/dom/browser";
import { Button, Div, H1, Header as ElHeader, Span } from "@/dom/elements";
import { Img } from "@/dom/media";
import { env } from "@/dom/env";
import React, { memo, useState, useEffect } from 'react';
import { useNavigate } from "@/modules/homeService/lib/router";
import { FiArrowLeft, FiSearch, FiUser } from "@/dom/react-icons";
import { motion } from "@/dom/motion";
import { vendorTheme as themeColors } from "@/modules/homeService/theme";
import Logo from "@/modules/homeService/components/common/Logo";
import api from "@/modules/homeService/services/api";
import NotificationBell from "@/modules/homeService/modules/user/components/common/NotificationBell";
import { vendorDashboardService } from "@/modules/homeService/modules/vendor/services/dashboardService";
import { toast } from "@/dom/toast";

import { currentInnerPath as __hsCurrentPath } from "@/modules/homeService/lib/router";

import { hsLocal } from "@/modules/homeService/lib/storage";

import { brandLogo as __hsBrandLogo, brandName as __hsBrandName, onBrandLogoError } from "@/modules/homeService/lib/brand";

const Header = memo(({
  title,
  onBack,
  showBack = true,
  showSearch = false,
  showNotifications = true,
  notificationCount = 0,
  showOnlineToggle = true
}) => {
  const navigate = useNavigate();
  // This Header is shared by both the vendor and worker apps. Several nav actions below used to
  // hardcode the vendor path regardless of who was logged in — a worker tapping the notification
  // bell (or the logo) landed on a /vendor/* route their token has no access to, which
  // ProtectedRoute then bounced to the vendor login screen instead of the worker's own page.
  const isWorkerAccount = hsLocal.getItem('role') === 'worker' || __hsCurrentPath().startsWith('/worker');
  const [count, setCount] = useState(notificationCount);

  // Sync prop changes
  useEffect(() => {
    if (typeof notificationCount !== 'undefined') {
      setCount(notificationCount);
    }
  }, [notificationCount]);

  // Notification count is managed by NotificationBell internally now

  const [isOnline, setIsOnline] = useState(false);
  const [isToggling, setIsToggling] = useState(false);

  // Profile data from hsLocal
  const [profilePhoto, setProfilePhoto] = useState(null);
  const [profileName, setProfileName] = useState('');

  useEffect(() => {
    const isWorker = hsLocal.getItem('role') === 'worker';
    const storageKey = isWorker ? 'workerData' : 'vendorData';
    const loadProfile = () => {
      try {
        const data = JSON.parse(hsLocal.getItem(storageKey) || '{}');
        setProfilePhoto(data.profilePhoto || null);
        setProfileName(data.name || '');
      } catch (e) { /* ignore */ }
    };
    loadProfile();
    const profileEvent = isWorker ? 'workerProfileUpdated' : 'vendorProfileUpdated';
    window.addEventListener('vendorDataUpdated', loadProfile);
    window.addEventListener(profileEvent, loadProfile);
    return () => {
      window.removeEventListener('vendorDataUpdated', loadProfile);
      window.removeEventListener(profileEvent, loadProfile);
    };
  }, []);

  // Sync online status
  useEffect(() => {
    let vendorData = {};
    const isWorker = hsLocal.getItem('role') === 'worker';
    const storageKey = isWorker ? 'workerData' : 'vendorData';
    try { vendorData = JSON.parse(hsLocal.getItem(storageKey) || '{}') || {}; } catch (e) { /* corrupted */ }
    if (vendorData.isOnline !== undefined) {
      setIsOnline(vendorData.isOnline);
    }

    const handleStatusUpdate = (e) => {
      if (e.detail?.isOnline !== undefined) {
        setIsOnline(e.detail.isOnline);
      }
    };

    window.addEventListener('vendorStatusChanged', handleStatusUpdate);
    return () => window.removeEventListener('vendorStatusChanged', handleStatusUpdate);
  }, []);

  const handleToggleOnline = async (e) => {
    e.stopPropagation();
    const isWorker = hsLocal.getItem('role') === 'worker';

    if (!isWorker && isOnline) {
      navigate('/vendor/offline-schedule');
      return;
    }

    try {
      setIsToggling(true);
      const newStatus = !isOnline;
      const response = isWorker
        ? await vendorDashboardService.updateStatus(newStatus)
        : await vendorDashboardService.updateStatus(true);

      if (response.success) {
        // Backend can refuse to actually flip a vendor online (e.g. subscription/training
        // not complete) while still returning success:true — trust its isOnline, not our intent.
        const resolvedOnline = isWorker ? newStatus : !!response.isOnline;
        setIsOnline(resolvedOnline);
        if (!isWorker && !resolvedOnline) {
          toast.error(response.message || 'You cannot go online yet');
        } else {
          toast.success(`You are now ${resolvedOnline ? 'Online' : 'Offline'}`);
        }

        let vendorData = {};
        const storageKey = isWorker ? 'workerData' : 'vendorData';
        try { vendorData = JSON.parse(hsLocal.getItem(storageKey) || '{}') || {}; } catch (err) { /* corrupted */ }
        vendorData.isOnline = resolvedOnline;
        hsLocal.setItem(storageKey, JSON.stringify(vendorData));

        window.dispatchEvent(new CustomEvent('vendorStatusChanged', { detail: { isOnline: resolvedOnline } }));
      }
    } catch (error) {
      const code = error.response?.data?.code;
      if (code === 'OFFLINE_WINDOW_ACTIVE') {
        toast.error(error.response?.data?.message || 'You are in a scheduled offline window');
        navigate('/vendor/offline-schedule');
      } else if (code === 'ACCOUNT_INACTIVE') {
        toast.error(error.response?.data?.message || 'Your account is inactive. Contact support.');
        setIsOnline(false);
      } else if (code === 'SUBSCRIPTION_REQUIRED') {
        toast.error(error.response?.data?.message || 'Please complete your subscription to go online.');
        setIsOnline(false);
      } else if (code === 'TRAINING_REQUIRED' || code === 'TRAINING_COOLDOWN') {
        toast.error(error.response?.data?.message || 'Please complete your training to go online.');
        setIsOnline(false);
      } else {
        console.error('Failed to toggle status:', error);
        toast.error(error.response?.data?.message || 'Failed to update status');
      }
    } finally {
      setIsToggling(false);
    }
  };

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else {
      navigate(-1);
    }
  };

  const handleNotifications = () => {
    navigate(isWorkerAccount ? '/worker/notifications' : '/vendor/notifications');
  };

  const handleLogoClick = () => {
    navigate(isWorkerAccount ? '/worker/dashboard' : '/vendor/dashboard');
  };

  return (
    <>
      <ElHeader
        className="w-full bg-white fixed top-0 left-0 right-0 z-50 border-b"
        style={{
          borderColor: 'var(--hs-border)',
        }}
      >
        <Div className="px-4 py-2 flex items-center justify-between gap-2">
          {/* Left: Back button or Custom Logo & Greetings */}
          <Div className="flex items-center gap-1.5">
            {showBack ? (
              <motion.button
                onClick={handleBack}
                className="-ml-1.5 p-1.5 rounded-full transition-colors"
                whileTap={{ scale: 0.95 }}
              >
                <FiArrowLeft className="w-5 h-5" style={{ color: '#01245d' }} />
              </motion.button>
            ) : (
              <Div className="flex items-center gap-3">
                {/* Logo block */}
                <Div
                  className="w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer shadow-sm shrink-0 overflow-hidden"
                  style={{ backgroundColor: '#01245d' }}
                  onClick={handleLogoClick}
                >
                  <Img src={__hsBrandLogo()} onError={onBrandLogoError} alt={`${__hsBrandName()}`} className="w-full h-full object-contain p-0.5" />
                </Div>
                {/* Greetings text */}
                <Div className="flex flex-col justify-center">
                  <Span className="text-[10px] text-gray-500 font-medium leading-none mb-0.5">
                    {(() => {
                      const hr = new Date().getHours();
                      if (hr < 12) return 'Good morning';
                      if (hr < 17) return 'Good afternoon';
                      return 'Good evening';
                    })()}
                  </Span>
                  <Span className="text-xs font-semibold leading-none capitalize" style={{ color: '#01245d' }}>
                    {profileName || 'Partner'}
                  </Span>
                </Div>
              </Div>
            )}
            {showBack && <H1 className="text-base font-bold whitespace-nowrap" style={{ color: '#01245d' }}>{title || 'Service Provider'}</H1>}
          </Div>

          {/* Right: Toggle status, notifications, and profile */}
          <Div className="flex items-center gap-4">
            {showSearch && (
              <Button
                className="p-1.5 rounded-full transition-colors active:scale-95"
                onClick={() => navigate(isWorkerAccount ? '/worker/jobs' : '/vendor/jobs')}
              >
                <FiSearch className="w-5 h-5" style={{ color: '#01245d' }} />
              </Button>
            )}

            {showOnlineToggle && (
              <Div className="flex flex-col items-center justify-center shrink-0">
                <Button
                  onClick={handleToggleOnline}
                  disabled={isToggling}
                  className={`relative w-9 h-5 rounded-full transition-all duration-300 flex items-center px-0.5 ${isOnline ? 'bg-[#22c55e]' : 'bg-gray-300'}`}
                >
                  <motion.div
                    animate={{ x: isOnline ? 16 : 0 }}
                    transition={{ type: "spring", stiffness: 500, damping: 30 }}
                    className="w-4 h-4 bg-white rounded-full shadow-md flex items-center justify-center"
                  >
                    {isToggling ? (
                      <Div className="w-2 h-2 border-2 border-green-600 border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Div className={`w-1 h-1 rounded-full ${isOnline ? 'bg-[#22c55e]' : 'bg-gray-400'}`} />
                    )}
                  </motion.div>
                </Button>
                <Span className={`text-[8px] font-bold mt-0.5 tracking-tight ${isOnline ? 'text-[#22c55e]' : 'text-gray-450'}`}>
                  {isOnline ? 'Online' : 'Offline'}
                </Span>
              </Div>
            )}

            {showNotifications && (
              <Div className="relative cursor-pointer shrink-0">
                <NotificationBell
                  notificationCount={count}
                  userType={isWorkerAccount ? 'worker' : 'vendor'}
                  onClick={handleNotifications}
                />
              </Div>
            )}

            {/* Profile Avatar (Vendor Only - Worker has Profile tab in BottomNav) */}
            {!isWorkerAccount && (
              <Div
                className="relative rounded-full cursor-pointer active:scale-95 transition-transform duration-300 shrink-0 w-8 h-8 flex items-center justify-center border border-gray-200 overflow-hidden"
                onClick={() => navigate('/vendor/profile')}
                title="Profile"
              >
                {profilePhoto ? (
                  <Img
                    src={profilePhoto.startsWith('http') ? profilePhoto : `${(env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/api(\/v\d+)?\/?$/, '')}${profilePhoto.startsWith('/') ? '' : '/'}${profilePhoto}`}
                    alt="Profile"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <FiUser className="w-4 h-4 text-gray-500" />
                )}
              </Div>
            )}
          </Div>
        </Div>
      </ElHeader>
      <Div className="h-[46px] shrink-0" />
    </>
  );
});

Header.displayName = 'VendorHeader';
export default Header;
