export type Lesson =
  | { id: string; kind: 'read'; title: string; minutes: number; cards: { title: string; body: string }[] }
  | { id: string; kind: 'tuner'; title: string; minutes: number; body: string }
  | { id: string; kind: 'drill'; title: string; minutes: number; body: string; pieceId: string };

export interface Unit {
  id: string;
  title: string;
  lessons: Lesson[];
  /** Song step this unit prepares for. */
  leadsTo?: { pieceId: string; label: string };
}

export const COURSE: Unit[] = [
  {
    id: 'basics', title: 'Posture, hands and tuning',
    lessons: [
      { id: 'posture', kind: 'read', title: 'Hold the guitar', minutes: 2, cards: [
        { title: 'Sit on the front half of the chair', body: 'Rest the guitar on your left leg, raised on a footstool, or on your right leg if that feels easier. Keep the neck slightly above horizontal.' },
        { title: 'Left hand: thumb behind the neck', body: 'Place the thumb behind the neck, roughly opposite the middle finger. Press with the fingertips, close to the metal fret.' },
        { title: 'Right hand: forearm on the body', body: 'Let the forearm rest on the edge of the guitar. Play near the sound hole, with thumb and fingers or with a soft pick.' },
      ] },
      { id: 'tune', kind: 'tuner', title: 'Tune the six strings', minutes: 3, body: 'Nylon strings drift a lot, above all when they are new. Tune every time you pick up the guitar.' },
      { id: 'open', kind: 'drill', title: 'Open strings in time', minutes: 4, body: 'One string per bar. Listen for an even volume.', pieceId: 'open-strings' },
    ],
  },
  {
    id: 'riffs', title: 'Your first riff', leadsTo: { pieceId: 'smoke-on-the-water', label: 'Smoke on the Water' },
    lessons: [
      { id: 'frets', kind: 'drill', title: 'Frets 0, 3 and 5', minutes: 5, body: 'The three positions the riff is made of. Index on fret 3, ring finger on fret 5.', pieceId: 'frets-0-3-5' },
    ],
  },
  {
    id: 'shapes', title: 'First chords',
    lessons: [
      { id: 'em7-g', kind: 'drill', title: 'Em7 and G', minutes: 5, body: 'Two bars on each chord, so you have time to prepare the change.', pieceId: 'first-shapes' },
    ],
  },
  {
    id: 'changes', title: 'Clean chord changes', leadsTo: { pieceId: 'wonderwall', label: 'Wonderwall' },
    lessons: [
      { id: 'change-1', kind: 'drill', title: 'Em7 to G without stopping', minutes: 6, body: 'Ring and little finger stay down. Only two fingers move.', pieceId: 'change-em7-g' },
      { id: 'change-2', kind: 'drill', title: 'Dsus4 to A7sus4', minutes: 6, body: 'The index leaves, the middle finger arrives.', pieceId: 'change-d-a' },
    ],
  },
  {
    id: 'rhythm', title: 'Rhythm: down and up', leadsTo: { pieceId: 'wonderwall', label: 'Full strumming in Wonderwall' },
    lessons: [
      { id: 'down-up', kind: 'drill', title: 'Even eighth notes', minutes: 5, body: 'Down on the beat, up in between.', pieceId: 'down-up' },
      { id: 'sixteenths', kind: 'drill', title: 'Sixteenth strumming', minutes: 8, body: 'The hand never stops. Some strokes miss the strings on purpose.', pieceId: 'full-strum' },
    ],
  },
  {
    id: 'power', title: 'Power chords', leadsTo: { pieceId: 'smoke-on-the-water', label: 'The verse of Smoke on the Water' },
    lessons: [
      { id: 'power-moves', kind: 'drill', title: 'One shape, four places', minutes: 6, body: 'Learn one shape and move it along the neck.', pieceId: 'power-slide' },
    ],
  },
];

export const lessonKey = (unitId: string, lessonId: string) => `${unitId}/${lessonId}`;
export const unitDone = (unit: Unit, done: Record<string, boolean>) => unit.lessons.every((l) => done[lessonKey(unit.id, l.id)]);

export function nextLesson(done: Record<string, boolean>): { unit: Unit; lesson: Lesson } | null {
  for (const unit of COURSE) for (const lesson of unit.lessons) if (!done[lessonKey(unit.id, lesson.id)]) return { unit, lesson };
  return null;
}
