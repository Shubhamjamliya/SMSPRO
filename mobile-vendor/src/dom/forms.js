// <form>, <input>, <textarea>, <select>: native controls with the web's change events and the
// browser's own validation (required, min/max, pattern, email) before a submit goes out.
import DateTimePicker from "@react-native-community/datetimepicker";
import { Check, ChevronDown } from "lucide-react-native";
import { isValidElement, useContext, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { FlatList, Keyboard, Modal, Pressable, StyleSheet, Text as RNText, TextInput, View } from "react-native";
import { useTheme } from "../theme/theme";
import { flatten } from "./children";
import { domEvent, FormContext, LabelContext, LayoutContext, nativeText, useInheritedText } from "./context";
import { Box, boxStyle, registerId, useStyles } from "./elements";
import { pickFiles } from "./files";
import { useAutocompleteInput } from "./maps";
import { Suggestions } from "./suggest";
import { toast } from "./toast";
import { useTranslate } from "./translate";

const asInline = (component, name) => Object.assign(component, { $inline: "box", displayName: name });

// ---------- Form ----------

const EMAIL = /^[^\s@]+@[^\s@]+$/;
function problem(f) {
  const v = f.value ?? "";
  const empty = f.type === "checkbox" ? !f.checked : String(v).trim() === "";
  if (f.required && empty) return f.type === "checkbox" ? "Please tick this box to continue." : `Please fill in ${f.label || "all required fields"}.`;
  if (empty) return null;
  if (f.type === "email" && !EMAIL.test(v)) return "Please enter a valid email address.";
  if (f.type === "number" && Number.isNaN(Number(v))) return `Please enter a number${f.label ? ` in ${f.label}` : ""}.`;
  if (f.type === "number" && f.min !== undefined && Number(v) < Number(f.min)) return `${f.label || "Value"} must be at least ${f.min}.`;
  if (f.type === "number" && f.max !== undefined && Number(v) > Number(f.max)) return `${f.label || "Value"} must be at most ${f.max}.`;
  if (f.minLength && String(v).length < f.minLength) return `${f.label || "Value"} needs at least ${f.minLength} characters.`;
  if (f.pattern && !new RegExp(`^(?:${f.pattern})$`).test(v)) return f.title || `Please match the requested format${f.label ? ` for ${f.label}` : ""}.`;
  return null;
}

export function Form({ onSubmit, noValidate, children, ...props }) {
  const fields = useRef(new Map());
  const submitRef = useRef(onSubmit);
  useEffect(() => { submitRef.current = onSubmit; });
  const form = useMemo(() => ({
    register: (id, read) => { fields.current.set(id, read); return () => fields.current.delete(id); },
    submit: () => {
      if (!noValidate) {
        for (const read of fields.current.values()) {
          const f = read();
          const message = f.disabled ? null : problem(f);
          if (message) {
            toast.error(message);
            f.focus?.();
            return;
          }
        }
      }
      Keyboard.dismiss();
      submitRef.current?.(domEvent({ reset() {}, checkValidity: () => true }));
    },
  }), [noValidate]);
  return <FormContext.Provider value={form}><Box tag="form" {...props}>{children}</Box></FormContext.Provider>;
}

function useField(read) {
  const form = useContext(FormContext);
  const key = useId();
  const latest = useRef(read);
  useEffect(() => { latest.current = read; });
  useEffect(() => form?.register(key, () => latest.current()), [form, key]);
}

// ---------- Text inputs ----------

const KEYBOARD = { email: "email-address", tel: "phone-pad", number: "decimal-pad", url: "url", search: "default" };
const INPUT_MODE = { numeric: "number-pad", decimal: "decimal-pad", tel: "phone-pad", email: "email-address", url: "url" };
const PASSTHROUGH = new Set(["text", "email", "tel", "number", "url", "search", "password", undefined, ""]);

export const Input = asInline(function Input(props) {
  const { type } = props;
  if (type === "hidden") return null;
  if (type === "file") return <FileInput {...props} />;
  if (type === "checkbox" || type === "radio") return <CheckInput {...props} />;
  if (type === "date" || type === "time" || type === "month" || type === "datetime-local") return <DateInput {...props} />;
  if (type === "range") return <RangeInput {...props} />;
  if (type === "color") return null;
  return <TextField {...props} type={PASSTHROUGH.has(type) ? type : "text"} />;
}, "input");

export const Textarea = asInline(function Textarea(props) {
  return <TextField {...props} multiline />;
}, "textarea");

function TextField({ type, className, style, value, defaultValue, onChange, onInput, onKeyDown, onKeyUp, onKeyPress, onFocus, onBlur, onPaste, onClick, placeholder, disabled, readOnly, maxLength, autoFocus, inputMode, multiline, rows, ref, id, name, required, min, max, step, pattern, minLength, title, autoComplete, autoCapitalize, spellCheck, ...rest }) {
  const translate = useTranslate();
  const theme = useTheme();
  const layout = useContext(LayoutContext);
  const label = useContext(LabelContext);
  const form = useContext(FormContext);
  const [focused, setFocused] = useState(false);
  const [own, setOwn] = useState(defaultValue ?? "");
  const [places, setPlaces] = useState(null);
  const attachPlaces = useAutocompleteInput();
  const bag = useStyles(className, style, { focus: focused, disabled: Boolean(disabled) });
  // Form controls don't inherit weight/align from a surrounding button or heading.
  const text = useInheritedText(INPUT_TEXT, bag.text);
  const node = useRef(null);
  const [, redraw] = useState(0);
  const box = Number(maxLength) === 1;
  const controlled = value !== undefined;
  const shown = controlled ? value ?? "" : own;
  const current = useRef(shown);
  useEffect(() => { current.current = shown; });
  // A browser shows the start of a long value that isn't being edited; Android shows its end.
  useEffect(() => {
    if (focused || String(shown ?? "").length <= 24) return undefined;
    node.current?.setSelection?.(0, 0);
    if (!multiline) return undefined;
    // Several lines scroll back only once they are laid out.
    const timer = setTimeout(() => { node.current?.setSelection?.(1, 1); node.current?.setSelection?.(0, 0); }, 120);
    return () => clearTimeout(timer);
  }, [shown, focused, multiline]);

  const target = (v) => ({ value: v, name, id, type: type || "text", checked: false, dataset: {}, style: {}, focus: () => node.current?.focus(), blur: () => node.current?.blur(), select() {}, setSelectionRange() {} });
  const handle = useMemo(() => ({
    focus: () => { next = { node, at: Date.now(), type: (c) => typed.current(c) }; node.current?.focus(); },
    blur: () => node.current?.blur(),
    select: () => node.current?.setSelection?.(0, String(current.current).length),
    click: () => node.current?.focus(),
    scrollIntoView() {},
    setSelectionRange() {},
    get value() { return String(current.current ?? ""); },
    set value(v) { setOwn(v); },
    setSuggestions: setPlaces,
    addEventListener() {},
    removeEventListener() {},
    setAttribute() {},
    style: {},
  }), []);
  useEffect(() => attachPlaces?.(handle), [attachPlaces, handle]);
  useImperativeHandle(ref, () => handle, [handle]);
  useEffect(() => registerId(id, { current: handle }), [id, handle]);
  useEffect(() => label?.register(handle.focus), [label, handle]);
  useField(() => ({ type, value: controlled ? value : own, required, min, max, pattern, minLength, title, disabled, label: String(rest["aria-label"] || placeholder || "").replace(/^(enter|e\.g\.?)\s+/i, "").trim().slice(0, 40), focus: handle.focus }));

  const change = (raw) => {
    let v = raw;
    const had = String(shown ?? "");
    if (box && raw.length > 1) {
      const added = raw.startsWith(had) ? raw.slice(had.length) : raw.endsWith(had) ? raw.slice(0, raw.length - had.length) : raw;
      redraw((n) => n + 1);
      // A pasted or SMS-filled code goes to the page's paste handler.
      if (added.length > 1 && onPaste) return onPaste(domEvent(target(shown), { clipboardData: { getData: () => added } }));
      if (had) {
        // Typed before the cursor reached the next box: it belongs there.
        if (next && next.node !== node && Date.now() - next.at < 600) next.type(added.slice(0, 1));
        return undefined;
      }
      v = added.slice(0, 1);
    }
    if (type === "number") v = v.replace(/[^\d.-]/g, "");
    if (!controlled) setOwn(v);
    const e = domEvent(target(v));
    onInput?.(e);
    onChange?.(e);
    return undefined;
  };
  const typed = useRef(change);
  useLayoutEffect(() => { typed.current = change; });
  if (bag.flags.display === "none") return null;

  const s = boxStyle(bag, layout === "cell" ? "col" : layout, { tag: "input" });
  const t = { ...nativeText(text) };
  // placeholder:font-normal and friends apply while the field is empty.
  const hint = bag.states.placeholder?.text;
  if (hint && !shown && (hint.fontWeight || hint.fontSize || hint.tracking !== undefined)) {
    const { fontFamily, fontWeight, fontSize, letterSpacing } = nativeText({ ...text, ...Object.fromEntries(Object.entries(hint).filter(([, v]) => v !== undefined)) });
    Object.assign(t, { fontFamily, fontWeight, fontSize, letterSpacing });
  }
  const lineHeight = t.lineHeight || text.fontSize * 1.5;
  const pv = (k) => s[k] ?? s.paddingVertical ?? s.padding ?? 0;
  const border = (s.borderWidth || 0) * 2;
  if (!multiline && s.height === undefined) s.minHeight = Math.max(Number(s.minHeight) || 0, lineHeight + pv("paddingTop") + pv("paddingBottom") + border);
  if (multiline) {
    s.minHeight = Math.max(typeof s.minHeight === "number" ? s.minHeight : 0, lineHeight * (rows || 2) + pv("paddingTop") + pv("paddingBottom") + border);
    t.textAlignVertical = "top";
  } else t.lineHeight = undefined;
  if (s.width === undefined && s.flexGrow === undefined && (layout === "row" || layout === "wrap")) s.flexGrow = layout === "row" ? 1 : 0;
  if (s.width === undefined && layout === "wrap") s.minWidth = s.minWidth ?? 170;
  if (s.paddingVertical === undefined && s.padding === undefined) { s.paddingTop = s.paddingTop ?? 0; s.paddingBottom = s.paddingBottom ?? 0; }
  delete s.overflow;
  // Android drops a field's padding when its shadow (the focus ring) changes; a padding that is a
  // hair different makes React Native set it again.
  if (focused && typeof pv("paddingLeft") === "number") s.paddingLeft = (s.paddingLeft ?? s.paddingHorizontal ?? s.padding ?? 0) + 0.05;

  const keyboardType = INPUT_MODE[inputMode] || KEYBOARD[type] || "default";
  const secret = type === "password";
  const field = (
    <TextInput
      ref={node}
      style={[t, s]}
      value={String(shown ?? "")}
      onChangeText={change}
      onFocus={() => { setFocused(true); onFocus?.(domEvent(target(shown))); }}
      onBlur={() => { setFocused(false); onBlur?.(domEvent(target(shown))); }}
      onKeyPress={(e) => {
        const key = e.nativeEvent.key;
        const ev = domEvent(target(shown), { key, code: key, keyCode: key === "Enter" ? 13 : key === "Backspace" ? 8 : 0 });
        if (key !== "Enter" || multiline) { onKeyDown?.(ev); onKeyPress?.(ev); onKeyUp?.(ev); }
      }}
      onSubmitEditing={() => {
        if (multiline) return;
        const ev = domEvent(target(shown), { key: "Enter", code: "Enter", keyCode: 13 });
        onKeyDown?.(ev);
        onKeyPress?.(ev);
        if (!ev.defaultPrevented) form?.submit();
      }}
      placeholder={placeholder ? translate(placeholder) : undefined}
      placeholderTextColor={bag.states.placeholder?.text.color || bag.flags.placeholderColor || theme.colors.gray[400]}
      selectionColor={theme.colors.primary}
      editable={!disabled && !readOnly}
      maxLength={maxLength && maxLength > 0 && !box ? Number(maxLength) : undefined}
      autoFocus={autoFocus}
      keyboardType={keyboardType}
      secureTextEntry={secret}
      multiline={Boolean(multiline)}
      numberOfLines={multiline ? rows : undefined}
      autoCapitalize={autoCapitalize === "none" || autoCapitalize === "off" || secret || type === "email" || type === "url" ? "none" : autoCapitalize === "characters" ? "characters" : "sentences"}
      autoCorrect={type === "email" || secret ? false : undefined}
      autoComplete={autoComplete === "one-time-code" ? "sms-otp" : undefined}
      underlineColorAndroid="transparent"
      accessibilityLabel={rest["aria-label"]}
      testID={rest["data-testid"]}
    />
  );
  if (!places) return field;
  return <>{field}{focused ? <Suggestions source={places} text={shown} anchor={node} onPick={change} /> : null}</>;
}
// The field a page moved the cursor to last.
let next = null;
const INPUT_TEXT = { fontWeight: 400, textAlign: "left", textTransform: "none", tracking: 0, leading: 1.5 };

// ---------- Checkbox & radio ----------

function CheckInput({ type, checked, defaultChecked, onChange, disabled, className = "", style, name, value, id, ref, required, onClick, ...rest }) {
  const theme = useTheme();
  const label = useContext(LabelContext);
  const [own, setOwn] = useState(Boolean(defaultChecked));
  const on = checked === undefined ? own : Boolean(checked);
  const bag = useStyles(className, style);
  const toggle = () => {
    if (disabled || (type === "radio" && on)) return;
    const next = type === "radio" ? true : !on;
    if (checked === undefined) setOwn(next);
    const e = domEvent({ checked: next, value, name, id, type });
    onClick?.(e);
    onChange?.(e);
  };
  const latest = useRef(toggle);
  useEffect(() => { latest.current = toggle; });
  const handle = useMemo(() => ({ click: () => latest.current(), focus() {} }), []);
  useImperativeHandle(ref, () => handle, [handle]);
  useEffect(() => registerId(id, { current: handle }), [id, handle]);
  useEffect(() => label?.register(handle.click), [label, handle]);
  useField(() => ({ type, checked: on, value, required, disabled, label: rest["aria-label"] }));
  if (bag.flags.srOnly || bag.flags.display === "none" || bag.box.opacity === 0) return null;
  const accent = /accent-\S+|text-\S+/.test(className) && bag.text.color ? bag.text.color : theme.colors.primary;
  const size = typeof bag.box.width === "number" ? bag.box.width : 16;
  const { marginTop, marginRight, marginLeft, marginBottom } = bag.box;
  return (
    <Pressable onPress={toggle} disabled={disabled} hitSlop={10} accessibilityRole={type} accessibilityState={{ checked: on, disabled }}
      style={{ width: size, height: size, marginTop, marginRight, marginLeft, marginBottom, flexShrink: 0, borderRadius: type === "radio" ? size : 4, borderWidth: on && type !== "radio" ? 0 : 1.5, borderColor: on ? accent : theme.colors.gray[400], backgroundColor: on && type !== "radio" ? accent : "#fff", alignItems: "center", justifyContent: "center", opacity: disabled ? 0.5 : 1 }}>
      {on ? (type === "radio" ? <View style={{ width: size / 2, height: size / 2, borderRadius: size, backgroundColor: accent }} /> : <Check size={size - 3} color="#fff" strokeWidth={3.5} />) : null}
    </Pressable>
  );
}

function RangeInput({ value, min = 0, max = 100, step = 1, onChange, className, style, disabled }) {
  const theme = useTheme();
  const [width, setWidth] = useState(1);
  const ratio = Math.min(1, Math.max(0, (Number(value) - min) / (max - min || 1)));
  const set = (x) => {
    const raw = Number(min) + (Math.min(width, Math.max(0, x)) / width) * (max - min);
    const v = Math.round(raw / step) * step;
    onChange?.(domEvent({ value: String(Number(v.toFixed(4))) }));
  };
  return (
    <Box className={className} style={style}>
      <View style={{ height: 28, width: "100%", justifyContent: "center" }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => !disabled} onMoveShouldSetResponder={() => !disabled} onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => set(e.nativeEvent.locationX)} onResponderMove={(e) => set(e.nativeEvent.locationX)}>
        <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: theme.colors.gray[200] }}>
          <View style={{ height: 6, borderRadius: 3, width: `${ratio * 100}%`, backgroundColor: theme.colors.primary }} />
        </View>
        <View pointerEvents="none" style={{ position: "absolute", left: ratio * (width - 18), width: 18, height: 18, borderRadius: 9, backgroundColor: theme.colors.primary }} />
      </View>
    </Box>
  );
}

