import { useId, type ComponentProps, type ReactNode } from 'react';
import { Icon, Pick, type IconName } from '@/ui/Icon';

/**
 * The components of the design system, drawn by components.css.
 * They hold no words: labels come in as props, from the language files.
 */

/** One meaning each: see the tones in tokens.css. */
export type Tone = 'brand' | 'success' | 'danger' | 'info' | 'reward' | 'coach';
type Size = 'sm' | 'md' | 'lg';

const join = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');
const ICON_SIZE: Record<Size, number> = { sm: 16, md: 20, lg: 24 };

type ButtonProps = ComponentProps<'button'> & {
  /** primary: the next thing to do, one per view. secondary: the other choices. ghost: on the way out, like Back. success: confirms that it went well. */
  variant?: 'primary' | 'secondary' | 'ghost' | 'success';
  size?: Size;
  icon?: IconName;
  /** As wide as its container. */
  block?: boolean;
};

export function Button({ variant = 'primary', size = 'md', icon, block, className, children, ...rest }: ButtonProps) {
  return (
    <button type="button" {...rest} className={join('ui-button', className)} data-variant={variant} data-size={size} data-block={block || undefined}>
      {icon && <Icon name={icon} size={ICON_SIZE[size] - 2} fill />}
      {children}
    </button>
  );
}

type IconButtonProps = Omit<ComponentProps<'button'>, 'children'> & {
  icon: IconName;
  /** Read out and shown on hover: the button has no visible words. */
  label: string;
  /** A toggle that is on. */
  pressed?: boolean;
  variant?: 'primary' | 'secondary';
  shape?: 'square' | 'circle';
  size?: Size;
  /** Fills icons that have a filled form, such as the heart. */
  fill?: boolean;
};

export function IconButton({ icon, label, pressed, variant = 'secondary', shape = 'square', size = 'md', fill, className, ...rest }: IconButtonProps) {
  return (
    <button type="button" title={label} aria-label={label} aria-pressed={pressed} {...rest} className={join('ui-icon-button', className)} data-variant={variant} data-shape={shape} data-size={size}>
      <Icon name={icon} size={ICON_SIZE[size]} fill={fill} />
    </button>
  );
}

export function Chip({ selected, className, ...rest }: ComponentProps<'button'> & { selected?: boolean }) {
  return <button type="button" aria-pressed={selected} {...rest} className={join('ui-chip', className)} />;
}

export interface Segment<T> {
  value: T;
  label: ReactNode;
  /** A second line, smaller. */
  hint?: ReactNode;
}

type SegmentedProps<T> = Omit<ComponentProps<'div'>, 'onChange'> & { label: string; options: Segment<T>[]; value: T; onChange: (value: T) => void };

/** A few settings side by side, one of them on. */
export function Segmented<T extends string | number>({ label, options, value, onChange, className, ...rest }: SegmentedProps<T>) {
  return (
    <div role="radiogroup" aria-label={label} {...rest} className={join('ui-segmented', className)}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}{o.hint !== undefined && <small>{o.hint}</small>}
        </button>
      ))}
    </div>
  );
}

/** A card to pick, one of a list. Put it in an element with role="radiogroup". */
export function Option({ title, body, checked, onSelect }: { title: ReactNode; body?: ReactNode; checked: boolean; onSelect: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={checked} className="ui-option" onClick={onSelect}>
      <span className="ui-radio" />
      <span><strong>{title}</strong>{body && <span className="ui-caption">{body}</span>}</span>
    </button>
  );
}

type CardOptions = { tone?: Tone; padding?: 'none' | 'md' | 'lg' };

export function Card({ tone, padding, className, ...rest }: ComponentProps<'div'> & CardOptions) {
  return <div {...rest} className={join('ui-card', className)} data-tone={tone} data-padding={padding} />;
}

/** A whole card that does one thing when clicked. */
export function CardButton({ tone, padding, className, ...rest }: ComponentProps<'button'> & CardOptions) {
  return <button type="button" {...rest} className={join('ui-card', className)} data-interactive="" data-tone={tone} data-padding={padding} />;
}

/** Without a label the bar is decoration and stays out of the way of screen readers. */
export function Progress({ value, tone, size, label }: { value: number; tone?: Tone; size?: Size; label?: string }) {
  const share = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const reading = label ? { role: 'progressbar', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(share * 100) } : { 'aria-hidden': true };
  return <div className="ui-progress" data-tone={tone} data-size={size} {...reading}><span style={{ width: `${share * 100}%` }} /></div>;
}

