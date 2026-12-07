/**
 * Switches a partner panel (restaurant, seller) to its own look. The tokens live in
 * modules/Food/styles/restaurant-theme.css and modules/seller/styles/seller-theme.css.
 *
 * Same shape as shared/utils/adminFont.js:
 *   - the font stylesheet is added to <head> the first time a partner page opens,
 *     so customers never download fonts they will not see, and
 *   - the theme class goes on <html>, so portals (dialogs, toasts, new-order popups)
 *     are themed along with the page.
 *
 * Returns the cleanup that removes the class again.
 */
const FONT_LINK_ID = 'partner-theme-fonts';
const FONT_HREF =
  'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Figtree:wght@400..800&display=swap';

export const RESTAURANT_THEME = 'restaurant-theme';
export const SELLER_THEME = 'seller-theme';

export function enablePartnerTheme(rootClass) {
  if (typeof document === 'undefined') return undefined;

  if (!document.getElementById(FONT_LINK_ID)) {
    const link = document.createElement('link');
    link.id = FONT_LINK_ID;
    link.rel = 'stylesheet';
    link.href = FONT_HREF;
    document.head.appendChild(link);
  }

  document.documentElement.classList.add(rootClass);
  return () => document.documentElement.classList.remove(rootClass);
}
