// Native elements with the web screens' vocabulary. Each renders plain React Native views
// (View, Text, Pressable, ScrollView, Modal); nothing here is a WebView.
//
//   <Div className="flex items-center gap-2 p-4 bg-white rounded-xl" onClick={...}>
//
// Layout follows CSS: blocks stack, runs of text and inline items flow together, flex/grid use
// Yoga, text styles inherit, `fixed inset-0` opens a real Modal, overflow-y-auto scrolls.
import { Children, cloneElement, createElement, isValidElement, useContext, useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Animated, BackHandler, Linking, Modal, Platform, Pressable, StatusBar, StyleSheet, Text as RNText, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useKeyboardHeight } from "./keyboard";
import { useTheme } from "../theme/theme";
import { Animate } from "./animate";
import { applySiblingVariants, findCloseHandler, flatten, isPlainText, isShortLabel, kindOf } from "./children";
import { domEvent, FormContext, InsideContext, InTextContext, LabelContext, LayoutContext, ListContext, LooseContext, nativeText, PageContext, SizedContext, TextStyleContext, useInheritedText } from "./context";
import { inlineStyle } from "./css";
import { FloatHost } from "./float";
import { KeyboardSpacer } from "./keyboard";
import { Overlay, OverlayContext } from "./overlay";
import { ScrollBox, Sticky } from "./scroll-box";
import { NoTranslate, useTranslate } from "./translate";
import { useTouch } from "./touch";
import { EMPTY, tw } from "./tw";

const ids = new Map();
export const registerId = (id, entry) => {
  if (!id) return undefined;
  ids.set(id, entry);
  return () => { if (ids.get(id) === entry) ids.delete(id); };
};
export const elementById = (id) => ids.get(id) || null;

