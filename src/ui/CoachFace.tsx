import { Mascot, type Mood } from './Mascot';

/** The coach is the mascot, on a purple disc: the mascot stays orange, the purple says it is the coach speaking. */
export function CoachFace({ size, mood, idle = true }: { size: number; mood: Mood; idle?: boolean }) {
  return <span className="coach-face" style={{ padding: Math.round(size / 8) }}><Mascot size={size} mood={mood} idle={idle} /></span>;
}
