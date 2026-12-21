import { Div, Span } from "@/dom/elements";
import { Skeleton } from "@/modules/Food/components/ui/skeleton"
import { cn } from "@/modules/Food/utils/utils"
import { Leaf, AlertCircle, Timer, Star, Clock, Bookmark, BadgePercent } from "@/dom/lucide"

const DEFAULT_CARD_COUNT = 4

function LoadingSkeletonRegion({ label = "Loading content", className, children }) {
  return (
    <Div
      role="status"
      aria-live="polite"
      aria-label={label}
      className={className}
    >
      <Span className="sr-only">{label}</Span>
      {children}
    </Div>
  )
}

function SkeletonLines({ lines = 3, className, lineClassName }) {
  return (
    <Div className={cn("space-y-2", className)}>
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton
          key={`line-${index}`}
          className={cn(
            "h-4 rounded-full",
            index === lines - 1 ? "w-2/3" : "w-full",
            lineClassName
          )}
        />
      ))}
    </Div>
  )
}

function HeroBannerSkeleton({ className, compact = false }) {
  return (
    <Div
      className={cn(
        "relative overflow-hidden rounded-[22px] border border-slate-100 bg-white shadow-[0_18px_40px_-24px_rgba(15,23,42,0.3)]",
        "aspect-[16/8.8] w-full",
        className
      )}
    >
      <Div className="absolute inset-0 bg-slate-50/50" />
      <Div className="relative flex h-full flex-col justify-between p-5">
        <Div className="flex items-center justify-between gap-4">
          <Skeleton className="h-10 w-10 rounded-full bg-slate-100" />
          <Skeleton className="h-10 w-24 rounded-full bg-slate-100" />
        </Div>
        <Div className="max-w-[70%] space-y-3">
          <Skeleton className="h-4 w-24 rounded-full bg-slate-200" />
          <Skeleton className="h-9 w-3/4 rounded-2xl bg-slate-200" />
          <Skeleton className="h-4 w-2/3 rounded-full bg-slate-200" />
        </Div>
      </Div>
    </Div>
  )
}

function CategoryChipRowSkeleton({ count = 8, className }) {
  return (
    <Div className={cn("flex gap-4 items-center overflow-x-auto scrollbar-hide py-2", className)}>
      {Array.from({ length: count }, (_, index) => (
        <Div key={`category-${index}`} className="flex flex-col items-center gap-2 flex-shrink-0">
          <Skeleton
            className="w-16 h-16 rounded-full"
          />
          <Skeleton className="h-3 w-12 rounded-full" />
        </Div>
      ))}
    </Div>
  )
}

function ExploreTileSkeleton({ index }) {
  return (
    <Div
      className={cn(
        "rounded-3xl border border-gray-100 bg-white p-4 shadow-[0_4px_15px_-3px_rgba(0,0,0,0.08)]",
        index % 4 === 0 ? "bg-white" : ""
      )}
    >
      <Div className="flex flex-col items-center gap-3">
        <Skeleton className="w-20 h-20 rounded-3xl" />
        <Skeleton className="h-4 w-4/5 rounded-full" />
      </Div>
    </Div>
  )
}

function ExploreGridSkeleton({ count = 4, className }) {
  return (
    <Div className={cn("grid grid-cols-2 gap-3", className)}>
      {Array.from({ length: count }, (_, index) => (
        <ExploreTileSkeleton key={`explore-${index}`} index={index} />
      ))}
    </Div>
  )
}

