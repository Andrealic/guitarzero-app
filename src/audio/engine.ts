import { fretToMidi, midiToFreq } from '@/music/theory';
import { leadClicks, leadStart, locate, locateWithLead, scheduleWindow, type Located, type LoopSpec } from '@/music/transport';
import type { Timeline, TimelineEvent } from '@/music/types';
import { renderClick, renderCount, renderPluck } from './pluck';

const LOOKAHEAD = 0.25;
const TICK_MS = 40;
const STRUM_GAP = 0.014;

let context: AudioContext | null = null;
let master: GainNode | null = null;
const plucks = new Map<number, AudioBuffer>();
/** The metronome has two beeps, the count before playing its own sound. */
type Click = 'beat' | 'accent' | 'count';
const clicks = new Map<Click, AudioBuffer>();

function audio() {
  if (!context || !master) {
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = 0.55;
    master.connect(context.destination);
  }
  return { ctx: context, out: master };
}

function toBuffer(data: Float32Array<ArrayBuffer>): AudioBuffer {
  const { ctx } = audio();
  const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
  buffer.copyToChannel(data, 0);
  return buffer;
}

function pluckBuffer(midi: number): AudioBuffer {
  let buffer = plucks.get(midi);
  if (!buffer) {
    buffer = toBuffer(renderPluck(midiToFreq(midi), audio().ctx.sampleRate, 2.4));
    plucks.set(midi, buffer);
  }
  return buffer;
}

function clickBuffer(kind: Click): AudioBuffer {
  let buffer = clicks.get(kind);
  if (!buffer) {
    buffer = toBuffer(kind === 'count' ? renderCount(audio().ctx.sampleRate) : renderClick(audio().ctx.sampleRate, kind === 'accent'));
    clicks.set(kind, buffer);
  }
  return buffer;
}

/** Renders the notes of a piece, giving the screen time to draw in between. */
async function prepare(events: TimelineEvent[], capo: number): Promise<void> {
  const midis = new Set(events.flatMap((e) => e.notes.map((n) => fretToMidi(n, capo))));
  for (const midi of midis) {
    if (plucks.has(midi)) continue;
    pluckBuffer(midi);
    await new Promise((r) => setTimeout(r, 0));
  }
}

function playBuffer(buffer: AudioBuffer, when: number, level: number, length?: number): AudioBufferSourceNode {
  const { ctx, out } = audio();
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(level, when);
  if (length !== undefined) {
    gain.gain.setValueAtTime(level, when + length);
    gain.gain.linearRampToValueAtTime(0.0001, when + length + 0.08);
  }
  source.connect(gain);
  gain.connect(out);
  source.start(when);
  if (length !== undefined) source.stop(when + length + 0.1);
  return source;
}

/** Plays the count before playing, for the legend. */
export async function previewCount(): Promise<void> {
  const { ctx } = audio();
  await ctx.resume();
  for (let i = 0; i < 4; i++) playBuffer(clickBuffer('count'), ctx.currentTime + 0.05 + i * 0.6, 1);
}

/** Plays a chord or a note once, outside the practice transport. */
export async function previewNotes(midis: number[], gap = 0.03): Promise<void> {
  const { ctx } = audio();
  const buffers = midis.map(pluckBuffer);
  await ctx.resume();
  const at = ctx.currentTime + 0.05;
  buffers.forEach((b, i) => playBuffer(b, at + i * gap, 0.6, 2));
}

/** A goal reached: a G major chord picked upwards, quietly. */
const CHEER = [55, 59, 62, 67];

export async function playCheer(): Promise<void> {
  const { ctx } = audio();
  const buffers = CHEER.map(pluckBuffer);
  await ctx.resume();
  const at = ctx.currentTime + 0.05;
  buffers.forEach((b, i) => playBuffer(b, at + i * 0.08, 0.3, 2));
}

export interface PlayOptions {
  timeline: Timeline;
  spec: LoopSpec;
  capo: number;
  bpm: number;
  metronome: boolean;
  guide: boolean;
  /** Transport beat to start from. See `transportBeat`. */
  fromBeat: number;
  /** Clicks before that point. */
  lead: number;
  onLap: (lap: number) => void;
  onDone: () => void;
}

export class PracticeEngine {
  private options: PlayOptions | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private anchorTime = 0;
  private anchorBeat = 0;
  private scheduledTo = 0;
  private lap = 0;
  private run = 0;
  private active = new Set<AudioBufferSourceNode>();

  get playing() {
    return this.timer !== null;
  }