export function useStyles(ownClass, style, states = {}, tag) {
  const theme = useTheme();
  const rules = useContext(InsideContext);
  let className = ownClass || "";
  if (theme.scoped && tag) className += theme.scoped(className, tag, style);
  if (rules) for (const [target, util] of rules) if (target === "svg" ? tag === "svg" : ` ${className} `.includes(` ${target} `)) className += ` ${util}`;
  const bag = tw(className, theme);
  const inline = useMemo(() => (style ? inlineStyle(style, theme) : null), [style, theme]);
  return useMemo(() => {
    const on = Object.keys(states).filter((s) => states[s] && bag.states[s]).map((s) => bag.states[s]);
    if (!inline && !on.length) return bag;
    return {
      box: Object.assign({}, bag.box, ...on.map((s) => s.box), inline?.box),
      text: Object.assign({}, bag.text, ...on.map((s) => s.text), inline?.text),
      flags: Object.assign({}, bag.flags, ...on.map((s) => s.flags), inline?.flags),
      states: bag.states,
      inside: bag.inside,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- states is a literal of booleans
  }, [bag, inline, ...Object.values(states)]);
}

/** Final box style for an element inside a parent laid out as `layout`. */
export function boxStyle(bag, layout, { tag, children, pageHeight, isText } = {}) {
  const { flags } = bag;
  const s = { ...bag.box };
  const row = layout === "row" || layout === "wrap";
  if (flags.flex !== undefined) {
    s.flexGrow = flags.flex;
    s.flexShrink = s.flexShrink ?? 1;
    if (row) {
      s.flexBasis = s.flexBasis ?? 0;
      s.minWidth = s.minWidth ?? 0;
    } else if (layout === "col") s.minHeight = s.minHeight ?? 0;
  }
  const absolute = s.position === "absolute";
  // A percentage height of a parent without one is auto; the minimum then decides.
  if (s.height === "100%" && typeof s.minHeight === "number" && !absolute) delete s.height;
  if (absolute && s.top === 0 && s.bottom === 0 && s.height === "100%" && tag !== "img" && tag !== "icon") delete s.height;
  if (absolute && s.left === 0 && s.right === 0 && s.width === "100%" && tag !== "img" && tag !== "icon") delete s.width;
  if (row && s.flexShrink === undefined && !absolute) {
    const rigid = typeof s.width === "number" || flags.nowrap || tag === "img" || tag === "icon" || ((isText || tag === "button") && !flags.lines && isShortLabel(children, tag === "button"));
    s.flexShrink = rigid ? 0 : 1;
  }
  if (layout === "wrap" && s.maxWidth === undefined) s.maxWidth = "100%";
  // A <button> is as wide as its label unless it is told otherwise.
  const hugs = tag === "button" && layout === "block" && s.width === undefined && !absolute;
  if (flags.centerX) {
    if (hugs) s.alignSelf = s.alignSelf ?? "center";
    else if (row || absolute) s.marginHorizontal = "auto";
    else if (s.width !== undefined || s.maxWidth !== undefined || flags.fit) {
      s.alignSelf = "center";
      if (s.width === undefined && !flags.fit) s.width = "100%";
    }
  } else if ((flags.fit || hugs) && !row && !absolute) s.alignSelf = s.alignSelf ?? "flex-start";
  if (flags.fullHeight) {
    const h = pageHeight;
    if (s.height !== undefined) s.height = h;
    if (s.minHeight !== undefined) s.minHeight = h;
  }
  if (flags.pointerEvents) s.pointerEvents = flags.pointerEvents;
  return s;
}

/** h-full of a parent whose height is its content: no height of its own, but it fills a stretched parent. */
function settleHeight(s, layout, definite) {
  if (s.position === "absolute") return s.height !== undefined || (s.top !== undefined && s.bottom !== undefined);
  if (s.height === "100%" && !definite) {
    delete s.height;
    if (layout === "row" || layout === "wrap") s.alignSelf = s.alignSelf ?? "stretch";
    else { s.flexGrow = s.flexGrow ?? 1; s.flexShrink = s.flexShrink ?? 0; }
    return false;
  }
  // CSS lets a full-height item give way to its siblings in a column; RN does not unless told.
  if (s.height === "100%" && layout === "col") s.flexShrink = s.flexShrink ?? 1;
  return s.height !== undefined || s.aspectRatio !== undefined || (definite && (layout === "row" || s.flexGrow > 0));
}

// Android cuts descenders at the line box when the line is tighter than the letters; CSS does not.
const tails = (text, s = {}) => {
  if (!text.lineHeight || text.lineHeight >= text.fontSize * 1.22) return null;
  const extra = Math.ceil(text.fontSize * 0.14);
  const num = (...keys) => { for (const k of keys) if (s[k] !== undefined) return s[k]; return 0; };
  const pad = num("paddingBottom", "paddingVertical", "padding");
  const margin = num("marginBottom", "marginVertical", "margin");
  return typeof pad === "number" && typeof margin === "number" && s.height === undefined ? { paddingBottom: pad + extra, marginBottom: margin - extra } : null;
};

const collapse = (text) => String(text).replace(/\s+/g, " ");

/** A run of inline text. */
function TextRun({ children: raw, style, lines, pre, trim, selectable }) {
  // Spaces at the two ends of a line box disappear, like in CSS.
  const children = trim ? raw.map((c, i) => (typeof c !== "string" ? c : i === 0 && i === raw.length - 1 ? c.trim() : i === 0 ? c.trimStart() : i === raw.length - 1 ? c.trimEnd() : c)) : raw;
  const inherited = useInheritedText();
  const translate = useTranslate();
  return (
    <RNText style={[nativeText(inherited), style, tails(nativeText(inherited), style)]} numberOfLines={lines} selectable={selectable}>
      <InTextContext.Provider value>{Children.map(children, (c) => (typeof c === "string" ? translate(pre ? c : collapse(c)) : c))}</InTextContext.Provider>
    </RNText>
  );
}

const PLACED = /(^|\s)-?(relative|absolute|fixed|sticky|z-\S+)(\s|$)/;
const placed = (c) => isValidElement(c) && (Boolean(c.props.style?.position) || (typeof c.props.className === "string" && PLACED.test(c.props.className)));
/** CSS paints an absolute element over the plain siblings that follow it (an icon inside a field). */
function raiseLayers(list) {
  if (!list.some((c) => isValidElement(c) && kindOf(c) === "out")) return list;
  return list.map((c, i) => {
    if (!isValidElement(c) || kindOf(c) !== "out" || !/(^|\s)absolute(\s|$)/.test(c.props.className || "") || /(^|\s)-?z-/.test(c.props.className)) return c;
    const rest = list.slice(i + 1).filter((x) => isValidElement(x));
    return rest.length && !rest.some(placed) ? cloneElement(c, { className: `${c.props.className} z-1` }) : c;
  });
}

/** Lay out children of a block or flex container. */
function flow(children, { flex, align, pre, lines, shrinkText }) {
  const list = raiseLayers(applySiblingVariants(flatten(children)));
  const out = [];
  let run = [];
  const flush = () => {
    if (!run.length) return;
    const items = run;
    run = [];
    const only = items.map((r) => r.kind);
    if (items.every((r) => typeof r.child === "string" && !r.child.trim())) return;
    const key = `run${items.find((r) => r.child.key)?.child.key ?? out.length}`;
    if (only.every((k) => k === "text")) {
      out.push(<TextRun key={key} pre={pre} trim={!pre} lines={lines} style={shrinkText ? { flexShrink: 1 } : undefined}>{items.map((r) => r.child)}</TextRun>);
      return;
    }
    // Inline text mixed with inline boxes (an icon in a sentence, two buttons in a row).
    const parts = [];
    let words = [];
    const endWords = () => {
      if (words.some((w) => typeof w !== "string" || w.trim())) parts.push(<TextRun key={`t${parts.length}`} style={{ flexShrink: 1 }}>{words}</TextRun>);
      words = [];
    };
    for (const r of items) {
      if (r.kind === "text") words.push(r.child);
      else { endWords(); parts.push(r.child); }
    }
    endWords();
    // Icons in front of one long sentence stay beside it.
    const beside = only.filter((k) => k === "text").length && parts.filter((p) => p.type === TextRun).length === 1 && items.every((r) => r.kind === "text" || r.child.type?.$inline === "svg");
    out.push(
      <LayoutContext.Provider key={key} value="wrap">
        <View style={[styles.inlineRow, beside && styles.beside, align === "center" && styles.center, align === "right" && styles.right]}>{parts}</View>
      </LayoutContext.Provider>,
    );
  };
  for (const child of list) {
    const kind = kindOf(child);
    if (kind === "none") continue;
    if (flex) {
      if (typeof child === "string" || typeof child === "number") {
        if (String(child).trim()) run.push({ child: typeof child === "string" ? child : String(child), kind: "text" });
      } else { flush(); out.push(child); }
      continue;
    }
    if (kind === "block" || kind === "out") { flush(); out.push(child); } else run.push({ child: typeof child === "number" ? String(child) : child, kind });
  }
  flush();
  return out;
}

function gridColumns(columns) {
  if (typeof columns === "number") return { n: columns };
  if (!columns) return { n: 1 };
  const rep = String(columns).match(/^repeat\((\d+)/);
  if (rep) return { n: +rep[1] };
  const auto = String(columns).match(/^repeat\(auto-fi(?:ll|t), ?minmax\((\d+)(px|rem)/);
  if (auto) return { n: Math.max(1, Math.floor(344 / (auto[1] * (auto[2] === "rem" ? 16 : 1)))) };
  const tracks = String(columns).replace(/minmax\([^,]+,\s*([^)]+)\)/g, "$1").trim().split(/[\s,]+/);
  return { n: tracks.length, tracks };
}

function Grid({ items, bag }) {
  const { n, tracks } = gridColumns(bag.flags.columns);
  const gapX = bag.box.columnGap ?? bag.box.gap ?? 0;
  const gapY = bag.box.rowGap ?? bag.box.gap ?? 0;
  const rows = [];
  let row = [];
  let used = 0;
  for (const item of items) {
    const className = isValidElement(item) ? item.props.className : "";
    const m = typeof className === "string" && className.match(/(?:^|\s)col-span-(\d+|full)/);
    const span = m ? Math.min(n, m[1] === "full" ? n : +m[1]) : 1;
    if (isValidElement(item) && kindOf(item) === "out") { rows.push({ out: item }); continue; }
    if (used + span > n) { rows.push({ row, used }); row = []; used = 0; }
    row.push({ item, span, start: used });
    used += span;
  }
  if (row.length) rows.push({ row, used });
  const track = (start, span) => {
    if (!tracks) return { flexGrow: span, flexShrink: 1, flexBasis: 0 };
    const t = tracks[start];
    const fr = t.match(/^([\d.]+)fr$/);
    if (fr) return { flexGrow: +fr[1], flexShrink: 1, flexBasis: 0 };
    const px = t.match(/^([\d.]+)(px|rem)$/);
    return px ? { width: px[1] * (px[2] === "rem" ? 16 : 1) } : { flexShrink: 0 };
  };
  const alignItems = bag.box.alignItems;
  return rows.map((r, i) =>
    r.out ? cloneElement(r.out, { key: `o${i}` }) : (
      <View key={i} style={{ flexDirection: "row", gap: gapX, marginTop: i ? gapY : 0, alignItems }}>
        {r.row.map(({ item, span, start }, j) => {
          const t = track(start, span);
          // A spanning cell also covers the gaps between its columns.
          return <View key={isValidElement(item) && item.key ? item.key : j} style={[t, { minWidth: 0 }, span > 1 && !tracks && { marginRight: 0 }]}><LayoutContext.Provider value="cell">{item}</LayoutContext.Provider></View>;
        })}
        {Array.from({ length: tracks ? 0 : n - r.used }, (_, k) => <View key={`e${k}`} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }} />)}
      </View>
    ));
}

const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));
const CONTENT_KEYS = ["padding", "paddingHorizontal", "paddingVertical", "paddingTop", "paddingBottom", "paddingLeft", "paddingRight", "gap", "rowGap", "columnGap", "flexDirection", "flexWrap", "alignItems", "justifyContent", "alignContent"];
const PAGE_A11Y = (p) => ({ accessibilityLabel: p["aria-label"] || (typeof p.title === "string" ? p.title : undefined), accessibilityRole: p.role === "button" || p.role === "tab" ? p.role : undefined, testID: p["data-testid"] });