function RestaurantCardSkeleton({ className, compact = false }) {
  return (
    <Div className={cn("h-full", className)}>
      <Div className="h-full overflow-hidden rounded-[28px] border-0 bg-white shadow-sm">
        {/* Image Placeholder */}
        <Div className={cn("relative overflow-hidden bg-gray-100", compact ? "h-40" : "h-44")}>
          <Div className="absolute inset-0 bg-gradient-to-br from-gray-100 to-gray-200" />
          {/* Header Badges */}
          <Skeleton className="absolute left-4 top-4 h-8 w-24 rounded-full bg-white/40" />
          <Skeleton className="absolute right-4 top-4 h-11 w-11 rounded-[20px] bg-white/40" />
        </Div>

        {/* Content Placeholder */}
        <Div className="p-3 space-y-4">
          <Div className="flex items-start justify-between gap-3">
            <Div className="min-w-0 flex-1 space-y-3">
              <Skeleton className="h-7 w-4/5 rounded-full" />
              <Div className="flex gap-2">
                <Skeleton className="h-5 w-16 rounded-full" />
                <Skeleton className="h-5 w-24 rounded-full" />
              </Div>
            </Div>
            <Skeleton className="h-9 w-12 rounded-2xl flex-shrink-0" />
          </Div>

          <Div className="flex items-center gap-2">
            <Skeleton className="h-5 w-5 rounded-full" />
            <Skeleton className="h-5 w-32 rounded-full" />
          </Div>

          <Div className="mt-auto pt-2 border-t border-gray-50">
            <Skeleton className="h-5 w-3/4 rounded-full" />
          </Div>
        </Div>
      </Div>
    </Div>
  )
}

function RestaurantGridSkeleton({ count = DEFAULT_CARD_COUNT, className, compact = false }) {
  return (
    <Div className={cn("grid grid-cols-1 gap-4", className)}>
      {Array.from({ length: count }, (_, index) => (
        <RestaurantCardSkeleton key={`restaurant-card-${index}`} compact={compact} />
      ))}
    </Div>
  )
}

function TableSkeleton({ rows = 8, columns = 6, className }) {
  return (
    <Div className={cn("overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm", className)}>
      <Div className="border-b border-slate-200 bg-slate-50 px-6 py-4">
        <Div
          className="grid gap-4"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: columns }, (_, index) => (
            <Skeleton key={`table-head-${index}`} className="h-3 w-3/4 rounded-full" />
          ))}
        </Div>
      </Div>
      <Div className="divide-y divide-slate-100">
        {Array.from({ length: rows }, (_, rowIndex) => (
          <Div
            key={`table-row-${rowIndex}`}
            className="grid gap-4 px-6 py-4"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }, (_, columnIndex) => (
              <Skeleton
                key={`table-cell-${rowIndex}-${columnIndex}`}
                className={cn(
                  "h-4 rounded-full",
                  columnIndex === columns - 1 ? "w-1/2" : columnIndex === 0 ? "w-12" : "w-4/5"
                )}
              />
            ))}
          </Div>
        ))}
      </Div>
    </Div>
  )
}

function OrdersDashboardSkeleton({ className }) {
  return (
    <LoadingSkeletonRegion label="Loading orders dashboard" className={cn("space-y-6", className)}>
      <Div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <Div className="flex flex-col gap-4">
          <Div className="space-y-3">
            <Skeleton className="h-8 w-60 rounded-full" />
            <Skeleton className="h-4 w-36 rounded-full" />
          </Div>
          <Div className="flex flex-wrap gap-3">
            <Skeleton className="h-11 w-72 rounded-xl" />
            <Skeleton className="h-11 w-28 rounded-xl" />
            <Skeleton className="h-11 w-28 rounded-xl" />
            <Skeleton className="h-11 w-11 rounded-xl" />
          </Div>
        </Div>
      </Div>
      <TableSkeleton rows={8} columns={7} />
    </LoadingSkeletonRegion>
  )
}