  async start(options: PlayOptions): Promise<boolean> {
    this.stop();
    const run = ++this.run;
    const { ctx } = audio();
    await ctx.resume();
    await prepare(options.timeline.events, options.capo);
    if (run !== this.run) return false;
    this.options = options;
    this.lap = locate(options.fromBeat, options.spec).lap;
    this.anchorBeat = leadStart(options.fromBeat, options.lead);
    this.anchorTime = ctx.currentTime + 0.2;
    this.scheduledTo = this.anchorBeat;
    this.playHeldEvent(options);
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.tick();
    return true;
  }

  stop() {
    this.run++;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const source of this.active) {
      try {
        source.stop();
      } catch {
        // Already finished.
      }
    }
    this.active.clear();
  }

  /** Beats since the first count-in. */
  private transport(): number {
    if (!this.options) return 0;
    return this.anchorBeat + ((audio().ctx.currentTime - this.anchorTime) * this.options.bpm) / 60;
  }

  position(): Located | null {
    return this.options && this.playing ? locateWithLead(this.transport(), this.options.spec, this.options.fromBeat, this.options.lead) : null;
  }

  setBpm(bpm: number) {
    if (!this.options || !this.playing || bpm === this.options.bpm) return;
    // Sounds already queued keep their time, so the new tempo starts after them.
    const at = Math.max(this.scheduledTo, this.transport());
    const time = this.anchorTime + ((at - this.anchorBeat) * 60) / this.options.bpm;
    this.options.bpm = bpm;
    this.anchorBeat = at;
    this.anchorTime = time;
  }

  setMix(mix: { metronome?: boolean; guide?: boolean }) {
    if (this.options) Object.assign(this.options, mix);
  }

  private tick() {
    const o = this.options;
    if (!o) return;
    const { ctx } = audio();
    const now = this.transport();
    const to = now + (LOOKAHEAD * o.bpm) / 60;
    if (to > this.scheduledTo) {
      // After a long stall, skip what is already in the past instead of piling it up.
      const from = Math.max(this.scheduledTo, now - 0.05);
      const at = (t: number) => Math.max(ctx.currentTime, this.anchorTime + ((t - this.anchorBeat) * 60) / o.bpm);
      for (const t of leadClicks(from, to, o.fromBeat, o.lead)) this.track(playBuffer(clickBuffer('count'), at(t), 1));
      for (const item of scheduleWindow(Math.max(from, o.fromBeat), to, o.spec, o.timeline.events, o.timeline.beatsPerBar)) {
        const when = at(item.t);
        if (item.type === 'click') {
          if (item.countIn) this.track(playBuffer(clickBuffer('count'), when, 1));
          else if (o.metronome) this.track(playBuffer(clickBuffer(item.accent ? 'accent' : 'beat'), when, 0.7));
        } else if (o.guide) {
          this.playEvent(item.event, when, o);
        }
      }
      this.scheduledTo = to;
    }

    const lap = locate(Math.max(now, o.fromBeat), o.spec).lap;
    while (this.playing && this.lap < lap) o.onLap(this.lap++);
    if (this.playing && this.lap >= o.spec.laps) {
      this.stop();
      o.onDone();
    }
  }

  /** Starting in the middle of a long note: sound what is left of it, instead of silence. */
  private playHeldEvent(o: PlayOptions) {
    const at = locate(o.fromBeat, o.spec);
    if (!o.guide || at.phase !== 'play') return;
    const held = o.timeline.events.find((e) => e.beat < at.beat - 1e-6 && e.beat + e.dur >= at.beat + 0.5);
    if (held) this.playEvent({ ...held, dur: held.beat + held.dur - at.beat }, this.anchorTime + ((o.fromBeat - this.anchorBeat) * 60) / o.bpm, o);
  }

  private playEvent(event: TimelineEvent, when: number, o: PlayOptions) {
    const length = (event.dur * 60) / o.bpm;
    const notes = event.dir === 'U' ? [...event.notes].reverse() : event.notes;
    const level = (event.dir === 'U' ? 0.5 : 0.75) / Math.sqrt(notes.length);
    notes.forEach((n, i) => {
      const offset = event.dir ? i * STRUM_GAP : 0;
      this.track(playBuffer(pluckBuffer(fretToMidi(n, o.capo)), when + offset, level, Math.max(0.05, length - offset)));
    });
  }

  private track(source: AudioBufferSourceNode) {
    this.active.add(source);
    source.onended = () => this.active.delete(source);
  }
}
