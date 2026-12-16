import { useCallback, useEffect, useRef, useState } from 'react';
import { previewNotes } from '@/audio/engine';
import { MicDeniedError, startMic } from '@/audio/mic';
import { detectPitch, rms } from '@/audio/pitch';
import { useText } from '@/i18n';
import { PcmBuffer } from '@/listen/pcmBuffer';
import { centsBetween, midiToFreq, nearestString, noteName, noteOctave, TUNINGS } from '@/music/theory';
import { useStore } from '@/state/store';
import { Button, Chip } from '@/ui/kit';

const IN_TUNE = 5;
const HOLD_MS = 600;
type MicState = 'off' | 'starting' | 'on' | 'denied' | 'failed';

export function Tuner() {
  const { language, t: text } = useText();
  const { micId } = useStore();
  const [auto, setAuto] = useState(true);
  const [tuningIndex, setTuningIndex] = useState(0);
  const [selected, setSelected] = useState(0);
  const [tuned, setTuned] = useState<boolean[]>(Array(6).fill(false));
  const [reading, setReading] = useState<{ freq: number; cents: number } | null>(null);
  const [mic, setMic] = useState<MicState>('off');
  const tuning = TUNINGS[tuningIndex];

  const config = useRef({ auto, tuning, selected });
  useEffect(() => {
    config.current = { auto, tuning, selected };
  }, [auto, tuning, selected]);
  const stopMic = useRef<(() => void) | null>(null);
  const session = useRef(0);
  const history = useRef<number[]>([]);
  const inTuneSince = useRef<{ string: number; at: number } | null>(null);
  const lastHeard = useRef(0);

  const onFrame = useCallback((samples: Float32Array, rate: number) => {
    const found = rms(samples) > 0.004 ? detectPitch(samples, rate) : null;
    const now = Date.now();
    if (!found) {
      if (now - lastHeard.current > 1500) {
        history.current = [];
        inTuneSince.current = null;
        setReading(null);
      }
      return;
    }
    lastHeard.current = now;
    const { auto: isAuto, tuning: t, selected: current } = config.current;
    const string = isAuto ? nearestString(found.freq, t) : current;
    const previous = history.current[history.current.length - 1];
    if (previous && Math.abs(centsBetween(found.freq, previous)) > 80) history.current = [];
    history.current = [...history.current, found.freq].slice(-5);
    const freq = [...history.current].sort((a, b) => a - b)[Math.floor(history.current.length / 2)];
    const cents = centsBetween(freq, midiToFreq(t.midis[string]));
    if (isAuto && string !== current) setSelected(string);
    setReading({ freq, cents });

    if (Math.abs(cents) > IN_TUNE) {
      inTuneSince.current = null;
      return;
    }
    if (inTuneSince.current?.string !== string) inTuneSince.current = { string, at: now };
    else if (now - inTuneSince.current.at > HOLD_MS) {
      setTuned((prev) => {
        if (prev[string]) return prev;
        return prev.map((v, i) => (i === string ? true : v));
      });
    }
  }, []);

  const stop = useCallback(() => {
    session.current++;
    stopMic.current?.();
    stopMic.current = null;
    setMic((m) => (m === 'on' || m === 'starting' ? 'off' : m));
    setReading(null);
  }, []);

  const start = useCallback(async () => {
    if (stopMic.current) return;
    const id = ++session.current;
    setMic('starting');
    try {
      const buffer = new PcmBuffer(0.186, 0.093, onFrame);
      const release = await startMic(micId, (packet, rate) => buffer.push(packet, rate));
      if (id !== session.current) return release();
      stopMic.current = release;
      setMic('on');
    } catch (e) {
      if (id !== session.current) return;
      setMic(e instanceof MicDeniedError ? 'denied' : 'failed');
      if (!(e instanceof MicDeniedError)) console.warn('Microphone failed', e);
    }
  }, [micId, onFrame]);

  useEffect(() => {
    void start();
    return stop;
  }, [start, stop]);

  const changeTuning = (index: number) => {
    setTuningIndex(index);
    setTuned(Array(6).fill(false));
  };
  const midi = tuning.midis[selected];
  const cents = reading ? Math.round(reading.cents) : 0;
  const ok = !!reading && Math.abs(reading.cents) <= IN_TUNE;
  const color = ok ? 'var(--mint)' : reading ? 'var(--accent)' : 'var(--line)';
  const angle = Math.max(-50, Math.min(50, reading?.cents ?? 0)) * 1.4;
  const message = !reading ? (mic === 'on' ? text.tuner.playString : mic === 'starting' ? text.tuner.starting : text.tuner.off) : ok ? text.tuner.inTune : text.tuner.adjust(cents);
  const hertz = (n: number) => n.toLocaleString(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const point = (deg: number, r: number) => [150 + r * Math.sin((deg * Math.PI) / 180), 160 - r * Math.cos((deg * Math.PI) / 180)];

  return (
    <div className="content narrow" style={{ alignItems: 'stretch' }}>
      <div className="row between wrap">
        <h1>{text.tuner.title}</h1>
        <div className="row" style={{ gap: 8 }}><Chip on={auto} onClick={() => setAuto(true)}>{text.tuner.auto}</Chip><Chip on={!auto} onClick={() => setAuto(false)}>{text.tuner.manual}</Chip></div>
      </div>
      <div className="row wrap" style={{ gap: 8 }}>{TUNINGS.map((t, i) => <Chip key={t.id} on={i === tuningIndex} onClick={() => changeTuning(i)}>{text.tuner.tunings[t.id]} · {t.midis.map(noteName).join(' ')}</Chip>)}</div>
      <div className="stack" style={{ alignItems: 'center', gap: 6 }}>
        <svg width={420} height={245} viewBox="0 0 300 175" aria-hidden="true">
          <path d={`M${point(-70, 140).join(' ')}A140 140 0 0 1 ${point(70, 140).join(' ')}`} stroke="var(--track)" strokeWidth={4} fill="none" />
          <path d={`M${point(-7, 140).join(' ')}A140 140 0 0 1 ${point(7, 140).join(' ')}`} stroke="var(--mint)" strokeWidth={8} strokeLinecap="round" fill="none" />
          {[-50, -40, -30, -20, -10, 10, 20, 30, 40, 50].map((c) => {
            const [x1, y1] = point(c * 1.4, 134);
            const [x2, y2] = point(c * 1.4, 122);
            return <line key={c} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--line)" strokeWidth={2} />;
          })}
          {[-50, 50].map((c) => <text key={c} x={point(c * 1.4, 106)[0]} y={point(c * 1.4, 106)[1]} fontSize={10} fontWeight={700} fill="var(--text-3)" textAnchor="middle">{c > 0 ? '+50' : '−50'}</text>)}
          <line x1={150} y1={160} x2={point(angle, 118)[0]} y2={point(angle, 118)[1]} stroke={color} strokeWidth={3.5} strokeLinecap="round" />
          <circle cx={150} cy={160} r={9} fill={color} />
        </svg>
        <div className={ok ? 'good' : undefined} style={{ font: '600 80px/1 var(--serif)' }}>{noteName(midi)}</div>
        <span className="small">{noteName(midi)}{noteOctave(midi)} · {hertz(midiToFreq(midi))} Hz{reading ? ` · ${text.tuner.heard(hertz(reading.freq))}` : ''}</span>
        <h3 className={ok ? 'good' : 'accent'} style={{ fontSize: 19 }} role="status">{message}</h3>
      </div>
      <div className="row" style={{ gap: 8 }}>
        {tuning.midis.map((m, i) => (
          <button key={m} type="button" className="card grow" aria-pressed={i === selected} aria-label={text.tuner.string(6 - i, noteName(m), tuned[i])} onClick={() => { setAuto(false); setSelected(i); }}
            style={{ alignItems: 'center', gap: 0, padding: 12, ...(tuned[i] && { background: 'var(--mint-bg)', borderColor: 'var(--mint-line)', color: 'var(--mint-soft)' }), ...(i === selected && { borderColor: 'var(--accent)' }) }}>
            <h2>{noteName(m)}</h2><span className="small">{tuned[i] ? '✓' : 6 - i}</span>
          </button>
        ))}
      </div>
      <div className="row wrap" style={{ justifyContent: 'center' }}>
        <Button kind="outline" icon="play" onClick={() => void previewNotes([midi])}>{text.tuner.hear(noteName(midi))}</Button>
        {mic !== 'on' && mic !== 'starting' && <Button icon="mic" onClick={() => void start()}>{text.tuner.turnOn}</Button>}
      </div>
      {mic === 'denied' && <p className="center">{text.tuner.denied}</p>}
      {mic === 'failed' && <p className="center">{text.tuner.failed}</p>}
      {tuned.every(Boolean) && <p className="center good">{text.tuner.allTuned}</p>}
    </div>
  );
}