function WalletSkeleton({ className }) {
  return (
    <LoadingSkeletonRegion label="Loading wallet" className={cn("space-y-6", className)}>
      <Div className="flex flex-col gap-6">
        <Div className="flex flex-col items-center gap-5">
          <Skeleton className="h-24 w-24 rounded-[28px]" />
          <Div className="space-y-3 text-center">
            <Skeleton className="mx-auto h-8 w-48 rounded-full" />
            <Skeleton className="mx-auto h-12 w-40 rounded-2xl" />
            <Skeleton className="mx-auto h-5 w-32 rounded-full" />
            <Skeleton className="mx-auto h-4 w-64 rounded-full" />
          </Div>
        </Div>
        <Skeleton className="h-14 w-full rounded-2xl" />
      </Div>
      <Div className="flex gap-3 overflow-hidden">
        <Skeleton className="h-10 w-24 rounded-full" />
        <Skeleton className="h-10 w-28 rounded-full" />
        <Skeleton className="h-10 w-28 rounded-full" />
      </Div>
      <Div className="space-y-4">
        {Array.from({ length: 6 }, (_, index) => (
          <Div
            key={`wallet-item-${index}`}
            className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <Div className="flex items-center gap-4">
              <Skeleton className="h-12 w-12 rounded-2xl" />
              <Div className="space-y-2">
                <Skeleton className="h-4 w-40 rounded-full" />
                <Skeleton className="h-3 w-28 rounded-full" />
              </Div>
            </Div>
            <Div className="space-y-2 text-right">
              <Skeleton className="ml-auto h-4 w-20 rounded-full" />
              <Skeleton className="ml-auto h-3 w-16 rounded-full" />
            </Div>
          </Div>
        ))}
      </Div>
    </LoadingSkeletonRegion>
  )
}

function ContentPageSkeleton({ className, hero = true }) {
  return (
    <LoadingSkeletonRegion label="Loading page" className={cn("min-h-screen bg-gradient-to-b from-gray-50 to-white", className)}>
      <Div className="mx-auto max-w-4xl px-4 py-6">
        <Div className="mb-8 flex items-center gap-4">
          <Skeleton className="h-10 w-10 rounded-full" />
          <Skeleton className="h-8 w-40 rounded-full" />
        </Div>
        {hero ? (
          <Div className="mb-6 rounded-[28px] border border-white/50 bg-white p-6 shadow-sm">
            <Div className="flex flex-col items-center gap-5 text-center">
              <Skeleton className="h-20 w-20 rounded-full" />
              <Skeleton className="h-8 w-56 rounded-full" />
              <SkeletonLines className="w-full max-w-2xl" lines={3} />
            </Div>
          </Div>
        ) : null}
        <Div className="space-y-4 rounded-[28px] border border-white/60 bg-white p-6 shadow-sm">
          <Skeleton className="h-6 w-48 rounded-full" />
          <SkeletonLines lines={5} />
          <Skeleton className="h-44 w-full rounded-[24px]" />
          <SkeletonLines lines={4} />
        </Div>
      </Div>
    </LoadingSkeletonRegion>
  )
}

function RestaurantDetailSkeleton({ className }) {
  return (
    <LoadingSkeletonRegion label="Loading restaurant details" className={cn("min-h-screen bg-white", className)}>
      <Div className="mx-auto max-w-6xl px-4 pb-10 pt-3">
        <Div className="flex items-center justify-between">
          <Skeleton className="h-11 w-11 rounded-full" />
          <Div className="flex gap-3">
            <Skeleton className="h-11 w-24 rounded-full" />
            <Skeleton className="h-11 w-11 rounded-full" />
          </Div>
        </Div>
        <Div className="mt-5 space-y-5">
          <HeroBannerSkeleton compact className="h-56 rounded-[30px]" />
          <Div className="rounded-[30px] border border-slate-200 bg-white p-5 shadow-sm">
            <Div className="space-y-3">
              <Skeleton className="h-8 w-3/4 rounded-full" />
              <Div className="flex flex-wrap gap-2">
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="h-5 w-24 rounded-full" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </Div>
              <SkeletonLines lines={2} />
            </Div>
          </Div>
          {/* Offers banner — matches RestaurantOffersBanner fixed height to prevent CLS */}
          <Div className="h-[92px] rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm">
            <Div className="flex h-full items-center gap-4">
              <Skeleton className="h-12 w-12 shrink-0 rounded-full" />
              <Div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-2/3 rounded-full" />
                <Skeleton className="h-3 w-1/3 rounded-full" />
              </Div>
            </Div>
          </Div>
          <CategoryChipRowSkeleton count={5} />
          <Div className="space-y-4">
            {Array.from({ length: 5 }, (_, index) => (
              <Div
                key={`detail-item-${index}`}
                className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm"
              >
                <Div className="flex items-start gap-4">
                  <Div className="min-w-0 flex-1 space-y-3">
                    <Skeleton className="h-6 w-3/5 rounded-full" />
                    <Skeleton className="h-4 w-20 rounded-full" />
                    <SkeletonLines lines={2} />
                  </Div>
                  <Skeleton className="h-24 w-24 rounded-2xl" />
                </Div>
              </Div>
            ))}
          </Div>
        </Div>
      </Div>
    </LoadingSkeletonRegion>
  )
}

