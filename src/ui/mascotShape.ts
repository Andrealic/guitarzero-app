/**
 * The mascot as plain numbers: a pick with two pill eyes, in a box of 100.
 * The Mascot component and the intro draw from here, and a test keeps the favicons in step, so they stay one character.
 */

/** Wide round shoulders and a rounded tip: 84 wide, 90 tall. */
export const PICK_PATH = 'M50 96C45 96 41.6 93.2 38.6 88.6C27 71 8 50 8 32C8 15 25 6 50 6S92 15 92 32C92 50 73 71 61.4 88.6C58.4 93.2 55 96 50 96Z';
/** A square with the pick in the middle. */
export const VIEW_BOX = '0 1 100 100';
/** Where the tip of the pick is. */
export const TIP = { x: 50, y: 96 } as const;
/** From the top of the pick to its tip. */
export const HEIGHT = 90;

export const MOODS = ['neutral', 'happy', 'listening', 'cheering', 'encouraging'] as const;
export type Mood = (typeof MOODS)[number];

/** Open eyes: pills, centred on x and y. */
export const EYE = { left: 35, right: 65, y: 43, width: 13, height: 22 } as const;
/** The light in an open eye, from its centre. */
export const GLINT = { dx: 2.3, dy: -5.2, r: 2.6 } as const;
/** Closed eyes are lines this thick. */
export const LINE = 6.5;
/** Small marks need bigger eyes: they grow around this. */
export const TINY = 'translate(50 43) scale(1.2) translate(-50 -43)';

/** Happy eyes, closed like ^ ^. The intro draws them while the mascot strums. */
export const HAPPY_EYES = ['M28 47Q35 35 42 47', 'M58 47Q65 35 72 47'] as const;

type Face =
  /** Open, looking ahead or moved to look aside. */
  | { kind: 'open'; dx: number; dy: number }
  /** Closed: ^ ^ or > <. */
  | { kind: 'closed'; paths: readonly string[] }
  /** Open and pushed up from below, as when smiling. */
  | { kind: 'smiling' };

export const FACES: Record<Mood, Face> = {
  neutral: { kind: 'open', dx: 0, dy: 0 },
  happy: { kind: 'closed', paths: HAPPY_EYES },
  listening: { kind: 'open', dx: 7, dy: -2 },
  cheering: { kind: 'closed', paths: ['M29 36L41 44L29 52', 'M71 36L59 44L71 52'] },
  encouraging: { kind: 'smiling' },
};

/** A smiling eye centred on x: round on top, its lower edge curved up. Its light sits a little higher than an open eye's. */
export const smilingEye = (x: number) => ({ d: `M${x - 6.5} 41A6.5 6.5 0 0 1 ${x + 6.5} 41V50Q${x} 43 ${x - 6.5} 50Z`, glint: { x: x + GLINT.dx, y: 39.5 } });

/** How each mood holds itself, as an SVG transform: listening leans in, encouraging tilts its head, cheering jumps. */
export const POSE: Record<Mood, string> = { neutral: '', happy: '', listening: 'rotate(9 50 70)', cheering: 'translate(0 -7)', encouraging: 'rotate(-7 50 70)' };

/** A four-pointed sparkle. */
export function sparkle(x: number, y: number, r: number) {
  const k = Math.round(r * 24) / 100;
  return `M${x} ${y - r}Q${x + k} ${y - k} ${x + r} ${y}Q${x + k} ${y + k} ${x} ${y + r}Q${x - k} ${y + k} ${x - r} ${y}Q${x - k} ${y - k} ${x} ${y - r}Z`;
}
