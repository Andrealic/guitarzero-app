import { useMemo, useState } from 'react';
import { AstraError, askAstra, type AstraFailure } from '@/coach/astra/client';
import { astraKey, forgetAstraKey, looksLikeKey, saveAstraKey } from '@/coach/astra/key';
import { estimateCents, lapPrompt, parseReview, type AstraReview, type LapInput } from '@/coach/astra/review';
import { encodeWav } from '@/data/wav';
import { Badge, Button, Callout, Card, Field, Switch } from '@/design/components';
import { useText } from '@/i18n';

type State = { kind: 'idle' } | { kind: 'busy' } | { kind: 'done'; review: AstraReview } | { kind: 'error'; reason: AstraFailure };

/**
 * A deeper look at the last lap, asked by the player: its sound goes to
 * GPT-6.3 Astra with the player's own OpenAI key, and the answer comes back in
 * a fixed shape. Nothing is sent before the player presses the button.
 */
export function AstraPanel({ getLap }: { getLap: () => LapInput | null }) {
  // Taken once: the sound of the lap as it was when the review opened.
  const [lap] = useState(getLap);
  const { t: { astra: t, review } } = useText();
  const [key, setKey] = useState(astraKey);
  const [draft, setDraft] = useState('');
  const [remember, setRemember] = useState(false);
  const [state, setState] = useState<State>({ kind: 'idle' });
  const prompt = useMemo(() => (lap ? lapPrompt(lap) : ''), [lap]);

  if (!lap) return <Callout tone="info" icon="mic" title={t.title}>{t.noSound}</Callout>;
  const cents = estimateCents(lap.sound.samples.length / lap.sound.sampleRate, prompt.length);

  const run = async (useKey: string) => {
    setState({ kind: 'busy' });
    try {
      const raw = await askAstra({ key: useKey, prompt, wav: encodeWav(lap.sound.samples, lap.sound.sampleRate) });
      setState({ kind: 'done', review: parseReview(raw, lap.startBar, lap.endBar) });
    } catch (e) {
      console.warn('Astra analysis failed', e instanceof AstraError ? e.reason : e);
      setState({ kind: 'error', reason: e instanceof AstraError ? e.reason : 'failed' });
    }
  };

  const connect = () => {
    saveAstraKey(draft, remember);
    setKey(astraKey());
    setDraft('');
    void run(draft.trim());
  };

  const forget = () => {
    forgetAstraKey();
    setKey(null);
    setState({ kind: 'idle' });
  };

  const result = state.kind === 'done' && (
    <div className="stack" style={{ gap: 10 }}>
      <p><b>{state.review.summary}</b></p>
      <h4>{t.heard}</h4>
      {state.review.findings.length === 0 ? <p>{t.nothing}</p> : (
        <ul className="stack astra-findings" style={{ gap: 8 }}>
          {state.review.findings.map((f, i) => (
            <li key={i} className="stack tight">
              <span className="row wrap" style={{ gap: 6 }}><b>{t.kinds[f.kind]}</b><span className="ui-caption">{t.where(f.bar, f.string)}</span><Badge tone={f.confidence === 'high' ? 'danger' : 'info'}>{t.confidence[f.confidence]}</Badge></span>
              <span>{f.heard} {f.advice}</span>
            </li>
          ))}
        </ul>
      )}
      {state.review.tryNext && <p><b className="accent">{review.tryThis}</b> {state.review.tryNext}</p>}
      {state.review.goingWell && <p><b className="good">{review.goingWell}</b> {state.review.goingWell}</p>}
    </div>
  );

  return (
    <Card padding="md" className="stack astra" style={{ gap: 12 }}>
      <div className="row between"><h3>{t.title}</h3><Badge tone="coach">{t.badge}</Badge></div>
      {result || <p className="ui-caption">{t.intro}</p>}
      {lap.sound.silenced && <p className="ui-caption">{t.silenced}</p>}
      {state.kind === 'error' && <Callout tone="danger" icon="alert">{t.errors[state.reason]}</Callout>}
      {state.kind === 'busy' ? (
        <p role="status">{t.busy}</p>
      ) : key ? (
        <>
          {state.kind !== 'done' && <p className="ui-caption">{t.consent(cents)}</p>}
          <div className="row wrap" style={{ gap: 8 }}>
            <Button onClick={() => void run(key)}>{state.kind === 'done' ? t.again : t.analyze}</Button>
            <Button variant="ghost" onClick={forget}>{t.forget}</Button>
          </div>
        </>
      ) : (
        <form className="stack" style={{ gap: 8 }} onSubmit={(e) => { e.preventDefault(); if (looksLikeKey(draft)) connect(); }}>
          <p className="ui-caption">{t.consent(cents)}</p>
          <label className="stack tight"><span>{t.keyLabel}</span><Field type="password" autoComplete="off" spellCheck={false} value={draft} onChange={(e) => setDraft(e.target.value)} /></label>
          <Switch checked={remember} onChange={setRemember}>{t.remember}</Switch>
          <div className="row wrap" style={{ gap: 8 }}>
            <Button type="submit" disabled={!looksLikeKey(draft)}>{t.analyze}</Button>
            <a className="ui-caption" href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer">{t.getKey}</a>
          </div>
        </form>
      )}
      {state.kind === 'done' && <p className="ui-caption">{t.caution}</p>}
    </Card>
  );

}
