// Icon wrappers: size from h-*/w-* classes, colour from text-* classes or the inherited colour.
import { createElement, useContext } from "react";
import { Animated, Pressable } from "react-native";
import * as Svg from "react-native-svg";
import { useLoop } from "./animate";
import { domEvent, LayoutContext, useInheritedText } from "./context";
import { boxStyle, useStyles } from "./elements";

function useIcon({ className, style, size, width, height, color }, fallback) {
  const layout = useContext(LayoutContext);
  const bag = useStyles(className, style, undefined, "svg");
  const text = useInheritedText(bag.text);
  const s = boxStyle(bag, layout, { tag: "icon" });
  const fixed = (v) => (typeof v === "number" ? v : undefined);
  const em = fallback === "em" ? text.fontSize : 24;
  const w = fixed(s.width) ?? (Number(size ?? width) || em);
  const h = fixed(s.height) ?? (Number(size ?? height) || w);
  delete s.width;
  delete s.height;
  const tint = !color || color === "currentColor" ? text.color : color;
  return { bag, s, w, h, tint };
}

function Frame({ bag, s, onClick, children }) {
  const spin = bag.flags.animate && bag.flags.animate !== "none";
  const body = spin ? <Moving name={bag.flags.animate} style={s}>{children}</Moving> : children;
  return onClick ? <Pressable hitSlop={10} style={spin ? undefined : s} onPress={() => onClick(domEvent())}>{body}</Pressable> : body;
}
function Moving({ name, style, children }) {
  const motion = useLoop(name);
  return <Animated.View style={[{ alignSelf: "center" }, style, motion]}>{children}</Animated.View>;
}

const asIcon = (component, name) => Object.assign(component, { $inline: "svg", displayName: name });

export const lucideIcon = (Component, name) => asIcon(function LucideIcon({ strokeWidth, fill, onClick, ...props }) {
  const { bag, s, w, h, tint } = useIcon(props);
  if (bag.flags.display === "none") return null;
  const moving = (bag.flags.animate && bag.flags.animate !== "none") || onClick;
  const paint = bag.flags.fill ?? fill ?? "none";
  return (
    <Frame bag={bag} s={s} onClick={onClick}>
      <Component width={w} height={h} color={tint} strokeWidth={Number(bag.flags.strokeWidth ?? strokeWidth ?? 2)} fill={paint === "current" || paint === "currentColor" ? tint : paint} style={moving ? undefined : s} />
    </Frame>
  );
}, name);

const PARTS = { path: Svg.Path, circle: Svg.Circle, rect: Svg.Rect, line: Svg.Line, polyline: Svg.Polyline, polygon: Svg.Polygon, ellipse: Svg.Ellipse, g: Svg.G };
const draw = (tree) => tree.map(([tag, attr, kids], i) => createElement(PARTS[tag] || Svg.G, { key: i, ...attr }, kids ? draw(kids) : undefined));

/** react-icons artwork (extracted by scripts/port/icons.mjs) drawn with react-native-svg. */
export const treeIcon = (name, viewBox, attr, tree) => asIcon(function ReactIcon({ onClick, ...props }) {
  const { bag, s, w, h, tint } = useIcon(props, "em");
  if (bag.flags.display === "none") return null;
  const paint = (v) => (v === "currentColor" ? tint : v);
  const moving = (bag.flags.animate && bag.flags.animate !== "none") || onClick;
  return (
    <Frame bag={bag} s={s} onClick={onClick}>
      <Svg.Svg viewBox={viewBox} width={w} height={h} color={tint} {...attr} fill={paint(bag.flags.fill ?? attr.fill ?? tint)} stroke={paint(attr.stroke ?? (attr.strokeWidth ? tint : "none"))} style={moving ? undefined : s}>{draw(tree)}</Svg.Svg>
    </Frame>
  );
}, name);
