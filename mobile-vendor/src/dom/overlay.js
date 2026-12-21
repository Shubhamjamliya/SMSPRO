// Where `position: fixed` bars, buttons and backdrops of a page are drawn: above its scroll area.
import { createContext, useContext, useEffect, useId, useState } from "react";
import { StyleSheet, View } from "react-native";
import { FormContext, RouteContext } from "./context";
import { PageScrollContext } from "./page-scroll";

// Null inside a Modal: partial `fixed` elements there are placed in the modal itself.
export const OverlayContext = createContext(null);

export function OverlayHost({ children, style, bottom = 0 }) {
  const [items, setItems] = useState({});
  const entries = Object.entries(items);
  return (
    <OverlayContext.Provider value={setItems}>
      <View style={[{ flex: 1 }, style]}>
        {children}
        {entries.length ? (
          <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { bottom }]}>
            {entries.sort((a, b) => Number(b[1].below) - Number(a[1].below)).map(([id, item]) => (
              <View key={id} pointerEvents="box-none" style={StyleSheet.absoluteFill}>{item.node}</View>
            ))}
          </View>
        ) : null}
      </View>
    </OverlayContext.Provider>
  );
}

export function Overlay({ children, below = false }) {
  const setItems = useContext(OverlayContext);
  const id = useId();
  // It is drawn outside its page, so it carries the page's contexts with it.
  const route = useContext(RouteContext);
  const form = useContext(FormContext);
  const scroll = useContext(PageScrollContext);
  useEffect(() => {
    setItems?.((prev) => ({ ...prev, [id]: { node: <RouteContext.Provider value={route}><FormContext.Provider value={form}><PageScrollContext.Provider value={scroll}>{children}</PageScrollContext.Provider></FormContext.Provider></RouteContext.Provider>, below } }));
  }, [children, below, id, setItems, route, form, scroll]);
  useEffect(() => () => setItems?.((prev) => {
    const next = { ...prev };
    delete next[id];
    return next;
  }), [id, setItems]);
  return setItems ? null : children;
}