export function Switch({ checked, onChange, children }: { checked: boolean; onChange: (value: boolean) => void; children: ReactNode }) {
  return <label className="ui-switch"><input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} /><span>{children}</span></label>;
}

export function Field({ className, ...rest }: ComponentProps<'input'>) {
  return <input {...rest} className={join('ui-field', className)} />;
}

export function SearchField({ className, ...rest }: Omit<ComponentProps<'input'>, 'type'>) {
  return <span className={join('ui-search', className)}><Icon name="search" size={20} /><input type="search" {...rest} className="ui-field" /></span>;
}

export function Select({ className, children, ...rest }: ComponentProps<'select'>) {
  return <span className={join('ui-select', className)}><select {...rest} className="ui-field">{children}</select><Icon name="down" size={18} width={2.6} /></span>;
}

export function Badge({ tone, children }: { tone?: Tone; children: ReactNode }) {
  return <span className="ui-badge" data-tone={tone}>{children}</span>;
}

export function Callout({ tone = 'info', icon, title, children, className, ...rest }: Omit<ComponentProps<'div'>, 'title'> & { tone?: Tone; icon?: IconName; title?: ReactNode }) {
  return (
    <div {...rest} className={join('ui-callout', className)} data-tone={tone}>
      {icon && <Icon name={icon} size={22} width={2.4} />}
      <div>{title && <strong>{title}</strong>}{children}</div>
    </div>
  );
}

export const Kbd = ({ children }: { children: ReactNode }) => <kbd className="ui-kbd">{children}</kbd>;

/** The coach: a pick on purple. */
export const Avatar = ({ size = 40 }: { size?: number }) => <span className="ui-avatar" style={{ width: size, height: size }}><Pick size={size * 0.44} color="currentColor" /></span>;

export type NodeState = 'todo' | 'next' | 'done' | 'locked';

/** One step of a path. Done shows a tick, locked a padlock, the others their number. */
export function StepNode({ state = 'todo', size = 'md', children }: { state?: NodeState; size?: 'md' | 'lg'; children?: ReactNode }) {
  const big = size === 'lg';
  return (
    <span className="ui-node" data-state={state} data-size={size}>
      {state === 'done' ? <Icon name="check" size={big ? 32 : 16} width={big ? 3.4 : 3.2} /> : state === 'locked' ? <Icon name="lock" size={big ? 26 : 15} width={2.4} /> : children}
    </span>
  );
}

export function Stars({ n, of = 3, size = 16, label }: { n: number; of?: number; size?: number; label: string }) {
  return (
    <span className="ui-stars" role="img" aria-label={label}>
      {Array.from({ length: of }, (_, i) => <span key={i} data-on={i < n || undefined}><Icon name="star" size={size} fill /></span>)}
    </span>
  );
}

/** Stats side by side, in one row: their labels line up, and so do their numbers. */
export const Stats = ({ className, ...rest }: ComponentProps<'div'>) => <div {...rest} className={join('ui-stats', className)} />;

export function Stat({ tone, label, value, icon }: { tone?: Tone; label: ReactNode; value: ReactNode; icon?: IconName }) {
  return <div className="ui-stat" data-tone={tone}><span>{label}</span><b>{icon && <Icon name={icon} size={20} fill />}{value}</b></div>;
}

/*
 * The streak flame, drawn in a 100 × 100 box: the same box as its ring. The belly is at 50, 62, where the number sits.
 * Each part is a layer of its own, so CSS colours it, sizes it by tier, and makes it flicker.
 */
