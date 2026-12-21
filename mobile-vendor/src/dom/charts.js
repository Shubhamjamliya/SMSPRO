// recharts' components on react-native-svg: area, bar (both ways), pie and radar charts.
import { Children, cloneElement, Fragment, isValidElement, useId, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Polygon as SvgPolygon, Rect, Stop, Text as SvgText } from "react-native-svg";
import { FONTS, useTheme } from "../theme/theme";
import { inlineStyle, resolveVars } from "./css";

const part = (name) => Object.assign(() => null, { chartPart: name });
export const Area = part("area");
export const Bar = part("bar");
export const XAxis = part("x");
export const YAxis = part("y");
export const CartesianGrid = part("grid");
export const Tooltip = part("tooltip");
export const Legend = part("legend");
export const Pie = part("pie");
export const Cell = part("cell");
export const Radar = part("radar");
export const PolarGrid = part("polarGrid");
export const PolarAngleAxis = part("angle");
export const PolarRadiusAxis = part("radius");

const parts = (children, out = []) => {
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return;
    if (c.type === Fragment) parts(c.props.children, out);
    else if (c.type.chartPart) out.push({ part: c.type.chartPart, ...c.props });
    else if (c.props.children) out.push({ part: "defs", children: c.props.children });
  });
  return out;
};
const get = (row, key) => Number(row?.[key]) || 0;

export function ResponsiveContainer({ height, children }) {
  const [size, setSize] = useState(null);
  return (
    <View style={[styles.container, typeof height === "number" ? { height } : styles.fill]} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      {size?.width && size.height ? cloneElement(children, { width: size.width, height: size.height }) : null}
    </View>
  );
}

