import { Span } from "@/dom/elements";

export function Badge({ className = "", children, ...props }) {
  return <Span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${className}`.trim()} {...props}>{children}</Span>;
}
