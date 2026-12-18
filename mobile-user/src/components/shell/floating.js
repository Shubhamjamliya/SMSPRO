// Shared placement helpers for the floating shell pieces (cart pill, active-order card).
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Scroll padding that keeps the last row clear of the floating module nav (web pb-28).
export const NAV_CLEARANCE = 112;

/** Web `fixed bottom-[N px]` offset -> `bottom` inside a full-height native screen. */
export function useFloatingBottom(webBottom) {
  const insets = useSafeAreaInsets();
  return webBottom + insets.bottom;
}

/**
 * Measures a tapped view for the fly-to-cart animation. Resolves to the cart's
 * `sourcePosition` shape: the view's center in window coordinates.
 * Usage: addToCart(item, await measureSourcePosition(buttonRef)).
 */
export function measureSourcePosition(ref, extra = {}) {
  return new Promise((resolve) => {
    const node = ref?.current;
    if (!node?.measureInWindow) {
      resolve(null);
      return;
    }
    node.measureInWindow((x, y, width, height) => {
      if (![x, y, width, height].every(Number.isFinite)) {
        resolve(null);
        return;
      }
      resolve({ viewportX: x + width / 2, viewportY: y + height / 2, ...extra });
    });
  });
}