// ---------- Files ----------

function FileInput({ accept, multiple, capture, onChange, disabled, id, ref, className, children }) {
  const label = useContext(LabelContext);
  const latest = useRef(null);
  useEffect(() => {
    latest.current = async () => {
      if (disabled) return;
      const files = await pickFiles({ accept, multiple, capture });
      if (files.length) onChange?.(domEvent({ files, value: files[0].name, id, type: "file" }));
    };
  });
  const handle = useMemo(() => ({ click: () => latest.current?.(), focus() {}, value: "", files: [] }), []);
  useImperativeHandle(ref, () => handle, [handle]);
  useEffect(() => registerId(id, { current: handle }), [id, handle]);
  useEffect(() => label?.register(handle.click), [label, handle]);
  // Visible file inputs are invisible tap areas over a drop zone, or the plain browser control.
  if (/(^|\s)hidden(\s|$)|sr-only/.test(className || "")) return null;
  if (/opacity-0/.test(className || "")) return <Pressable style={[StyleSheet.absoluteFill, { zIndex: 10 }]} onPress={handle.click} accessibilityLabel="Choose file">{children}</Pressable>;
  return <Box tag="button" className={`${className || ""} flex items-center`} onClick={handle.click}><RNText style={{ color: "#475569" }}>Choose file</RNText></Box>;
}

