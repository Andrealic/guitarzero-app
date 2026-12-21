import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { previewNotes } from '@/audio/engine';
import { Button, Callout } from '@/design/components';
import { useText } from '@/i18n';
import { ChordTryJudge, chordCue, chordMatcher, PREVIEW_SECONDS, type TryAnswer } from '@/listen/chordTry';
import { HOP_SECONDS, useListener } from '@/listen/useListener';
import { chordNotes } from '@/music/chords';
import { fretToMidi } from '@/music/theory';
import { getState } from '@/state/store';

/** One chord listens at a time: trying another one stops the one before. */
let stopActive: (() => void) | null = null;

export interface ChordTryProps {
  chord: string;
  /** Fret of the capo. The shape stays the same, the notes heard move up. */
  capo?: number;
  /** Chords it must not be taken for. All known chords when left out. */
  rivals?: readonly string[];
  /** Called on every strum recognised as the chord. */
  onRecognised?: (chord: string) => void;
}

/**
 * Hear a chord, then try it: the microphone listens while the player strums,
 * and every strum gets an answer. The sound is judged on this computer and
 * not kept. It stops on another chord, when it goes off screen, or after
 * half a minute without sound.
 */
export function ChordTry({ chord, capo = 0, rivals, onRecognised }: ChordTryProps) {
  const { t } = useText();
  const { mic, start, stop, onFrame } = useListener();
  /** The player asked to listen. */
  const [on, setOn] = useState(false);
  const [shown, setShown] = useState<{ answer: TryAnswer; strums: number } | null>(null);
  const judge = useRef<ChordTryJudge | null>(null);
  const recognised = useRef(onRecognised);
  useEffect(() => {
    recognised.current = onRecognised;
  }, [onRecognised]);
  const matcher = useMemo(() => chordMatcher(chord, capo, rivals), [chord, capo, rivals]);

  const end = useCallback(function end() {
    if (stopActive === end) stopActive = null;
    judge.current = null;
    setOn(false);
    stop();
  }, [stop]);

  const tryIt = async () => {
    if (stopActive !== end) stopActive?.();
    stopActive = end;
    judge.current = new ChordTryJudge(chordNotes(chord).map((n) => n.s));
    setShown({ answer: { kind: 'listening' }, strums: 0 });
    setOn(true);
    if (await start()) return;
    if (stopActive === end) stopActive = null;
    judge.current = null;
    setOn(false);
    setShown(null);
  };

  // Another chord, or another capo, starts again from nothing.
  useEffect(() => () => {
    end();
    setShown(null);
  }, [chord, capo, end]);

  useEffect(() => {
    if (!on) return;
    const cue = chordCue(chord);
    let strums = 0;
    let kind: TryAnswer['kind'] = 'listening';
    onFrame((frame, rate, level, gate) => {
      const current = judge.current;
      if (!current) return;
      const idle = current.push(matcher.listen(frame, rate, cue, level, gate), level, HOP_SECONDS);
      if (current.strums !== strums || current.answer.kind !== kind) {
        if (current.strums !== strums && current.answer.kind === 'right') recognised.current?.(chord);
        strums = current.strums;
        kind = current.answer.kind;
        setShown({ answer: current.answer, strums });
      }
      if (idle) end();
    });
    return () => onFrame(null);
  }, [chord, end, matcher, on, onFrame]);

  // A hidden tab slows its timers: stop rather than judge late.
  useEffect(() => {
    if (!on) return;
    const onHide = () => {
      if (document.visibilityState === 'hidden') end();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [end, on]);

  const hear = () => {
    // From the speaker the chord would reach the microphone and pass for the player.
    if (on && !getState().headphones) judge.current?.ignore(PREVIEW_SECONDS);
    void previewNotes(chordNotes(chord).map((n) => fretToMidi(n, capo)));
  };

  const answer = shown?.answer;
  const text = t.chordTry;
  return (
    <div className="stack chord-try">
      <div className="row wrap">
        <Button variant="secondary" icon="play" onClick={hear}>{t.hear}</Button>
        {on ? <Button variant="ghost" icon="close" onClick={end}>{text.stop}</Button> : <Button icon="mic" onClick={() => void tryIt()}>{text.try}</Button>}
      </div>
      <div role="status" aria-live="polite">
        {on && mic === 'starting' && <p className="ui-caption">{text.starting}</p>}
        {!on && (mic === 'denied' || mic === 'failed') && <Callout tone="danger" icon="alert"><span>{text[mic]}</span></Callout>}
        {on && mic === 'on' && answer?.kind === 'listening' && <p className="ui-caption">{text.listening(chord)}<br />{text.private}</p>}
        {answer?.kind === 'right' && <Callout key={shown?.strums} className="chord-try-answer" tone="success" icon="check" title={text.right(chord)} />}
        {answer?.kind === 'wrong' && (
          <Callout key={shown?.strums} className="chord-try-answer" tone="danger" icon="alert" title={text.notYet}>
            <span>{answer.missing === null ? text.again : text.missing(answer.missing)}</span>
          </Callout>
        )}
        {answer?.kind === 'nothing' && (
          <Callout tone="info" icon="mic" title={text.nothing}>
            <span>{text.nothingBody}</span>
            <a href="#/setup">{text.check}</a>
          </Callout>
        )}
      </div>
    </div>
  );
}
