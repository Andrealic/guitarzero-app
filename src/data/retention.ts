import type { SessionSummary } from './model';

/** Sessions kept in the browser. Older ones are deleted; the progress log keeps their time and stars. */
export const KEEP_SESSIONS = 500;
/** The newest sessions keep their frames. Older ones keep laps and ratings only. A frame track weighs about 200 KB a minute. */
export const KEEP_FRAMES = 40;

/** What to delete and which frames to drop so the browser keeps a bounded amount of data. */
export function retention(summaries: SessionSummary[], keepSessions = KEEP_SESSIONS, keepFrames = KEEP_FRAMES): { remove: string[]; dropFrames: string[] } {
  const newest = [...summaries].sort((a, b) => b.startedAt - a.startedAt);
  return {
    remove: newest.slice(keepSessions).map((s) => s.id),
    dropFrames: newest.slice(keepFrames, keepSessions).filter((s) => s.frames > 0).map((s) => s.id),
  };
}
