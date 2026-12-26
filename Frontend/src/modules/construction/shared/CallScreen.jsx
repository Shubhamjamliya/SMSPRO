import { createPortal } from "react-dom";

/**
 * Covers the whole screen for a call. Placed directly in the page body, so no menu bar of the page
 * underneath can end up on top of the hang-up button.
 */
export default function CallScreen({ className = "", children }) {
  return createPortal(
    <div className={`fixed inset-0 z-[99999] flex flex-col text-white ${className}`}>{children}</div>,
    document.body,
  );
}
