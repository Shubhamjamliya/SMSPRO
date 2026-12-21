// @native Radix select → native option list.
import { SelectButton, SelectedValue, SelectRoot } from "@/dom/dialog";
import { cn } from "@/lib/utils";

const Select = SelectRoot;
const SelectValue = SelectedValue;
const SelectTrigger = ({ className, size = "default", ...props }) => (
  <SelectButton className={cn("border-input bg-background text-foreground flex w-fit items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm whitespace-nowrap shadow-xs", size === "sm" ? "h-8" : "h-9", className)} {...props} />
);
// The list reads its options from these elements; they draw nothing in place.
const SelectContent = () => null;
const SelectGroup = () => null;
const SelectItem = Object.assign(() => null, { $part: "item" });
const SelectLabel = Object.assign(() => null, { $part: "label" });
const SelectSeparator = () => null;
export { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue };
