// The parts of framer-motion the web screens use: entrance animations, tap feedback and height
// collapses, on React Native's Animated.
import { Children, isValidElement, useContext, useEffect, useRef, useState } from "react";
import { Animated, Easing } from "react-native";
import { LayoutContext, LooseContext } from "./context";
import { byTag } from "./elements";
import { useDrag } from "./touch";

const KEYS = ["opacity", "x", "y", "scale", "rotate"];
const REST = { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0 };
const last = (v) => (Array.isArray(v) ? v[v.length - 1] : v);
const numeric = (v, fallback) => {
  const x = last(v);
  if (typeof x === "number") return x;
  if (typeof x === "string" && /^-?[\d.]+(px|deg)?$/.test(x)) return parseFloat(x);
  if (x === "100%") return 400;
  if (x === "-100%") return -400;
  return fallback;
};
const resolve = (v, variants) => (typeof v === "string" ? variants?.[v] : v) || null;
const LAYOUT = /(^|\s)(flex-1|grow|shrink-0|w-full|w-\S+|max-w-\S+|mx-auto|h-full|absolute|fixed|relative|inset-\S+|top-\S+|bottom-\S+|left-\S+|right-\S+|z-\S+|self-\S+|col-span-\S+|min-w-0)(?=\s|$)/g;
const PART = /(^|\s)w-(\[[\d.]+%\]|\d+\/\d+)(\s|$)/;

function makeMotion(tag) {
  const Tag = byTag(tag);
  function MotionElement({ initial, animate, exit, transition, variants, whileTap, whileHover, whileInView, viewport, layout, layoutId, custom, onAnimationComplete, onAnimationStart, drag, dragConstraints, dragElastic, dragMomentum, onDragStart, onDrag, onDragEnd, className = "", style: given, ...props }) {
    const { style, live } = splitStyle(given);
    const { shift, handlers } = useDrag({ drag, dragConstraints, dragElastic, dragMomentum, onDragStart, onDrag, onDragEnd, controls: animate, motionX: isMotionValue(live.x) ? live.x : undefined, motionY: isMotionValue(live.y) ? live.y : undefined });
    const fade = useLiveOpacity(live.opacity);
    const draggable = drag !== undefined;
    const offset = hasKeys(live) ? { x: typeof live.x === "number" ? live.x : 0, y: typeof live.y === "number" ? live.y : 0 } : null;
    const from = initial === false ? null : resolve(initial, variants);
    const to = resolve(animate ?? whileInView, variants);
    const [values] = useState(() => Object.fromEntries(KEYS.map((k) => [k, new Animated.Value(numeric(from?.[k], numeric(to?.[k], REST[k])))])));
    const goal = to ? KEYS.map((k) => numeric(to[k], REST[k])).join() : "";
    const done = useRef(onAnimationComplete);
    useEffect(() => { done.current = onAnimationComplete; });
    const t = to?.transition || transition || {};
    const forever = t.repeat === Infinity;
    const duration = (t.duration ?? 0.3) * 1000;
    const delay = (t.delay ?? 0) * 1000;
    useEffect(() => {
      if (!goal) return undefined;
      const goals = goal.split(",").map(Number);
      const run = Animated.parallel(KEYS.map((k, i) => {
        const frames = forever && Array.isArray(to?.[k]) ? to[k].map((v) => numeric(v, REST[k])) : null;
        if (frames) return Animated.loop(Animated.sequence(frames.map((v) => Animated.timing(values[k], { toValue: v, duration: duration / frames.length, useNativeDriver: true }))));
        if (forever && from?.[k] !== undefined) return Animated.loop(Animated.timing(values[k], { toValue: goals[i], duration, easing: Easing.linear, useNativeDriver: true }));
        return Animated.timing(values[k], { toValue: goals[i], duration: Math.min(duration, 450), delay: Math.min(delay, 500), easing: Easing.out(Easing.cubic), useNativeDriver: true });
      }));
      run.start(({ finished }) => finished && done.current?.());
      return () => run.stop();
      // eslint-disable-next-line react-hooks/exhaustive-deps -- goal encodes the animation target
    }, [goal]);

    const moves = [from, to].some((s) => s && KEYS.some((k) => s[k] !== undefined));
    // Progress bars animate width/height: show the end state.
    const sizes = {};
    for (const k of ["width", "height", "backgroundColor"]) if (to?.[k] !== undefined && to[k] !== "auto") sizes[k] = last(to[k]);
    if (sizes.height === 0 && to?.opacity === 0) return null;
    const own = Object.keys(sizes).length ? { ...style, ...sizes } : style;
    const tap = whileTap?.scale ? " active:scale-[0.97]" : "";
    const fixed = /(^|\s)fixed(\s|$)/.test(className);
    const element = <Tag {...props} className={className + tap} style={own} />;
    if (fixed) return draggable ? <Tag {...props} className={className + tap} style={own} $drag={{ ...handlers, style: { transform: [{ translateX: shift.x }, { translateY: shift.y }] } }} /> : element;
    if (!moves && !draggable && !hasKeys(live)) return element;
    const frame = (className.match(LAYOUT) || []).join(" ");
    // The frame takes the share of the parent's width; the element is as wide as the frame.
    const share = PART.test(className) && !/(^|\s)absolute(\s|$)/.test(className);
    return <MotionFrame className={frame} style={style} values={values} shift={shift} offset={offset} fade={fade} handlers={draggable ? handlers : undefined}>{share ? <Tag {...props} className={className + tap} style={{ ...own, width: "100%" }} /> : element}</MotionFrame>;
  }
  return Object.assign(MotionElement, { $inline: Tag.$inline, displayName: `motion.${tag}` });
}

