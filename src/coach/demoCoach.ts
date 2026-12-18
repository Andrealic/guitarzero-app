import { TEXTS } from '@/i18n';
import { cueLabel } from '@/i18n/cueText';
import { troubleIn } from '@/music/cues';
import { speedAt } from '@/music/speeds';
import { STRING_NAMES } from '@/music/theory';
import { DEMO_TEXT } from './demoText';
import type { CoachProvider } from './types';

/** Deterministic, so the same lap always gives the same answer. */
const wobble = (seed: number) => Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1;

export const demoCoach: CoachProvider = {
  demo: true,

  async reviewLap({ language, piece, startBar, endBar, lap, tempo, rating, heard }) {
    await new Promise((r) => setTimeout(r, 700));
    const d = DEMO_TEXT[language];
    const t = TEXTS[language];
    const spot = troubleIn(piece, startBar, endBar);
    const label = spot.label[language];
    const seed = lap + tempo;
    const clean = rating === 'clean';
    const percent = (n: number) => (n / 100).toLocaleString(language, { style: 'percent' });
    const notes = Math.round((clean ? 93 : 80) + wobble(seed) * 6);
    const timing = Math.round((clean ? 90 : 76) + wobble(seed + 7) * 8);
    const late = (2 + Math.floor(wobble(seed + 3) * 3)) / 10;
    return {
      headline: clean ? d.clean.headline : d.retry.headline(label),
      tryThis: clean ? d.clean.tryThis(label) : `${spot.fix[language]}.`,
      goingWell: clean ? d.clean.goingWell : d.retry.goingWell,
      focus: { bar: spot.bar, string: spot.string, note: clean ? d.clean.note(STRING_NAMES[spot.string]) : spot.cause[language] },
      // Real numbers when the microphone was on, samples otherwise.
      metrics: heard
        ? [
            { label: d.metrics.heard, value: d.metrics.heardValue(heard.hits, heard.total), warn: !clean },
            { label: d.metrics.missed, value: heard.missed[0] ? cueLabel(t, heard.missed[0]) : d.nothing },
            { label: d.metrics.speed, value: t.speeds[speedAt(tempo)] },
          ]
        : [
            { label: d.metrics.notes, value: percent(notes) },
            { label: d.metrics.timing, value: percent(timing) },
            { label: d.metrics.bar(spot.bar + 1), value: clean ? d.metrics.onTime : `+${late.toLocaleString(language)} s`, warn: !clean },
          ],
    };
  },
};
