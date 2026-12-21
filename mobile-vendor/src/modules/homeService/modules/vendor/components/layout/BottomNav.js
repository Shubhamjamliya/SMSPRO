// @native
import { window } from "@/dom/browser";
import { Button, Div, Nav, Span } from "@/dom/elements";
import React, { useState, useEffect, memo, useMemo } from 'react';
import { toOuterPath, useLocation } from "@/modules/homeService/lib/router";
import { useKeyboardHeight } from "@/dom/keyboard";
import { goTab } from "@/dom/navigation";
import { FiHome, FiBriefcase, FiTarget, FiAward, FiUser } from "@/dom/react-icons";
import { HiHome, HiBriefcase, HiUser } from "@/dom/react-icons";
import { FaWallet } from "@/dom/react-icons";
import { vendorTheme as themeColors } from "@/modules/homeService/theme";

import { hsLocal } from "@/modules/homeService/lib/storage";

const BottomNav = memo(() => {
  const location = useLocation();
  const [pendingJobsCount, setPendingJobsCount] = useState(0);

  // Load pending jobs count from hsLocal
  useEffect(() => {
    const updatePendingCount = () => {
      try {
        // Count active jobs (PENDING only) to show new requests
        const acceptedBookings = JSON.parse(hsLocal.getItem('vendorAcceptedBookings') || '[]');
        const activeJobs = acceptedBookings.filter(job => job.status === 'PENDING');
        setPendingJobsCount(activeJobs.length);
      } catch (error) {
        console.error('Error reading pending jobs:', error);
      }
    };

    updatePendingCount();
    window.addEventListener('storage', updatePendingCount);
    window.addEventListener('vendorJobsUpdated', updatePendingCount);

    return () => {
      window.removeEventListener('storage', updatePendingCount);
      window.removeEventListener('vendorJobsUpdated', updatePendingCount);
    };
  }, []);

  const navItems = useMemo(() => {
    const badgeCount = pendingJobsCount;
    const isWorker = hsLocal.getItem('role') === 'worker' || location.pathname.startsWith('/worker');

    if (isWorker) {
      return [
        { path: '/worker/dashboard', icon: FiHome, activeIcon: HiHome, label: 'Home' },
        { path: '/worker/jobs', icon: FiBriefcase, activeIcon: HiBriefcase, label: 'Active Jobs', badge: badgeCount },
        { path: '/worker/wallet', icon: FaWallet, activeIcon: FaWallet, label: 'Wallet' },
        { path: '/worker/profile', icon: FiUser, activeIcon: HiUser || FiUser, label: 'Profile' },
      ];
    }

    return [
      { path: '/vendor/dashboard', icon: FiHome, activeIcon: HiHome, label: 'Home' },
      { path: '/vendor/jobs', icon: FiBriefcase, activeIcon: HiBriefcase, label: 'Active Jobs', badge: badgeCount },
      { path: '/vendor/wallet', icon: FaWallet, activeIcon: FaWallet, label: 'Wallet' },
      { path: '/vendor/profile', icon: FiUser, activeIcon: HiUser || FiUser, label: 'Profile' },
    ];
  }, [pendingJobsCount, location.pathname]);

  const handleNavClick = (path) => {
    if (location.pathname !== path) {
      goTab(toOuterPath(path), navItems.map((item) => toOuterPath(item.path)));
    }
  };

  const isKeyboardVisible = useKeyboardHeight() > 0;

  // Hide nav when specific routes are active (booking alerts, maps)
  // Worker booking/map/alert screens share this same BottomNav (WorkerRoutes.jsx renders it
  // unconditionally) — this used to only list /vendor/... prefixes, so the nav bar never hid
  // itself on a worker's own /worker/booking/:id/map or /worker/booking-alert/:id screens,
  // overlapping content it correctly stays out of the way of for vendors.
  const hideNavRoutes = [
    '/vendor/booking-alert/',
    '/vendor/booking/',
    '/worker/booking-alert/',
    '/worker/booking/',
  ];

  const shouldHideNav = isKeyboardVisible || hideNavRoutes.some(route =>
    location.pathname.includes(route) &&
    (location.pathname.includes('/map') || location.pathname.includes('/alert/'))
  );

  if (shouldHideNav) {
    return null;
  }

  return (
    <Nav
      className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200"
      style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        width: '100%',
        zIndex: 40,
        willChange: 'transform',
        transform: 'translateZ(0)',
        boxShadow: '0 -4px 16px rgba(0, 0, 0, 0.06)',
        paddingBottom: 'max(4px, env(safe-area-inset-bottom, 4px))',
      }}
    >
      <Div className="flex items-center justify-around px-1 py-1 max-w-lg mx-auto">
        {navItems.map((item) => {
          const prefix = hsLocal.getItem('role') === 'worker' ? '/worker' : '/vendor';
          const isActive = location.pathname === item.path ||
            (item.path === `${prefix}/dashboard` && (location.pathname === '/vendor' || location.pathname === '/worker'));
          const IconComponent = isActive ? item.activeIcon : item.icon;

          return (
            <Button
              key={item.path}
              onClick={() => handleNavClick(item.path)}
              className="flex-1 max-w-[80px] flex flex-col items-center justify-center relative h-11 rounded-md transition-all duration-200 group active:scale-95"
            >
              {/* Active Indicator Bar - Top Accent */}
              {isActive && (
                <Div
                  className="absolute -top-1 w-10 h-[3px] rounded-b-full z-20"
                  style={{
                    backgroundColor: themeColors.button,
                    boxShadow: `0 2px 6px ${themeColors.button}66`,
                  }}
                />
              )}

              {/* Active Background - Very Subtle Tint */}
              {isActive && (
                <Div
                  className="absolute inset-0 rounded-md"
                  style={{ backgroundColor: `${themeColors.button}14` }}
                />
              )}

              <Div className="relative z-10 flex flex-col items-center justify-center py-0.5">
                <Div className="relative">
                  <IconComponent
                    className={`w-5 h-5 transition-all duration-200 ${isActive ? 'scale-105' : 'text-gray-400'}`}
                    style={{
                      color: isActive ? themeColors.button : '#9CA3AF',
                    }}
                  />
                  {item.badge !== undefined && item.badge > 0 && (
                    <Span
                      className="absolute bg-gradient-to-br from-red-500 to-red-600 text-white font-bold rounded-full flex items-center justify-center z-50"
                      style={{
                        top: '-5px',
                        right: '-7px',
                        minWidth: '15px',
                        height: '15px',
                        padding: '0 3px',
                        fontSize: '9px',
                        lineHeight: '15px',
                        border: '1.5px solid white',
                        boxShadow: '0 2px 4px rgba(239, 68, 68, 0.4)',
                      }}
                    >
                      {item.badge > 9 ? '9+' : item.badge}
                    </Span>
                  )}
                </Div>
                <Span
                  className={`text-[9px] tracking-tight mt-0.5 transition-colors duration-200 ${isActive ? 'font-bold' : 'font-medium text-gray-500'}`}
                  style={{
                    color: isActive ? themeColors.button : '#6B7280',
                  }}
                >
                  {item.label}
                </Span>
              </Div>
            </Button>
          );
        })}
      </Div>
    </Nav>
  );
});

BottomNav.displayName = 'BottomNav';
export default BottomNav;

