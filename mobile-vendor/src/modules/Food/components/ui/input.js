import { Input as ElInput } from "@/dom/forms";
import * as React from "react"

import { cn } from "@/modules/Food/utils/utils"

const Input = React.forwardRef(
  (props, ref) => {
    const { className, type, value, ...restProps } = props

    // Ensure value is always a string (never undefined/null) when provided
    // This prevents "uncontrolled to controlled" React warnings
    // When value prop exists (even if undefined), always convert to string
    // This ensures React sees it as controlled from the start
    const safeValue = value == null ? "" : String(value)

    // If value prop was provided in original props (even if undefined), always use string
    // This ensures React sees it as controlled from the start, preventing warnings
    // Only omit value prop if it was never provided in the first place (uncontrolled input)
    const hasValueProp = "value" in props
    const inputProps = hasValueProp
      ? { ...restProps, value: safeValue }
      : restProps

    return (
      <ElInput
        ref={ref}
        type={type}
        data-slot="input"
        className={cn(
          "text-foreground placeholder:text-muted-foreground border-input h-9 w-full min-w-0 rounded-md border bg-background px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
          "",
          "",
          className
        )}
        {...inputProps}
      />
    )
  }
)

Input.displayName = "Input"

export { Input }
