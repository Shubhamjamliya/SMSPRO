// overflow: auto areas, and position: sticky inside them. Refs get the DOM fields the screens use
// (scrollTop, scrollTo({ top, left }), clientHeight, scrollWidth...).
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Animated, View } from "react-native";
import { domEvent } from "./context";
import { PageScrollContext } from "./page-scroll";

export function ScrollBox({ node, horizontal = false, style, contentStyle, onScroll, children, scrollRef, contentHeight, onContentSize, refreshControl }) {
  const view = useRef(null);
  const content = useRef(null);
  const metrics = useRef({ x: 0, y: 0, width: 0, height: 0, contentWidth: 0, contentHeight: 0 });
  const [y] = useState(() => new Animated.Value(0));
  const [height, setHeight] = useState(0);
  const context = useMemo(() => ({ y, content, height }), [y, height]);
  const latest = useRef(onScroll);
  useEffect(() => { latest.current = onScroll; }, [onScroll]);

  useLayoutEffect(() => {
    const m = metrics.current;
    const to = (next, animated) => view.current?.scrollTo?.({ x: next.left ?? m.x, y: next.top ?? m.y, animated });
    const api = {
      scrollTo: (a, b) => (typeof a === "object" ? to(a, a.behavior !== "instant" && a.animated !== false) : to({ left: a, top: b }, false)),
      scrollBy: (a) => to({ left: m.x + (a?.left || 0), top: m.y + (a?.top || 0) }, true),
      scrollToEnd: (o) => view.current?.scrollToEnd?.(o),
      get scrollTop() { return m.y; },
      set scrollTop(v) { to({ top: v }, false); },
      get scrollLeft() { return m.x; },
      set scrollLeft(v) { to({ left: v }, false); },
      get clientHeight() { return m.height; },
      get clientWidth() { return m.width; },
      get offsetHeight() { return m.height; },
      get offsetWidth() { return m.width; },
      get scrollHeight() { return m.contentHeight; },
      get scrollWidth() { return m.contentWidth; },
      measureInWindow: (fn) => view.current?.measureInWindow?.(fn),
      getBoundingClientRect: () => view.current?.getBoundingClientRect?.() || { top: 0, left: 0, width: m.width, height: m.height },
      contains: (other) => Boolean(content.current?.contains?.(other)),
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener() {},
      removeEventListener() {},
      style: {},
    };
    for (const ref of [node, scrollRef]) if (ref) ref.current = api;
  }, [node, scrollRef]);

  const report = useMemo(() => Animated.event([{ nativeEvent: { contentOffset: horizontal ? { x: y } : { y } } }], {
    useNativeDriver: true,
    listener: ({ nativeEvent: e }) => {
      const m = metrics.current;
      Object.assign(m, { x: e.contentOffset.x, y: e.contentOffset.y, width: e.layoutMeasurement.width, height: e.layoutMeasurement.height, contentWidth: e.contentSize.width, contentHeight: e.contentSize.height });
      latest.current?.(domEvent({ scrollTop: m.y, scrollLeft: m.x, clientHeight: m.height, clientWidth: m.width, offsetWidth: m.width, scrollHeight: m.contentHeight, scrollWidth: m.contentWidth }));
    },
  }), [horizontal, y]);

  const body = (
    <Animated.ScrollView
      ref={view}
      horizontal={horizontal}
      nestedScrollEnabled
      style={style}
      contentContainerStyle={horizontal ? contentStyle : { minHeight: contentHeight }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      onScroll={report}
      scrollEventThrottle={16}
      refreshControl={refreshControl}
      onLayout={({ nativeEvent: { layout } }) => { metrics.current.width = layout.width; metrics.current.height = layout.height; if (!horizontal) setHeight(layout.height); }}
      onContentSizeChange={(w, h) => { metrics.current.contentWidth = w; metrics.current.contentHeight = h; onContentSize?.(w, h); }}
    >
      {horizontal ? children : <View ref={content} collapsable={false} style={[{ flexGrow: 1 }, contentStyle]}>{children}</View>}
    </Animated.ScrollView>
  );
  return horizontal ? body : <PageScrollContext.Provider value={context}>{body}</PageScrollContext.Provider>;
}

/** Stays at its top (or bottom) edge while the area around it scrolls. */
export function Sticky({ node, style, children }) {
  const scroll = useContext(PageScrollContext);
  const own = useRef(null);
  const [at, setAt] = useState(null);
  const { top, bottom, ...rest } = style;
  const measure = () => {
    const parent = scroll?.content.current;
    if (parent && own.current?.measureLayout) own.current.measureLayout(parent, (x, y, w, h) => setAt((p) => (p && Math.abs(p.y - y) < 1 && Math.abs(p.h - h) < 1 ? p : { y, h })), () => {});
  };
  let move;
  if (scroll && at) {
    if (bottom !== undefined && top === undefined) {
      const rest0 = at.y + at.h + (bottom || 0) - scroll.height;
      if (rest0 > 0) move = scroll.y.interpolate({ inputRange: [0, rest0], outputRange: [-rest0, 0], extrapolate: "clamp" });
    } else {
      const start = Math.max(0, at.y - (top || 0));
      move = scroll.y.interpolate({ inputRange: [start, start + 1], outputRange: [0, 1], extrapolateLeft: "clamp" });
    }
  }
  return (
    <Animated.View ref={(v) => { own.current = v; if (node) node.current = v; }} onLayout={measure} collapsable={false} style={[rest, { position: "relative", zIndex: style.zIndex ?? 10 }, move && { transform: [{ translateY: move }] }]}>
      {children}
    </Animated.View>
  );
}