/** Every container element goes through here. `tag` sets HTML defaults. */
export function Box({ tag = "div", defaults, className, style, children, onClick, disabled, ref, id, dangerouslySetInnerHTML, onMouseDown, onPointerDown, onTouchEnd, $press, $drag, ...props }) {
  const touch = useTouch({ onTouchStart: props.onTouchStart, onTouchMove: props.onTouchMove, onTouchEnd });
  const theme = useTheme();
  const layout = useContext(LayoutContext);
  const list = useContext(ListContext);
  const page = useContext(PageContext);
  const bag = useStyles(className, style, { disabled: Boolean(disabled) }, tag);
  const inherited = useInheritedText(defaults, bag.text);
  const inText = useContext(InTextContext);
  const definite = useContext(SizedContext);
  const { flags } = bag;
  const node = useRef(null);
  useImperativeHandle(ref, () => node.current, []);
  useEffect(() => registerId(id, node), [id]);

  if (flags.display === "none" || flags.srOnly) return null;
  if (flags.display === "contents") return children;

  const html = dangerouslySetInnerHTML?.__html;
  if (html) children = String(html).replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "");

  const press = onClick || $press;
  const flex = flags.display === "flex" || flags.display === "inline-flex" || flags.display === "inline-grid";
  const grid = flags.display === "grid";
  const inner = {};
  if (flex) {
    inner.flexDirection = bag.box.flexDirection || "row";
    if (flags.spaceX !== undefined && inner.flexDirection.startsWith("row")) inner.columnGap = flags.spaceX;
  }
  if (flags.spaceY !== undefined) inner.rowGap = flags.spaceY;
  if (tag === "button" && !flex && !grid) {
    inner.justifyContent = "center";
  }

  let items = flow(children, {
    flex: flex || grid,
    align: inherited.textAlign,
    pre: flags.pre || Boolean(html),
    lines: flags.lines,
    shrinkText: flex && !inner.flexDirection.startsWith("column"),
  });
  if (flags.divideY || flags.divideX) {
    const edge = flags.divideY ? "borderTopWidth" : "borderLeftWidth";
    items = items.map((c, i) => (i === 0 ? c : <View key={`d${i}`} style={[{ [edge]: flags.divideY || flags.divideX, borderColor: flags.divideColor || theme.colors.border, borderStyle: flags.divideStyle }, flags.divideX && flex && { flexGrow: 1, flexShrink: 1, flexBasis: 0 }]}>{c}</View>));
  }
  if (grid) items = <Grid items={items} bag={bag} />;
  if (tag === "li" && list) {
    items = (
      <View style={{ flexDirection: "row", gap: 6 }}>
        <RNText style={nativeText(inherited)}>{list.ordered ? `${(props.$index ?? 0) + 1}.` : "•"}</RNText>
        <View style={{ flex: 1 }}>{items}</View>
      </View>
    );
  }
  for (const pseudo of ["before", "after"]) {
    const p = bag.states[pseudo];
    if (p && (p.box.width || p.box.height || p.box.left !== undefined)) {
      const el = <View key={pseudo} pointerEvents="none" style={p.box} />;
      items = pseudo === "before" ? [el, items] : [items, el];
    }
  }

  const s = boxStyle(bag, layout === "cell" ? "col" : layout, { tag, children, pageHeight: page.height });
  if (layout === "cell" && s.flexGrow === undefined && s.alignSelf === undefined) s.flexGrow = 1;
  const sized = settleHeight(s, layout === "cell" ? "col" : layout, definite);
  if (grid) for (const k of ["gap", "rowGap", "columnGap", "alignItems", "justifyContent", "flexDirection"]) delete s[k];
  Object.assign(s, inner);
  // A label taller than the space its button's padding leaves overflows evenly in CSS; RN cuts it.
  if (tag === "button" && typeof s.height === "number") {
    const pad = s.paddingVertical ?? s.padding;
    const line = inherited?.lineHeight || 20;
    if (typeof pad === "number" && pad * 2 + line > s.height) s.paddingVertical = Math.max(0, (s.height - line) / 2);
  }
  if (!flex && !grid && bag.box.alignItems && !inner.flexDirection) delete s.alignItems;
  if (!flex && !grid && tag !== "button") { delete s.justifyContent; if (flags.spaceY === undefined) { delete s.gap; delete s.rowGap; } }
  // position:relative; overflow hidden clips like the web.
  const childLayout = flex ? (inner.flexDirection.startsWith("column") ? "col" : bag.box.flexWrap === "wrap" ? "wrap" : "row") : "block";

  const loose = (childLayout === "row" || childLayout === "col") && Boolean(s.alignItems) && s.alignItems !== "stretch";

  const provide = (content) => (
    <TextStyleContext.Provider value={inherited}>
      <InTextContext.Provider value={false}>
        <LayoutContext.Provider value={childLayout}>
          <LooseContext.Provider value={loose}><SizedContext.Provider value={sized}>{bag.inside.length ? <InsideContext.Provider value={bag.inside}>{content}</InsideContext.Provider> : content}</SizedContext.Provider></LooseContext.Provider>
        </LayoutContext.Provider>
      </InTextContext.Provider>
    </TextStyleContext.Provider>
  );

  if (props["data-no-translate"] !== undefined || (typeof className === "string" && className.includes("notranslate"))) items = <NoTranslate>{items}</NoTranslate>;

  const a11y = PAGE_A11Y(props);
  const fire = press ? (e) => press(domEvent(node.current || {}, { clientX: e?.nativeEvent?.pageX, clientY: e?.nativeEvent?.pageY, offsetX: e?.nativeEvent?.locationX })) : undefined;

  if (flags.position === "fixed") {
    return <Fixed tag={tag} style={s} bag={bag} press={fire} closeFrom={children} provide={provide} animate={flags.animate} drag={$drag}>{items}</Fixed>;
  }

  if (flags.overflowY === "auto" && (s.maxHeight !== undefined || s.height !== undefined || flags.flex !== undefined || s.flexGrow || s.position === "absolute")) {
    const outer = { ...s };
    for (const k of CONTENT_KEYS) delete outer[k];
    outer.flexShrink = outer.flexShrink || 1;
    return provide(<ScrollBox node={node} style={[outer, { flexGrow: s.flexGrow ?? 0 }]} contentStyle={pick(s, CONTENT_KEYS)} onScroll={props.onScroll}>{items}</ScrollBox>);
  }
  if (flags.overflowX === "auto") {
    const outer = { ...s };
    for (const k of CONTENT_KEYS) delete outer[k];
    const content = pick(s, CONTENT_KEYS);
    return provide(
      <ScrollBox horizontal node={node} style={[{ flexGrow: 0 }, outer]} contentStyle={[{ minWidth: "100%" }, content]} onScroll={props.onScroll}>
        {flex ? items : <View style={{ flexGrow: 1 }}>{items}</View>}
      </ScrollBox>,
    );
  }

  if (flags.position === "sticky" && !press) return provide(<Sticky node={node} style={s}>{items}</Sticky>);

  if (inText) s.alignSelf = undefined;
  const animated = flags.animate && flags.animate !== "none";
  if (press) {
    const active = bag.states.active;
    const hit = (typeof s.height === "number" && s.height < 36) || (typeof s.width === "number" && s.width < 36) ? 8 : undefined;
    const body = provide(
      <Pressable ref={node} {...a11y} {...touch} needsOffscreenAlphaCompositing={s.opacity < 1} accessibilityState={{ disabled: Boolean(disabled) }} disabled={Boolean(disabled)} hitSlop={hit} onPress={fire} style={active ? ({ pressed }) => [s, pressed && active.box] : s}>
        {items}
      </Pressable>,
    );
    return animated ? <Animate name={flags.animate} style={outerLayout(s)}>{body}</Animate> : body;
  }
  if (animated) return provide(<Animate name={flags.animate} style={s} nodeRef={node}>{items}</Animate>);
  return provide(<View ref={node} {...a11y} {...touch} needsOffscreenAlphaCompositing={s.opacity < 1} style={s} onLayout={props.onLayout}>{items}</View>);
}

