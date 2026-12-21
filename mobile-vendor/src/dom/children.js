// CSS formatting rules for children: which are inline text, which are inline boxes, which are
// blocks, and the first:/last:/peer-checked: variants that depend on siblings.
import { Children, cloneElement, Fragment, isValidElement } from "react";

/** Children as a flat list. Keys follow each child's place in the markup, so a field keeps its
 *  state and focus when something above it appears or goes away. */
export function flatten(children, out = []) {
  for (const child of Children.toArray(children)) {
    if (child === "") continue;
    if (isValidElement(child) && child.type === Fragment) {
      for (const inner of flatten(child.props.children)) out.push(isValidElement(inner) ? cloneElement(inner, { key: `${child.key}/${inner.key}` }) : inner);
    } else out.push(child);
  }
  return out;
}

const has = (className, re) => typeof className === "string" && re.test(className);
const OUT_OF_FLOW = /(^|\s)!?(absolute|fixed)(\s|$)/;
const BLOCKISH = /(^|\s)!?(flex|grid|block|table)(\s|$)/;
const INLINE_BOX = /(^|\s)!?(inline-flex|inline-block|inline-grid)(\s|$)/;
const BOX_STYLE = /(^|\s)!?(p[xytblr]?-|bg-(?!clip)|rounded|border(-|\s|$)|[wh]-|min-[wh]-|size-|m[xytblr]?-|shadow|truncate|line-clamp)/;

/** "text" | "box" | "block" | "out" | "none" */
export function kindOf(child) {
  if (typeof child === "string" || typeof child === "number") return "text";
  const { type, props } = child;
  const className = props.className;
  const display = props.style?.display;
  if (display === "none") return "none";
  if (has(className, OUT_OF_FLOW) || props.style?.position === "absolute" || props.style?.position === "fixed") return "out";
  if (has(className, INLINE_BOX)) return "box";
  const inline = type?.$inline;
  if (!inline) return "block";
  if (has(className, BLOCKISH) || display === "block" || display === "flex") return "block";
  // Tailwind's base styles make pictures and icons display:block.
  if (inline === "svg") return has(className, /(^|\s)!?inline(-block|-flex)?(\s|$)/) ? "box" : "block";
  if (inline === "box") return has(className, /(^|\s)w-full(\s|$)/) ? "block" : "box";
  if (has(className, INLINE_BOX) || display === "inline-block" || display === "inline-flex") return "box";
  if (has(className, BOX_STYLE)) return "box";
  return isPlainText(props.children) ? "text" : "box";
}

export function isPlainText(children) {
  return flatten(children).every((c) => {
    const k = kindOf(c);
    return k === "text" || k === "none";
  });
}

export const hasText = (children) => flatten(children).some((c) => typeof c === "string" || typeof c === "number");

/** Longest unbreakable piece decides whether a flex item may shrink, like CSS min-content. */
export function isShortLabel(children, spaces = false) {
  let text = "";
  const walk = (list) => flatten(list).forEach((c) => {
    if (typeof c === "string" || typeof c === "number") text += c;
    else if (isValidElement(c)) walk(c.props.children);
  });
  walk(children);
  text = text.trim();
  return spaces ? text.length <= 12 : text.length <= 14 && !/\s/.test(text);
}

const SIBLING = /(^|\s)!?(first|last|odd|even|peer-checked):/;

export function applySiblingVariants(list) {
  if (!list.some((c) => isValidElement(c) && has(c.props.className, SIBLING))) return list;
  const elements = list.filter((c) => isValidElement(c));
  let peer = false;
  return list.map((child) => {
    if (!isValidElement(child)) return child;
    const { className, checked, defaultChecked } = child.props;
    if (has(className, /(^|\s)peer(\s|$)/)) peer = Boolean(checked ?? defaultChecked);
    if (!has(className, SIBLING)) return child;
    const i = elements.indexOf(child);
    const on = { first: i === 0, last: i === elements.length - 1, odd: i % 2 === 0, even: i % 2 === 1, "peer-checked": peer };
    const extra = className.split(/\s+/).flatMap((t) => {
      const m = t.match(/^(first|last|odd|even|peer-checked):(.+)$/);
      if (!m || !on[m[1]]) return [];
      const colon = m[2].lastIndexOf(":");
      return [colon < 0 ? `!${m[2]}` : `${m[2].slice(0, colon + 1)}!${m[2].slice(colon + 1)}`];
    });
    return extra.length ? cloneElement(child, { className: `${className} ${extra.join(" ")}` }) : child;
  });
}

const textOf = (children) => flatten(children).map((c) => (isValidElement(c) ? textOf(c.props.children) : String(c))).join("").trim();

/** What Android back should do for an overlay: its backdrop's handler, else its Close/Cancel button. */
export function findCloseHandler(children, depth = 0) {
  if (depth > 9) return null;
  const list = flatten(children).filter(isValidElement);
  for (const c of list) {
    const { className, onClick, children: inner } = c.props;
    const label = c.props["aria-label"] || c.props.title || "";
    if (typeof c.props.onClose === "function") return c.props.onClose;
    if (typeof onClick !== "function") continue;
    if (has(className, /(^|\s)inset-0(\s|$)/) && !inner) return onClick;
    if (/close|dismiss|cancel|back/i.test(label)) return onClick;
    if (/^(close|cancel|no|not now|later|go back|dismiss|✕|×)$/i.test(textOf(inner))) return onClick;
    if (flatten(inner).some((k) => isValidElement(k) && (k.type?.displayName === "X" || k.type?.displayName === "ArrowLeft" || /^(FiX|FaTimes|HiX|FiArrowLeft)$/.test(k.type?.displayName || "")))) return onClick;
  }
  for (const c of list) {
    const found = findCloseHandler(c.props.children, depth + 1);
    if (found) return found;
  }
  return null;
}
