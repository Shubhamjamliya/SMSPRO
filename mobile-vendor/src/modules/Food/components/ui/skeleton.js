import { Div } from "@/dom/elements";
import { cn } from "@/modules/Food/utils/utils"

function Skeleton({ className, ...props }) {
  return (
    <Div
      aria-hidden="true"
      data-slot="skeleton"
      className={cn(
        "rounded-[calc(var(--radius)-2px)] bg-slate-200/80 animate-pulse",
        className
      )}
      {...props}
    />
  )
}

export { Skeleton }