function AuthPortalSkeleton({ className }) {
  return (
    <LoadingSkeletonRegion
      label="Loading authentication portal"
      className={cn(
        "min-h-screen bg-[linear-gradient(180deg,#fffdf8_0%,#fff6ec_45%,#fff1e5_100%)]",
        className
      )}
    >
      <Div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-8">
        <Div className="overflow-hidden rounded-[32px] border border-[#f3dfcf] bg-white/95 p-5 shadow-[0_24px_70px_rgba(235,89,14,0.12)]">
          <Div className="mb-6 flex items-center justify-between">
            <Skeleton className="h-9 w-28 rounded-full bg-[#fff0e1]" />
            <Skeleton className="h-10 w-10 rounded-full bg-[#fff0e1]" />
          </Div>
          <Div className="space-y-4">
            <Skeleton className="h-3 w-20 rounded-full bg-[#ffe4ce]" />
            <Skeleton className="h-10 w-3/4 rounded-2xl bg-[#fff1e3]" />
            <SkeletonLines lines={2} lineClassName="bg-[#ffe6d3]" />
          </Div>
          <Div className="mt-8 space-y-3">
            <Skeleton className="h-12 w-full rounded-2xl bg-[#fff5ed]" />
            <Skeleton className="h-12 w-full rounded-2xl bg-[#fff5ed]" />
            <Skeleton className="h-12 w-full rounded-2xl bg-[#fff5ed]" />
          </Div>
          <Div className="mt-8 grid grid-cols-2 gap-3">
            <Skeleton className="h-11 rounded-2xl bg-[#fff0e1]" />
            <Skeleton className="h-11 rounded-2xl bg-[#fff0e1]" />
          </Div>
        </Div>
      </Div>
    </LoadingSkeletonRegion>
  )
}

function AppShellSkeleton({ className }) {
  return (
    <LoadingSkeletonRegion label="Loading application" className={cn("min-h-screen bg-[radial-gradient(circle_at_top_left,#fff8ef,transparent_34%),linear-gradient(180deg,#fffdf9_0%,#fff8f1_100%)]", className)}>
      <Div className="mx-auto flex min-h-screen max-w-5xl flex-col gap-6 px-5 py-6">
        <Div className="flex items-center justify-between gap-4">
          <Skeleton className="h-11 w-40 rounded-full" />
          <Div className="flex gap-3">
            <Skeleton className="h-11 w-24 rounded-full" />
            <Skeleton className="h-11 w-11 rounded-full" />
          </Div>
        </Div>
        <Div className="rounded-[28px] border border-white/50 bg-white/70 p-4 shadow-sm">
          <Skeleton className="h-48 w-full rounded-[22px]" />
        </Div>
        <Div className="space-y-5">
          <Div className="space-y-3">
            <Skeleton className="h-7 w-52 rounded-full" />
            <CategoryChipRowSkeleton count={5} />
          </Div>
          <RestaurantGridSkeleton count={3} />
        </Div>
      </Div>
    </LoadingSkeletonRegion>
  )
}

export {
  AppShellSkeleton,
  AuthPortalSkeleton,
  CategoryChipRowSkeleton,
  ContentPageSkeleton,
  ExploreGridSkeleton,
  HeroBannerSkeleton,

  LoadingSkeletonRegion,
  OrdersDashboardSkeleton,
  RestaurantCardSkeleton,
  RestaurantDetailSkeleton,
  RestaurantGridSkeleton,
  SkeletonLines,
  TableSkeleton,
  WalletSkeleton,
}
