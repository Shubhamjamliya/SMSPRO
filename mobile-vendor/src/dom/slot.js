import { Children, cloneElement, isValidElement } from "react";

/** Radix Slot: pass props to the single child instead of rendering a wrapper. */
export function Slot({ children, className, ...props }) {
  const child = Children.toArray(children).find(isValidElement);
  if (!child) return null;
  const onClick = props.onClick && child.props.onClick
    ? (e) => { child.props.onClick(e); props.onClick(e); }
    : props.onClick || child.props.onClick;
  return cloneElement(child, { ...props, ...(onClick ? { onClick } : {}), className: [className, child.props.className].filter(Boolean).join(" ") });
}
