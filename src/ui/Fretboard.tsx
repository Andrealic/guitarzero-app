import { useText } from '@/i18n';
import { cueLabel, cueStrings } from '@/i18n/cueText';
import { CHORDS } from '@/music/chords';
import type { Cue } from '@/music/cues';
import { STRING_NAMES } from '@/music/theory';
import type { StringState } from '@/coach';

const FRETS = 5;
const width = 560;
const height = 280;
/** Finger for single notes: one finger per fret from the third fret. */
const riffFinger = (f: number) => (f <= 2 ? f : Math.min(4, f - 2));

/** The neck as seen by the player: low E on top, nut on the left. */
export function Fretboard({ cue, states }: { cue: Cue | undefined; states?: StringState[] }) {
  const { t } = useText();
  const frets = cue?.notes.map((n) => n.f) ?? [];
  const highest = Math.max(0, ...frets);
  const first = highest <= FRETS ? 1 : highest - FRETS + 1;
  const left = 46;
  const top = 12;
  const bottom = 20;
  const gap = (height - top - bottom - 16) / 5;
  const cell = (width - left - 8) / FRETS;
  const y = (s: number) => top + 8 + s * gap;
  const x = (f: number) => left + (f - first + 0.5) * cell;
  const r = Math.min(17, gap * 0.46);
  const chord = cue?.chord ? CHORDS[cue.chord] : undefined;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={t.practice.neck(cue ? `${cueLabel(t, cue.label)} ${cueStrings(t, cue)}`.trim() : '')}>
      <rect x={left} y={top} width={width - left} height={height - top - bottom} fill="var(--color-wood)" />
      {first === 1 && <rect x={left - 3} y={top} width={6} height={height - top - bottom} fill="var(--color-nut)" />}
      {Array.from({ length: FRETS }, (_, i) => (
        <g key={i}>
          <rect x={left + (i + 1) * cell - 1.5} y={top} width={3} height={height - top - bottom} fill="var(--color-fret)" />
          {[3, 5, 7, 9].includes(first + i) && <circle cx={left + (i + 0.5) * cell} cy={y(2.5)} r={4.5} fill="var(--color-inlay)" />}
          <text x={left + (i + 0.5) * cell} y={height - 6} fontSize={12} fontWeight={900} fill="var(--color-text-muted)" textAnchor="middle">{first + i}</text>
        </g>
      ))}
      {STRING_NAMES.map((name, s) => {
        const state = states?.[s];
        const skipped = cue && !cue.notes.some((n) => n.s === s);
        return (
          <g key={s} opacity={skipped ? 0.45 : 1}>
            <line x1={left} x2={width} y1={y(s)} y2={y(s)} stroke={state === 'muted' ? 'var(--color-danger)' : 'var(--color-string)'} strokeWidth={state === 'muted' ? 3.2 : 2.6 - s * 0.3} />
            {skipped && cue?.chord
              ? <path d={`M8 ${y(s) - 4}l8 8M16 ${y(s) - 4}l-8 8`} stroke="var(--color-text-muted)" strokeWidth={2} strokeLinecap="round" />
              : <text x={12} y={y(s) + 5} fontSize={14} fontWeight={900} fill="var(--color-text)" textAnchor="middle">{name}</text>}
          </g>
        );
      })}
      {cue?.notes.map((n) => {
        if (n.f === 0) return <circle key={n.s} cx={left - 13} cy={y(n.s)} r={4.5} stroke="var(--color-brand-text)" strokeWidth={2.2} fill="none" />;
        const finger = chord ? chord.fingers[n.s] : riffFinger(n.f);
        return (
          <g key={n.s}>
            <circle cx={x(n.f)} cy={y(n.s)} r={r} fill="var(--color-finger)" />
            <text x={x(n.f)} y={y(n.s) + 5} fontSize={15} fontWeight={900} fill="var(--color-on-fill)" textAnchor="middle">{finger}</text>
          </g>
        );
      })}
    </svg>
  );
}
