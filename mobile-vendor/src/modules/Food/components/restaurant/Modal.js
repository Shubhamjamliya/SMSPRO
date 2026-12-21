import { document, window } from "@/dom/browser";
import { Button, Div, H2, P } from "@/dom/elements";
import { useEffect, useCallback } from "react"
import { createPortal } from "@/dom/portal"
import { motion, AnimatePresence } from "@/dom/motion"
import { X } from "@/dom/lucide"

/**
 * Unified centered modal for the restaurant panel.
 *
 * - Always centered on screen (mobile + desktop).
 * - Width auto-optimizes to content via the `size` prop, never exceeding
 *   the viewport. Height grows with content and scrolls internally once it
 *   would overflow the screen (`max-h-[90vh]`).
 * - Flutter WebView safe: no negative margins, fixed overlay only.
 * - Closes on backdrop click + Escape (unless `dismissible={false}`).
 *
 * Usage:
 *   <Modal open={open} onClose={() => setOpen(false)} title="Edit item">
 *     ...body...
 *     <ModalFooter>
 *       <button>Cancel</button>
 *       <button>Save</button>
 *     </ModalFooter>
 *   </Modal>
 */

const SIZE_CLASSES = {
  xs: "max-w-xs",
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-xl",
  "2xl": "max-w-2xl",
  "3xl": "max-w-3xl",
}

export function Modal({
  open,
  onClose,
  title,
  description,
  icon: Icon,
  iconClassName = "",
  children,
  footer,
  size = "md",
  dismissible = true,
  showClose = true,
  className = "",
  bodyClassName = "",
}) {
  const handleClose = useCallback(() => {
    if (dismissible && onClose) onClose()
  }, [dismissible, onClose])

  // Escape to close
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === "Escape") handleClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, handleClose])

  // Lock body scroll while open
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => { document.body.style.overflow = prev }
  }, [open])

  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md

  return createPortal(
    <AnimatePresence>
      {open && (
        <Div className="fixed inset-0 z-[600] flex items-center justify-center p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={handleClose}
            className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
          />

          {/* Panel */}
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className={`relative w-full ${sizeClass} max-h-[90vh] flex flex-col rounded-2xl bg-white border border-gray-100 shadow-2xl overflow-hidden ${className}`}
          >
            {/* Header */}
            {(title || showClose) && (
              <Div className="flex items-start gap-3 px-5 pt-5 pb-3 flex-shrink-0">
                {Icon && (
                  <Div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 bg-orange-500/10 ${iconClassName}`}>
                    <Icon className="w-5 h-5 text-orange-500" strokeWidth={2} />
                  </Div>
                )}
                <Div className="min-w-0 flex-1">
                  {title && (
                    <H2 className="text-base font-bold text-gray-900 leading-tight">
                      {title}
                    </H2>
                  )}
                  {description && (
                    <P className="text-xs text-gray-400 mt-0.5">
                      {description}
                    </P>
                  )}
                </Div>
                {showClose && (
                  <Button
                    onClick={handleClose}
                    className="w-8 h-8 -mr-1.5 -mt-1 flex items-center justify-center rounded-full text-gray-400 transition-colors flex-shrink-0"
                    aria-label="Close"
                  >
                    <X className="w-5 h-5" strokeWidth={2} />
                  </Button>
                )}
              </Div>
            )}

            {/* Body — scrolls when content overflows */}
            <Div className={`flex-1 overflow-y-auto px-5 ${(title || showClose) ? "" : "pt-5"} ${footer ? "" : "pb-5"} ${bodyClassName}`}>
              {children}
            </Div>

            {/* Footer */}
            {footer && (
              <Div className="flex-shrink-0 px-5 py-4 border-t border-gray-100">
                {footer}
              </Div>
            )}
          </motion.div>
        </Div>
      )}
    </AnimatePresence>,
    document.body
  )
}

/** Convenience footer row — buttons laid out right-aligned, full-width on mobile. */
export function ModalFooter({ children, className = "" }) {
  return (
    <Div className={`flex gap-3 ${className}`}>
      {children}
    </Div>
  )
}

export default Modal
