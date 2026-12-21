import { Button, Div, Span } from "@/dom/elements";
import React, { useRef, useState, useEffect } from 'react';
import { useNavigate } from "@/modules/homeService/lib/router";
import { FiBell } from "@/dom/react-icons";
import { gsap } from "@/dom/gsap";
import { themeColors } from "@/modules/homeService/theme";
import api from "@/modules/homeService/services/api";
import { apiCache } from "@/modules/homeService/utils/apiCache";

import { hsLocal, hsSession } from "@/modules/homeService/lib/storage";

const NOTIF_CACHE_KEY = 'user:notifications:unread';

const NotificationBell = ({ notificationCount = 0, onClick, targetUrl, userType = 'user' }) => {
  const navigate = useNavigate();
  const bellRef = useRef(null);
  const bellButtonRef = useRef(null);
  const [count, setCount] = useState(notificationCount);

  // Sync prop changes
  useEffect(() => {
    if (typeof notificationCount !== 'undefined') {
      setCount(notificationCount);
    }
  }, [notificationCount]);

  // Fetch unread count (SWR: stale count shown instantly, background refresh if expired)
  useEffect(() => {
    const fetchUnreadCount = async () => {
      try {
        const tokenKey = userType === 'vendor' ? 'vendorAccessToken' : userType === 'worker' ? 'workerAccessToken' : 'accessToken';
        const token = hsLocal.getItem(tokenKey) || hsSession.getItem(tokenKey);
        if (!token) return;

        const notifCacheKey = userType === 'vendor' ? 'vendor:notifications:unread' : userType === 'worker' ? 'worker:notifications:unread' : NOTIF_CACHE_KEY;
        const notifApiUrl = userType === 'vendor' ? '/notifications/vendor' : userType === 'worker' ? '/notifications/worker' : '/notifications/user';

        // SWR: show stale count immediately
        const stale = apiCache.getStale(notifCacheKey);
        if (stale !== null && typeof stale === 'number') {
          setCount(stale);
          // If expired, refresh silently in background
          if (apiCache.isExpired(notifCacheKey)) {
            api.get(notifApiUrl).then(res => {
              if (res.data?.success && typeof res.data.unreadCount === 'number') {
                apiCache.set(notifCacheKey, res.data.unreadCount, 30);
                setCount(res.data.unreadCount); // update only the badge count
              }
            }).catch(() => {});
          }
          return;
        }

        // First load — fetch normally
        const res = await api.get(notifApiUrl);
        if (res.data?.success && typeof res.data.unreadCount === 'number') {
          apiCache.set(notifCacheKey, res.data.unreadCount, 30);
          setCount(res.data.unreadCount);
        }
      } catch (error) {
        // Silent fail
      }
    };

    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 60000);
    return () => clearInterval(interval);
  }, [userType]);

  const handleClick = (e) => {
    e.stopPropagation();
    if (onClick) {
      onClick(e);
    } else if (targetUrl) {
      navigate(targetUrl);
    } else if (userType === 'vendor') {
      navigate('/vendor/notifications');
    } else if (userType === 'worker') {
      navigate('/worker/notifications');
    } else {
      navigate('/user/notifications');
    }
  };

  return (
    <Div
      ref={bellButtonRef}
      className="relative rounded-full cursor-pointer group active:scale-95 transition-transform duration-300 z-50 shrink-0 w-8 h-8 flex items-center justify-center"
      style={{
        margin: '2px'
      }}
      onClick={handleClick}
      onMouseEnter={() => {
        if (bellButtonRef.current && bellRef.current) {
          const btn = bellButtonRef.current.querySelector('button');
          gsap.to(bellButtonRef.current, { scale: 1.1, duration: 0.3, ease: 'power2.out' });
          if (btn) {
            gsap.to(btn, {
              boxShadow: '0 6px 20px rgba(0, 0, 0, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.5)',
              duration: 0.3,
              ease: 'power2.out',
            });
          }
          gsap.to(bellRef.current, { rotation: 15, scale: 1.1, duration: 0.3, ease: 'power2.out' });
        }
      }}
      onMouseLeave={() => {
        if (bellButtonRef.current && bellRef.current) {
          const btn = bellButtonRef.current.querySelector('button');
          gsap.to(bellButtonRef.current, { scale: 1.0, duration: 0.3, ease: 'power2.out' });
          if (btn) {
            gsap.to(btn, {
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.05)',
              duration: 0.3,
              ease: 'power2.out',
            });
          }
          gsap.to(bellRef.current, { rotation: 0, scale: 1.0, duration: 0.3, ease: 'power2.out' });
        }
      }}
    >
      {/* 1. Subtle Circular Border */}
      <Div
        className="absolute inset-0 rounded-full z-0 border transition-colors duration-200 bg-hs-card-bg"
        style={{ borderColor: 'var(--hs-border)' }}
      />

      {/* 2. Inner Button */}
      <Button
        className="relative z-10 w-full h-full rounded-full flex items-center justify-center overflow-hidden transition-colors duration-200 bg-hs-card-bg"
      >
        <Div ref={bellRef} className="flex items-center justify-center">
          <FiBell className="w-3.5 h-3.5 text-hs-dark-text" style={{ color: 'var(--hs-text-primary)' }} />
        </Div>
      </Button>

      {/* 4. Active Badge (Moved outside for robustness and to prevent clipping) */}
      {count > 0 && (
        <Span
          className="absolute -top-1 -right-1 bg-gradient-to-br from-red-500 to-red-600 text-white text-[8px] font-extrabold rounded-full flex items-center justify-center z-20 px-0.5"
          style={{
            minWidth: '16px',
            height: '16px',
            boxShadow: '0 2px 6px rgba(239, 68, 68, 0.45)',
            border: '1.5px solid var(--hs-background, #fff)'
          }}
        >
          {count > 9 ? '9+' : count}
        </Span>
      )}
    </Div>
  );
};

export default NotificationBell;
