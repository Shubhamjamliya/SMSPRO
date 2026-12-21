// @native
import { SwitchControl } from "@/dom/dialog";
import { cn } from "@/lib/utils";

export const Switch = ({ className, ...props }) => <SwitchControl className={cn("h-6 w-11 data-[state=checked]:bg-foreground data-[state=unchecked]:bg-input", className)} {...props} />;
