import { report, type Report } from './analyze';
import { fromJson, type RecordedTuning, type SessionRecord } from './model';
import { replay } from './replay';

/**
 * `npm run data`: the report on recorded sessions, for whoever studies them.
 * Plain logic: scripts/data.mjs reads the files and prints what this returns.
 * The output is for developers, so it stays in English.
 */
export const USAGE = `Usage: npm run data -- [files or folders] [options]

Reads session records: .json files (as the dev server writes them to data/sessions/)
or .jsonl files (as the app's Download button saves them). Default: data/sessions.

Options:
  --json                 Print the report as JSON, for a dashboard or an assistant.
  --match <0-1>          Replay every session with this match threshold.
  --margin <0-1>         ... with this margin over the other chords.
  --stand-out <n>        ... with this peak-over-median ratio.
  --clean-share <0-1>    ... with this share of changes for a clean lap.
  --grace <seconds>      ... with this grace around each change.
  --latency <seconds>    ... with this microphone latency.
`;

const TUNING_FLAGS: Record<string, keyof RecordedTuning> = { '--match': 'match', '--margin': 'margin', '--stand-out': 'standOut', '--clean-share': 'cleanShare', '--grace': 'grace', '--latency': 'latency' };

export interface Options {
  paths: string[];
  json: boolean;
  tuning: Partial<RecordedTuning>;
  help: boolean;
}

export function parseArgs(args: string[]): Options {
  const out: Options = { paths: [], json: false, tuning: {}, help: false };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--json') out.json = true;
    else if (a === '--help' || a === '-h') out.help = true;
    else if (a in TUNING_FLAGS) {
      const value = Number(args[++i]);
      if (!Number.isFinite(value)) throw new Error(`${a} needs a number`);
      out.tuning[TUNING_FLAGS[a]] = value;
    } else if (a.startsWith('--')) throw new Error(`Unknown option ${a}\n\n${USAGE}`);
    else out.paths.push(a);
  }
  return out;
}

export interface ReplaySummary {
  tuning: Partial<RecordedTuning>;
  sessions: number;
  laps: number;
  hitsBefore: number;
  hitsAfter: number;
  total: number;
  /** Laps whose suggested rating changes with the new tuning. */
  changed: { session: string; lap: number; before: string; after: string }[];
}

export function replayAll(records: SessionRecord[], tuning: Partial<RecordedTuning>): ReplaySummary {
  const out: ReplaySummary = { tuning, sessions: 0, laps: 0, hitsBefore: 0, hitsAfter: 0, total: 0, changed: [] };
  for (const r of records) {
    const before = replay(r);
    const after = replay(r, tuning);
    if (!before.laps || !after.laps) continue;
    out.sessions++;
    before.laps.forEach((b, i) => {
      const a = after.laps![i];
      out.laps++;
      out.hitsBefore += b.hits;
      out.hitsAfter += a.hits;
      out.total += a.total;
      if (b.suggestion !== a.suggestion) out.changed.push({ session: r.id, lap: b.lap, before: b.suggestion ?? 'none', after: a.suggestion ?? 'none' });
    });
  }
  return out;
}

const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '–');
const minutes = (seconds: number) => `${Math.round(seconds / 60)} min`;
const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

export function formatReport(r: Report, replayed: ReplaySummary | null): string {
  const lines = [
    `${count(r.sessions, 'session')}, ${minutes(r.seconds)} played, ${count(r.laps, 'lap')}, ${r.cleanLaps} clean.`,
    `Player and microphone agree on ${r.agreement.agreed} of ${r.agreement.compared} rated laps (${percent(r.agreement.agreed, r.agreement.compared)}).`,
    '',
    'Songs',
    ...r.pieces.map((p) => `  ${p.pieceId}: ${count(p.sessions, 'session')}, ${minutes(p.seconds)}, best clean speed ${p.bestTempo || '–'}%`),
    '',
    'Changes the microphone recognised least',
    ...(r.cues.length ? r.cues.slice(0, 10).map((c) => `  ${c.pieceId} ${c.label}: ${c.recognised} of ${c.seen} (${percent(c.recognised, c.seen)})`) : ['  none recorded with the microphone on']),
    '',
    'Worth a look',
    ...(r.anomalies.length ? r.anomalies.map((a) => `  ${a.session}${a.lap === null ? '' : ` lap ${a.lap + 1}`}: ${a.code}, ${a.detail}`) : ['  nothing']),
  ];
  if (replayed) {
    const changes = Object.entries(replayed.tuning).map(([k, v]) => `${k} ${v}`).join(', ');
    lines.push('', `Replay with ${changes || 'the recorded tuning'}`,
      `  ${count(replayed.sessions, 'session')} with frames, ${count(replayed.laps, 'lap')}`,
      `  changes recognised: ${replayed.hitsBefore} → ${replayed.hitsAfter} of ${replayed.total}`,
      `  laps whose suggested rating changes: ${replayed.changed.length}`,
      ...replayed.changed.slice(0, 20).map((c) => `    ${c.session} lap ${c.lap + 1}: ${c.before} → ${c.after}`));
  }
  return lines.join('\n');
}

/** Runs the command on files already read. Returns what to print and the problems found. */
export function run(args: string[], files: { name: string; text: string }[]): { output: string; errors: string[] } {
  const options = parseArgs(args);
  const records: SessionRecord[] = [];
  const errors: string[] = [];
  for (const f of files) {
    const read = fromJson(f.text);
    records.push(...read.records);
    errors.push(...read.errors.map((e) => `${f.name}, ${e}`));
  }
  // The same session can be both on disk and in a download.
  const unique = [...new Map(records.map((r) => [r.id, r])).values()].sort((a, b) => a.startedAt - b.startedAt);
  const summary = report(unique);
  const replayed = Object.keys(options.tuning).length ? replayAll(unique, options.tuning) : null;
  const output = options.json ? JSON.stringify({ report: summary, replay: replayed }, null, 2) : formatReport(summary, replayed);
  return { output, errors };
}