const outerLayout = (s) => pick(s, ["flexGrow", "flexShrink", "flexBasis", "alignSelf", "position", "top", "left", "right", "bottom"]);
/** position: fixed. Full-screen ones are native Modals; bars and buttons pin to the page. */
function Fixed({ tag, style: s, bag, press, closeFrom, provide, animate, drag, children }) {
  const insets = useSafeAreaInsets();
  const typing = useKeyboardHeight() > 0;
  const full = s.top === 0 && s.bottom === 0 && s.left === 0 && s.right === 0;
  const box = { ...s };
  if (bag.flags.pointerEvents === "none") box.pointerEvents = "box-none";
  const body = animate ? <Animate name={animate} style={{ flexGrow: 1 }}>{children}</Animate> : children;
  // The keyboard covers a bottom navigation bar, like in the browser.
  if (tag === "nav" && typing) return null;
  if (!full) {
    box.position = "absolute";
    if (drag) return <Overlay>{provide(<Animated.View {...drag} style={[box, drag.style]} pointerEvents="box-none">{children}</Animated.View>)}</Overlay>;
    // A painted bar takes the touches that land between its buttons; an empty one lets them through.
    const solid = (box.backgroundColor || box.backgroundImage) && box.backgroundColor !== "transparent" && bag.flags.pointerEvents !== "none";
    return <Overlay>{provide(<View style={box} pointerEvents={solid ? "auto" : "box-none"} onStartShouldSetResponder={solid ? () => true : undefined}>{children}</View>)}</Overlay>;
  }
  // A lone backdrop (no children) belongs to a sibling overlay: draw it in the page overlay.
  if (!flatten(closeFrom).length) {
    return <Overlay below>{provide(press ? <Backdrop style={[StyleSheet.absoluteFill, box]} onPress={press} /> : <View style={[StyleSheet.absoluteFill, box]} pointerEvents="none" />)}</Overlay>;
  }
  const close = findCloseHandler(closeFrom) || press;
  for (const k of ["top", "left", "right", "bottom", "zIndex", "position"]) delete box[k];
  const Root = press ? Pressable : View;
  return (
    <Modal transparent visible statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={() => close?.(domEvent())}>
      {provide(
        <OverlayContext.Provider value={null}>
          <FloatHost>
            <Root style={[{ flex: 1 }, box, padInsets(box, insets)]} {...(press ? { onPress: press } : {})}>
              {body}
              <KeyboardSpacer />
            </Root>
          </FloatHost>
        </OverlayContext.Provider>,
      )}
    </Modal>
  );
}

