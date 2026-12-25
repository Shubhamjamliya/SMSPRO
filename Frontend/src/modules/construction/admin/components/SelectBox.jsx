import { Children, Fragment, isValidElement, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { CN_ADMIN_SELECT_CLASS } from "../utils/adminTheme";

/**
 * A styled dropdown that is a drop-in for the browser's <select>: the same props (`value`,
 * `onChange` receiving `event.target.value`, `disabled`, `className`) and the same <option> and
 * <optgroup> children, so a screen switches by renaming the tag.
 *
 * Why not the native one: its open list is drawn by the operating system, looks different on every
 * computer, and cannot show a colour, a hint, or a tick. This one is drawn by the app, opens upward
 * when there is no room below, and takes two optional props on an <option>:
 *   dot="bg-emerald-500"   a small coloured dot before the label
 *   hint="Paid and sent"   a one-line explanation under the label
 *
 * The list sits inside the component (not in a portal) so it keeps working inside a modal, where
 * anything rendered outside the dialog cannot be clicked.
 */

const textOf = (node) => Children.toArray(node).join("");

const collect = (children, out = []) => {
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === Fragment) collect(child.props.children, out);
    else if (child.type === "optgroup") {
      out.push({ group: child.props.label });
      collect(child.props.children, out);
    } else if (child.type === "option") {
      const label = textOf(child.props.children);
      out.push({
        value: String(child.props.value ?? label),
        label,
        hint: child.props.hint,
        dot: child.props.dot,
        disabled: Boolean(child.props.disabled),
      });
    }
  });
  return out;
};

/** Width and flex-sizing classes belong to the wrapper (it is what sits in the layout); the rest style the button. */
const SIZING = /^(?:(?:sm|md|lg|xl|2xl):)?(?:w-|min-w-|max-w-|flex-|shrink|grow|basis-|self-|col-span|row-span|order-)/;
const splitClasses = (className = "") => {
  const outer = [];
  const inner = [];
  className.split(/\s+/).filter(Boolean).forEach((c) => (SIZING.test(c) && c !== "w-full" ? outer : inner).push(c));
  return { outer: outer.join(" "), inner: inner.join(" ") };
};

export default function SelectBox({
  value,
  onChange,
  disabled = false,
  className = CN_ADMIN_SELECT_CLASS,
  style,
  children,
  placeholder = "Select…",
  name,
  id,
  title,
  ...rest
}) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef(null);
  const list = useRef(null);
  const typed = useRef({ text: "", at: 0 });

  const items = useMemo(() => collect(children), [children]);
  const options = items.filter((i) => !i.group);
  const current = options.find((o) => o.value === String(value ?? ""));
  const shown = current || (value === "" || value == null ? options[0] : null);

  const { outer, inner } = splitClasses(className);

  const close = () => setOpen(false);

  const openList = () => {
    if (disabled) return;
    const rect = root.current?.getBoundingClientRect();
    if (rect) {
      const below = window.innerHeight - rect.bottom;
      setUp(below < 260 && rect.top > below);
    }
    setActive(Math.max(options.findIndex((o) => o.value === String(value ?? "")), 0));
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return undefined;
    const away = (event) => {
      if (root.current && !root.current.contains(event.target)) close();
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("touchstart", away);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("touchstart", away);
    };
  }, [open]);

  useEffect(() => {
    if (open) list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const choose = (option) => {
    if (!option || option.disabled) return;
    onChange?.({ target: { value: option.value, name }, currentTarget: { value: option.value, name } });
    close();
  };

  const move = (step) => {
    let i = active;
    for (let n = 0; n < options.length; n += 1) {
      i = (i + step + options.length) % options.length;
      if (!options[i].disabled) break;
    }
    setActive(i);
  };

  const onKeyDown = (event) => {
    if (disabled) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) openList();
      else move(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (open) choose(options[active]);
      else openList();
    } else if (event.key === "Home" && open) {
      event.preventDefault();
      setActive(0);
    } else if (event.key === "End" && open) {
      event.preventDefault();
      setActive(options.length - 1);
    } else if (event.key === "Tab") {
      close();
    } else if (event.key.length === 1 && !event.metaKey && !event.ctrlKey) {
      // Type-ahead: "w" jumps to "Won", "wo" stays there.
      const now = Date.now();
      typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : "") + event.key.toLowerCase(), at: now };
      const hit = options.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
      if (hit >= 0) {
        if (!open) openList();
        setActive(hit);
      }
    }
  };

  let optionIndex = -1;

  return (
    <div ref={root} className={`relative min-w-0 ${outer}`}>
      <button
        type="button"
        id={id}
        title={title}
        disabled={disabled}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onKeyDown}
        style={style}
        className={`${inner} flex w-full items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-500`}
        {...rest}
      >
        <span className="flex min-w-0 items-center gap-2">
          {shown?.dot ? <i className={`h-2 w-2 shrink-0 rounded-full ${shown.dot}`} /> : null}
          <span className={`truncate ${shown ? "" : "text-gray-400"}`}>{shown ? shown.label : placeholder}</span>
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open ? (
        <ul
          ref={list}
          role="listbox"
          className={`absolute left-0 z-40 max-h-64 min-w-full overflow-y-auto overscroll-contain rounded-xl border border-gray-200 bg-white py-1 text-sm shadow-lg ${
            up ? "bottom-full mb-1" : "top-full mt-1"
          }`}
        >
          {items.map((item, i) => {
            if (item.group) {
              return (
                <li key={`g-${item.group}-${i}`} role="presentation" className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wide text-gray-400">
                  {item.group}
                </li>
              );
            }
            optionIndex += 1;
            const index = optionIndex;
            const selected = item.value === String(value ?? "");
            return (
              <li
                key={`o-${item.value}-${i}`}
                role="option"
                aria-selected={selected}
                data-index={index}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(item)}
                className={`flex items-start gap-2 px-3 py-2 ${item.disabled ? "cursor-not-allowed opacity-40" : "cursor-pointer"} ${index === active ? "bg-[#FFF3EB]" : ""}`}
              >
                {item.dot ? <i className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.dot}`} /> : null}
                <span className="min-w-0 flex-1">
                  <span className={`block ${selected ? "font-semibold text-gray-900" : "text-gray-800"}`}>{item.label}</span>
                  {item.hint ? <span className="block text-xs text-gray-500">{item.hint}</span> : null}
                </span>
                {selected ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#FF6A00]" /> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
