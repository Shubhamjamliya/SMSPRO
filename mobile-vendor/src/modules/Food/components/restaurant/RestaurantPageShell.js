import { Button, Div, H1, P } from "@/dom/elements";
import { ChevronLeft } from "@/dom/lucide"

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
    <Div className={`w-full ${className}`} {...rootProps}>
      {header}

      {showDefaultHeader && (
        <Div
          className={`${stickyHeader ? "sticky top-0 z-30" : ""} bg-gray-100/90 backdrop-blur `}
        >
          <Div className={`${widthClass} mx-auto px-4 py-4 flex items-center justify-between gap-3`}>
            <Div className="flex items-center gap-3 min-w-0 flex-1">
              {onBack ? (
                <Button
                  type="button"
                  onClick={onBack}
                  className="shadow-sm ring-1 ring-gray-200 flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-xl bg-white text-gray-700 transition-colors"
                  aria-label={backLabel}
                >
                  <ChevronLeft className="w-5 h-5" />
                </Button>
              ) : null}
              <Div className="min-w-0">
                {title ? (
                  <H1 className="text-lg font-black text-gray-900 truncate">
                    {title}
                  </H1>
                ) : null}
                {subtitle ? (
                  <P className="text-xs text-gray-500 mt-0.5 truncate">
                    {subtitle}
                  </P>
                ) : null}
              </Div>
            </Div>
            {actions ? <Div className="flex items-center gap-2 flex-shrink-0">{actions}</Div> : null}
          </Div>
          {tabs ? (
            <Div className={`${widthClass} mx-auto px-4 pb-0`}>
              {tabs}
            </Div>
          ) : null}
        </Div>
      )}

      {flush ? (
        <Div className={contentClassName}>{children}</Div>
      ) : (
        <Div className={`${widthClass} mx-auto px-4 py-4 ${contentClassName}`}>
          {children}
        </Div>
      )}
    </Div>
  )
}

// Bento card look is defined in shared/styles/partner-theme.css (.partner-card).
export const RESTAURANT_CARD_CLASS =
  "partner-card rounded-[1.25rem] border border-transparent bg-white"