const FLAME = {
  /** From tier 4: a wider flame behind, in the shade, with a tip on each side. */
  outer: 'M50 93C68 93 83 79 83 62C83 53 82 46 80 40C80 36 82 32 86 29C87 28 86.5 26.5 85 26.8C78 28 72 31 67 36L36 34C33 28 28 22 24 16C23 14.5 21 15 21.2 17C22 22 22 28 21 33C18 40 17 50 17 62C17 79 32 93 50 93Z',
  body: 'M50 90C65.5 90 78 77.5 78 62C78 52 75 45 71 39C69 34 70 29 72 24C72.5 22.5 71 22 69.5 23.5C66 27 64 30 62 32C58 22 52 13 46 7C44.5 5.5 42.5 6.5 43 8.5C44 16 38 22 32 29C26 36 22 48 22 62C22 77.5 34.5 90 50 90Z',
  /** From tier 2, cut to the body: its right side in the shade. */
  shade: 'M84 22C94 22 100 42 100 62C100 82 94 102 84 102C74 102 66 82 66 62C66 42 74 22 84 22Z',
  inner: 'M50 87C60 87 67 80 67 70C67 61 62 55 58 50C55 46 53 42 53 37C53 35 51 34.5 49.5 35.5C44 40 38 46 35 53C33.5 57 33 63 33 70C33 80 40 87 50 87Z',
  /** From tier 3. */
  core: 'M50 84C55.5 84 59 80 59 74.5C59 69 55 65 52 60C51 58.5 49 58.5 48 60C45 65 41 69 41 74.5C41 80 44.5 84 50 84Z',
};

/** A four-pointed sparkle at x, y, reaching r from its centre. */
function sparkle(x: number, y: number, r: number) {
  const k = r * 0.16;
  return `M${x} ${y - r}C${x + k} ${y - k} ${x + k} ${y - k} ${x + r} ${y}C${x + k} ${y + k} ${x + k} ${y + k} ${x} ${y + r}C${x - k} ${y + k} ${x - k} ${y + k} ${x - r} ${y}C${x - k} ${y - k} ${x - k} ${y - k} ${x} ${y - r}Z`;
}
/** Three come at tier 4, all five at tier 5. */
const SPARKLES = [sparkle(80, 14, 5.5), sparkle(15, 33, 4.5), sparkle(89, 42, 3.5), sparkle(12, 12, 3.5), sparkle(30, 5, 3)];
type FlameProps = {
  /** 0: no streak, unlit and grey. 1 to 5: richer at each tier, and blue at 5. */
  tier: 0 | 1 | 2 | 3 | 4 | 5;
  /** Today's goal is met: bright, and flickering. Before that the flame waits, faded and still. */
  lit?: boolean;
  /** 0 to 1: today's goal, as a ring around the flame. No ring without it. */
  goal?: number;
  /** In pixels. Without it, the flame takes its size from CSS. */
  size?: number;
  className?: string;
  /** The number of days, on the belly of the flame. */
  children?: ReactNode;
};

/**
 * The streak flame. Its layers have classes, for CSS and for animations. ui-flame-fire holds all that burns, sized by the tier:
 * ui-flame-outer (from tier 4), ui-flame-body with ui-flame-shade (from tier 2), ui-flame-inner, ui-flame-core (from tier 3).
 * Around it, ui-flame-sparkle from tier 4.
 */
export function Flame({ tier, lit = false, goal, size, className, children }: FlameProps) {
  const clip = useId();
  // A long streak takes smaller type, so it stays on the flame.
  const digits = typeof children === 'number' || typeof children === 'string' ? Math.min(4, String(children).length) : undefined;
  return (
    <span className={join('ui-flame', className)} data-tier={tier} data-lit={(lit && tier > 0) || undefined} data-digits={digits} style={size ? { width: size, height: size } : undefined}>
      {goal !== undefined && (
        <svg className="ui-flame-ring" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx={50} cy={50} r={46} pathLength={1} />
          <circle className="ui-flame-goal" cx={50} cy={50} r={46} pathLength={1} strokeDasharray={`${goal} 1`} />
        </svg>
      )}
      <svg className="ui-flame-art" viewBox="0 0 100 100" aria-hidden="true">
        <defs><clipPath id={clip}><path d={FLAME.body} /></clipPath></defs>
        <g className="ui-flame-fire">
          {tier >= 4 && <path className="ui-flame-outer" d={FLAME.outer} />}
          <g className="ui-flame-body">
            <path d={FLAME.body} />
            {tier >= 2 && <path className="ui-flame-shade" d={FLAME.shade} clipPath={`url(#${clip})`} />}
          </g>
          <path className="ui-flame-inner" d={FLAME.inner} />
          {tier >= 3 && <path className="ui-flame-core" d={FLAME.core} />}
        </g>
        {tier >= 4 && SPARKLES.slice(0, tier === 5 ? 5 : 3).map((d) => <path key={d} className="ui-flame-sparkle" d={d} />)}
      </svg>
      {children !== undefined && <b>{children}</b>}
    </span>
  );
}
