import { confirmAsync, document, window } from "@/dom/browser";
import { Button, Div, H3, Main, P, Span } from "@/dom/elements";
import { SvgPath, SvgRoot } from "@/dom/media";
import React, { useState, useEffect, useLayoutEffect } from 'react';
import { useNavigate } from "@/modules/homeService/lib/router";
import { FiBell, FiVolume2, FiGlobe, FiInfo, FiLogOut, FiTrash2, FiMapPin, FiCalendar, FiLock } from "@/dom/react-icons";
import { toast } from "@/dom/toast";
import { vendorTheme as themeColors } from "@/modules/homeService/theme";
import { vendorAuthService, workerAuthService } from "@/modules/homeService/services/authService";
import { registerFCMToken, removeFCMToken } from "@/modules/homeService/services/pushNotificationService";
import Header from "@/modules/homeService/modules/vendor/components/layout/Header";
import BottomNav from "@/modules/homeService/modules/vendor/components/layout/BottomNav";
import { useLanguage } from "@/modules/homeService/context/LanguageContext";

import { currentInnerPath as __hsCurrentPath, goTo as __hsGoTo } from "@/modules/homeService/lib/router";

import { hsLocal, hsSession } from "@/modules/homeService/lib/storage";

const Settings = () => {
  const navigate = useNavigate();
  // hsLocal.role alone isn't reliable — e.g. a worker who reaches this session via token
  // refresh rather than a fresh OTP login can end up with a stale 'vendor' (or missing) role
  // flag from an earlier session on the same browser, while workerAccessToken is what's actually
  // valid. Cross-check against the token that's actually present and the current URL (same
  // defensive pattern Header.jsx already uses), so a worker never gets routed into a /vendor/*
  // page their session has no token for — which previously bounced them through /vendor/login's
  // own "already logged in" redirect straight to /worker/dashboard, looking like every single
  // Settings tile just "redirects home" no matter what.
  const isWorker = hsLocal.getItem('role') === 'worker'
    || !!(hsLocal.getItem('workerAccessToken') || hsSession.getItem('workerAccessToken'))
    || __hsCurrentPath().startsWith('/worker');
  const [settings, setSettings] = useState({
    notifications: true,
    soundAlerts: true,
    language: 'en',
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
    const loadSettings = () => {
      try {
        const savedSettings = JSON.parse(hsLocal.getItem('vendorSettings') || '{}');
        if (Object.keys(savedSettings).length > 0) {
          setSettings(prev => ({ ...prev, ...savedSettings }));
        }
      } catch (error) {
        console.error('Error loading settings:', error);
      }
    };

    loadSettings();
  }, []);

  const handleToggle = async (key) => {
    const updated = { ...settings, [key]: !settings[key] };
    setSettings(updated);
    hsLocal.setItem('vendorSettings', JSON.stringify(updated));

    // Handle FCM Token registration/removal if notifications toggled
    if (key === 'notifications') {
      if (updated.notifications) {
        // Turning ON
        try {
          await registerFCMToken('vendor', true);
          toast.success('Notifications enabled');
        } catch (error) {
          console.error('Error enabling notifications:', error);
          toast.error('Failed to enable notifications');
          // Revert toggle if failed? For now, we keep UI in sync with intent.
        }
      } else {
        // Turning OFF
        try {
          await removeFCMToken('vendor');
          toast.success('Notifications disabled');
        } catch (error) {
          console.error('Error disabling notifications:', error);
        }
      }
    }
  };

  const { currentLanguage, changeLanguage, supportedLanguages } = useLanguage();

  const handleLanguageChange = (lang) => {
    const updated = { ...settings, language: lang };
    setSettings(updated);
    hsLocal.setItem('vendorSettings', JSON.stringify(updated));
    changeLanguage(lang);
  };

  const handleLogout = async () => {
    const clearAll = () => {
      hsLocal.removeItem('vendorAccessToken');
      hsLocal.removeItem('vendorRefreshToken');
      hsLocal.removeItem('vendorData');
      hsLocal.removeItem('workerAccessToken');
      hsLocal.removeItem('workerRefreshToken');
      hsLocal.removeItem('workerData');
      hsLocal.removeItem('role');

      hsSession.removeItem('vendorAccessToken');
      hsSession.removeItem('vendorRefreshToken');
      hsSession.removeItem('vendorData');
      hsSession.removeItem('workerAccessToken');
      hsSession.removeItem('workerRefreshToken');
      hsSession.removeItem('workerData');
      hsSession.removeItem('pendingVendorId');
    };

    try {
      if (isWorker) {
        await workerAuthService.logout();
      } else {
        await vendorAuthService.logout();
      }
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      clearAll();
      toast.success('Logged out successfully');
      __hsGoTo('/partners');
    }
  };

  const handleDeleteAccount = async () => {
    if ((await confirmAsync('Are you sure you want to delete your account? This action cannot be undone.'))) {
      const toastId = toast.loading('Deleting your account...');
      try {
        // Was unconditionally calling vendorAuthService (DELETE /vendors/profile) even for a
        // worker session — the isVendor middleware on that route also accepts a worker's token,
        // but the controller does Vendor.findById(workerId), which is never found, so a worker
        // tapping this always just failed with a generic error instead of actually deleting
        // anything (the dedicated deleteWorkerAccount controller existed but was never wired to
        // a route until now — see Backend/routes/worker-routes/profile.routes.js).
        if (isWorker) {
          await workerAuthService.deleteProfile();
        } else {
          await vendorAuthService.deleteProfile();
        }
        toast.success('Account deleted successfully', { id: toastId });

        // Clear all vendor/worker data
        hsLocal.removeItem('vendorProfile');
        hsLocal.removeItem('vendorSettings');
        hsLocal.removeItem('vendorWorkers');
        hsLocal.removeItem('vendorAcceptedBookings');
        hsLocal.removeItem('vendorWallet');
        hsLocal.removeItem('vendorTransactions');
        hsLocal.removeItem('vendorAccessToken');
        hsLocal.removeItem('vendorRefreshToken');
        hsLocal.removeItem('vendorData');
        hsLocal.removeItem('workerAccessToken');
        hsLocal.removeItem('workerRefreshToken');
        hsLocal.removeItem('workerData');
        hsLocal.removeItem('role');

        // Navigate to login
        navigate(isWorker ? '/worker/login' : '/vendor/login');
      } catch (err) {
        console.error(err);
        toast.error('Failed to delete account. Please try again later.', { id: toastId });
      }
    }
  };

  return (
    <Div className="min-h-screen pb-20" style={{ background: themeColors.backgroundGradient }}>
      <Header title="Settings" />

      <Main className="px-3.5 py-4 max-w-lg mx-auto space-y-3">
        {/* Address Management (vendor) / Operating Zone (worker) — a worker has no business
            address of their own to manage; they just see whichever zone their vendor or an
            admin assigned them to. This used to be a single tile that always sent workers to
            the vendor's own Manage Address page (a /vendor/* route requiring vendorAccessToken,
            which a worker session never has), bouncing them to the vendor login screen. */}
        <Div
          className="bg-white rounded-md p-3 shadow-2xs border border-gray-100 cursor-pointer transition-all active:scale-[0.99]"
          onClick={() => navigate(isWorker ? '/worker/operating-zone' : '/vendor/address-management')}
        >
          <Div className="flex items-center justify-between">
            <Div className="flex items-center gap-2.5">
              <FiMapPin className="w-4 h-4" style={{ color: themeColors.icon }} />
              <Div>
                <P className="font-bold text-gray-900 text-xs">{isWorker ? 'Operating Zone' : 'Manage Address'}</P>
                <P className="text-[10px] text-gray-500 font-medium">{isWorker ? 'Zone assigned by your vendor or admin' : 'Set your business location'}</P>
              </Div>
            </Div>
            <SvgRoot className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <SvgPath strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </SvgRoot>
          </Div>
        </Div>

        {!isWorker && (
          <Div
            className="bg-white rounded-md p-3 shadow-2xs border border-gray-100 cursor-pointer transition-all active:scale-[0.99]"
            onClick={() => navigate('/vendor/offline-schedule')}
          >
            <Div className="flex items-center justify-between">
              <Div className="flex items-center gap-2.5">
                <FiCalendar className="w-4 h-4" style={{ color: themeColors.icon }} />
                <Div>
                  <P className="font-bold text-gray-900 text-xs">Schedule offline time</P>
                  <P className="text-[10px] text-gray-500 font-medium">Request future offline days or hours</P>
                </Div>
              </Div>
              <SvgRoot className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <SvgPath strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </SvgRoot>
            </Div>
          </Div>
        )}

        {/* Helpdesk & Support — same page/backend for both roles (see Support/index.jsx's own
            note), just needs to stay under the prefix the current session holds a token for. */}
        <Div
          className="bg-white rounded-md p-3 shadow-2xs border border-gray-100 border-l-4 border-l-orange-500 cursor-pointer transition-all active:scale-[0.99]"
          onClick={() => navigate(isWorker ? '/worker/support' : '/vendor/support')}
        >
          <Div className="flex items-center justify-between">
            <Div className="flex items-center gap-2.5">
              <FiInfo className="w-4 h-4 text-orange-500" />
              <Div>
                <P className="font-bold text-gray-900 text-xs">Helpdesk & Support</P>
                <P className="text-[10px] text-gray-500 font-medium">Raise a ticket or view status</P>
              </Div>
            </Div>
            <SvgRoot className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <SvgPath strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </SvgRoot>
          </Div>
        </Div>

        {/* Language Settings */}
        <Div className="bg-white rounded-md p-3 shadow-2xs border border-gray-100">
          <Div className="flex items-center gap-2.5 mb-2.5">
            <FiGlobe className="w-4 h-4" style={{ color: themeColors.icon }} />
            <H3 className="font-bold text-gray-800 text-xs uppercase tracking-wider">Language</H3>
          </Div>

          <Div className="space-y-1.5 notranslate" translate="no">
            {supportedLanguages.map((lang) => {
              const isSelected = (currentLanguage || settings.language) === lang.code;
              return (
                <Button
                  key={lang.code}
                  onClick={() => handleLanguageChange(lang.code)}
                  className={`w-full py-2 px-3 rounded-md text-left text-xs font-bold transition-all flex items-center justify-between ${
                    isSelected
                      ? 'text-white'
                      : 'bg-gray-50 text-gray-700'
                  }`}
                  style={
                    isSelected
                      ? {
                          background: themeColors.button,
                          boxShadow: `0 2px 6px ${themeColors.button}30`,
                        }
                      : {}
                  }
                >
                  <Span className="flex items-center gap-1.5">
                    <Span>{lang.flag}</Span>
                    <Span>{lang.nativeName}</Span>
                    <Span className="text-[11px] opacity-75 font-normal">({lang.name})</Span>
                  </Span>
                  {isSelected && <Span>✓</Span>}
                </Button>
              );
            })}
          </Div>
        </Div>

        {/* About */}
        <Div className="bg-white rounded-md p-3 shadow-2xs border border-gray-100">
          <Div className="flex items-center gap-2.5 mb-2">
            <FiInfo className="w-4 h-4" style={{ color: themeColors.icon }} />
            <H3 className="font-bold text-gray-800 text-xs uppercase tracking-wider">About</H3>
          </Div>

          <Div className="space-y-1 text-[11px] font-medium text-gray-500">
            <P>App Version: 1.0.0</P>
            <P>{isWorker ? 'Worker App' : 'Service Provider App'}</P>
          </Div>
        </Div>

        {/* Logout */}
        <Button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            handleLogout();
          }}
          className="w-full py-2.5 rounded-md font-bold text-xs text-white flex items-center justify-center gap-1.5 transition-all active:scale-95 shadow-xs"
          style={{
            background: themeColors.button,
            boxShadow: `0 4px 12px ${themeColors.button}30`,
            cursor: 'pointer'
          }}
        >
          <FiLogOut className="w-4 h-4" />
          Logout
        </Button>

        {/* Delete Account */}
        <Button
          onClick={handleDeleteAccount}
          className="w-full py-2.5 rounded-md font-bold text-xs text-red-600 border border-red-500 transition-all active:scale-95"
        >
          <Div className="flex items-center justify-center gap-1.5">
            <FiTrash2 className="w-4 h-4" />
            Delete Account
          </Div>
        </Button>
      </Main>

      <BottomNav />
    </Div>
  );
};

export default Settings;

