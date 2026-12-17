/** Silence after the last note heard that still counts as playing: rests, chord changes, a look at the screen. */
export const PLAY_GRACE = 4;
/** Sounding frames in a row that make a note, so a metronome click alone is not playing. */
const FRAMES_FOR_NOTE = 2;
/** The longest gap between two frames that counts, in seconds. A pause stops the frames. */
const MAX_STEP = 0.5;

/**
 * Practice time, counted only while the microphone hears the guitar. Each
 * frame says whether it sounded. Time between frames counts when a note was
 * heard in the last `PLAY_GRACE` seconds. Nothing heard, nothing counted.
 */
export class PlayClock {
  private total = 0;
  private run = 0;
  private lastNote = -Infinity;
  private lastFrame: number | null = null;

  /** One microphone frame, `at` in seconds. */
  frame(at: number, sounding: boolean) {
    this.run = sounding ? this.run + 1 : 0;
    if (this.run >= FRAMES_FOR_NOTE) this.lastNote = at;
    if (this.lastFrame !== null && at - this.lastNote <= PLAY_GRACE) this.total += Math.min(MAX_STEP, Math.max(0, at - this.lastFrame));
    this.lastFrame = at;
  }

  /** The frames stopped, for a pause or a seek: the next frame starts a new stretch. */
  pause() {
    this.lastFrame = null;
    this.run = 0;
  }

  get seconds() {
    return this.total;
  }

  reset() {
    this.total = 0;
    this.pause();
    this.lastNote = -Infinity;
  }
}
