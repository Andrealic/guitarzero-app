import type { Language } from '@/i18n/language';
import type { CoachReply } from './types';

/** The prepared words of the demo coach. They go away with it when the real one arrives. */
interface DemoText {
  noSongs: string;
  first: (song: string) => string;
  startHere: string;
  goal: (minutesLeft: number) => string;
  resume: (song: string, trouble: string) => string;
  keepGoing: string;
  suggestions: string[];
  /** The first pattern that matches the message gives the answer. */
  answers: { match: RegExp; reply: CoachReply }[];
  noAnswer: string;
  nothing: string;
  clean: { headline: string; tryThis: (trouble: string) => string; goingWell: string; note: (string: string) => string };
  retry: { headline: (trouble: string) => string; goingWell: string };
  metrics: { heard: string; heardValue: (hits: number, total: number) => string; missed: string; speed: string; notes: string; timing: string; bar: (n: number) => string; onTime: string };
}

const WONDERWALL = 'song/wonderwall';
const DOWN_UP = 'practice/down-up/main';

export const DEMO_TEXT: Record<Language, DemoText> = {
  en: {
    noSongs: 'There are no songs yet. Add one to the songs folder to begin.',
    first: (song) => `From what you told me, ${song} is a good one to start with.`,
    startHere: 'Start here',
    goal: (left) => (left > 0 ? `${left} more ${left === 1 ? 'minute' : 'minutes'} and today's goal is done.` : "Today's goal is done. Anything you play now is extra."),
    resume: (song, trouble) => `In ${song}, watch ${trouble}.`,
    keepGoing: 'Keep going',
    suggestions: ['Suggest a song', 'A string buzzes', 'How fast should I go?', 'Where does the capo go?'],
    answers: [
      { match: /tun(e|ing)|out of tune/i, reply: { text: 'Start with the low E and work your way up. Nylon strings drift, so check them again after ten minutes.', action: { label: 'Open the tuner', href: 'tuner' } } },
      { match: /capo/i, reply: { text: 'Place the capo right behind the second fret, parallel to it. If a string buzzes, move it closer to the metal.', action: { label: 'Open Wonderwall', href: WONDERWALL } } },
      { match: /buzz|mut(e|ed)|clean/i, reply: { text: 'Play the chord one string at a time. When you find the one that buzzes, move that finger closer to the fret and bend the knuckle more.' } },
      { match: /slow|fast|speed|tempo/i, reply: { text: 'Start on Slow. After two clean laps in a row you are ready for the next speed.' } },
      { match: /strum|rhythm/i, reply: { text: 'Keep the hand moving down and up all the time, even when it misses the strings. The gaps in the pattern come from the misses.', action: { label: 'Practise down and up', href: DOWN_UP } } },
      { match: /song|suggest|play next/i, reply: { text: 'If you are just starting, try Smoke on the Water: the first version uses one string only. If you know a few chords, go for Wonderwall.', action: { label: 'See the songs', href: 'songs' } } },
      { match: /hurt|pain|sore/i, reply: { text: 'Sore fingertips are normal in the first weeks. Pain in the wrist or forearm is not: stop, rest, and check that the thumb is not squeezing the neck.' } },
    ],
    noAnswer: 'I can only give prepared answers for now. Ask me about tuning, buzzing strings, tempo, strumming or which song to try.',
    nothing: 'nothing',
    clean: { headline: 'That lap held together from start to end.', tryThis: (trouble) => `keep it up and watch ${trouble}.`, goingWell: 'you kept the same pace across the whole loop.', note: (string) => `${string} string rings` },
    retry: { headline: (trouble) => `The weak spot is ${trouble}.`, goingWell: 'you got back in time after the mistake instead of stopping.' },
    metrics: { heard: 'Heard', heardValue: (hits, total) => `${hits} of ${total}`, missed: 'Missed most', speed: 'Speed', notes: 'Right notes', timing: 'In time', bar: (n) => `Bar ${n}`, onTime: 'on time' },
  },

  it: {
    noSongs: 'Non ci sono ancora canzoni. Aggiungine una alla cartella songs per iniziare.',
    first: (song) => `Da quello che mi hai detto, ${song} va bene per iniziare.`,
    startHere: 'Inizia da qui',
    goal: (left) => (left > 0 ? `Ancora ${left} ${left === 1 ? 'minuto' : 'minuti'} e l’obiettivo di oggi è raggiunto.` : 'L’obiettivo di oggi è raggiunto. Quello che suoni adesso è in più.'),
    resume: (song, trouble) => `In ${song}, attenzione a questo punto: ${trouble}.`,
    keepGoing: 'Continua',
    suggestions: ['Consigliami una canzone', 'Una corda frigge', 'A che velocità vado?', 'Dove va il capotasto?'],
    answers: [
      { match: /accordat|accordare|scordat|intonat/i, reply: { text: 'Parti dalla E grave (Mi) e vai verso le corde sottili. Le corde di nylon si scordano: ricontrollale dopo dieci minuti.', action: { label: 'Apri l’accordatore', href: 'tuner' } } },
      { match: /capotasto|\bcapo\b/i, reply: { text: 'Metti il capotasto mobile subito dietro la barretta del secondo tasto, parallelo a questa. Se una corda frigge, avvicinalo al metallo.', action: { label: 'Apri Wonderwall', href: WONDERWALL } } },
      { match: /frigg|ronz|smorz|mut[ae]|pulit/i, reply: { text: 'Suona l’accordo una corda alla volta. Quando trovi quella che frigge, avvicina il dito alla barretta e piega di più la nocca.' } },
      { match: /lent|veloc|tempo/i, reply: { text: 'Parti da Lenta. Dopo due giri puliti di fila puoi passare alla velocità successiva.' } },
      { match: /pennat|ritm/i, reply: { text: 'Muovi sempre la mano giù e su, anche quando manca le corde. I vuoti della ritmica vengono proprio da lì.', action: { label: 'Esercitati giù e su', href: DOWN_UP } } },
      { match: /canzon|consigli|brano/i, reply: { text: 'Se parti da zero, prova Smoke on the Water: la prima versione usa una corda sola. Se conosci qualche accordo, scegli Wonderwall.', action: { label: 'Vedi le canzoni', href: 'songs' } } },
      { match: /\bmale?\b|dolor|dolgono/i, reply: { text: 'I polpastrelli indolenziti sono normali nelle prime settimane. Il dolore al polso o all’avambraccio no: fermati, riposa e controlla che il pollice non stringa il manico.' } },
    ],
    noAnswer: 'Per ora posso dare solo risposte preparate. Chiedimi di accordatura, corde che friggono, velocità, pennate o di quale canzone provare.',
    nothing: 'niente',
    clean: { headline: 'Questo giro ha tenuto dall’inizio alla fine.', tryThis: (trouble) => `continua così e fai attenzione a questo punto: ${trouble}.`, goingWell: 'hai tenuto la stessa velocità per tutto il loop.', note: (string) => `la corda ${string} suona bene` },
    retry: { headline: (trouble) => `Il punto debole è ${trouble}.`, goingWell: 'dopo l’errore hai ripreso il tempo invece di fermarti.' },
    metrics: { heard: 'Sentiti', heardValue: (hits, total) => `${hits} su ${total}`, missed: 'Da rivedere', speed: 'Velocità', notes: 'Note giuste', timing: 'A tempo', bar: (n) => `Battuta ${n}`, onTime: 'a tempo' },
  },
};