/** A dimmed layer behind a drawer or sheet; Android back closes it like a tap. */
function Backdrop({ onPress, ...props }) {
  const latest = useRef(onPress);
  useEffect(() => { latest.current = onPress; }, [onPress]);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { latest.current(); return true; });
    return () => sub.remove();
  }, []);
  return <Pressable {...props} onPress={onPress} accessibilityLabel="Close" />;
}

function padInsets(box, insets) {
  const top = box.paddingTop ?? box.paddingVertical ?? box.padding ?? 0;
  const bottom = box.paddingBottom ?? box.paddingVertical ?? box.padding ?? 0;
  return { paddingTop: top + Math.max(insets.top, Platform.OS === "android" ? StatusBar.currentHeight || 0 : 0), paddingBottom: bottom + insets.bottom };
}

/** p, span, h1-h6, strong, small, a...: native Text when the content is text, a box otherwise. */
export function TextElement({ tag = "span", defaults, ...props }) {
  const { className, style, children, onClick, ref, id, dangerouslySetInnerHTML } = props;
  const inText = useContext(InTextContext);
  const layout = useContext(LayoutContext);
  const translate = useTranslate();
  const bag = useStyles(className, style, undefined, tag);
  const inherited = useInheritedText(defaults, bag.text);
  const { flags } = bag;
  useEffect(() => registerId(id, { current: {} }), [id]);
  if (flags.display === "none" || flags.srOnly) return null;

  const boxed = ["flex", "inline-flex", "grid", "inline-grid"].includes(flags.display) || flags.position || !isPlainText(children) || flags.overflowY || (flags.animate && flags.animate !== "none");
  if (boxed && !inText) return <Box tag={tag} defaults={defaults} {...props} />;

  const html = dangerouslySetInnerHTML?.__html;
  let content = html ? String(html).replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "") : children;
  if (props["data-no-translate"] === undefined) content = Children.map(content, (c) => (typeof c === "string" ? translate(flags.pre || html ? c : collapse(c)) : c));
  else if (!flags.pre && !html) content = Children.map(content, (c) => (typeof c === "string" ? collapse(c) : c));
  if (!content && content !== 0 && !Object.keys(bag.box).length) return null;
  const press = onClick ? () => onClick(domEvent()) : undefined;
  if (inText) {
    return <RNText style={[nativeText(inherited), bag.box.backgroundColor && { backgroundColor: bag.box.backgroundColor }]} onPress={press}><TextStyleContext.Provider value={inherited}>{content}</TextStyleContext.Provider></RNText>;
  }
  const s = boxStyle(bag, layout === "cell" ? "col" : layout, { tag, children, isText: true });
  for (const k of ["gap", "alignItems", "justifyContent", "flexDirection", "rowGap"]) delete s[k];
  // A coloured pill or dot: RN clips Text backgrounds to radius only through a View on some devices.
  const pill = s.backgroundColor || s.borderWidth || s.boxShadow || s.backgroundImage;
  const text = (textStyle) => (
    <RNText ref={ref} id={id} style={textStyle} numberOfLines={flags.lines || (flags.nowrap ? 1 : undefined)} onPress={pill ? undefined : press} selectable={false}>
      <InTextContext.Provider value><TextStyleContext.Provider value={inherited}>{content}</TextStyleContext.Provider></InTextContext.Provider>
    </RNText>
  );
  if (pill) {
    const empty = !content && content !== 0;
    const Root = press ? Pressable : View;
    return <Root style={[s, !empty && typeof s.height === "number" && { justifyContent: "center" }]} {...(press ? { onPress: press } : {})}>{empty ? null : text([nativeText(inherited), tails(nativeText(inherited))])}</Root>;
  }
  return text([nativeText(inherited), s, tails(nativeText(inherited), s)]);
}

