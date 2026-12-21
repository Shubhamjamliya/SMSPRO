// Turns a page component into an Expo Router screen: its own frozen address, safe areas, keyboard
// space, scrolling and the layers for fixed bars and suggestion lists. Like the website, a page is
// mounted while it is on screen, so coming back to it loads fresh data; its scroll position is kept.
import { useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Dimensions, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { tapped } from "@/dom/browser";
import { PageContext, RouteContext } from "@/dom/context";
import { FloatHost } from "@/dom/float";
import { useKeyboardHeight } from "@/dom/keyboard";
import { onReload, setLocation } from "@/dom/navigation";
import { OverlayHost } from "@/dom/overlay";
import { registerPage } from "@/dom/page-scroll";
import { useRouteValue } from "@/dom/router";
import { ScrollBox } from "@/dom/scroll-box";

/** Set by a panel layout, which already draws the frame and its bars. */
export const PanelContext = createContext(null);

/** Bars around the page area: status bar strip, navigation bar strip and keyboard. */
export function Frame({ top = "#FFFFFF", bottom = top, light = false, children }) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  return (
    <View style={[styles.fill, { backgroundColor: bottom, paddingBottom: insets.bottom + keyboard }]}>
      <StatusBar style={light ? "light" : "dark"} />
      <View style={{ height: insets.top, backgroundColor: top }} />
      <OverlayHost>{children}</OverlayHost>
    </View>
  );
}

/** The scrolling page area. */
export function PageScroll({ children, padBottom = 0, scrollKeep }) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const [height, setHeight] = useState(() => Dimensions.get("window").height - insets.top - insets.bottom);
  const full = useRef(height);
  const scroller = useRef(null);
  const frame = useRef(null);
  const page = useMemo(() => ({ height, bottomInset: 0 }), [height]);

  useEffect(() => {
    const offset = { get current() { return scroller.current?.scrollTop || 0; } };
    const target = { current: { scrollTo: ({ y, animated }) => scroller.current?.scrollTo({ top: y, behavior: animated ? "smooth" : "instant" }) } };
    return registerPage({ scroller: target, frame, offset });
  }, []);

  // The focused field stays above the keyboard.
  useEffect(() => {
    if (!keyboard) return undefined;
    const timer = setTimeout(() => {
      const input = TextInput.State.currentlyFocusedInput();
      if (!input?.measureInWindow) return;
      input.measureInWindow((x, y, w, h) => frame.current?.measureInWindow((fx, fy, fw, fh) => {
        const over = y + h + 24 - (fy + fh);
        if (over > 0) scroller.current?.scrollBy({ top: over });
      }));
    }, 60);
    return () => clearTimeout(timer);
  }, [keyboard]);

  const restore = useRef(scrollKeep?.current || 0);
  return (
    <FloatHost>
      <View
        ref={frame}
        collapsable={false}
        style={styles.fill}
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height;
          // 100vh does not shrink while typing.
          if (!keyboard || h > full.current) { full.current = h; setHeight(h - padBottom); }
        }}
        onTouchStart={(e) => tapped(e.target)}
      >
        <PageContext.Provider value={page}>
          <ScrollBox
            node={scroller}
            style={styles.fill}
            contentHeight={height}
            contentStyle={{ paddingBottom: padBottom }}
            onScroll={(e) => { if (scrollKeep) scrollKeep.current = e.target.scrollTop; }}
            onContentSize={(w, h) => {
              if (restore.current && h >= restore.current + height) { scroller.current?.scrollTo({ top: restore.current, behavior: "instant" }); restore.current = 0; }
            }}
          >
            {children}
          </ScrollBox>
        </PageContext.Provider>
      </View>
    </FloatHost>
  );
}

/** Address of this screen; it stops changing while another screen is on top. */
export function useOwnRoute() {
  const live = useRouteValue();
  const focused = useIsFocused();
  const [own, setOwn] = useState(live);
  if (focused && own !== live) setOwn(live);
  const route = focused ? live : own;
  if (focused) setLocation(route.pathname, route.search);
  return { route, focused };
}

function useReloadKey() {
  const [epoch, bump] = useReducer((n) => n + 1, 0);
  useEffect(() => onReload(bump), []);
  return epoch;
}

/**
 * screen(Page, { guard, frame, padBottom, scroll })
 * guard: wraps the page (login checks). frame: status bar colours, or null inside a panel.
 */
export function screen(Page, { guard: Guard, frame = {}, padBottom = 0, scroll = true, props } = {}) {
  function Screen() {
    const { route, focused } = useOwnRoute();
    const epoch = useReloadKey();
    const keep = useRef(0);
    const panel = useContext(PanelContext);
    if (!focused) return <View style={[styles.fill, { backgroundColor: frame?.top || "#FFFFFF" }]} />;
    const page = <Page {...props} />;
    const guarded = Guard ? <Guard>{page}</Guard> : page;
    // Another address on the same screen (an order opened from an order) starts at the top.
    const body = scroll ? <PageScroll key={`${route.pathname}:${epoch}`} padBottom={panel?.padBottom ?? padBottom} scrollKeep={keep}>{guarded}</PageScroll> : <FloatHost key={`${route.pathname}:${epoch}`}>{guarded}</FloatHost>;
    return <RouteContext.Provider value={route}>{panel ? body : <Frame {...frame}>{body}</Frame>}</RouteContext.Provider>;
  }
  Screen.displayName = `Screen(${Page.displayName || Page.name || "Page"})`;
  return Screen;
}

/** A panel layout: mounted only while it is on screen, with the live address. */
export function layout(Content) {
  return function Layout() {
    const { route, focused } = useOwnRoute();
    if (!focused) return null;
    return <RouteContext.Provider value={route}><Content /></RouteContext.Provider>;
  };
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