// ---------- Date & time ----------

const pad = (n) => String(n).padStart(2, "0");
const toValue = (d, type) => {
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return type === "time" ? time : type === "month" ? date.slice(0, 7) : type === "datetime-local" ? `${date}T${time}` : date;
};
const fromValue = (v, type) => {
  if (!v) return null;
  const d = type === "time" ? new Date(`2000-01-01T${String(v).slice(0, 5)}:00`) : type === "month" ? new Date(`${v}-01T00:00:00`) : type === "date" ? new Date(`${String(v).slice(0, 10)}T00:00:00`) : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
const show = (d, type) => {
  const date = `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;
  const h = d.getHours();
  const time = `${pad(h % 12 || 12)}:${pad(d.getMinutes())} ${h < 12 ? "am" : "pm"}`;
  return type === "time" ? time : type === "month" ? d.toLocaleDateString("en-IN", { month: "long", year: "numeric" }) : type === "datetime-local" ? `${date} ${time}` : date;
};
const EMPTY_TEXT = { date: "dd-mm-yyyy", time: "--:-- --", month: "--------- ----", "datetime-local": "dd-mm-yyyy --:-- --" };

function DateInput({ type, value, defaultValue, onChange, onBlur, min, max, disabled, readOnly, className, style, id, name, ref, required, ...rest }) {
  const theme = useTheme();
  const label = useContext(LabelContext);
  const [own, setOwn] = useState(defaultValue || "");
  const [step, setStep] = useState(null);
  const current = value === undefined ? own : value;
  const date = fromValue(current, type);
  const draft = useRef(null);
  const latest = useRef(null);
  useEffect(() => { latest.current = () => !disabled && !readOnly && setStep(type === "time" ? "time" : "date"); });
  const handle = useMemo(() => ({ click: () => latest.current(), focus: () => latest.current(), showPicker: () => latest.current(), blur() {} }), []);
  useImperativeHandle(ref, () => handle, [handle]);
  useEffect(() => registerId(id, { current: handle }), [id, handle]);
  useEffect(() => label?.register(handle.click), [label, handle]);
  useField(() => ({ type, value: current, required, disabled, label: rest["aria-label"] || "the date" }));
  const emit = (d) => {
    const v = toValue(d, type);
    if (value === undefined) setOwn(v);
    const e = domEvent({ value: v, name, id, type });
    onChange?.(e);
    onBlur?.(e);
  };
  const picked = (event, d) => {
    const was = step;
    setStep(null);
    if (event.type === "dismissed" || !d) return;
    if (type === "datetime-local" && was === "date") { draft.current = d; setStep("time"); return; }
    if (type === "datetime-local") { const x = new Date(draft.current); x.setHours(d.getHours(), d.getMinutes()); emit(x); return; }
    emit(d);
  };
  return (
    <>
      <Box tag="input" className={`flex items-center justify-between ${className || ""}`} style={style} onClick={handle.click} disabled={disabled} aria-label={rest["aria-label"]}>
        <DateText muted={!date}>{date ? show(date, type) : EMPTY_TEXT[type]}</DateText>
      </Box>
      {step ? <DateTimePicker mode={step} value={date || new Date()} minimumDate={step === "date" ? fromValue(min, type) || undefined : undefined} maximumDate={step === "date" ? fromValue(max, type) || undefined : undefined} onChange={picked} accentColor={theme.colors.primary} /> : null}
    </>
  );
}
function DateText({ children, muted }) {
  const theme = useTheme();
  const t = useInheritedText({ fontWeight: 400 });
  return <RNText numberOfLines={1} style={[nativeText(t), { flexShrink: 1 }, muted && { color: theme.colors.gray[500] }]}>{children}</RNText>;
}

// ---------- Select ----------

const textOf = (children) => flatten(children).map((c) => (isValidElement(c) ? textOf(c.props.children) : String(c))).join("");
function readOptions(children, out = []) {
  for (const c of flatten(children)) {
    if (!isValidElement(c)) continue;
    if (c.type === Optgroup) { out.push({ heading: c.props.label }); readOptions(c.props.children, out); } else if (c.type === Option) {
      const label = textOf(c.props.children);
      out.push({ value: String(c.props.value ?? label), label, disabled: c.props.disabled, hidden: c.props.hidden });
    } else readOptions(c.props.children, out);
  }
  return out;
}
export const Option = () => null;
export const Optgroup = () => null;

export const Select = asInline(function Select({ value, defaultValue, onChange, children, disabled, className, style, id, name, ref, required, onFocus, onBlur, ...rest }) {
  const label = useContext(LabelContext);
  const layout = useContext(LayoutContext);
  const [open, setOpen] = useState(false);
  const [own, setOwn] = useState(defaultValue ?? "");
  const options = readOptions(children);
  const current = String(value === undefined ? own : value ?? "");
  const selected = options.find((o) => o.value === current) || options.find((o) => !o.heading);
  const handle = useMemo(() => ({ click: () => setOpen(true), focus: () => setOpen(true), blur() {} }), []);
  useImperativeHandle(ref, () => handle, [handle]);
  useEffect(() => registerId(id, { current: handle }), [id, handle]);
  useEffect(() => (disabled ? undefined : label?.register(handle.click)), [label, handle, disabled]);
  useField(() => ({ type: "select", value: current, required, disabled, label: rest["aria-label"] || (selected?.label || "").replace(/^(select|choose)\s+/i, "") }));
  const choose = (o) => {
    setOpen(false);
    if (value === undefined) setOwn(o.value);
    onChange?.(domEvent({ value: o.value, name, id, type: "select-one" }));
  };
  const own_arrow = /appearance-none/.test(className || "");
  const fluid = /(^|\s)(w-|flex-1)/.test(className || "") || layout === "col";
  return (
    <>
      <Box tag="select" className={`flex items-center justify-between gap-1 ${fluid ? "" : "self-start"} ${className || ""}`} style={style} onClick={() => setOpen(true)} disabled={disabled} aria-label={rest["aria-label"]}>
        <SelectText>{selected?.label ?? ""}</SelectText>
        {own_arrow ? null : <ChevronDown size={15} color="#64748B" />}
      </Box>
      <OptionList open={open} options={options.filter((o) => !o.hidden)} current={current} onChoose={choose} onClose={() => setOpen(false)} />
    </>
  );
}, "select");

function SelectText({ children }) {
  const t = useInheritedText({ textAlign: "left" });
  return <RNText numberOfLines={1} style={[nativeText(t), { flexShrink: 1 }]}>{children}</RNText>;
}

export function OptionList({ open, options, current, onChoose, onClose, title }) {
  const theme = useTheme();
  const t = useInheritedText({ fontSize: 16, leading: 1.5, fontWeight: 400, color: theme.colors.gray[900], textAlign: "left", textTransform: "none", tracking: 0 });
  if (!open) return null;
  const start = Math.max(0, options.findIndex((o) => o.value === current) - 3);
  return (
    <Modal transparent visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose}>
        <View style={styles.list}>
          {title ? <RNText style={[nativeText(t), styles.heading]}>{title}</RNText> : null}
          <FlatList
            data={options}
            keyExtractor={(o, i) => `${o.value ?? o.heading}-${i}`}
            initialScrollIndex={options.length > 8 ? start : 0}
            getItemLayout={(_, index) => ({ length: 50, offset: 50 * index, index })}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item: o }) => o.heading ? (
              <View style={styles.option}><RNText style={[nativeText(t), { fontSize: 13, color: theme.colors.gray[500] }]}>{o.heading}</RNText></View>
            ) : (
              <Pressable disabled={o.disabled} onPress={() => onChoose(o)} android_ripple={{ color: theme.colors.gray[200] }} style={[styles.option, o.disabled && { opacity: 0.4 }]}>
                <RNText numberOfLines={1} style={[nativeText(t), { flex: 1 }]}>{o.label}</RNText>
                {o.value === current ? <Check size={18} color={theme.colors.primary} /> : null}
              </Pressable>
            )}
          />
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", padding: 24 },
  list: { width: "100%", maxWidth: 400, maxHeight: "75%", backgroundColor: "#fff", borderRadius: 14, overflow: "hidden", paddingVertical: 6 },
  option: { height: 50, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", gap: 10 },
  heading: { paddingHorizontal: 20, paddingVertical: 10, fontSize: 14 },
});