// ---------- Tags ----------

const inline = (component, kind, name) => Object.assign(component, { $inline: kind, displayName: name });
const block = (tag) => Object.assign((props) => <Box tag={tag} {...props} />, { displayName: tag });

export const Div = block("div");
export const Section = block("section");
export const Article = block("article");
export const Header = block("header");
export const Footer = block("footer");
export const Main = block("main");
export const Nav = block("nav");
export const Aside = block("aside");
export const Dl = block("dl");
export const Figure = block("figure");
export const Fieldset = block("fieldset");
export const Details = block("details");

function ListElement({ ordered, className, children, ...props }) {
  const marked = /(^|\s)list-(disc|decimal)(\s|$)/.test(className || "");
  const items = marked ? Children.toArray(children).map((c, i) => (isValidElement(c) ? cloneElement(c, { $index: i }) : c)) : children;
  return (
    <ListContext.Provider value={marked ? { ordered: ordered || /list-decimal/.test(className) } : null}>
      <Box tag="ul" className={className} {...props}>{items}</Box>
    </ListContext.Provider>
  );
}
export const Ul = (props) => <ListElement {...props} />;
export const Ol = (props) => <ListElement ordered {...props} />;
export const Li = block("li");

const textBlock = (tag, defaults) => Object.assign((props) => <TextElement tag={tag} defaults={defaults} {...props} />, { displayName: tag });
export const P = textBlock("p");
export const Dt = textBlock("dt");
export const Dd = textBlock("dd");
export const Legend = textBlock("legend");
export const Summary = textBlock("summary");
export const Pre = textBlock("pre", { fontFamily: "monospace" });