// The moving layer takes the element's place in its parent's layout and the element fills it.
function MotionFrame({ className, style, values, shift, offset, fade, handlers, children }) {
  const Div = byTag("div");
  const child = isValidElement(children) ? children : null;
  const layout = useContext(LayoutContext);
  // Growing in a parent that centres would take its full height.
  const grow = useContext(LooseContext) && !/(^|\s)(flex-1|grow|h-full)(\s|$)/.test(className) ? null : { flexGrow: 1 };
  const absolute = /(^|\s)absolute(\s|$)/.test(className) || style?.position === "absolute";
  const motion = { opacity: values.opacity, transform: [{ translateX: values.x }, { translateY: values.y }, { scale: values.scale }, { rotate: values.rotate.interpolate({ inputRange: [-360, 360], outputRange: ["-360deg", "360deg"] }) }] };
  // The dragged distance runs on the JS side, the animation on the native side: two layers.
  const moved = { opacity: fade, transform: [{ translateX: Animated.add(shift.x, offset?.x || 0) }, { translateY: Animated.add(shift.y, offset?.y || 0) }] };
  const carried = Boolean(handlers || offset);
  if (absolute) {
    const layer = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 };
    const zIndex = Number(className.match(/(?:^|\s)z-\[?(\d+)/)?.[1]) || undefined;
    const body = <Animated.View pointerEvents="box-none" style={{ ...layer, ...motion }}>{child}</Animated.View>;
    return carried ? <Animated.View pointerEvents="box-none" {...handlers} style={{ ...layer, zIndex, ...moved }}>{body}</Animated.View> : body;
  }
  const outer = className.replace(/(^|\s)(relative|z-\S+|h-\S+|top-\S+|left-\S+|right-\S+|bottom-\S+|inset-\S+)(?=\s|$)/g, (all, gap, name) => (name.startsWith("z-") && (handlers || /(^|\s)relative(\s|$)/.test(className)) ? all : " "));
  const body = <Animated.View style={[grow, motion]}>{layout === "cell" ? <LayoutContext.Provider value="cell">{child}</LayoutContext.Provider> : child}</Animated.View>;
  return <Div className={outer}>{carried ? <Animated.View {...handlers} style={[grow, moved]}>{body}</Animated.View> : body}</Div>;
}

const LIVE = ["x", "y", "opacity"];
const isMotionValue = (v) => typeof v?.get === "function";
const hasKeys = (o) => Object.keys(o).length > 0;
/** framer-motion reads x, y and motion values in style as movement; the rest is plain CSS. */
function splitStyle(style) {
  if (!style || !LIVE.some((k) => style[k] !== undefined && (k !== "opacity" || isMotionValue(style[k])))) return { style, live: {} };
  const rest = { ...style };
  const live = {};
  for (const k of LIVE) if (k !== "opacity" || isMotionValue(style[k])) { if (style[k] !== undefined) live[k] = style[k]; delete rest[k]; }
  return { style: rest, live };
}
function useLiveOpacity(source) {
  const [value] = useState(() => new Animated.Value(source ? source.get() : 1));
  useEffect(() => source?.on("change", (v) => value.setValue(v)), [source, value]);
  return value;
}

const cache = {};
export const motion = new Proxy({}, { get: (_, tag) => (cache[tag] ??= makeMotion(String(tag))) });
export const m = motion;
export const AnimatePresence = ({ children }) => Children.toArray(children);
export const LayoutGroup = ({ children }) => children;
export const MotionConfig = ({ children }) => children;
export const LazyMotion = ({ children }) => children;
export const domAnimation = {};
export const useReducedMotion = () => false;
export const useInView = () => true;
/** Controls passed to `animate`: start({ x: 0 }) moves a dragged element. */
export function useAnimation() {
  const [controls] = useState(() => {
    const targets = new Set();
    const send = (to) => targets.forEach((fn) => fn(to));
    return { start: async (to) => send(to), set: send, stop() {}, $attach(fn) { targets.add(fn); return () => targets.delete(fn); } };
  });
  return controls;
}
export const useAnimationControls = useAnimation;

/** useMotionValue / useTransform: plain values that components can subscribe to. */
export function useMotionValue(initial) {
  const [value] = useState(() => {
    const subs = new Set();
    let current = initial;
    return { get: () => current, set(v) { current = v; subs.forEach((fn) => fn(v)); }, on: (_, fn) => { subs.add(fn); return () => subs.delete(fn); }, onChange(fn) { return this.on("change", fn); } };
  });
  return value;
}
/** A value that follows another one, through a function or between [input] and [output] stops. */
export function useTransform(value, input, output) {
  const [derived] = useState(() => {
    const map = (v) => {
      if (typeof input === "function") return input(v);
      const i = Math.max(1, Math.min(input.length - 1, input.findIndex((stop) => v <= stop) === -1 ? input.length - 1 : input.findIndex((stop) => v <= stop)));
      const share = Math.min(1, Math.max(0, (v - input[i - 1]) / (input[i] - input[i - 1])));
      return output[i - 1] + (output[i] - output[i - 1]) * share;
    };
    return { get: () => map(value.get()), on: (type, fn) => value.on(type, (v) => fn(map(v))) };
  });
  return derived;
}
