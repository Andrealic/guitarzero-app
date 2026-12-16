import type { ComponentProps, ReactNode } from 'react';
import { Icon, Pick, type IconName } from './Icon';

const join = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

export function Button({ kind, big, icon, children, className, ...rest }: ComponentProps<'button'> & { kind?: 'outline' | 'quiet' | 'mint'; big?: boolean; icon?: IconName }) {
  return <button type="button" {...rest} className={join('button', kind, big && 'big', className)}>{icon && <Icon name={icon} size={18} fill />}{children}</button>;
}

export function Chip({ on, className, ...rest }: ComponentProps<'button'> & { on?: boolean }) {
  return <button type="button" aria-pressed={on} {...rest} className={join('chip', on && 'on', className)} />;
}

export function RoundButton({ icon, label, on, solid, fill, ...rest }: Omit<ComponentProps<'button'>, 'children'> & { icon: IconName; label: string; on?: boolean; solid?: boolean; fill?: boolean }) {
  return <button type="button" title={label} aria-label={label} aria-pressed={on} {...rest} className={join('round', on && 'on', solid && 'solid')}><Icon name={icon} size={19} fill={fill} /></button>;
}

export function Bar({ value, mint }: { value: number; mint?: boolean }) {
  return <div className={join('bar', mint && 'mint')}><div style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} /></div>;
}

export function Stars({ n, size = 15 }: { n: number; size?: number }) {
  return <span role="img" aria-label={`${n} of 3 stars`} style={{ display: 'flex', gap: 2 }}>{[1, 2, 3].map((i) => <Icon key={i} name="star" size={size} color={i <= n ? 'var(--accent)' : 'var(--raised-line)'} fill />)}</span>;
}

export function Switch({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return <label className="switch"><input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} /><span>{children}</span></label>;
}

export function Choice({ title, body, checked, onSelect }: { title: string; body: string; checked: boolean; onSelect: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={checked} className="card choice" onClick={onSelect}>
      <span className="dot" />
      <span><h3>{title}</h3><span className="small">{body}</span></span>
    </button>
  );
}

export const Avatar = () => <div className="avatar"><Pick size={17} color="var(--ink)" /></div>;
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