const headingDefaults = new Map();
function Heading({ tag, ...props }) {
  const theme = useTheme();
  const key = theme.name + tag;
  if (!headingDefaults.has(key)) {
    const own = !theme.headingFamilyTags || theme.headingFamilyTags.includes(tag);
    headingDefaults.set(key, { fontWeight: theme.headingWeight[tag], ...(own ? { fontFamily: theme.fontHeading } : {}), ...(theme.headingFamilyTags && own ? { tracking: -0.01 } : {}) });
  }
  const style = theme.headingFixed ? { ...theme.headingFixed, ...props.style } : props.style;
  return <TextElement tag={tag} defaults={headingDefaults.get(key)} {...props} style={style} />;
}
export const H1 = (p) => <Heading tag="h1" {...p} />;
export const H2 = (p) => <Heading tag="h2" {...p} />;
export const H3 = (p) => <Heading tag="h3" {...p} />;
export const H4 = (p) => <Heading tag="h4" {...p} />;
export const H5 = (p) => <Heading tag="h5" {...p} />;
export const H6 = (p) => <Heading tag="h6" {...p} />;

const inlineText = (tag, defaults) => inline((props) => <TextElement tag={tag} defaults={defaults} {...props} />, "text", tag);
export const Span = inlineText("span");
export const Strong = inlineText("strong", { fontWeight: 700 });
export const B = Strong;
export const Em = inlineText("em", { fontStyle: "italic" });
export const I = Em;
export const Small = inlineText("small", { fontSize: 13 });
export const Code = inlineText("code", { fontFamily: "monospace" });
export const Sup = inlineText("sup", { fontSize: 10 });
export const U = inlineText("u", { textDecorationLine: "underline" });
export const Time = inlineText("time");
export const Br = inline(() => "\n", "text", "br");
export function Hr({ className = "" }) {
  return <Box className={`h-px bg-border ${className}`} />;
}

