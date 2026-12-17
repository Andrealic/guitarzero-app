import { Icon } from './Icon';
import { EYE, FACES, GLINT, LINE, PICK_PATH, POSE, smilingEye, sparkle, TINY, VIEW_BOX, type Mood } from './mascotShape';

export type { Mood } from './mascotShape';

interface Props {
  /** Width and height, in pixels. */
  size?: number;
  mood?: Mood;
  /** Blinks now and then, and moves as its mood asks. Turn it off where something else moves. */
  idle?: boolean;
  /** Sparkles, sound waves or the loop around it, for 96px and up. They lie outside its box, like its jumps: leave room around it. */
  extras?: boolean;
  /** What a screen reader says. Without it the mascot is decoration, as next to the name GuitarZero. */
  label?: string;
  className?: string;
}

const INK = 'var(--color-on-fill)';
const LIGHT = 'var(--color-on-art)';

/** GuitarZero's mascot, and its logo: a pick with two pill eyes. DESIGN.md says where it goes. */
export function Mascot({ size = 32, mood = 'neutral', idle = true, extras = false, label, className }: Props) {
  return (
    <svg
      className={className ? `mascot ${className}` : 'mascot'} data-mood={mood} data-idle={idle || undefined}
      width={size} height={size} viewBox={VIEW_BOX} overflow="visible" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}
    >
      <g transform={POSE[mood] || undefined}>
        <g className="mascot-body">
          <path d={PICK_PATH} fill="var(--color-brand)" />
          <g transform={size < 24 ? TINY : undefined}>
            <g className="mascot-eyes"><Eyes mood={mood} glints={size >= 56} /></g>
          </g>
        </g>
      </g>
      {extras && <Extras mood={mood} />}
    </svg>
  );
}

function Eyes({ mood, glints }: { mood: Mood; glints: boolean }) {
  const face = FACES[mood];
  if (face.kind === 'closed') {
    return face.paths.map((d) => <path key={d} d={d} fill="none" stroke={INK} strokeWidth={LINE} strokeLinecap="round" strokeLinejoin="round" />);
  }
  return [EYE.left, EYE.right].map((x) => {
    if (face.kind === 'smiling') {
      const eye = smilingEye(x);
      return <g key={x}><path d={eye.d} fill={INK} />{glints && <circle cx={eye.glint.x} cy={eye.glint.y} r={GLINT.r} fill={LIGHT} />}</g>;
    }
    const [cx, cy] = [x + face.dx, EYE.y + face.dy];
    return (
      <g key={x}>
        <rect x={cx - EYE.width / 2} y={cy - EYE.height / 2} width={EYE.width} height={EYE.height} rx={EYE.width / 2} fill={INK} />
        {glints && <circle cx={cx + GLINT.dx} cy={cy + GLINT.dy} r={GLINT.r} fill={LIGHT} />}
      </g>
    );
  });
}

const SPARKLES = [[0, 20, 8], [102, 4, 10], [112, 44, 6], [-10, 56, 5]] as const;

/** Around the mascot: what it hears, its joy, or one more go. */
function Extras({ mood }: { mood: Mood }) {
  switch (mood) {
    case 'listening': return <path d="M102 33a10 10 0 0 1 0 14M110 26a18 18 0 0 1 0 28" fill="none" stroke="var(--color-text-muted)" strokeWidth={4.5} strokeLinecap="round" />;
    case 'cheering': return <path d={SPARKLES.map(([x, y, r]) => sparkle(x, y, r)).join('')} fill="var(--color-reward)" />;
    case 'encouraging': return <g transform="translate(94 -8) scale(1.1)"><Icon name="loop" size={24} color="var(--color-brand-text)" width={2.4} /></g>;
    default: return null;
  }
}
