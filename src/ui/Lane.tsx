import { memo, useEffect, useRef, useState } from 'react';
import { useText } from '@/i18n';
import { STRING_NAMES } from '@/music/theory';
import type { Timeline, TimelineEvent } from '@/music/types';
import type { Signal } from '@/practice/signal';
import { useMedia } from './useMedia';

/** Pixels per beat. Raise it to spread the score out. */
const PPB = 96;
/** Where the playhead stands, from the left. A narrow lane keeps it closer to the edge, to leave room for what comes. */
const PLAYHEAD = 210;
const playheadIn = (width: number) => Math.round(Math.min(PLAYHEAD, width * 0.28));

const TabNote = memo(function TabNote({ e, active, y, r }: { e: TimelineEvent; active: boolean; y: number[]; r: number }) {
  return e.notes.map((n) => (
    <div key={n.s} className={active ? 'note on' : 'note'} style={{ left: e.beat * PPB, top: y[n.s] - r, width: Math.max(r * 2, e.dur * PPB - 5), height: r * 2, fontSize: r * 1.2 }}>
      <b style={{ width: r * 2 }}>{n.f}</b>
    </div>
  ));
});

const Strum = memo(function Strum({ e, active, top }: { e: TimelineEvent; active: boolean; top: number }) {
  const { t } = useText();
  return (
    <svg className={active ? 'strum on' : 'strum'} style={{ left: e.beat * PPB - 9, top }} width={18} height={32} viewBox="0 0 18 32" aria-label={e.dir === 'D' ? t.practice.down : t.practice.up}>
      <path d={e.dir === 'D' ? 'M9 2v18M2 19l7 11 7-11z' : 'M9 30V12M2 13L9 2l7 11z'} stroke="currentColor" strokeWidth={3.4} fill="currentColor" strokeLinejoin="round" />
    </svg>
  );
});

interface Props {
  timeline: Timeline;
  view: 'tab' | 'chords';
  beat: Signal;
  activeBeat: number;
  loop: [number, number];
  onSeek: (beat: number) => void;
  onRelease: () => void;
}

/** The score scrolls from right to left under a fixed playhead. Drag it to move along the song. */
export function Lane({ timeline, view, beat, activeBeat, loop, onSeek, onRelease }: Props) {
  const drag = useRef<{ x: number; beat: number } | null>(null);
  const endDrag = () => {
    if (!drag.current) return;
    drag.current = null;
    onRelease();
  };
  const lane = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [playhead, setPlayhead] = useState(PLAYHEAD);
  useEffect(() => {
    const el = lane.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setPlayhead(playheadIn(el.clientWidth)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => beat.subscribe((b) => {
    if (track.current) track.current.style.transform = `translate3d(${playhead - b * PPB}px, 0, 0)`;
  }), [beat, playhead]);

  const tab = view === 'tab';
  // A phone on its side: a lower score leaves room for the chord.
  const short = useMedia('(max-height: 500px)');
  const height = tab ? (short ? 150 : 206) : (short ? 100 : 132);
  const gap = (height - 34 - 20) / 5;
  // Tablature puts the high E string on top.
  const y = STRING_NAMES.map((_, s) => 34 + (5 - s) * gap);

  return (
    <div ref={lane} className="lane" style={{ height }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, beat: beat.get() };
      }}
      onPointerMove={(e) => {
        if (drag.current && Math.abs(e.clientX - drag.current.x) > 2) onSeek(drag.current.beat - (e.clientX - drag.current.x) / PPB);
      }}
      onPointerUp={endDrag} onPointerCancel={endDrag}>
      <div ref={track} className="track" style={{ width: timeline.totalBeats * PPB }}>
        <div className="loop" style={{ left: loop[0] * PPB, width: (loop[1] - loop[0]) * PPB }} />
        {tab && y.map((top) => <div key={top} className="wire" style={{ top }} />)}
        {timeline.bars.map((bar) => (
          <div key={bar.index} className="measure" style={{ left: bar.startBeat * PPB, width: timeline.beatsPerBar * PPB }}>
            <span className="number">{bar.index + 1}</span>
            {bar.chords.map((c) => <b key={c.at} style={tab ? { left: c.at * PPB + 30, top: 2, color: 'var(--color-brand-text)' } : { left: c.at * PPB + 10, top: 26, fontSize: 25 }}>{c.chord}</b>)}
          </div>
        ))}
        {timeline.events.map((e) => tab
          ? <TabNote key={e.beat} e={e} active={e.beat === activeBeat} y={y} r={Math.min(14, gap * 0.48)} />
          : <Strum key={e.beat} e={e} active={e.beat === activeBeat} top={height - 44} />)}
      </div>
      <div className="playhead" style={{ left: playhead - 1 }} />
      {tab && <div className="names">{y.map((top, s) => <span key={top} style={{ top }}>{s === 5 ? 'e' : STRING_NAMES[s]}</span>)}</div>}
    </div>
  );
}
