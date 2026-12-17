import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { Icon, type IconName } from '@/ui/Icon';

/**
 * A menu to pick one of a few choices, drawn by the design system instead of the system's own menu.
 * It follows the select-only combobox of the WAI-ARIA practices: focus stays on the button, the list says which entry is active.
 * The list floats in the top layer, so no card or menu around it cuts it off, and it opens upwards when there is no room below.
 */

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
  /** The language of the label, when it is not the page's: a language's own name. */
  lang?: string;
}

type SelectProps<T extends string> = {
  /** Read out: what is being picked. */
  label: string;
  options: SelectOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** field: a field in a form. row: an entry in a menu, usually with an icon. */
  variant?: 'field' | 'row';
  icon?: IconName;
  /** Fills an icon that has a filled form. */
  iconFill?: boolean;
  /** Shown on hover. */
  title?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
};

/** Between the button and the list, from the edge of the window, and the tallest the list grows, in pixels. */
const GAP = 6;
const EDGE = 8;
const TALLEST = 320;
/** Letters typed within this many milliseconds make one word to look for. */
const TYPING = 700;
const PAGE = 10;

const join = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

export function Select<T extends string>({ label, options, value, onChange, variant = 'field', icon, iconFill, title, disabled, id, className }: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: '', at: 0 });
  const base = useId();
  const listId = `${base}-list`;
  const optionId = (i: number) => `${base}-${i}`;

  const chosen = options.findIndex((o) => o.value === value);
  const enabled = (i: number) => i >= 0 && i < options.length && !options[i].disabled;
  /** The next entry that can be picked, `by` steps away, or `from` at either end. */
  const move = (from: number, by: number) => {
    let found = from;
    const dir = Math.sign(by);
    for (let i = from + dir, left = Math.abs(by); i >= 0 && i < options.length && left > 0; i += dir) {
      if (enabled(i)) { found = i; left--; }
    }
    return found;
  };
  const first = () => move(-1, 1);
  const last = () => move(options.length, -1);

  /** Type-ahead: the first entry that starts with what was typed. The same letter again goes to the next one. */
  const find = (key: string) => {
    const now = Date.now();
    const t = typed.current;
    t.text = now - t.at > TYPING ? key : t.text + key;
    t.at = now;
    const text = t.text.toLocaleLowerCase();
    const repeat = [...text].every((c) => c === text[0]);
    const query = repeat ? text[0] : text;
    const start = open ? active : chosen;
    const from = repeat ? start + 1 : Math.max(start, 0);
    for (let k = 0; k < options.length; k++) {
      const i = (from + k) % options.length;
      if (enabled(i) && options[i].label.toLocaleLowerCase().startsWith(query)) return i;
    }
    return -1;
  };

  const show = (at: number) => {
    setActive(enabled(at) ? at : enabled(chosen) ? chosen : first());
    setOpen(true);
  };
  const pick = (i: number) => {
    if (!enabled(i)) return;
    setOpen(false);
    if (options[i].value !== value) onChange(options[i].value);
  };

  /** Below the button, or above it when there is more room there. Never past the edges of the window. */
  const place = useCallback(() => {
    const anchor = button.current;
    const box = list.current;
    if (!anchor || !box) return;
    const r = anchor.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    box.style.minWidth = `${Math.min(r.width, width - 2 * EDGE)}px`;
    box.style.maxHeight = 'none';
    const wanted = Math.min(box.offsetHeight, TALLEST);
    const below = window.innerHeight - r.bottom - GAP - EDGE;
    const above = r.top - GAP - EDGE;
    const down = below >= wanted || below >= above;
    const height = Math.max(0, Math.min(wanted, down ? below : above));
    box.style.maxHeight = `${height}px`;
    box.style.top = `${down ? r.bottom + GAP : r.top - GAP - height}px`;
    box.style.left = `${Math.max(EDGE, Math.min(r.left, width - box.offsetWidth - EDGE))}px`;
    box.dataset.side = down ? 'bottom' : 'top';
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    const box = list.current;
    if (box && 'showPopover' in box && !box.matches(':popover-open')) box.showPopover();
    place();
  }, [open, place]);

  useEffect(() => {
    if (open && active >= 0) document.getElementById(optionId(active))?.scrollIntoView({ block: 'nearest' });
  });

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!button.current?.contains(target) && !list.current?.contains(target)) setOpen(false);
    };
    const moved = (e: Event) => { if (e.target !== list.current) place(); };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', moved, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', moved, true);
    };
  }, [open, place]);

  const keys = (e: KeyboardEvent<HTMLButtonElement>) => {
    const { key } = e;
    const letter = key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
    const typing = Date.now() - typed.current.at < TYPING;
    if (!open) {
      if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Enter' || key === ' ') show(chosen);
      else if (key === 'Home') show(first());
      else if (key === 'End') show(last());
      else if (letter) { const i = find(key); if (i < 0) return; show(i); }
      else return;
      e.preventDefault();
      return;
    }
    switch (key) {
      case 'ArrowDown': setActive(move(active, 1)); break;
      case 'ArrowUp': if (e.altKey) pick(active); else setActive(move(active, -1)); break;
      case 'Home': setActive(first()); break;
      case 'End': setActive(last()); break;
      case 'PageDown': setActive(move(active, PAGE)); break;
      case 'PageUp': setActive(move(active, -PAGE)); break;
      case 'Enter': pick(active); break;
      case 'Escape':
        // Only this list closes, not a menu it sits in.
        e.stopPropagation();
        setOpen(false);
        break;
      case 'Tab': setOpen(false); return;
      default: {
        if (!letter) return;
        if (key === ' ' && !typing) { pick(active); break; }
        const i = find(key);
        if (i >= 0) setActive(i);
      }
    }
    e.preventDefault();
  };

  // A click from the keyboard has no detail: the keys above already handled it.
  const toggle = (e: MouseEvent) => { if (e.detail === 0) return; if (open) setOpen(false); else show(chosen); };
  const current = options[chosen];

  return (
    <>
      <button
        ref={button} type="button" role="combobox" id={id} disabled={disabled} title={title}
        className={join('ui-select', variant === 'field' && 'ui-field', className)} data-variant={variant}
        aria-label={label} aria-haspopup="listbox" aria-expanded={open}
        aria-controls={open ? listId : undefined} aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
        onClick={toggle} onKeyDown={keys} onBlur={() => setOpen(false)}
      >
        {icon && <Icon name={icon} size={22} fill={iconFill} />}
        <span className="ui-select-value" lang={current?.lang}>{current?.label}</span>
        <Icon name="down" size={18} width={2.6} />
      </button>
      {open && (
        // Pressing an entry keeps the focus on the button, so the keys and the screen reader stay with it.
        <div ref={list} id={listId} role="listbox" tabIndex={-1} aria-label={label} popover="manual" className="ui-listbox" onMouseDown={(e) => e.preventDefault()}>
          {options.map((o, i) => (
            // The keys stay on the button, which names the active entry: an entry only needs the pointer.
            // oxlint-disable-next-line jsx-a11y/click-events-have-key-events
            <div
              key={o.value} id={optionId(i)} role="option" tabIndex={-1} lang={o.lang}
              aria-selected={i === chosen} aria-disabled={o.disabled || undefined} data-active={i === active || undefined}
              onPointerMove={() => { if (i !== active && enabled(i)) setActive(i); }}
              onClick={() => pick(i)}
            >
              <Icon name="check" size={18} width={3} />
              <span>{o.label}</span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
