// shadcn/Radix Dialog, Popover, Select, Switch, Checkbox and DropdownMenu behaviour.
import { Check, ChevronDown } from "lucide-react-native";
import { createContext, isValidElement, useContext, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "../theme/theme";
import { flatten } from "./children";
import { Button, Div, H2, P, Span, useStyles } from "./elements";
import { FloatingPanel } from "./float";
import { OptionList } from "./forms";
import { Slot } from "./slot";

const OpenContext = createContext(null);
const useOpen = () => useContext(OpenContext);

export function OpenRoot({ open, defaultOpen = false, onOpenChange, children }) {
  const [own, setOwn] = useState(defaultOpen);
  const anchor = useRef(null);
  const shown = open === undefined ? own : open;
  const value = useMemo(() => ({ open: shown, anchor, set(next) { if (open === undefined) setOwn(next); onOpenChange?.(next); } }), [shown, open, onOpenChange]);
  return <OpenContext.Provider value={value}>{children}</OpenContext.Provider>;
}
export function OpenTrigger({ asChild, children, onClick, ...props }) {
  const ctx = useOpen();
  const press = (e) => { onClick?.(e); ctx.set(!ctx.open); };
  return <View ref={ctx.anchor} collapsable={false} style={styles.trigger}>{asChild ? <Slot {...props} onClick={press}>{children}</Slot> : <Button type="button" {...props} onClick={press}>{children}</Button>}</View>;
}
export function OpenClose({ asChild, children, onClick, ...props }) {
  const ctx = useOpen();
  const press = (e) => { onClick?.(e); ctx?.set(false); };
  return asChild ? <Slot {...props} onClick={press}>{children}</Slot> : <Button type="button" {...props} onClick={press}>{children}</Button>;
}

/** Centred card over a dimmed page. `sheet` classes (bottom-0, rounded-t-*) pin it to the bottom. */
export function DialogPanel({ scrim, className = "", style, children, closeButton }) {
  const ctx = useOpen();
  if (!ctx?.open) return null;
  const sheet = /(^|\s)!?bottom-0(\s|$)/.test(className);
  const box = className.split(/\s+/).filter((c) => !/^!?-?(fixed|left-|right-|top-|bottom-|translate-|inset-|z-|w-\[calc|w-full$)/.test(c.replace(/^!/, ""))).join(" ");
  return (
    <Div className={`fixed inset-0 ${scrim} flex flex-col ${sheet ? "justify-end" : "items-center justify-center p-3"}`} onClick={() => ctx.set(false)}>
      <Div className={`relative w-full ${sheet ? "" : "animate-zoom"} max-h-[92%] overflow-y-auto ${box}`} style={style} onClick={(e) => e.stopPropagation()}>
        {children}
        {closeButton}
      </Div>
    </Div>
  );
}
export const DialogHeading = (p) => <H2 {...p} />;
export const DialogText = (p) => <P {...p} />;

export function PopoverPanel({ className = "", align, sideOffset, style, children }) {
  const ctx = useOpen();
  if (!ctx?.open) return null;
  return <FloatingPanel anchor={ctx.anchor} align={align} offset={sideOffset} onClose={() => ctx.set(false)}><Div className={className} style={style}>{children}</Div></FloatingPanel>;
}
export function MenuItem({ className = "", onClick, onSelect, disabled, children }) {
  const ctx = useOpen();
  return <Div className={className} style={disabled ? { opacity: 0.5 } : undefined} onClick={disabled ? undefined : (e) => { onClick?.(e); onSelect?.(e); if (!e.defaultPrevented) ctx.set(false); }}>{children}</Div>;
}

// ---------- Select ----------

const SelectContext = createContext(null);
const textOf = (children) => flatten(children).map((c) => (isValidElement(c) ? textOf(c.props.children) : String(c))).join("");
export const SelectOption = () => null;
export const SelectList = () => null;
export const SelectHeading = () => null;
function readItems(children, out = []) {
  for (const c of flatten(children)) {
    if (!isValidElement(c)) continue;
    if (c.type.$part === "item") out.push({ value: String(c.props.value), label: c.props.textValue || textOf(c.props.children), disabled: c.props.disabled });
    else if (c.type.$part === "label") out.push({ heading: textOf(c.props.children) });
    else readItems(c.props.children, out);
  }
  return out;
}
export function SelectRoot({ value, defaultValue, onValueChange, disabled, children }) {
  const [open, setOpen] = useState(false);
  const [own, setOwn] = useState(defaultValue ?? "");
  const items = readItems(children);
  const current = String(value === undefined ? own : value ?? "");
  const context = { current, items, disabled, open: () => setOpen(true) };
  return (
    <SelectContext.Provider value={context}>
      {children}
      <OptionList open={open} options={items} current={current} onClose={() => setOpen(false)} onChoose={(o) => { setOpen(false); if (value === undefined) setOwn(o.value); onValueChange?.(o.value); }} />
    </SelectContext.Provider>
  );
}
export function SelectButton({ className, children, disabled, ...props }) {
  const ctx = useContext(SelectContext);
  const off = disabled || ctx.disabled;
  return <Button type="button" {...props} className={className} disabled={off} onClick={ctx.open}>{children}<ChevronDown size={16} color="#737373" opacity={0.5} /></Button>;
}
export function SelectedValue({ placeholder, className, children }) {
  const ctx = useContext(SelectContext);
  const found = ctx.items.find((i) => !i.heading && i.value === ctx.current);
  return <Span className={`truncate shrink text-left ${found ? "" : "text-muted-foreground"} ${className || ""}`}>{children ?? found?.label ?? placeholder ?? ""}</Span>;
}

// ---------- Switch & checkbox ----------

const STATE = /data-\[state=(checked|unchecked)\]:(\S+)/g;
const forState = (className = "", on) => className.replace(STATE, (_, s, c) => ((s === "checked") === on ? c : ""));

export function SwitchControl({ checked, defaultChecked = false, onCheckedChange, disabled, className = "", id, ...props }) {
  const [own, setOwn] = useState(defaultChecked);
  const on = Boolean(checked === undefined ? own : checked);
  const { box } = useStyles(forState(className, on));
  const width = typeof box.width === "number" ? box.width : 44;
  const height = typeof box.height === "number" ? box.height : 24;
  const thumb = height - 4;
  return (
    <Pressable nativeID={id} disabled={disabled} hitSlop={10} accessibilityRole="switch" accessibilityLabel={props["aria-label"]} accessibilityState={{ checked: on, disabled: Boolean(disabled) }}
      onPress={() => { if (checked === undefined) setOwn(!on); onCheckedChange?.(!on); }} style={[box, { width, height, flexShrink: 0, borderRadius: 99, padding: 2, opacity: disabled ? 0.5 : 1 }]}>
      <View style={[styles.thumb, { width: thumb, height: thumb, transform: [{ translateX: on ? width - thumb - 4 : 0 }] }]} />
    </Pressable>
  );
}
export function CheckboxControl({ checked, onCheckedChange, disabled, className = "", id }) {
  const theme = useTheme();
  const on = checked === true || checked === "indeterminate";
  const { box } = useStyles(forState(className, on));
  return (
    <Pressable nativeID={id} disabled={disabled} hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: Boolean(disabled) }} onPress={() => onCheckedChange?.(!on)}
      style={[styles.check, on && { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary }, box, disabled && { opacity: 0.5 }]}>
      {on ? <Check size={14} color="#fff" strokeWidth={3} /> : null}
    </Pressable>
  );
}
const styles = StyleSheet.create({
  trigger: { alignSelf: "stretch" },
  thumb: { borderRadius: 99, backgroundColor: "#fff", boxShadow: "0px 2px 6px rgba(0,0,0,0.2)" },
  check: { width: 16, height: 16, borderRadius: 4, borderWidth: 1, borderColor: "#d4d4d4", alignItems: "center", justifyContent: "center" },
});
