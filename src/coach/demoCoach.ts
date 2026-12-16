import { troubleIn } from '@/music/cues';
import { speedLabel } from '@/music/speeds';
import { STRING_NAMES } from '@/music/theory';
import type { CoachProvider, CoachReply } from './types';

const songHref = (id: string) => `song/${id}`;

const ANSWERS: { match: RegExp; reply: CoachReply }[] = [
  { match: /tun(e|ing)|out of tune/i, reply: { text: 'Start with the low E and work your way up. Nylon strings drift, so check them again after ten minutes.', action: { label: 'Open the tuner', href: 'tuner' } } },
  { match: /capo/i, reply: { text: 'Place the capo right behind the second fret, parallel to it. If a string buzzes, move it closer to the metal.', action: { label: 'Open Wonderwall', href: songHref('wonderwall') } } },
  { match: /buzz|mut(e|ed)|clean/i, reply: { text: 'Play the chord one string at a time. When you find the one that buzzes, move that finger closer to the fret and bend the knuckle more.' } },
  { match: /slow|fast|speed|tempo/i, reply: { text: 'Start on Slow. After two clean laps in a row you are ready for the next speed.' } },
  { match: /strum|rhythm/i, reply: { text: 'Keep the hand moving down and up all the time, even when it misses the strings. The gaps in the pattern come from the misses.', action: { label: 'Practise down and up', href: 'practice/down-up/main' } } },
  { match: /song|suggest|play next/i, reply: { text: 'If you are just starting, try Smoke on the Water: the first version uses one string only. If you know a few chords, go for Wonderwall.', action: { label: 'See the songs', href: 'songs' } } },
  { match: /hurt|pain|sore/i, reply: { text: 'Sore fingertips are normal in the first weeks. Pain in the wrist or forearm is not: stop, rest, and check that the thumb is not squeezing the neck.' } },
];

/** Deterministic, so the same lap always gives the same answer. */
const wobble = (seed: number) => Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1;

export const demoCoach: CoachProvider = {
  demo: true,

  greeting({ resume, suggested, minutesToday, goalMinutes }) {
    const left = Math.max(0, Math.ceil(goalMinutes - minutesToday));
    if (!resume && !suggested) return { text: 'There are no songs yet. Add one to the songs folder to begin.' };
    if (!resume) return { text: `From what you told me, ${suggested!.title} is a good one to start with.`, action: { label: 'Start here', href: songHref(suggested!.id) } };
    const goal = left > 0 ? `${left} more ${left === 1 ? 'minute' : 'minutes'} and today's goal is done.` : "Today's goal is done. Anything you play now is extra.";
    return { text: `${goal} In ${resume.title}, watch ${resume.troubles[0].label}.`, action: { label: 'Keep going', href: songHref(resume.id) } };
  },

  suggestions: () => ['Suggest a song', 'A string buzzes', 'How fast should I go?', 'Where does the capo go?'],

  async reply(message) {
    await new Promise((r) => setTimeout(r, 600));
    return ANSWERS.find((a) => a.match.test(message))?.reply ?? { text: 'I can only give prepared answers for now. Ask me about tuning, buzzing strings, tempo, strumming or which song to try.' };
  },

  async reviewLap({ piece, startBar, endBar, lap, tempo, rating, heard }) {
    await new Promise((r) => setTimeout(r, 700));
    const trouble = troubleIn(piece, startBar, endBar);
    const seed = lap + tempo;
    const clean = rating === 'clean';
    const notes = Math.round((clean ? 93 : 80) + wobble(seed) * 6);
    const timing = Math.round((clean ? 90 : 76) + wobble(seed + 7) * 8);
    return {
      headline: clean ? 'That lap held together from start to end.' : `The weak spot is ${trouble.label}.`,
      tryThis: clean ? `keep it up and watch ${trouble.label}.` : `${trouble.fix}.`,
      goingWell: clean ? 'you kept the same pace across the whole loop.' : 'you got back in time after the mistake instead of stopping.',
      focus: { bar: trouble.bar, string: trouble.string, note: clean ? `${STRING_NAMES[trouble.string]} string rings` : trouble.cause },
      // Real numbers when the microphone was on, samples otherwise.
      metrics: heard
        ? [
            { label: 'Heard', value: `${heard.hits} of ${heard.total}`, warn: !clean },
            { label: 'Missed most', value: heard.missed[0] ?? 'nothing' },
            { label: 'Speed', value: speedLabel(tempo) },
          ]
        : [
            { label: 'Right notes', value: `${notes}%` },
            { label: 'In time', value: `${timing}%` },
            { label: `Bar ${trouble.bar + 1}`, value: clean ? 'on time' : `+0.${2 + Math.floor(wobble(seed + 3) * 3)} s`, warn: !clean },
          ],
    };
  },
};
