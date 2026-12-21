// Small panels that open next to a control: suggestions stay in the page, menus open a Modal.
import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { Dimensions, Modal, Pressable, StyleSheet, View } from "react-native";
import { KeyboardSpacer } from "./keyboard";

const FloatContext = createContext(null);

/** Put around a page (or a modal's content): suggestion lists draw above everything inside it. */
export function FloatHost({ children, style }) {
  const [items, setItems] = useState({});
  const host = useRef(null);
  const [api] = useState(() => ({ setItems, host }));
  return (
    <FloatContext.Provider value={api}>
      <View ref={host} style={style || styles.fill}>
        {children}
        {Object.entries(items).map(([id, node]) => <View key={id} pointerEvents="box-none" style={StyleSheet.absoluteFill}>{node}</View>)}
      </View>
    </FloatContext.Provider>
  );
}

export function FloatBelow({ anchor, children }) {
  const api = useContext(FloatContext);
  const id = useId();
  const [at, setAt] = useState(null);
  useEffect(() => {
    const target = anchor.current;
    if (!target || !api) return;
    target.measureInWindow((x, y, width, height) => api.host.current?.measureInWindow((hx, hy) => setAt({ left: x - hx, top: y - hy + height + 4, width })));
  }, [anchor, api]);
  useEffect(() => {
    if (!api || !at) return undefined;
    api.setItems((prev) => ({ ...prev, [id]: <View style={[styles.float, at]}>{children}</View> }));
    return () => api.setItems((prev) => { const next = { ...prev }; delete next[id]; return next; });
  }, [api, at, children, id]);
  return null;
}

const measure = (node) => new Promise((resolve) => (node?.measureInWindow ? node.measureInWindow((x, y, width, height) => resolve({ x, y, width, height })) : resolve(null)));

/** A menu or popover placed under its trigger (above it when there is no room below). */
export function FloatingPanel({ anchor, align = "center", offset = 4, onClose, children, matchWidth }) {
  const [box, setBox] = useState(null);
  const [size, setSize] = useState(null);
  useEffect(() => { measure(anchor.current).then((b) => setBox(b || { x: 16, y: 120, width: 0, height: 0 })); }, [anchor]);
  const screen = Dimensions.get("window");
  let place = { opacity: 0 };
  if (box && size) {
    const left = align === "start" ? box.x : align === "end" ? box.x + box.width - size.width : box.x + box.width / 2 - size.width / 2;
    const below = box.y + box.height + offset;
    const top = below + size.height > screen.height - 24 && box.y - offset - size.height > 24 ? box.y - offset - size.height : Math.min(below, Math.max(24, screen.height - size.height - 24));
    place = { left: Math.max(8, Math.min(left, screen.width - size.width - 8)), top };
  }
  return (
    <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      <View pointerEvents="box-none" style={[styles.panel, matchWidth && box && { minWidth: box.width }, place]} onLayout={(e) => setSize(e.nativeEvent.layout)}>{children}</View>
      <KeyboardSpacer />
    </Modal>
  );
}
const styles = StyleSheet.create({
  fill: { flex: 1 },
  float: { position: "absolute", zIndex: 999, elevation: 12 },
  panel: { position: "absolute", maxWidth: "96%" },
});
