import { sameText, type Localized } from '@/i18n/language';

export type Lesson =
  | { id: string; kind: 'read'; title: Localized; minutes: number; cards: { title: Localized; body: Localized }[] }
  | { id: string; kind: 'tuner'; title: Localized; minutes: number; body: Localized }
  | { id: string; kind: 'drill'; title: Localized; minutes: number; body: Localized; pieceId: string };

export interface Unit {
  id: string;
  title: Localized;
  lessons: Lesson[];
  /** Song step this unit prepares for. */
  leadsTo?: { pieceId: string; label: Localized };
}

export const COURSE: Unit[] = [
  {
    id: 'basics', title: { en: 'Posture, hands and tuning', it: 'Postura, mani e accordatura' },
    lessons: [
      { id: 'posture', kind: 'read', title: { en: 'Hold the guitar', it: 'Tenere la chitarra' }, minutes: 2, cards: [
        {
          title: { en: 'Sit on the front half of the chair', it: 'Siediti sulla metà anteriore della sedia' },
          body: {
            en: 'Rest the guitar on your left leg, raised on a footstool, or on your right leg if that feels easier. Keep the neck slightly above horizontal.',
            it: 'Appoggia la chitarra sulla gamba sinistra, rialzata con un poggiapiede, oppure sulla destra se ti è più comodo. Tieni il manico appena sopra l’orizzontale.',
          },
        },
        {
          title: { en: 'Left hand: thumb behind the neck', it: 'Mano sinistra: pollice dietro il manico' },
          body: {
            en: 'Place the thumb behind the neck, roughly opposite the middle finger. Press with the fingertips, close to the metal fret.',
            it: 'Metti il pollice dietro il manico, più o meno di fronte al medio. Premi con la punta delle dita, vicino alla barretta di metallo.',
          },
        },
        {
          title: { en: 'Right hand: forearm on the body', it: 'Mano destra: avambraccio sulla cassa' },
          body: {
            en: 'Let the forearm rest on the edge of the guitar. Play near the sound hole, with thumb and fingers or with a soft pick.',
            it: 'Lascia riposare l’avambraccio sul bordo della chitarra. Suona vicino alla buca, con pollice e dita oppure con un plettro morbido.',
          },
        },
      ] },
      {
        id: 'tune', kind: 'tuner', title: { en: 'Tune the six strings', it: 'Accorda le sei corde' }, minutes: 3,
        body: {
          en: 'Nylon strings drift a lot, above all when they are new. Tune every time you pick up the guitar.',
          it: 'Le corde di nylon si scordano spesso, soprattutto da nuove. Accorda ogni volta che prendi la chitarra. L’app chiama le corde con le lettere: E, A, D, G, B, E sono Mi, La, Re, Sol, Si, Mi.',
        },
      },
      {
        id: 'open', kind: 'drill', title: { en: 'Open strings in time', it: 'Corde a vuoto, a tempo' }, minutes: 4, pieceId: 'open-strings',
        body: { en: 'One string per bar. Listen for an even volume.', it: 'Una corda per battuta. Cerca un volume uniforme.' },
      },
    ],
  },
  {
    id: 'riffs', title: { en: 'Your first riff', it: 'Il tuo primo riff' }, leadsTo: { pieceId: 'smoke-on-the-water', label: sameText('Smoke on the Water') },
    lessons: [
      {
        id: 'frets', kind: 'drill', title: { en: 'Frets 0, 3 and 5', it: 'Tasti 0, 3 e 5' }, minutes: 5, pieceId: 'frets-0-3-5',
        body: {
          en: 'The three positions the riff is made of. Index on fret 3, ring finger on fret 5.',
          it: 'Le tre posizioni che formano il riff. Indice al tasto 3, anulare al tasto 5.',
        },
      },
    ],
  },
  {
    id: 'shapes', title: { en: 'First chords', it: 'Primi accordi' },
    lessons: [
      {
        id: 'em7-g', kind: 'drill', title: { en: 'Em7 and G', it: 'Em7 e G' }, minutes: 5, pieceId: 'first-shapes',
        body: { en: 'Two bars on each chord, so you have time to prepare the change.', it: 'Due battute per accordo, così hai il tempo di preparare il cambio.' },
      },
    ],
  },
  {
    id: 'changes', title: { en: 'Clean chord changes', it: 'Cambi di accordo puliti' }, leadsTo: { pieceId: 'wonderwall', label: sameText('Wonderwall') },
    lessons: [
      {
        id: 'change-1', kind: 'drill', title: { en: 'Em7 to G without stopping', it: 'Da Em7 a G senza fermarsi' }, minutes: 6, pieceId: 'change-em7-g',
        body: { en: 'Ring and little finger stay down. Only two fingers move.', it: 'Anulare e mignolo restano giù. Si muovono solo due dita.' },
      },
      {
        id: 'change-2', kind: 'drill', title: { en: 'Dsus4 to A7sus4', it: 'Da Dsus4 a A7sus4' }, minutes: 6, pieceId: 'change-d-a',
        body: { en: 'The index leaves, the middle finger arrives.', it: 'L’indice va via, arriva il medio.' },
      },
    ],
  },
  {
    id: 'rhythm', title: { en: 'Rhythm: down and up', it: 'Ritmo: giù e su' },
    leadsTo: { pieceId: 'wonderwall', label: { en: 'Full strumming in Wonderwall', it: 'La ritmica completa di Wonderwall' } },
    lessons: [
      {
        id: 'down-up', kind: 'drill', title: { en: 'Even eighth notes', it: 'Ottavi regolari' }, minutes: 5, pieceId: 'down-up',
        body: { en: 'Down on the beat, up in between.', it: 'Giù sul battito, su nel mezzo.' },
      },
      {
        id: 'sixteenths', kind: 'drill', title: { en: 'Sixteenth strumming', it: 'Ritmica in sedicesimi' }, minutes: 8, pieceId: 'full-strum',
        body: { en: 'The hand never stops. Some strokes miss the strings on purpose.', it: 'La mano non si ferma mai. Alcune pennate mancano le corde di proposito.' },
      },
    ],
  },
  {
    id: 'power', title: { en: 'Power chords', it: 'Power chord' },
    leadsTo: { pieceId: 'smoke-on-the-water', label: { en: 'The verse of Smoke on the Water', it: 'La strofa di Smoke on the Water' } },
    lessons: [
      {
        id: 'power-moves', kind: 'drill', title: { en: 'One shape, four places', it: 'Una forma, quattro posti' }, minutes: 6, pieceId: 'power-slide',
        body: { en: 'Learn one shape and move it along the neck.', it: 'Impara una forma e spostala lungo il manico.' },
      },
    ],
  },
];

export const lessonKey = (unitId: string, lessonId: string) => `${unitId}/${lessonId}`;
export const unitDone = (unit: Unit, done: Record<string, boolean>) => unit.lessons.every((l) => done[lessonKey(unit.id, l.id)]);

export function nextLesson(done: Record<string, boolean>): { unit: Unit; lesson: Lesson } | null {
  for (const unit of COURSE) for (const lesson of unit.lessons) if (!done[lessonKey(unit.id, lesson.id)]) return { unit, lesson };
  return null;
}
