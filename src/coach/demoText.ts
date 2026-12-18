import type { Language } from '@/i18n/language';

/** The prepared words of the demo lap review. They go away with it when the advanced AI analysis arrives. */
interface DemoText {
  nothing: string;
  clean: { headline: string; tryThis: (trouble: string) => string; goingWell: string; note: (string: string) => string };
  retry: { headline: (trouble: string) => string; goingWell: string };
  metrics: { heard: string; heardValue: (hits: number, total: number) => string; missed: string; speed: string; notes: string; timing: string; bar: (n: number) => string; onTime: string };
}

export const DEMO_TEXT: Record<Language, DemoText> = {
  en: {
    nothing: 'nothing',
    clean: { headline: 'That lap held together from start to end.', tryThis: (trouble) => `keep it up and watch ${trouble}.`, goingWell: 'you kept the same pace across the whole loop.', note: (string) => `${string} string rings` },
    retry: { headline: (trouble) => `The weak spot is ${trouble}.`, goingWell: 'you got back in time after the mistake instead of stopping.' },
    metrics: { heard: 'Heard', heardValue: (hits, total) => `${hits} of ${total}`, missed: 'Missed most', speed: 'Speed', notes: 'Right notes', timing: 'In time', bar: (n) => `Bar ${n}`, onTime: 'on time' },
  },

  it: {
    nothing: 'niente',
    clean: { headline: 'Questo giro ha tenuto dall’inizio alla fine.', tryThis: (trouble) => `continua così e fai attenzione a questo punto: ${trouble}.`, goingWell: 'hai tenuto la stessa velocità per tutto il loop.', note: (string) => `la corda ${string} suona bene` },
    retry: { headline: (trouble) => `Il punto debole è ${trouble}.`, goingWell: 'dopo l’errore hai ripreso il tempo invece di fermarti.' },
    metrics: { heard: 'Sentiti', heardValue: (hits, total) => `${hits} su ${total}`, missed: 'Da rivedere', speed: 'Velocità', notes: 'Note giuste', timing: 'A tempo', bar: (n) => `Battuta ${n}`, onTime: 'a tempo' },
  },
};