// Gradients from <defs>, whichever element names the port gave them.
function useGradients(list, theme) {
  const prefix = useId().replace(/\W/g, "");
  const grads = [];
  const walk = (children) => Children.forEach(children, (c) => {
    if (!isValidElement(c)) return;
    if (c.props.id) {
      grads.push({
        id: c.props.id, x1: c.props.x1, y1: c.props.y1, x2: c.props.x2, y2: c.props.y2,
        stops: Children.toArray(c.props.children).filter(isValidElement).map((s) => ({ offset: s.props.offset, color: resolveVars(s.props.stopColor || s.props.style?.stopColor || "#000", theme), opacity: s.props.stopOpacity ?? 1 })),
      });
    } else walk(c.props.children);
  });
  for (const p of list) if (p.part === "defs") walk(p.children);
  const paint = (v) => {
    const m = String(v || "").match(/^url\(#(.+)\)$/);
    return m ? `url(#${prefix}${m[1]})` : v ? resolveVars(v, theme) : undefined;
  };
  const defs = grads.length ? (
    <Defs>
      {grads.map((g) => (
        <LinearGradient key={g.id} id={prefix + g.id} x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2}>
          {g.stops.map((s, i) => <Stop key={i} offset={s.offset} stopColor={s.color} stopOpacity={s.opacity} />)}
        </LinearGradient>
      ))}
    </Defs>
  ) : null;
  return { paint, defs };
}

function niceTicks(max, count = 5) {
  const top = max > 0 ? max : 4;
  const raw = top / (count - 1);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((m) => m * mag).find((s) => s >= raw - 1e-9);
  const whole = top >= 4 ? Math.max(1, step) : step;
  return Array.from({ length: count }, (_, i) => Number((i * whole).toFixed(6)));
}
const tickText = (tick, theme) => ({ fill: resolveVars(tick?.fill || "#666", theme), fontSize: tick?.fontSize || 12, fontFamily: FONTS[theme.fontBody][Math.min(900, tick?.fontWeight || 400)] });

// Monotone cubic, the curve recharts draws for type="monotone".
function monotone(p) {
  if (p.length < 2) return p.length ? `M${p[0][0]},${p[0][1]}` : "";
  const n = p.length;
  const d = [];
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0] || 1));
  const m = p.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  let out = `M${p[0][0]},${p[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = (p[i + 1][0] - p[i][0]) / 3;
    out += `C${p[i][0] + h},${p[i][1] + m[i] * h} ${p[i + 1][0] - h},${p[i + 1][1] - m[i + 1] * h} ${p[i + 1][0]},${p[i + 1][1]}`;
  }
  return out;
}

function TipBox({ tip, x, width, label, rows }) {
  const theme = useTheme();
  const box = inlineStyle(tip.contentStyle, theme);
  const item = inlineStyle(tip.itemStyle, theme).text;
  const right = x > width / 2;
  return (
    <View pointerEvents="none" style={[styles.tip, box.box, right ? { right: width - x + 10 } : { left: x + 10 }]}>
      {label !== undefined ? <Text style={[styles.tipLabel, { fontFamily: FONTS[theme.fontBody][500] }]}>{String(label)}</Text> : null}
      {rows.map((r, i) => <Text key={i} style={{ color: item.color || r.color, fontSize: item.fontSize || box.text.fontSize || 14, fontFamily: FONTS[theme.fontBody][Math.min(900, item.fontWeight || box.text.fontWeight || 400)] }}>{r.name ? `${r.name} : ${r.value}` : r.value}</Text>)}
    </View>
  );
}
const tipRow = (tip, value, name, color) => {
  const f = tip.formatter?.(value, name);
  if (Array.isArray(f)) return { value: f[0], name: f[1], color };
  return { value: f ?? value, name, color };
};

function Cartesian({ data = [], width = 0, height = 0, margin = {}, layout = "horizontal", children }) {
  const theme = useTheme();
  const list = parts(children);
  const { paint, defs } = useGradients(list, theme);
  const [active, setActive] = useState(null);
  const x = list.find((p) => p.part === "x");
  const y = list.find((p) => p.part === "y");
  const grid = list.find((p) => p.part === "grid");
  const tip = list.find((p) => p.part === "tooltip");
  const series = list.filter((p) => p.part === "area" || p.part === "bar");
  const flat = layout === "vertical";
  const m = { top: 5, right: 5, bottom: 5, left: 5, ...margin };
  const left = m.left + (y && !y.hide ? y.width ?? 60 : 0);
  const bottom = m.bottom + (x && !x.hide ? 30 : 0);
  const w = Math.max(1, width - left - m.right);
  const h = Math.max(1, height - m.top - bottom);
  const ticks = niceTicks(Math.max(0, ...data.flatMap((row) => series.map((s) => get(row, s.dataKey)))), flat ? 4 : 5);
  const max = ticks[ticks.length - 1];
  const n = Math.max(1, data.length);
  const bars = series.some((s) => s.part === "bar");
  const slot = (flat ? h : w) / n;
  const cx = (i) => left + (bars ? (i + 0.5) * slot : n === 1 ? w / 2 : (i * w) / (n - 1));
  const cy = (v) => m.top + h - (v / max) * h;
  const format = (axis, v, i) => String(axis?.tickFormatter ? axis.tickFormatter(v, i) : v ?? "");
  const labelWidth = Math.max(...data.map((row, i) => format(x, row[x?.dataKey], i).length), 1) * (x?.tick?.fontSize || 12) * 0.62 + 6;
  const every = flat ? 1 : Math.max(1, Math.ceil(labelWidth / (bars ? slot : w / Math.max(1, n - 1))));
  const pickAt = (e) => {
    const at = flat ? (e.nativeEvent.locationY - m.top) / slot - 0.5 : bars ? (e.nativeEvent.locationX - left) / slot - 0.5 : ((e.nativeEvent.locationX - left) / w) * (n - 1);
    setActive(Math.min(data.length - 1, Math.max(0, Math.round(at))));
  };
  const touch = tip && data.length ? { onStartShouldSetResponder: () => true, onResponderGrant: pickAt, onResponderMove: pickAt, onResponderTerminationRequest: () => true } : {};
  const gridColor = resolveVars(grid?.stroke || "#ccc", theme);
  const row = active === null ? null : data[active];
  return (
    <View style={{ width, height }} {...touch}>
      <Svg width={width} height={height} pointerEvents="none">
        {defs}
        {grid && grid.horizontal !== false && !flat ? ticks.map((t) => <Line key={t} x1={left} x2={left + w} y1={cy(t)} y2={cy(t)} stroke={gridColor} strokeDasharray={grid.strokeDasharray} />) : null}
        {grid && grid.vertical !== false && flat ? ticks.map((t) => <Line key={t} y1={m.top} y2={m.top + h} x1={left + (t / max) * w} x2={left + (t / max) * w} stroke={gridColor} strokeDasharray={grid.strokeDasharray} />) : null}
        {row && bars && !flat ? <Rect x={left + active * slot} y={m.top} width={slot} height={h} fill={paint(tip.cursor?.fill) || "#f5f5f5"} /> : null}
        {row && !bars ? <Line x1={cx(active)} x2={cx(active)} y1={m.top} y2={m.top + h} stroke="#ccc" /> : null}
        {series.map((s, k) => {
          if (s.part === "area") {
            const points = data.map((r, i) => [cx(i), cy(get(r, s.dataKey))]);
            if (!points.length) return null;
            const line = s.type === "monotone" ? monotone(points) : `M${points.map((p) => p.join(",")).join("L")}`;
            return (
              <G key={s.dataKey}>
                <Path d={`${line}L${points[points.length - 1][0]},${m.top + h}L${points[0][0]},${m.top + h}Z`} fill={paint(s.fill) || "#3182bd"} fillOpacity={s.fillOpacity ?? (String(s.fill).startsWith("url") ? 1 : 0.6)} />
                <Path d={line} fill="none" stroke={paint(s.stroke) || "#3182bd"} strokeWidth={s.strokeWidth ?? 1} strokeDasharray={s.strokeDasharray} />
                {row ? <Circle cx={cx(active)} cy={cy(get(row, s.dataKey))} r={4} fill={paint(s.stroke)} stroke="#fff" strokeWidth={2} /> : null}
              </G>
            );
          }
          const cells = parts(s.children).filter((c) => c.part === "cell");
          const thick = Math.min(s.maxBarSize ?? 999, s.barSize ?? (slot * 0.8) / series.length);
          const shift = (k - (series.length - 1) / 2) * thick;
          const r = Array.isArray(s.radius) ? s.radius : [s.radius || 0, s.radius || 0, s.radius || 0, s.radius || 0];
          return data.map((d, i) => {
            const v = get(d, s.dataKey);
            if (!v) return null;
            const box = flat
              ? { x: left, y: m.top + (i + 0.5) * slot + shift - thick / 2, w: (v / max) * w, h: thick }
              : { x: cx(i) + shift - thick / 2, y: cy(v), w: thick, h: m.top + h - cy(v) };
            return <Path key={`${s.dataKey}${i}`} d={rounded(box, r)} fill={paint(cells[i % (cells.length || 1)]?.fill || s.fill) || "#3182bd"} />;
          });
        })}
        {x && !x.hide ? (flat ? ticks : data).map((d, i) => {
          if (!flat && i % every) return null;
          const t = tickText(x.tick, theme);
          const at = flat ? left + (d / max) * w : cx(i);
          const text = format(x, flat ? d : d[x.dataKey], i);
          const half = text.length * t.fontSize * 0.3;
          return <SvgText key={i} {...t} x={Math.min(width - half - 1, Math.max(half, at))} y={m.top + h + 8 + t.fontSize * 0.75 + (x.dy ? x.dy * 0.6 : 0)} textAnchor="middle">{text}</SvgText>;
        }) : null}
        {y && !y.hide ? (flat ? data : ticks).map((d, i) => {
          const t = tickText(y.tick, theme);
          const at = flat ? m.top + (i + 0.5) * slot : cy(d);
          return <SvgText key={i} {...t} x={left - 8 + (y.dx || 0)} y={at + t.fontSize * 0.35} textAnchor="end">{format(y, flat ? d[y.dataKey] : d, i)}</SvgText>;
        }) : null}
      </Svg>
      {row ? <TipBox tip={tip} width={width} x={flat ? left + w / 3 : cx(active)} label={tip.labelFormatter ? tip.labelFormatter(row[(flat ? y : x)?.dataKey]) : row[(flat ? y : x)?.dataKey]} rows={series.map((s) => tipRow(tip, get(row, s.dataKey), s.name || s.dataKey, resolveVars(s.stroke || (String(s.fill).startsWith("url") ? theme.colors.primary : s.fill), theme)))} /> : null}
    </View>
  );
}
const rounded = ({ x, y, w, h }, radius) => {
  const [a, b, c, d] = radius.map((r) => Math.max(0, Math.min(r, w / 2, h / 2)));
  return `M${x + a},${y}H${x + w - b}Q${x + w},${y} ${x + w},${y + b}V${y + h - c}Q${x + w},${y + h} ${x + w - c},${y + h}H${x + d}Q${x},${y + h} ${x},${y + h - d}V${y + a}Q${x},${y} ${x + a},${y}Z`;
};
export const AreaChart = Cartesian;
export const BarChart = Cartesian;

const polar = (cx, cy, r, deg) => [cx + r * Math.cos((deg * Math.PI) / 180), cy - r * Math.sin((deg * Math.PI) / 180)];

export function PieChart({ width = 0, height = 0, children }) {
  const theme = useTheme();
  const list = parts(children);
  const pie = list.find((p) => p.part === "pie");
  const tip = list.find((p) => p.part === "tooltip");
  const [active, setActive] = useState(null);
  const cells = parts(pie?.children).filter((c) => c.part === "cell");
  const data = pie?.data || [];
  const key = pie?.dataKey || "value";
  const total = data.reduce((a, d) => a + get(d, key), 0);
  const cx = width / 2;
  const cy = height / 2;
  const full = Math.min(width, height) / 2;
  const outer = Math.min(full, typeof pie?.outerRadius === "number" ? pie.outerRadius : full * 0.8);
  const inner = typeof pie?.innerRadius === "number" ? Math.min(pie.innerRadius, outer) : 0;
  const pad = data.length > 1 ? pie?.paddingAngle || 0 : 0;
  let at = 0;
  return (
    <View style={{ width, height }}>
      <Svg width={width} height={height}>
        {total ? data.map((d, i) => {
          const sweep = (get(d, key) / total) * (360 - pad * data.length);
          if (!sweep) return null;
          const from = at;
          const to = at + Math.min(sweep, 359.99);
          at = to + pad;
          const big = to - from > 180 ? 1 : 0;
          const [ax, ay] = polar(cx, cy, outer, from);
          const [bx, by] = polar(cx, cy, outer, to);
          const [px, py] = polar(cx, cy, inner, to);
          const [qx, qy] = polar(cx, cy, inner, from);
          return <Path key={i} onPress={() => setActive(active === i ? null : i)} d={`M${ax},${ay}A${outer},${outer} 0 ${big} 0 ${bx},${by}L${px},${py}${inner ? `A${inner},${inner} 0 ${big} 1 ${qx},${qy}` : ""}Z`} fill={resolveVars(cells[i]?.fill || d.fill || "#808080", theme)} />;
        }) : null}
      </Svg>
      {tip && active !== null && data[active] ? <TipBox tip={tip} width={width} x={cx} rows={[tipRow(tip, get(data[active], key), data[active][pie.nameKey || "name"], "#171717")]} /> : null}
    </View>
  );
}

export function RadarChart({ data = [], width = 0, height = 0, outerRadius = "80%", children }) {
  const theme = useTheme();
  const list = parts(children);
  const angle = list.find((p) => p.part === "angle");
  const grid = list.find((p) => p.part === "polarGrid");
  const domain = list.find((p) => p.part === "radius")?.domain;
  const radars = list.filter((p) => p.part === "radar");
  const cx = width / 2;
  const cy = height / 2;
  const half = Math.min(width, height) / 2;
  const radius = typeof outerRadius === "string" ? (half * parseFloat(outerRadius)) / 100 : outerRadius;
  const max = Number(domain?.[1]) || Math.max(1, ...data.flatMap((d) => radars.map((r) => get(d, r.dataKey))));
  const deg = (i) => 90 - (i * 360) / (data.length || 1);
  const ring = (f) => data.map((_, i) => polar(cx, cy, radius * f, deg(i)).join(",")).join(" ");
  const t = tickText(angle?.tick, theme);
  if (!data.length) return <View style={{ width, height }} />;
  return (
    <Svg width={width} height={height}>
      {grid ? [0.25, 0.5, 0.75, 1].map((f) => <SvgPolygon key={f} points={ring(f)} fill="none" stroke={resolveVars(grid.stroke || "#ccc", theme)} />) : null}
      {grid ? data.map((_, i) => { const [px, py] = polar(cx, cy, radius, deg(i)); return <Line key={i} x1={cx} y1={cy} x2={px} y2={py} stroke={resolveVars(grid.stroke || "#ccc", theme)} />; }) : null}
      {radars.map((r) => <SvgPolygon key={r.dataKey} points={data.map((d, i) => polar(cx, cy, (radius * Math.min(max, get(d, r.dataKey))) / max, deg(i)).join(",")).join(" ")} stroke={resolveVars(r.stroke, theme)} strokeWidth={r.strokeWidth} fill={resolveVars(r.fill, theme)} fillOpacity={r.fillOpacity ?? 0.6} />)}
      {angle ? data.map((d, i) => {
        const [px, py] = polar(cx, cy, radius + 12, deg(i));
        return <SvgText key={i} {...t} x={px} y={py + 4} textAnchor={Math.abs(px - cx) < 8 ? "middle" : px > cx ? "start" : "end"}>{String(d[angle.dataKey] ?? "")}</SvgText>;
      }) : null}
    </Svg>
  );
}

const styles = StyleSheet.create({
  container: { width: "100%" },
  fill: { height: "100%", minHeight: 40 },
  tip: { position: "absolute", top: 8, backgroundColor: "#fff", paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1, borderColor: "#ccc", maxWidth: 180 },
  tipLabel: { fontSize: 13, color: "#333", marginBottom: 2 },
});
