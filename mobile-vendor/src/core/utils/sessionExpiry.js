// @native
/**
 * Shared helper so any 401 handler (either axios instance) can consistently
 * surface a message to the user and land them on the correct module's login page.
 */

import { Event, sessionStorage, window } from "@/dom/browser";
import { redirectToLoginWithReturn } from "@/core/utils/postLoginRedirect";

const FLASH_KEY = 'auth_flash_message';

export const MODULE_LOGIN_PATHS = {
  admin: '/admin/login',
  seller: '/seller/auth',
  delivery: '/food/delivery/login',
  restaurant: '/food/restaurant/login',
  service_provider: '/service-provider/login',
  contractor: '/contractor/login',
  user: '/user/auth/login',
  customer: '/user/auth/login',
};

// Which module "owns" the page currently being viewed, so a background 401 for an
// unrelated module (e.g. a stale poll) doesn't hijack the session actually in use.
export function getModuleFromPathname(pathname) {
  if (pathname.startsWith('/admin')) return 'admin';
  if (pathname.startsWith('/seller')) return 'seller';
  if (pathname.startsWith('/food/delivery') || pathname.startsWith('/delivery')) return 'delivery';
  if (pathname.startsWith('/food/restaurant') || pathname.startsWith('/restaurant')) return 'restaurant';
  if (pathname.startsWith('/service-provider')) return 'service_provider';
  if (pathname.startsWith('/contractor')) return 'contractor';
  return 'user';
}

export function setAuthFlashMessage(message) {
  try {
    sessionStorage.setItem(FLASH_KEY, message);
  } catch {
    // sessionStorage unavailable (private mode etc.) — the toast just won't survive the redirect.
  }
}

export function consumeAuthFlashMessage() {
  try {
    const message = sessionStorage.getItem(FLASH_KEY);
    if (message) sessionStorage.removeItem(FLASH_KEY);
    return message;
  } catch {
    return null;
  }
}

// Concurrent 401s share one redirect. The web page reload resets this flag; here it expires.
const REDIRECT_PAUSE_MS = 3000;
let redirectedAt = 0;

export function redirectToModuleLogin(module, message = 'Your session has expired. Please log in again.') {
  if (Date.now() - redirectedAt < REDIRECT_PAUSE_MS) return;

  const loginPath = MODULE_LOGIN_PATHS[module] || MODULE_LOGIN_PATHS.user;

  // Already on that login screen: a full reload to the same URL only re-runs the failing request
  // and loops forever.
  if (typeof window !== 'undefined' && window.location.pathname === loginPath) return;

  redirectedAt = Date.now();
  setAuthFlashMessage(message);

  if (module === 'user' || module === 'customer') {
    redirectToLoginWithReturn(loginPath);
    return;
  }

  window.location.href = loginPath;
  // The web reload also drops the signed-in state held in memory: let AuthContext read storage again.
  setTimeout(() => window.dispatchEvent(new Event('storage')), 50);
}
