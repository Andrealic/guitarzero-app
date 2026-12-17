import type { ComponentProps, ReactNode } from 'react';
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
