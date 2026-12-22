import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";
import { CN_ADMIN_SELECT_CLASS } from "../utils/adminTheme";

/**
 * A proper dropdown for a text field that has a list of usual answers but also takes new ones.
 * (The browser's built-in suggestion list only shows what matches what you typed, so the options
 * are hidden until you clear the box.)
 *
 * Click or focus: the whole list opens. Type: it narrows. Anything not in the list can be used as
 * typed ("Use “Waterproofing”"). Arrow keys and Enter pick from the list.
 */
export default function ComboBox({ label, value, onChange, options, placeholder, error, hint, disabled }) {
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef(null);
  const list = useRef(null);

  const text = String(value ?? "");
  const trimmed = text.trim();
  const exact = options.some((o) => o.toLowerCase() === trimmed.toLowerCase());

  // The full list until the person starts typing; then only what matches.
  const shown = useMemo(() => {
    const q = trimmed.toLowerCase();
    return typing && q ? options.filter((o) => o.toLowerCase().includes(q)) : options;
  }, [options, trimmed, typing]);
  const canAdd = Boolean(trimmed) && !exact;
  const rows = canAdd && typing ? [{ add: true, value: trimmed }, ...shown.map((o) => ({ value: o }))] : shown.map((o) => ({ value: o }));

  useEffect(() => {
    if (!open) return undefined;
    const away = (event) => {
      if (box.current && !box.current.contains(event.target)) {
        setOpen(false);
        setTyping(false);
      }
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);

  // Keep the highlighted row in view while arrowing through a long list.
  useEffect(() => {
    list.current?.querySelector(`[data-row="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const choose = (next) => {
    onChange(next);
    setOpen(false);
    setTyping(false);
  };

  const onKeyDown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, Math.max(rows.length - 1, 0)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === "Enter" && open && rows[active]) {
      event.preventDefault();
      choose(rows[active].value);
    } else if (event.key === "Escape" && open) {
      setOpen(false);
      setTyping(false);
    }
  };

  return (
    <div className="w-full space-y-1" ref={box}>
      {label ? <label className="block text-sm font-medium text-gray-700">{label}</label> : null}
      <div className="relative">
        <input
          type="text"
          role="combobox"
          aria-expanded={open}
          autoComplete="off"
          disabled={disabled}
          placeholder={placeholder}
          value={text}
          onFocus={() => { setOpen(true); setActive(0); }}
          onClick={() => setOpen(true)}
          onChange={(e) => { onChange(e.target.value); setTyping(true); setOpen(true); setActive(0); }}
          onKeyDown={onKeyDown}
          className={`${CN_ADMIN_SELECT_CLASS} !appearance-none pr-9 ${error ? "!border-red-400" : ""}`}
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          aria-label="Show options"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => { setOpen((o) => !o); setTyping(false); }}
          className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-gray-400"
        >
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>

        {open ? (
          <ul
            ref={list}
            role="listbox"
            className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-gray-200 bg-white py-1 text-sm shadow-lg"
          >
            {rows.length === 0 ? <li className="px-3 py-2 text-xs text-gray-400">Type to add a new one</li> : null}
            {rows.map((row, i) => (
              <li
                key={`${row.add ? "add" : "opt"}-${row.value}`}
                data-row={i}
                role="option"
                aria-selected={!row.add && row.value.toLowerCase() === trimmed.toLowerCase()}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(row.value)}
                className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-2 ${i === active ? "bg-[#FFF3EB]" : ""}`}
              >
                {row.add ? (
                  <span className="flex items-center gap-1.5 font-medium text-[#FF6A00]">
                    <Plus className="h-3.5 w-3.5" /> Use “{row.value}”
                  </span>
                ) : (
                  <>
                    <span className="text-gray-800">{row.value}</span>
                    {row.value.toLowerCase() === trimmed.toLowerCase() ? <Check className="h-4 w-4 text-[#FF6A00]" /> : null}
                  </>
                )}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      {hint && !error ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
