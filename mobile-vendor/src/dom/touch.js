// Touch events in the shape the web screens read them (e.touches[0].clientX), and framer-motion's
// drag, on React Native's touch system.
import { useEffect, useMemo, useRef } from "react";
import { Animated, PanResponder } from "react-native";
import { domEvent } from "./context";

const SLOP = 12;
const points = (list) => [...(list || [])].map((t) => ({ identifier: t.identifier, clientX: t.pageX, clientY: t.pageY, pageX: t.pageX, pageY: t.pageY }));
const touchEvent = (type, e) => {
  const touches = points(e.nativeEvent.touches);
  return { ...domEvent(e.target, { touches, targetTouches: touches, changedTouches: points(e.nativeEvent.changedTouches) }), type };
};

let toWindow = () => {};
/** browser.js connects window.addEventListener("touchmove" | "touchend" | "touchcancel"). */
export const connectWindowTouches = (fn) => { toWindow = fn; };

/**
 * View props for onTouchStart / onTouchMove / onTouchEnd. A sideways swipe also stops the press
 * underneath, as a browser sends no click after a swipe.
 */
export function useTouch({ onTouchStart, onTouchMove, onTouchEnd }) {
  const from = useRef(null);
  if (!onTouchStart && !onTouchMove) return null;
  const send = (type, handler) => (e) => {
    const event = touchEvent(type, e);
    handler?.(event);
    toWindow(event);
  };
  return {
    onTouchStart: (e) => {
      from.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
      onTouchStart?.(touchEvent("touchstart", e));
    },
    onTouchMove: send("touchmove", onTouchMove),
    onTouchEnd: send("touchend", onTouchEnd),
    onTouchCancel: send("touchcancel"),
    onMoveShouldSetResponder: (e) => {
      if (!from.current) return false;
      const dx = Math.abs(e.nativeEvent.pageX - from.current.x);
      return dx > SLOP && dx > Math.abs(e.nativeEvent.pageY - from.current.y);
    },
    // True keeps the page from scrolling under the swipe.
    onResponderGrant: () => true,
  };
}

const bound = (value, min = -Infinity, max = Infinity) => Math.min(max, Math.max(min, value));

const IDLE = { shift: { x: 0, y: 0 }, settle() {}, handlers: undefined };

/** framer-motion's drag="x" | "y" | true with constraints, elastic edges and momentum. */
export function useDrag({ drag, dragConstraints, dragElastic = 0.35, dragMomentum = true, onDragStart, onDrag, onDragEnd, controls, motionX, motionY }) {
  const latest = useRef(null);
  useEffect(() => { latest.current = { drag, dragConstraints, dragElastic, dragMomentum, onDragStart, onDrag, onDragEnd }; });
  const active = drag !== undefined;
  const state = useMemo(() => {
    if (!active) return IDLE;
    const at = { x: 0, y: 0 };
    const start = { x: 0, y: 0 };
    let moved = false;
    const shift = { x: new Animated.Value(0), y: new Animated.Value(0) };
    const outside = { x: motionX, y: motionY };
    shift.x.addListener(({ value }) => { at.x = value; outside.x?.set(value); });
    shift.y.addListener(({ value }) => { at.y = value; outside.y?.set(value); });
    const axes = () => (latest.current.drag === true ? ["x", "y"] : [latest.current.drag]);
    const limits = (k) => {
      const c = latest.current.dragConstraints || {};
      return k === "x" ? [c.left, c.right] : [c.top, c.bottom];
    };
    const settle = (k, toValue) => Animated.spring(shift[k], { toValue, bounciness: 0, speed: 20, useNativeDriver: false }).start();
    const info = (e, g) => ({ point: { x: g.moveX, y: g.moveY }, offset: { x: g.dx, y: g.dy }, delta: { x: g.dx, y: g.dy }, velocity: { x: g.vx * 1000, y: g.vy * 1000 } });
    const end = (e, g) => {
      const now = latest.current;
      if (!moved) return;
      if (now.drag) for (const k of axes()) settle(k, bound(at[k] + (now.dragMomentum ? (k === "x" ? g.vx : g.vy) * 800 : 0), ...limits(k)));
      now.onDragEnd?.(domEvent(), info(e, g));
    };
    const responder = PanResponder.create({
      // Claimed on touch down: a pressable sheet around it would otherwise keep the touch.
      onStartShouldSetPanResponder: () => Boolean(latest.current.drag),
      onMoveShouldSetPanResponderCapture: (e, g) => {
        const { drag: on } = latest.current;
        if (!on) return false;
        const [along, across] = on === "y" ? [g.dy, g.dx] : [g.dx, g.dy];
        return Math.abs(along) > 4 && (on === true || Math.abs(along) > Math.abs(across));
      },
      onPanResponderGrant: () => {
        for (const k of ["x", "y"]) { shift[k].stopAnimation(); start[k] = at[k]; }
        moved = false;
      },
      onPanResponderMove: (e, g) => {
        const now = latest.current;
        if (!now.drag) return;
        if (!moved) { moved = true; now.onDragStart?.(domEvent(), info(e, g)); }
        for (const k of axes()) {
          const wanted = start[k] + (k === "x" ? g.dx : g.dy);
          const inside = bound(wanted, ...limits(k));
          shift[k].setValue(inside + (wanted - inside) * Number(now.dragElastic));
        }
        now.onDrag?.(domEvent(), info(e, g));
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: end,
      onPanResponderTerminate: end,
    });
    return { shift, settle, handlers: responder.panHandlers };
  }, [active, motionX, motionY]);

  useEffect(() => (state === IDLE ? undefined : controls?.$attach?.((target) => {
    for (const k of ["x", "y"]) if (typeof target?.[k] === "number") state.settle(k, target[k]);
  })), [controls, state]);
  return state;
}
