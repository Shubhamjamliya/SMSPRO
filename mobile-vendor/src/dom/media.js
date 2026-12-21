// <img>, <video>, <audio> and inline <svg>.
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { Children, cloneElement, isValidElement, useContext, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import * as Svg from "react-native-svg";
import { assetUrl, imageSource } from "./assets";
import { domEvent, LayoutContext, useInheritedText } from "./context";
import { boxStyle, useStyles } from "./elements";
import { useTheme } from "../theme/theme";

const FIT = { cover: "cover", contain: "contain", fill: "fill", none: "none", "scale-down": "scale-down" };

export const Img = Object.assign(function Img({ src, alt, className, style, onClick, onError, onLoad, loading, ref, width, height }) {
  const layout = useContext(LayoutContext);
  const bag = useStyles(className, style);
  const [ratio, setRatio] = useState(null);
  const source = imageSource(src);
  if (bag.flags.display === "none" || !src) return null;
  const s = boxStyle(bag, layout === "cell" ? "col" : layout, { tag: "img" });
  if (s.width === undefined && width) s.width = Number(width);
  if (s.height === undefined && height) s.height = Number(height);
  const loose = s.position !== "absolute" && s.aspectRatio === undefined && !s.flexGrow && (s.width === undefined || s.height === undefined || s.height === "auto" || s.width === "auto");
  if (s.width === "auto") delete s.width;
  if (s.height === "auto") delete s.height;
  if (loose) {
    s.aspectRatio = ratio || 1;
    if (s.width === undefined && s.height === undefined) s.width = "100%";
    if (layout === "block" && s.alignSelf === undefined && s.width === undefined) s.alignSelf = "flex-start";
  }
  const image = (
    <Image
      ref={ref}
      source={source}
      style={onClick ? [s, { width: "100%", height: "100%", margin: 0 }] : s}
      contentFit={FIT[bag.flags.objectFit] || (loose ? "contain" : "cover")}
      contentPosition={bag.flags.objectPosition}
      transition={100}
      recyclingKey={typeof src === "string" ? src : undefined}
      accessibilityLabel={alt || undefined}
      onLoad={(e) => {
        if (loose && e.source?.height) setRatio(e.source.width / e.source.height);
        onLoad?.(domEvent({ naturalWidth: e.source?.width, naturalHeight: e.source?.height, style: {} }));
      }}
      onError={() => onError?.(domEvent({ style: {}, src: "", parentElement: null, nextSibling: null, onerror: null }))}
    />
  );
  return onClick ? <Pressable style={s} onPress={() => onClick(domEvent())}>{image}</Pressable> : image;
}, { $inline: "svg", displayName: "img" });

export function Video({ src, className, style, controls = true, autoPlay, muted, loop, children }) {
  const layout = useContext(LayoutContext);
  const bag = useStyles(className, style);
  const uri = src || Children.toArray(children).find((c) => isValidElement(c) && c.props.src)?.props.src;
  const player = useVideoPlayer(uri ? { uri: assetUrl(uri) } : null, (p) => {
    p.loop = Boolean(loop);
    p.muted = Boolean(muted);
    if (autoPlay) p.play();
  });
  if (!uri) return null;
  const s = boxStyle(bag, layout, { tag: "img" });
  if (s.height === undefined && s.aspectRatio === undefined) s.aspectRatio = 16 / 9;
  return <VideoView player={player} style={[{ width: "100%" }, s]} nativeControls={Boolean(controls)} contentFit={FIT[bag.flags.objectFit] || "contain"} />;
}
export const Source = () => null;

// ---------- Inline SVG ----------

const NUM = (v) => (typeof v === "string" && /^[\d.]+$/.test(v) ? Number(v) : v);
function useSvgProps({ className, style, ...props }) {
  const bag = useStyles(className, style);
  const text = useInheritedText(bag.text);
  const theme = useTheme();
  const out = {};
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("aria-") || k.startsWith("data-") || k === "xmlns" || k === "role" || k === "focusable") continue;
    out[k] = v === "currentColor" ? text.color : typeof v === "string" && v.startsWith("var(") ? theme.colors.primary : v;
  }
  if (bag.flags.fill) out.fill = bag.flags.fill === "current" ? text.color : bag.flags.fill;
  return { bag, out, text };
}

export const SvgRoot = Object.assign(function SvgRoot({ children, ...props }) {
  const layout = useContext(LayoutContext);
  const { bag, out, text } = useSvgProps(props);
  const s = boxStyle(bag, layout, { tag: "icon" });
  const width = s.width ?? NUM(out.width) ?? 24;
  const height = s.height ?? NUM(out.height) ?? (typeof width === "number" ? width : undefined);
  for (const k of ["onClick", "style"]) delete out[k];
  // Stretched over a padded parent: percentages would leave the padding out.
  if (s.position === "absolute" && s.top === 0 && s.bottom === 0 && s.left === 0 && s.right === 0) {
    const { width: w, height: h, ...place } = s;
    return <View pointerEvents="none" style={place}><Svg.Svg {...out} color={text.color} width="100%" height="100%">{children}</Svg.Svg></View>;
  }
  return <Svg.Svg {...out} color={text.color} width={width} height={height} style={[s, bag.flags.animate === "spin" && styles.none]}>{children}</Svg.Svg>;
}, { $inline: "svg", displayName: "svg" });

const wrap = (Component) => function SvgPart({ children, ...props }) {
  const { out } = useSvgProps(props);
  return <Component {...out}>{children}</Component>;
};
export const SvgPath = wrap(Svg.Path);
export const SvgCircle = wrap(Svg.Circle);
export const SvgRect = wrap(Svg.Rect);
export const SvgLine = wrap(Svg.Line);
export const SvgPolyline = wrap(Svg.Polyline);
export const SvgPolygon = wrap(Svg.Polygon);
export const SvgEllipse = wrap(Svg.Ellipse);
export const SvgG = wrap(Svg.G);
export const SvgText = wrap(Svg.Text);
export const SvgDefs = Svg.Defs;
export const SvgLinearGradient = Svg.LinearGradient;
export const SvgRadialGradient = Svg.RadialGradient;
export const SvgStop = Svg.Stop;
export const SvgClipPath = Svg.ClipPath;
export { cloneElement };
const styles = StyleSheet.create({ none: {} });
