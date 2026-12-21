// @native
import { Label as LabelElement } from "@/dom/elements";
import { cn } from "@/lib/utils";

export const Label = ({ className, ...props }) => <LabelElement className={cn("flex items-center gap-2 text-sm leading-none font-medium", className)} {...props} />;