export const openHref = (href) => {
  if (!href || href === "#") return;
  if (/^(https?:|tel:|mailto:|sms:|whatsapp:|geo:|upi:)/i.test(href)) Linking.openURL(href).catch(() => {});
};
export const A = inline(function A({ href, onClick, target, rel, download, ...props }) {
  const go = (e) => {
    onClick?.(e);
    if (!e?.defaultPrevented) openHref(href);
  };
  return <TextElement tag="a" {...props} onClick={href || onClick ? go : undefined} />;
}, "text", "a");

export const Button = inline(function Button({ type, onClick, disabled, ...props }) {
  const theme = useTheme();
  const form = useContext(FormContext);
  const submits = form && (type === "submit" || type === undefined);
  const press = submits ? (e) => { onClick?.(e); if (!e.defaultPrevented) form.submit(); } : onClick;
  return <Box tag="button" defaults={theme.buttonFamily ? BUTTON_INTER : theme.buttonWeight === 600 ? BUTTON_600 : BUTTON_400} disabled={disabled} {...props} $press={press || noop} />;
}, "box", "button");
const BUTTON_600 = { fontWeight: 600, textAlign: "center" };
const BUTTON_INTER = { ...BUTTON_600, fontFamily: "Inter" };
const BUTTON_400 = { fontWeight: 400, textAlign: "center" };
const noop = () => {};

export const Label = inline(function Label({ htmlFor, onClick, children, ...props }) {
  const theme = useTheme();
  const key = useId();
  const control = useRef(null);
  const context = useMemo(() => ({ key, register: (activate) => { control.current = activate; return () => { if (control.current === activate) control.current = null; }; } }), [key]);
  const plain = isPlainText(children);
  const activate = (e) => {
    onClick?.(e);
    if (htmlFor) elementById(htmlFor)?.current?.click?.();
    else control.current?.();
  };
  const defaults = theme.labelWeight === 500 ? LABEL_500 : undefined;
  if (plain) return <TextElement tag="label" defaults={defaults} {...props} onClick={htmlFor || onClick ? activate : undefined}>{children}</TextElement>;
  return (
    <LabelContext.Provider value={context}>
      <Box tag="label" defaults={defaults} {...props} $press={activate}>{children}</Box>
    </LabelContext.Provider>
  );
}, "text", "label");
const LABEL_500 = { fontWeight: 500 };

/** Used by the motion wrapper to render any tag by name. */
const TAGS = { div: Div, section: Section, article: Article, header: Header, footer: Footer, main: Main, nav: Nav, aside: Aside, ul: Ul, ol: Ol, li: Li, p: P, span: Span, h1: H1, h2: H2, h3: H3, h4: H4, button: Button, a: A, label: Label };
export const byTag = (tag) => TAGS[tag] || Div;
export const el = (tag, props, ...children) => createElement(byTag(tag), props, ...children);
export { EMPTY };

const styles = StyleSheet.create({
  beside: { flexWrap: "nowrap", alignItems: "flex-start" },
  inlineRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center" },
  center: { justifyContent: "center" },
  right: { justifyContent: "flex-end" },
});
