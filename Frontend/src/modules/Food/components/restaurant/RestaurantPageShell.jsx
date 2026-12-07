import { ChevronLeft } from "lucide-react"

const MAX_WIDTH_CLASS = {
  sm: "max-w-lg",
  lg: "max-w-4xl",
  "2xl": "max-w-2xl",
  "5xl": "max-w-5xl",
  "6xl": "max-w-6xl",
  "7xl": "max-w-7xl",
  full: "max-w-none w-full",
}

/**
 * Shared page container for restaurant panel routes inside RestaurantLayout.
 * Do not use min-h-screen here — the layout owns viewport height and scroll.
 */
export default function RestaurantPageShell({
  title,
  subtitle,
  onBack,
  backLabel = "Back",
  actions,
  tabs,
  maxWidth = "6xl",
  flush = false,
  hideHeader = false,
  header,
  children,
  className = "",
  contentClassName = "",
  stickyHeader = true,
  ...rootProps
}) {
  const widthClass = MAX_WIDTH_CLASS[maxWidth] || MAX_WIDTH_CLASS["6xl"]
  const showDefaultHeader = !hideHeader && !header && (title || subtitle || onBack || actions)

  return (
    <div className={`w-full ${className}`} {...rootProps}>
      {header}

      {showDefaultHeader && (
        <div
          className={`${stickyHeader ? "sticky top-0 z-30" : ""} bg-gray-100/90 dark:bg-[#111]/95 backdrop-blur supports-[backdrop-filter]:backdrop-blur`}
        >
          <div className={`${widthClass} mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-3`}>
            <div className="flex items-center gap-3 min-w-0 flex-1">
              {onBack ? (
                <button
                  type="button"
                  onClick={onBack}
                  className="shadow-sm ring-1 ring-gray-200 flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-xl bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-400 hover:text-orange-600 transition-colors"
                  aria-label={backLabel}
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              ) : null}
              <div className="min-w-0">
                {title ? (
                  <h1 className="text-lg md:text-2xl font-black text-gray-900 dark:text-white truncate">
                    {title}
                  </h1>
                ) : null}
                {subtitle ? (
                  <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-500 mt-0.5 truncate">
                    {subtitle}
                  </p>
                ) : null}
              </div>
            </div>
            {actions ? <div className="flex items-center gap-2 flex-shrink-0">{actions}</div> : null}
          </div>
          {tabs ? (
            <div className={`${widthClass} mx-auto px-4 sm:px-6 lg:px-8 pb-0`}>
              {tabs}
            </div>
          ) : null}
        </div>
      )}

      {flush ? (
        <div className={contentClassName}>{children}</div>
      ) : (
        <div className={`${widthClass} mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 ${contentClassName}`}>
          {children}
        </div>
      )}
    </div>
  )
}

// Bento card look is defined in shared/styles/partner-theme.css (.partner-card).
export const RESTAURANT_CARD_CLASS =
  "partner-card rounded-[1.25rem] border border-transparent dark:border-gray-800 bg-white dark:bg-[#111]"
