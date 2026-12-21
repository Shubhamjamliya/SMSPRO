// @native Radix popover → native floating panel.
import { OpenRoot, OpenTrigger, PopoverPanel } from "@/dom/dialog";
import { cn } from "@/lib/utils";

const Popover = OpenRoot;
const PopoverTrigger = OpenTrigger;
const PopoverAnchor = ({ children }) => children;
const PopoverContent = ({ className, align = "center", sideOffset = 4, ...props }) => (
  <PopoverPanel align={align} sideOffset={sideOffset} className={cn("bg-popover text-popover-foreground w-72 rounded-md border p-4 shadow-md", className)} {...props} />
);
export { Popover, PopoverTrigger, PopoverContent, PopoverAnchor };
